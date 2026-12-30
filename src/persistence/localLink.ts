import { limit, randomId } from './lineage';

type Side = 'offer' | 'answer';
const MAX = 12500;
const packet = 16 * 1024;
const label = 'Hearthside Life/1';
export const sendLimit = limit;
export async function deflate(raw: Uint8Array<ArrayBuffer>, pack: boolean, max = MAX) {
  const stream = pack ? new CompressionStream('deflate') : new DecompressionStream('deflate');
  const reader = new Blob([raw]).stream().pipeThrough(stream).getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if ((size += value.length) > max) throw Error('Size');
      chunks.push(new Uint8Array(value));
    }
  } finally {
    await reader.cancel();
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}
export async function encodeCode(sdp: string, side: Side, id: string) {
  const plain = new TextEncoder().encode(JSON.stringify({ sdp, id, side }));
  if (plain.length > MAX) throw Error('Large');
  const compress = typeof CompressionStream !== 'undefined';
  const bytes = compress ? await deflate(plain, true) : plain;
  return 'HL1' + (compress ? 'Z' : 'T') + '.' + btoa(String.fromCharCode(...bytes));
}
export async function openCode(input: string, want: Side, match?: string) {
  const code = input.trim();
  if (!/^HL1[ZT]\.[A-Za-z0-9+/=]+$/.test(code) || code.length > MAX * 2) throw Error('Code');
  const raw = Uint8Array.from(atob(code.slice(5)), (x) => x.charCodeAt(0));
  if (raw.length > MAX) throw Error('Large');
  const { sdp, id, side } = JSON.parse(
    new TextDecoder().decode(code[3] === 'Z' ? await deflate(raw, false) : raw),
  );
  if (
    side !== want ||
    typeof id !== 'string' ||
    !/^[a-f0-9]{32}$/.test(id) ||
    (match && match !== id) ||
    typeof sdp !== 'string' ||
    !sdp.startsWith('v=0') ||
    sdp.split(/(?:^|\n)m=/).length !== 2 ||
    !/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel\r?$/m.test(sdp) ||
    /\x00/.test(sdp)
  )
    throw Error('Code');
  return { description: { type: want, sdp } as RTCSessionDescriptionInit, id };
}
// Single-use, ordered data channel. There is deliberately no signalling
// endpoint or third-party ICE service. Both players exchange connection
// details in person before a save can be offered.
export function localLink(
  change: (state: 'connected' | 'closed' | 'failed') => void,
  receive: (json: string) => boolean,
  progress: (outgoing: boolean, sent: number, total: number) => void,
  acknowledged: (ok: boolean) => void,
) {
  const pc = new RTCPeerConnection({ iceServers: [] });
  let dc: RTCDataChannel | undefined;
  let id = randomId();
  let dead = false,
    offered = false,
    waiting = false,
    sent = false,
    got = false;
  let pending: Uint8Array<ArrayBuffer> | undefined,
    cursor = 0;
  let receipt: ReturnType<typeof setTimeout> | undefined;
  const error = () => close(true);
  function close(failed = false) {
    if (dead) return;
    dead = true;
    pending = undefined;
    clearTimeout(receipt);
    dc?.close();
    pc.close();
    change(failed ? 'failed' : 'closed');
  }
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed' || pc.connectionState === 'closed') close(true);
  };
  function bind(channel: RTCDataChannel) {
    if (dead || dc || channel.label !== label) {
      channel.close();
      return;
    }
    dc = channel;
    channel.binaryType = 'arraybuffer';
    channel.onopen = () => {
      if (!dead) change('connected');
    };
    channel.onerror = error;
    channel.onclose = () => close();
    channel.onmessage = ({ data }) => {
      try {
        if (dead) return;
        if (typeof data === 'string') {
          if (data === 'OK' || data === 'NO') {
            if (!waiting) throw Error('Receipt');
            waiting = false;
            clearTimeout(receipt);
            acknowledged(data === 'OK');
            return;
          }
          if (pending || got || !/^WORLD [1-9][0-9]{0,7}$/.test(data)) throw Error('Protocol');
          const n = Number(data.split(' ')[1]);
          if (n > limit) throw Error('Limit');
          pending = new Uint8Array(n);
          progress(false, 0, n);
          return;
        }
        if (
          !pending ||
          !(data instanceof ArrayBuffer) ||
          data.byteLength > packet ||
          !data.byteLength ||
          cursor + data.byteLength > pending.length
        )
          throw Error('Protocol');
        pending.set(new Uint8Array(data), cursor);
        cursor += data.byteLength;
        progress(false, cursor, pending.length);
        if (cursor === pending.length) {
          got = true;
          const text = new TextDecoder('utf-8', { fatal: true }).decode(pending);
          pending = undefined;
          channel.send(receive(text) ? 'OK' : 'NO');
        }
      } catch {
        error();
      }
    };
  }
  pc.ondatachannel = (e) => bind(e.channel);
  async function gather(side: Side) {
    const value = side === 'offer' ? await pc.createOffer() : await pc.createAnswer();
    await pc.setLocalDescription(value);
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(done, 3600);
      function done() {
        clearTimeout(timeout);
        pc.removeEventListener('icegatheringstatechange', check);
        resolve();
      }
      function check() {
        if (pc.iceGatheringState === 'complete' || dead) done();
      }
      pc.addEventListener('icegatheringstatechange', check);
      check();
    });
    if (dead || !pc.localDescription?.sdp) throw Error('Closed');
    if (!/^a=candidate:/m.test(pc.localDescription.sdp)) throw Error('No network');
    return encodeCode(pc.localDescription.sdp, side, id);
  }
  async function start() {
    if (offered || dead) throw Error('Closed');
    offered = true;
    bind(pc.createDataChannel(label, { ordered: true }));
    return gather('offer');
  }
  async function answer(text: string) {
    const code = await openCode(text, 'offer');
    if (offered || dead) throw Error('Closed');
    id = code.id;
    await pc.setRemoteDescription(code.description);
    return gather('answer');
  }
  async function accept(text: string) {
    if (dead || !offered) throw Error('Closed');
    const code = await openCode(text, 'answer', id);
    await pc.setRemoteDescription(code.description);
  }
  async function send(text: string) {
    const bytes = new TextEncoder().encode(text);
    if (!dc || dead || dc.readyState !== 'open' || sent || bytes.length === 0 || bytes.length > limit)
      throw Error('Unavailable');
    const channel = dc;
    sent = waiting = true;
    channel.send('WORLD ' + bytes.length);
    channel.bufferedAmountLowThreshold = 256 * 1024;
    for (let n = 0; n < bytes.length; n += packet) {
      if (channel.bufferedAmount > 512 * 1024) {
        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(failed, 12000);
          function finish() {
            clearTimeout(timeout);
            channel.removeEventListener('close', failed);
            channel.removeEventListener('bufferedamountlow', ready);
          }
          function ready() {
            finish();
            resolve();
          }
          function failed() {
            finish();
            reject(Error('Timeout'));
          }
          channel.addEventListener('close', failed);
          channel.addEventListener('bufferedamountlow', ready);
          if (channel.bufferedAmount <= channel.bufferedAmountLowThreshold) ready();
        });
      }
      if (dead) throw Error('Closed');
      channel.send(bytes.slice(n, n + packet));
      progress(true, Math.min(n + packet, bytes.length), bytes.length);
    }
    receipt = setTimeout(() => {
      if (waiting) error();
    }, 30000);
  }
  return { start, answer, accept, close, send };
}
