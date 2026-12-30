import { type Book, btn, box, row, muted, field, select, t, h, tag, strong } from './kit';
import type { View } from '../../life/square/model';
import { layout, type Cell } from '../../world/air/layout';
import { bodyOf } from '../../world/city/body';
import { indoor, weatherNow } from '../../sim/air/records';
import { temperature, heatOwner } from '../../sim/air/exchange';
import { thermostatValues, panelPrice } from '../../sim/air/meters';
import { soundField } from '../../sim/air/acoustics';
import { shapes } from '../../world/free/pose';
import { roomOrigin, displayArea } from '../../world/rooms';
import { dist, type Point } from '../../world/free/math';
import './air.css';

type Selection = { floor: number; node: string; mode: 'air' | 'sound'; source?: string; window?: string };
const selected = new WeakMap<object, Selection>();
function ramp(v: number, mode: Selection['mode']) {
  const stops = mode === 'air' ? [5, 12, 16, 19, 21, 24, 28, 32] : [30, 35, 40, 45, 50, 55, 65, 75];
  const colors = [
    '#4473a3',
    '#498eaf',
    '#53adc0',
    '#67c2ad',
    '#9bcd82',
    '#e3d183',
    '#eeac65',
    '#de774f',
    '#c55345',
  ];
  const i = stops.findIndex((k) => v < k);
  return colors[i === -1 ? 8 : i];
}
export function thermalPanel(b: Book, v: View) {
  const { s, db, lot, p, home, h: record } = v;
  const plan = layout(s, db, lot),
    data = indoor(s, lot.id),
    here = bodyOf(p);
  const first = (here?.lotId === lot.id ? plan.at(here.level, here) : undefined) ?? plan.nodes[0];
  if (!first)
    return muted(t('Bygg ett slutet rum för att styra värmen.', 'Enclose a room to control its heating.'));
  const focus: Selection = selected.get(lot) ?? { floor: first.level, node: first.key, mode: 'air' };
  selected.set(lot, focus);
  const surface = h('canvas', { class: 'air-floor', tabIndex: 0 });
  surface.width = 696;
  surface.height = 434;
  const form = box();
  const root = h('div', { class: 'air-chart' }, form);
  const run = (key: string, value: string) => b.run({ kind: 'square', step: 23, key, value, personId: p.id });
  const nodes = plan.nodes;
  const pick = (one: Cell) => {
    focus.node = one.key;
    focus.floor = one.level;
    delete focus.window;
    paint();
  };
  function paint() {
    const one = nodes.find((a) => a.key === focus.node) ?? first;
    focus.floor = one.level;
    const level = one.level,
      local = nodes.filter((a) => a.level === level);
    const area = displayArea(one.room);
    const source = nodes.find((a) => a.key === focus.source) ?? first;
    const acoustic = focus.mode === 'sound';
    const dbAt = acoustic ? soundField(s, db, { ...source, lotId: lot.id, power: 82 }) : null;
    const measure = (a: Cell) => (dbAt ? dbAt({ ...a, lotId: lot.id }) : temperature(data, a));
    const windows = [...plan.portals]
      .filter(
        ([, links]) =>
          links[0].kind === 'window' &&
          links.some(
            (l) => plan.nodes[l.a].zone === one.zone || (l.b >= 0 && plan.nodes[l.b].zone === one.zone),
          ),
      )
      .map(([k, links]) => ({ k, q: links[Math.floor(links.length / 2)].point }))
      .sort((a, b) => dist(one, a.q) - dist(one, b.q));
    const windowHere = windows.find((w) => w.k === focus.window) ?? windows[0];
    const floorOptions = [...new Set(nodes.map((a) => a.level))].map(
      (l) => ['' + l, '↟ ' + (l + 1)] as const,
    );
    const floor = select(floorOptions, '' + level);
    floor.setAttribute('aria-label', t('Våning', 'Floor'));
    floor.onchange = () => pick(nodes.find((a) => a.level === +floor.value)!);
    const header = h(
      'div',
      { class: 'air-head' },
      btn(
        t('Värme', 'Heat'),
        () => {
          focus.mode = 'air';
          paint();
        },
        'sun',
        !acoustic,
      ),
      btn(
        t('Ljud', 'Sound'),
        () => {
          focus.mode = 'sound';
          paint();
        },
        'sound',
        acoustic,
      ),
      floor,
    );
    const c = surface.getContext('2d')!,
      w = surface.width,
      d = surface.height;
    const minX = Math.min(...local.map((a) => Math.floor(a.x))),
      maxX = 1 + Math.max(...local.map((a) => Math.floor(a.x)));
    const minZ = Math.min(...local.map((a) => Math.floor(a.z))),
      maxZ = 1 + Math.max(...local.map((a) => Math.floor(a.z)));
    const scale = Math.min((w - 60) / (maxX - minX), (d - 54) / (maxZ - minZ));
    const dx = (w - scale * (maxX + minX)) / 2,
      dz = (d - scale * (maxZ + minZ)) / 2;
    const X = (x: number) => dx + scale * x,
      Z = (z: number) => dz + scale * z;
    const stroke = (a: Point, z: Point, col: string, width: number) => {
      c.strokeStyle = col;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(X(a.x), Z(a.z));
      c.lineTo(X(z.x), Z(z.z));
      c.stroke();
    };
    const ring = (q: Point[]) => {
      for (const [i, p] of q.entries())
        if (i) c.lineTo(X(p.x), Z(p.z));
        else c.moveTo(X(p.x), Z(p.z));
      c.closePath();
    };
    c.fillStyle = '#253644';
    c.fillRect(0, 0, w, d);
    c.fillStyle = '#587172';
    for (let x = 14; x < w; x += 24) for (let y = 14; y < d; y += 24) c.fillRect(x, y, 2, 2);
    for (const cells of plan.rooms.values()) {
      if (!cells.length || cells[0].level !== level) continue;
      c.save();
      const r = cells[0].room;
      if (r.rings) {
        c.beginPath();
        for (const q of r.rings) ring(q);
        c.clip('evenodd');
      }
      for (const a of cells) {
        const x = X(Math.floor(a.x)),
          z = Z(Math.floor(a.z));
        c.fillStyle = ramp(measure(a), focus.mode);
        c.fillRect(x, z, scale + 0.6, scale + 0.6);
        c.strokeStyle = '#25191930';
        c.lineWidth = 1;
        c.strokeRect(x, z, scale, scale);
        if (data.lined[a.zone]) {
          c.fillStyle = '#563a263d';
          c.fillRect(x + 2, z + 2, 2, 2);
        }
      }
      c.restore();
    }
    for (const o of Object.values(lot.objects))
      if (o.level === level && db.objects[o.defId]?.blocksMovement) {
        c.beginPath();
        for (const q of shapes(o, db.objects[o.defId])) ring(q);
        c.fillStyle = '#512d2936';
        c.fill();
        c.lineWidth = 1.5;
        c.strokeStyle = '#4527217a';
        c.stroke();
      }
    for (const side of plan.walls.get(level) ?? []) {
      stroke(side.a, side.b, '#442e29', 6);
      if (side.opening) {
        const open = data.open[side.opening.id];
        stroke(side.a, side.b, side.door ? '#e7b577' : open ? '#57f1dc' : '#d7f3ff', 4);
      }
    }
    const stamp = (p: Point, symbol: string, bg: string, size: number) => {
      const x = Math.round(X(p.x)),
        y = Math.round(Z(p.z));
      c.fillStyle = '#321e27';
      c.fillRect(x - size - 3, y - size - 3, size * 2 + 6, size * 2 + 6);
      c.fillStyle = bg;
      c.fillRect(x - size, y - size, size * 2, size * 2);
      c.font = 'bold ' + (size + 8) + 'px monospace';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#3f2631';
      c.fillText(symbol, x, y);
    };
    for (const a of local) if (data.heaters[a.key]) stamp(a, 'H', '#f6a467', 11);
    if (windowHere) stamp(windowHere.q, data.open[windowHere.k] ? '○' : '▣', '#ade1ee', 12);
    if (acoustic && source.level === level) stamp(source, '♪', '#fea969', 13);
    const x = X(one.x),
      y = Z(one.z);
    c.beginPath();
    c.arc(x, y, Math.max(11, scale * 0.37), 0, Math.PI * 2);
    c.strokeStyle = '#4b2432';
    c.lineWidth = 8;
    c.stroke();
    c.strokeStyle = '#fff4c4';
    c.lineWidth = 4;
    c.stroke();
    surface.onclick = (e) => {
      const rect = surface.getBoundingClientRect();
      const q = {
        x: (((e.clientX - rect.left) * w) / rect.width - dx) / scale,
        z: (((e.clientY - rect.top) * d) / rect.height - dz) / scale,
      };
      const node = plan.at(level, q);
      if (node) pick(node);
    };
    surface.onkeydown = (e) => {
      const directions: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      const delta = directions[e.key];
      if (!delta) return;
      e.preventDefault();
      const node = plan.at(level, { x: one.x + delta[0], z: one.z + delta[1] });
      if (node) pick(node);
      surface.focus();
    };
    const text = acoustic ? measure(one) + ' dB' : measure(one).toFixed(1) + '°C',
      ruler = acoustic ? '30 · 45 · 60 · 75 dB' : '5 · 12 · 19 · 26 · 32°C';
    const legend = h(
      'div',
      { class: 'air-legend' },
      strong(text),
      h('span', { class: 'air-ramp', text: ruler }),
      tag(acoustic ? '♪ 82 dB' : weatherNow(s).outside + '°C'),
    );
    surface.setAttribute('aria-label', t('Planritning', 'Floor plan') + ' · ' + text + ' · ' + area + ' m²');
    const caption = muted(
      acoustic
        ? t('Tryck för att mäta ljudet från noten.', 'Tap to measure sound from the note.')
        : t('Tryck i ett rum för att välja plats.', 'Tap inside a room to select a spot.'),
    );
    const rooms = select(
      [...plan.rooms]
        .filter(([, list]) => list[0]?.level === level)
        .map(([z, list]) => {
          const r = list[0].room,
            q = roomOrigin(r);
          return [z, displayArea(r) + ' m²  ·  ' + Math.floor(q.x) + ', ' + Math.floor(q.z)] as const;
        }),
      one.zone,
    );
    rooms.onchange = () => pick(plan.rooms.get(rooms.value)![0]);
    const details = box();
    form.replaceChildren(header, surface, legend, caption, field(t('Rum', 'Room'), rooms), details);
    if (acoustic)
      details.append(
        btn(
          t('Flytta ljudkällan hit', 'Move the sound source here'),
          () => {
            focus.source = one.key;
            paint();
          },
          'sound',
        ),
      );
    if (home.homeLotId !== lot.id || heatOwner(s, plan, one.zone) !== home.id) {
      details.append(muted(t('En annan bostad styr värmen här.', 'Another household controls this room.')));
      return;
    }
    const k = 'zone.' + one.zone,
      heater = data.heaters[one.key];
    if (!acoustic) {
      const choice = select(
        thermostatValues(true).map((n) => [
          '' + n,
          n < 0 ? t('Av', 'Off') : n ? n + '°C' : t('Hela huset', 'Whole house'),
        ]),
        '' + (record.n[k] || 0),
      );
      choice.onchange = () => run(k, choice.value);
      const set = select(
        thermostatValues(false)
          .filter((n) => n > 0)
          .map((n) => ['' + n, n + '°C']),
        '' + (heater?.set || 23),
      );
      const radiator = btn(
        heater ? t('Justera', 'Adjust') : t('Placera · $32', 'Place · $32'),
        () => run('thermPlace', one.key + ',' + set.value),
        'plus',
      );
      const group = row(
        field(t('Element', 'Heater') + ' · ' + Math.floor(one.x) + ', ' + Math.floor(one.z), set),
        radiator,
      );
      group.classList.add('air-radiator');
      if (heater) group.append(btn(t('Ta bort', 'Remove'), () => run('thermPlace', one.key + ',0')));
      details.append(field(t('Rumstemperatur', 'Room temperature'), choice), group);
    }
    if (windowHere) {
      const win = select(
        windows.map(({ k, q }) => [k, (data.open[k] ? '○ ' : '▣ ') + q.x.toFixed(1) + ', ' + q.z.toFixed(1)]),
        windowHere.k,
      );
      win.onchange = () => {
        focus.window = win.value;
        paint();
      };
      const toggle = btn(
        data.open[win.value] ? t('Stäng fönstret', 'Close window') : t('Vädra', 'Air room'),
        () => run('thermWindow', win.value),
      );
      details.append(row(field(t('Fönster', 'Window'), win), toggle));
    }
    details.append(
      btn(
        data.lined[one.zone]
          ? t('Ta bort isolering', 'Remove insulation')
          : t('Isolera rummet', 'Insulate room') +
              ' · $' +
              panelPrice(plan.rooms.get(one.zone)!.reduce((sum, t) => sum + t.area, 0)),
        () => run('thermPanel', one.zone),
        'build',
      ),
    );
  }
  paint();
  return root;
}
