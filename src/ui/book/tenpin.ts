import { type Book, h, row, box, btn, strong, muted, t, tag } from './kit';
import type { View, Action } from '../../life/square/model';
import { beforeThrow } from '../../life/square/tenpin';
import { encode, decode, pins, pointOnLine, type Throw } from '../../world/tenpin';
import './tenpin.css';

function draw(g: CanvasRenderingContext2D, rack: number, q: Throw) {
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const circle = (x: number, y: number, r: number, c: string) => {
    for (let j = -r; j <= r; j++) {
      const n = Math.floor(Math.sqrt(r * r - j * j));
      px(x - n, y + j, 2 * n + 1, 1, c);
    }
  };
  const edge = '#57343a',
    white = '#fff9db';
  const x = (a: number) => 60 + a * 60,
    y = (z: number) => 120 + z * 60;
  px(0, 0, 120, 240, '#653d3a');
  px(8, 0, 104, 240, '#462c39');
  for (let i = 0; i < 11; i++) px(16 + 8 * i, 0, 8, 240, i % 2 ? '#e1a162' : '#efb673');
  for (const n of [10, 72, 211]) px(16, n, 88, 2, '#ac6446');
  for (let j = -2; j < 3; j++) px(58 + 13 * j, 125 + Math.abs(j) * 8, 4, 4, '#af5a39');
  for (const k of [-1, 1]) px(x(k * 0.89), 0, 3, 240, '#c2864e');
  for (let i = 0; i < 25; i++) {
    const point = pointOnLine(q, i / 23);
    px(x(point.x) - 1, y(point.z) - 1, 3, 3, Math.abs(point.x) > 0.7 ? '#d63039' : '#476367');
  }
  pins.forEach((p, i) => {
    const a = x(p.x),
      b = y(p.z);
    if (!(rack & (1 << i))) {
      circle(a, b, 3, '#b97845');
      return;
    }
    circle(a, b, 7, edge);
    circle(a, b, 6, white);
    circle(a, b - 0.5, 4, '#cc3c35');
    circle(a, b - 2, 3, white);
  });
  const bx = x(q.aim / 100),
    by = y(-0.97);
  for (let i = -1; i <= 1; i += 2) {
    px(bx + i * 9, by - 5, 2, 11, '#1a686e');
    px(bx - 5, by + i * 9, 11, 2, '#1a686e');
  }
  circle(x(q.release / 100), 214, 10, edge);
  circle(x(q.release / 100), 214, 9, '#4966b2');
  circle(x(q.release / 100) - 3, 211, 3, '#b5daf5');
}
export function shotControl(b: Book, v: View, a: Action) {
  const { p, u } = v;
  const rack = beforeThrow(u);
  let aim = { ...decode('1')! };
  const surface = h('canvas', {
    class: 'lane-canvas',
    ariaLabel: t('Sikta upptill eller flytta klotet nedtill', 'Aim at the top or move the ball below'),
  });
  surface.width = 120;
  surface.height = 240;
  const ctx = surface.getContext('2d')!;
  const settings = box(),
    inputs: Array<() => void> = [];
  function change() {
    draw(ctx, rack, aim);
    inputs.forEach((f) => f());
  }
  for (const [key, name, range] of [
    ['aim', t('Sikte', 'Aim'), 90],
    ['release', t('Start', 'Release'), 57],
    ['hook', t('Skruv', 'Hook'), 64],
    ['power', t('Kraft', 'Power'), 100],
  ] as const) {
    const value = h('span', {});
    const control = h('input', {
      type: 'range',
      ariaLabel: name,
      attrs: { min: String(key === 'power' ? 18 : -range), max: String(range), step: '1' },
    });
    control.oninput = () => {
      aim[key] = Number(control.value);
      change();
    };
    inputs.push(() => {
      control.value = String(aim[key]);
      value.textContent = control.value;
    });
    settings.append(h('label', {}, row(strong(name), value), control));
  }
  let key: 'aim' | 'release' = 'aim';
  const touch = (ev: PointerEvent) => {
    const at = surface.getBoundingClientRect();
    const limit = key === 'aim' ? 90 : 57;
    aim[key] = Math.max(-limit, Math.min(limit, Math.round(((ev.clientX - at.left) / at.width - 0.5) * 200)));
    change();
  };
  surface.onpointerdown = (e) => {
    const rect = surface.getBoundingClientRect();
    key = e.clientY - rect.top > rect.height * 0.62 ? 'release' : 'aim';
    surface.setPointerCapture(e.pointerId);
    touch(e);
  };
  surface.onpointermove = (e) => {
    if (surface.hasPointerCapture(e.pointerId)) touch(e);
  };
  const quick = row(
    ...['↖', '↑', '↗'].map((sym, i) =>
      btn(sym, () => {
        aim = { ...decode(String(i))! };
        change();
      }),
    ),
  );
  const fire = btn(
    t('Kasta', 'Roll') + ' · ' + a.minutes + ' min',
    () => {
      const r = b.run(
        { kind: 'square', step: 31, key: 'bowl', station: a.station, personId: p.id, value: encode(aim) },
        t('Tillagd i kön', 'Queued'),
      );
      if (r) {
        b.close();
        b.api.view.focusPerson(p.id);
      }
    },
    'play',
    true,
  );
  fire.disabled = !!a.why;
  fire.dataset.key = 'bowl';
  const main = box(h('div', { class: 'lane-play' }, surface, settings), quick, fire);
  main.classList.add('tenpin');
  if (a.why)
    main.append(muted(a.why.includes('|') ? a.why.split('|')[t('sv', 'en') === 'en' ? 1 : 0] : a.why));
  if (a.station) {
    const order = v.h.t.lane?.split(',') || [];
    if (order.length > 1)
      main.append(
        row(
          ...order
            .filter((id) => b.s.people[id])
            .map((id) => tag(b.s.people[id].firstName + ' · ' + (v.x.books[id]?.n.points || 0))),
        ),
      );
  }
  const marks = (u.t.rolls || u.t.lastGame || '').split(',').filter(Boolean);
  if (marks.length) main.append(muted(marks.map((s) => (s === '10' ? 'X' : s)).join(' · ')));
  change();
  return main;
}
