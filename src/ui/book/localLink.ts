import { type Book, btn, h, t, muted, heading, field, box, panel, row, tag } from './kit';
import type { Points } from './checkpoints';
import { film, scanner } from '../../persistence/optical';
import { numberInput, select } from './kit';
import { localLink } from '../../persistence/localLink';
import { Encoder, Byte, Decoder, Detector, binarize, grayscale } from '@nuintun/qrcode';
import './localLink.css';

function qr(text: string) {
  const matrix = new Encoder({ level: 'M' }).encode(new Byte(text));
  const c = h('canvas', { class: 'pair-grid' });
  const scale = 5;
  c.width = c.height = (matrix.size + 8) * scale;
  const g = c.getContext('2d')!;
  g.fillStyle = 'white';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#192e36';
  for (let i = 0; i < matrix.size; i++)
    for (let j = 0; j < matrix.size; j++)
      if (matrix.get(i, j)) g.fillRect((4 + i) * scale, (4 + j) * scale, scale, scale);
  c.setAttribute('aria-label', t('QR-kod för överföring', 'Transfer QR code'));
  return c;
}
export function readQR(data: ImageData) {
  const matrix = binarize(grayscale(data), data.width, data.height);
  const decoder = new Decoder();
  const scan = new Detector().detect(matrix);
  for (let next = scan.next(); !next.done; next = scan.next(false)) {
    const target = next.value;
    try {
      const s = decoder.decode(target.matrix).content;
      if (/^(?:HL1[ZT]|HLF1)\./.test(s)) return s;
    } catch {}
  }
}
function camera(found: (code: string) => boolean, failed: () => void, delay = 180) {
  let stop = false;
  const video = h('video', { class: 'pair-camera', attrs: { playsinline: '', muted: '', autoplay: '' } });
  const canvas = h('canvas');
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  let stream: MediaStream | undefined, timer: ReturnType<typeof setTimeout>;
  const finish = () => {
    stop = true;
    clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
    video.remove();
  };
  const draw = () => {
    if (stop || !video.isConnected || document.hidden) {
      finish();
      return;
    }
    if (video.videoWidth && video.readyState >= 2) {
      const w = video.videoWidth,
        h = video.videoHeight,
        a = Math.min(w, h);
      canvas.width = canvas.height = Math.min(a, 900);
      g.drawImage(video, (w - a) / 2, (h - a) / 2, a, a, 0, 0, canvas.width, canvas.height);
      const text = readQR(g.getImageData(0, 0, canvas.width, canvas.height));
      if (text && found(text)) {
        finish();
        return;
      }
    }
    timer = setTimeout(draw, delay);
  };
  void (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      if (stop || !video.isConnected) {
        finish();
        return;
      }
      video.muted = true;
      video.srcObject = stream;
      await video.play();
      draw();
    } catch {
      if (!stop) {
        finish();
        failed();
      }
    }
  })();
  return { video, finish };
}
export function sameNetwork(b: Book, history: Points) {
  const pairing = box(),
    incoming = box(),
    status = h('p', { attrs: { role: 'status' }, class: 'hb-muted' });
  const area = panel(
    heading(t('Direkt mellan två enheter', 'Device to device'), 'swap'),
    muted(
      t(
        'Använd samma wifi. Växla två koder med din egen enhet. Koderna ger kontakt men ingen sparfil skickas förrän du väljer det.',
        'Use the same Wi-Fi and exchange two codes with your own device. Pairing alone will never send a save.',
      ),
    ),
    status,
    pairing,
    incoming,
  );
  area.classList.add('local-peer');
  if (typeof RTCPeerConnection === 'undefined') {
    status.textContent = t(
      'Saknar stöd för direktanslutning. Använd en fil nedan.',
      'Direct connections unavailable. Use a file below.',
    );
    return area;
  }
  let active: ReturnType<typeof localLink> | undefined;
  let stopCamera: (() => void) | undefined;
  let guard: MutationObserver | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let number = 0;
  const clear = () => {
    number++;
    delete area.dataset.connected;
    stopCamera?.();
    clearTimeout(timeout);
    guard?.disconnect();
    active?.close();
    active = undefined;
    window.removeEventListener('pagehide', clear);
  };
  const action = (key: string, name: string, fn: () => void, primary = false) => {
    const a = btn(name, fn, undefined, primary);
    a.dataset.link = key;
    return a;
  };
  const cancel = action('cancel', t('Avsluta', 'Disconnect'), () => {
    clear();
    status.textContent = t('Frånkopplad', 'Disconnected');
    menu();
  });
  function menu() {
    pairing.replaceChildren(
      row(
        action('start', t('1 · Skapa kod', '1 · Create code'), () => session(true), true),
        action('join', t('2 · Anslut', '2 · Join'), () => session(false)),
      ),
    );
  }
  const problem = () => {
    clear();
    status.textContent = t(
      'Det gick inte att ansluta. Testa QR-serien nedan utan wifi eller använd en fil.',
      'Could not connect. Try the offline QR sequence below or use a file.',
    );
    menu();
  };
  function session(host: boolean) {
    clear();
    incoming.replaceChildren();
    const n = number;
    const here = () => n === number && area.isConnected && b.s === b.api.state();
    const code = box(),
      fields = box(),
      sent = box();
    status.textContent = host
      ? t('Skapar engångskod…', 'Creating a one-time code…')
      : t('Läs kod 1 på den andra enheten.', 'Read code 1 from the other device.');
    pairing.replaceChildren(code, fields, sent, cancel);
    guard = new MutationObserver(() => {
      if (!here()) clear();
    });
    guard.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('pagehide', clear, { once: true });
    timeout = setTimeout(() => {
      if (here()) problem();
    }, 300000);
    try {
      active = localLink(
        (state) => {
          if (!here()) return;
          if (state === 'connected') {
            stopCamera?.();
            clearTimeout(timeout);
            code.replaceChildren();
            fields.replaceChildren();
            const send = action(
              'send',
              t('Skicka en kopia', 'Send a copy'),
              async () => {
                if (
                  !here() ||
                  !active ||
                  !window.confirm(
                    t(
                      'Skicka hela världen med album till den parkopplade enheten?',
                      'Send the whole world including photos to the paired device?',
                    ),
                  )
                )
                  return;
                send.disabled = true;
                try {
                  const text = history.local();
                  if (!(await history.remember(text))) {
                    send.disabled = false;
                    return;
                  }
                  if (here()) await active?.send(text);
                } catch {
                  if (here()) problem();
                }
              },
              true,
            );
            pairing.replaceChildren(row(send, cancel), sent);
            status.textContent = t(
              'Ansluten. Bekräfta på den enhet som ska skicka.',
              'Connected. Confirm on the sending device.',
            );
            area.dataset.connected = 'yes';
          } else {
            delete area.dataset.connected;
            clear();
            status.textContent =
              state === 'closed'
                ? t('Frånkopplad', 'Disconnected')
                : t('Anslutningen bröts.', 'Connection failed.');
            menu();
          }
        },
        (file) => {
          if (!here()) return false;
          try {
            const next = history.compare(file);
            incoming.replaceChildren(next);
            status.textContent = t(
              'Mottagen. Jämför och välj Spara båda.',
              'Received. Compare, then choose Keep both.',
            );
            return true;
          } catch {
            status.textContent = t('Sparningen kunde inte läsas.', 'Unable to read the save.');
            return false;
          }
        },
        (out, done, total) => {
          if (!here()) return;
          const part = t(out ? 'Skickar ' : 'Tar emot ', out ? 'Sending ' : 'Receiving ');
          status.textContent = part + Math.floor((done / total) * 100) + ' %';
        },
        (ok) => {
          if (here())
            sent.replaceChildren(
              tag(
                ok
                  ? t('Mottagen på den andra enheten', 'Received on other device')
                  : t('Överföringen misslyckades', 'Transfer failed'),
              ),
            );
        },
      );
    } catch {
      problem();
      return;
    }
    const link = active;
    function show(text: string, first: boolean) {
      const value = h('textarea', {
        class: 'text-input',
        attrs: { readonly: '', rows: '2', spellcheck: 'false' },
      });
      value.dataset.code = first ? '1' : '2';
      value.value = text;
      const copy = action('copy', t('Kopiera kod', 'Copy code'), async () => {
        try {
          await navigator.clipboard.writeText(text);
          copy.textContent = t('Kopierad', 'Copied');
        } catch {
          value.focus();
          value.select();
        }
      });
      code.replaceChildren();
      const title = first
        ? t('1 · Visa för enhet 2', '1 · Show to device 2')
        : t('2 · Visa för enhet 1', '2 · Show to device 1');
      try {
        code.append(qr(text));
      } catch {}
      code.append(field(title, value), copy);
      status.textContent = first
        ? t(
            'Anslut på den andra enheten. Läs sedan svarskoden här.',
            'Join on the second device. Then read its reply here.',
          )
        : t('Använd svarskoden på den första enheten.', 'Use the reply code on the first device.');
    }
    const input = h('textarea', {
      class: 'text-input',
      attrs: { rows: '2', maxlength: '25000', autocomplete: 'off', spellcheck: 'false' },
    });
    input.dataset.reply = host ? '2' : '1';
    const submit = async () => {
      if (!input.value.trim() || !here()) return;
      stopCamera?.();
      apply.disabled = true;
      try {
        if (host) {
          await link.accept(input.value);
          if (here() && !area.dataset.connected) status.textContent = t('Ansluter…', 'Connecting…');
        } else {
          const response = await link.answer(input.value);
          if (!here()) return;
          fields.replaceChildren();
          if (!area.dataset.connected) show(response, false);
        }
      } catch {
        if (here()) problem();
      }
    };
    const apply = action(
      'apply',
      host ? t('Koppla ihop', 'Pair devices') : t('Skapa svar', 'Create reply'),
      () => void submit(),
      true,
    );
    function prompt() {
      const tools = row(apply),
        scanAt = box();
      if (navigator.mediaDevices && window.isSecureContext) {
        const scan = action('scan', t('Skanna QR-kod', 'Scan QR code'), () => {
          stopCamera?.();
          const live = camera(
            (text) => {
              if (!text.startsWith('HL1')) return false;
              if (here()) {
                input.value = text;
                void submit();
              }
              return true;
            },
            () => {
              if (here()) status.textContent = t('Klistra in koden i stället.', 'Paste the code instead.');
            },
          );
          stopCamera = () => {
            live.finish();
            scanAt.replaceChildren();
          };
          scanAt.replaceChildren(
            live.video,
            action('endScan', t('Stäng kameran', 'Stop camera'), () => stopCamera?.()),
          );
        });
        tools.prepend(scan);
      }
      fields.append(
        field(host ? t('2 · Svarskod', '2 · Reply') : t('1 · Första koden', '1 · First code'), input),
        tools,
        scanAt,
      );
    }
    if (host)
      void link
        .start()
        .then((text) => {
          if (here()) {
            show(text, true);
            prompt();
          }
        })
        .catch(() => {
          if (here()) problem();
        });
    else prompt();
  }
  menu();
  return area;
}

export function offlineLink(b: Book, history: Points) {
  const panelBody = box(),
    preview = box();
  const message = h('p', { class: 'hb-muted', attrs: { role: 'status' } });
  const action = (id: string, title: string, fn: () => void, icon?: string) => {
    const a = btn(title, fn, icon);
    a.dataset.film = id;
    return a;
  };
  const send = action('start', t('Visa QR-serie', 'Show QR sequence'), () => void display(), 'export');
  const receive = action('scan', t('Läs QR-serie', 'Scan QR sequence'), () => listen(), 'camera');
  const menu = row(send, receive);
  const area = panel(
    heading(t('Utan nätverk', 'Offline transfer'), 'camera'),
    muted(
      t(
        'Visa hela sparningen som en serie QR-koder. Håll den andra kameran stilla. Bilder som saknas visas igen på nästa varv.',
        'Display the entire save as a series of QR codes. Hold the other camera steady. Missed frames will loop again.',
      ),
    ),
    menu,
    message,
    panelBody,
    preview,
  );
  area.classList.add('local-peer');
  if (typeof DecompressionStream === 'undefined' || typeof CompressionStream === 'undefined') {
    menu.replaceChildren();
    message.textContent = t('Välj en fil nedan på den här enheten.', 'Use a file below on this device.');
    return area;
  }
  if (!navigator.mediaDevices || !window.isSecureContext) receive.disabled = true;
  let timer: ReturnType<typeof setTimeout> | undefined, guard: MutationObserver | undefined;
  let stopCamera: (() => void) | undefined;
  let id = 0;
  function stop() {
    id++;
    window.removeEventListener('pagehide', stop);
    document.removeEventListener('visibilitychange', hide);
    clearTimeout(timer);
    guard?.disconnect();
    stopCamera?.();
    menu.style.display = '';
    panelBody.replaceChildren();
    message.textContent = '';
  }
  function hide() {
    if (document.hidden) stop();
  }
  function start() {
    stop();
    menu.style.display = 'none';
    preview.replaceChildren();
    guard = new MutationObserver(() => {
      if (!area.isConnected || b.s !== b.api.state()) stop();
    });
    guard.observe(document.body, { subtree: true, childList: true });
    window.addEventListener('pagehide', stop, { once: true });
    document.addEventListener('visibilitychange', hide);
    return id;
  }
  const leave = action('stop', t('Stäng', 'Stop'), stop, 'close');
  function failed() {
    stop();
    message.textContent = t(
      'Det gick inte att överföra. Kontrollera kameran eller använd en fil för stora världar.',
      'Transfer unavailable. Check your camera or use a file for larger worlds.',
    );
  }
  async function display() {
    if (
      !window.confirm(
        t(
          'Alla som kan skanna skärmen kan läsa din sparfil, även bilder i albumet. Visa QR-serien?',
          'Anyone scanning your screen can read your entire save, including photos. Display codes?',
        ),
      )
    )
      return;
    const n = start();
    panelBody.append(leave);
    try {
      const data = history.local();
      message.textContent = t('Packar världen…', 'Packing the world…');
      const frames = await film(data);
      if (n !== id) return;
      if (!(await history.remember(data))) {
        stop();
        return;
      }
      if (n !== id) return;
      const frame = box();
      const seek = numberInput(1, 1, frames.length);
      seek.dataset.film = 'index';
      const delay = select(
        [
          ['500', t('Långsam', 'Slow')],
          ['310', t('Normal', 'Normal')],
          ['180', t('Snabb', 'Fast')],
        ],
        '310',
      );
      let pos = 0,
        playing = true;
      const pause = action('pause', '', () => {
        playing = !playing;
        show(pos);
      });
      function show(at: number) {
        if (!area.isConnected || id !== n) return;
        clearTimeout(timer);
        pos = (at + frames.length) % frames.length;
        seek.value = String(pos + 1);
        message.textContent = t('Bild ', 'Image ') + (pos + 1) + ' / ' + frames.length;
        pause.textContent = playing ? t('Pausa', 'Pause') : t('Spela', 'Play');
        frame.replaceChildren(qr(frames[pos]));
        if (playing) timer = setTimeout(() => show(pos + 1), +delay.value);
      }
      function manual(at: number) {
        playing = false;
        show(at);
      }
      seek.onfocus = () => {
        playing = false;
        clearTimeout(timer);
        pause.textContent = t('Spela', 'Play');
      };
      seek.onchange = () => manual(Math.max(0, Math.min(frames.length - 1, Math.floor(+seek.value) - 1)));
      panelBody.replaceChildren(
        frame,
        row(
          action('previous', '‹', () => manual(pos - 1)),
          pause,
          action('next', '›', () => manual(pos + 1)),
          leave,
        ),
        row(field(t('Bildnummer', 'Frame number'), seek), field(t('Hastighet', 'Speed'), delay)),
      );
      show(pos);
      frame.scrollIntoView({ block: 'center' });
    } catch {
      if (n === id) failed();
    }
  }
  function listen() {
    const n = start();
    const reader = scanner();
    message.textContent = t('Rikta kameran mot den andra skärmen.', 'Aim the camera at the other screen.');
    const live = camera(
      (text) => {
        if (n !== id) return true;
        const result = reader.read(text);
        if (!result) return false;
        message.dataset.count = String(result.count);
        message.textContent =
          result.count +
          ' / ' +
          result.total +
          ' · ' +
          t('Nästa saknade bild ', 'Next missing frame ') +
          result.first;
        if (result.done) {
          message.textContent = t('Öppnar…', 'Opening…');
          void reader
            .finish()
            .then((data) => {
              if (n === id) {
                const compare = history.compare(data);
                stop();
                preview.replaceChildren(compare);
                compare.scrollIntoView({ block: 'center' });
              }
            })
            .catch(() => {
              if (n === id) failed();
            });
          return true;
        }
        return false;
      },
      () => {
        if (n === id) failed();
      },
      80,
    );
    stopCamera = live.finish;
    panelBody.append(live.video, leave);
    live.video.scrollIntoView({ block: 'center' });
  }
  return area;
}
