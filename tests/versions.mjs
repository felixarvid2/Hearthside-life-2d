import assert from 'node:assert/strict';
import {
  api,
  game,
  s,
  lo,
  liv,
  hh,
  ok,
  db,
  step,
  load,
  home,
  lot,
  reset,
  square,
  b,
  show,
  choice,
  go,
  take,
  run,
  finish,
  check,
  until,
  act,
} from './lib/life.mjs';

const save = (name = 'Tv-rummet') => api.branch(s, game.exportWorld(), name);
const first = save();
const a = api.describe(first, db);
const same = api.describe(save('Telefon'), db);
assert.equal(a.device, 'Tv-rummet');
assert.equal(api.compareCopies(a.mark, same.mark), 'same');
assert(a.label.includes('08:00'));
assert(api.validMark(a.mark));
assert.equal(s.originCopy.id, a.mark.id);
step(22);
const newer = api.describe(save(), db);
assert.equal(api.compareCopies(a.mark, newer.mark), 'behind');
assert.equal(api.compareCopies(newer.mark, a.mark), 'ahead');
const alternate = JSON.parse(first).world;
alternate.clock.minutes += 51;
const other = api.describe(
  api.branch(alternate, JSON.stringify({ ...JSON.parse(first), world: alternate }), 'Vinden'),
  db,
);
assert.equal(api.compareCopies(other.mark, newer.mark), 'conflict');
assert.equal(api.compareCopies(other.mark, undefined), 'unknown');
await load();
assert.equal(s.originCopy.id, newer.mark.id);
await reset();
const unrelated = api.describe(save(), db);
assert.equal(unrelated.seed, a.seed);
assert.equal(api.compareCopies(a.mark, unrelated.mark), 'different');
check('manual snapshots share an ancestor, fork offline and never use a seed as an identity');
const entries = Array.from({ length: 52 }, (_, i) => ({ ...a, id: i + 1, pin: i === 0 }));
entries[3].mark = unrelated.mark;
const out = api.keepRecent(entries, 30);
assert.equal(out.size, 20);
assert(!out.has(1) && !out.has(4) && !out.has(52));
assert.throws(() => api.describe('{"format":"unrelated"}', db));
for (const parents of [[a.mark.id], Array(75).fill(a.mark.id), false, ['invalid']])
  assert(!api.validMark({ ...a.mark, parents }));
check('separate per-world limits, pinning and invalid backups');
const sdp = 'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
const code = await api.encodeCode(sdp, 'offer', a.mark.id);
const out1 = await api.openCode(code, 'offer');
assert.equal(out1.id, a.mark.id);
assert.equal(out1.description.sdp, sdp);
await assert.rejects(api.openCode(code, 'answer'));
await assert.rejects(api.openCode(code, 'offer', newer.mark.id));
await assert.rejects(api.openCode('https://example.org', 'offer'));
await assert.rejects(
  api.openCode(await api.encodeCode(sdp + 'm=audio 1 udp test\r\n', 'offer', a.mark.id), 'offer'),
);
await assert.rejects(api.encodeCode(sdp + '-'.repeat(14000), 'offer', a.mark.id));
check('single-purpose data-only pairing codes, wrong type, mismatched replies and size limits');

const reel = await api.film(first);
const otherReel = await api.film(save('B'));
const buffer = api.scanner();
assert(reel.length > 1 && reel.every((s) => s.length <= 500));
assert.equal(buffer.read(reel[1]).first, 1);
assert(!buffer.read(reel[1]));
assert(!buffer.read(otherReel[0]));
await assert.rejects(buffer.finish());
for (const str of [...reel].reverse()) buffer.read(str);
assert.equal(await buffer.finish(), first);
const broken = api.scanner();
for (const x of reel) broken.read(x.replace(/[^.]*:/, (v) => (v === '1:' ? '2:' : '1:')));
await assert.rejects(broken.finish());
check(
  'ordinary save via rotating QR codes, out-of-order scans, duplicates, partial, unrelated and damaged sequences',
);

// A deterministic, ordered test channel covers the wire format even when
// the browser exposes no local ICE candidates. No host service is used.
const sessions = [];
class Channel extends EventTarget {
  constructor(name) {
    super();
    this.label = name;
    this.bufferedAmount = 0;
    this.readyState = 'open';
  }
  send(body) {
    if (typeof body !== 'string') assert(body instanceof Uint8Array && body.length <= 16384);
    queueMicrotask(() => this.peer.onmessage({ data: typeof body === 'string' ? body : body.buffer }));
  }
  close() {
    this.readyState = 'closed';
  }
}
const net = globalThis.RTCPeerConnection;
globalThis.RTCPeerConnection = class extends EventTarget {
  constructor() {
    super();
    sessions.push(this);
    this.iceGatheringState = 'complete';
  }
  createDataChannel(name) {
    this.channel = new Channel(name);
    return this.channel;
  }
  createOffer() {
    return { sdp: sdp + 'a=candidate:local-test\r\n' };
  }
  createAnswer() {
    return this.createOffer();
  }
  setLocalDescription(v) {
    this.localDescription = v;
  }
  setRemoteDescription(v) {
    this.remoteDescription = v;
  }
  close() {}
};
const received = [],
  ack = [];
try {
  const begin = () =>
    api.localLink(
      () => {},
      (text) => {
        received.push(text);
        return true;
      },
      () => {},
      (x) => ack.push(x),
    );
  const phone = begin(),
    desktop = begin();
  await phone.accept(await desktop.answer(await phone.start()));
  const host = sessions[0].channel,
    second = (host.peer = new Channel(host.label));
  second.peer = host;
  sessions[1].ondatachannel({ channel: second });
  host.onopen();
  second.onopen();
  await phone.send(first);
  await desktop.send(reel.join(''));
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(received, [first, reel.join('')]);
  assert.deepEqual(ack, [true, true]);
  await assert.rejects(phone.send(first));
  phone.close();
  desktop.close();
} finally {
  globalThis.RTCPeerConnection = net;
}
check('single-use two-way transfer of full saves over ordered channels with acknowledgements');
