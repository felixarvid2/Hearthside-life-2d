// Native pixel geometry for split-level rooms, stairs and accessibility ramps.
import { edgesOfTier, staircase, stepCount, splitHeight, wellShapes } from '../src/world/free/steps';
import { stairHoles } from '../src/world/levels';
import { holeShapes } from '../src/world/free/surfaces';
import { trace } from './contours';
import { bounds, mix, contains, point } from '../src/world/free/math';
import { tone } from './figures';

const shade = (c, k) => 'rgb(' + tone(c, k).join(',') + ')';
const at = (v, p, h = 0) => v.project(p.x, p.z, h);
export function footHeight(v, x, z) {
  if (typeof v.deckLevel === 'number') return v.deckLevel;
  return splitHeight(v.lot, v.level, point(x, z));
}
export function holesOnFloor(v) {
  if (!v.level) return false;
  const cuts = [...wellShapes(v.lot, v.level)];
  if (v.lot.patches?.length) cuts.push(...holeShapes(stairHoles(v.lot, v.content, v.level)));
  if (!cuts.length) return false;
  const g = v.ctx;
  g.save();
  g.beginPath();
  g.rect(-8192, -8192, 16384, 16384);
  for (const shape of cuts)
    for (const r of shape) {
      r.forEach((p, i) => (i ? g.lineTo(...at(v, p)) : g.moveTo(...at(v, p))));
      g.closePath();
    }
  g.clip('evenodd');
  return true;
}
function panel(v, rings, height, finish) {
  const g = v.ctx;
  g.save();
  trace(v, rings, height);
  g.fillStyle = finish.tint || '#eeb779';
  g.fill('evenodd');
  g.clip('evenodd');
  v.deckLevel = height;
  const b = bounds(rings[0]);
  for (let z = Math.floor(b.z0); z < b.z1; z++)
    for (let x = Math.floor(b.x0); x < b.x1; x++) v.floorTile(x, z, finish);
  v.deckLevel = 0;
  g.restore();
  trace(v, rings, height);
  g.strokeStyle = '#6b362e';
  g.lineWidth = 1;
  g.stroke();
}
function boards(v, p) {
  const { height, rings, finish } = p;
  const g = v.ctx;
  const edges = edgesOfTier(p)
    .filter((e) => !e.side)
    .map((e) => ({ ...e, x: at(v, e.a), y: at(v, e.b) }))
    .sort((a, b) => a.x[1] + a.y[1] - b.x[1] - b.y[1]);
  if (height < 0) {
    g.save();
    trace(v, rings, 0);
    g.fillStyle = '#653943';
    g.fill('evenodd');
    g.clip('evenodd');
  }
  for (const { a, b, x, y } of edges) {
    const high = at(v, a, height),
      next = at(v, b, height);
    const ink = x[1] < y[1] ? '#985538' : '#bd7046';
    v.poly([x, y, next, high], ink, '#683b36');
    const n = Math.max(2, Math.round(Math.abs(height) * 6));
    for (let k = 1; k < n; k++) {
      const h = (k / n) * height;
      v.line(...at(v, a, h), ...at(v, b, h), '#4a1b234c');
    }
  }
  panel(v, rings, height, finish);
  if (height < 0) {
    v.ctx.restore();
    trace(v, rings);
    g.strokeStyle = '#653337';
    g.stroke();
  }
  for (const { x, y } of edges) {
    if (height < 0) v.line(...x, ...y, '#925033');
  }
}
export function drawRun(v, s, min, max, highlight = false, rail = true) {
  const { vertex: q } = staircase(s),
    n = stepCount(max - min),
    ramp = s.style === 'ramp',
    stone = s.style === 'stone';
  const side = stone ? '#848294' : '#9e5634',
    edge = stone ? '#554957' : '#613535',
    light = stone ? '#ebe4d9' : '#ffe1a0';
  const step = stone ? '#bab5b4' : '#e69a5e';
  const h = (t) => min + (max - min) * t;
  const flat = (t, j = 0, u = t) => at(v, q(t, j), h(u));
  const g = v.ctx;
  const near = at(v, q(0.5, 1))[1] > at(v, q(0.5, -1))[1] ? 1 : -1;
  const order = at(v, s.from)[1] < at(v, s.to)[1] ? 1 : -1;
  const railing = (j) => {
    if (!s.rail || !rail) return;
    const count = Math.max(2, Math.ceil(n / 3));
    for (let i = 0; i <= count; i++) {
      const a = flat(i / count, j);
      v.box(a[0] - 1, a[1] - 20, 3, 21, edge);
      v.box(a[0], a[1] - 20, 1, 19, light);
    }
    const [x, y] = flat(0, j),
      [u, w] = flat(1, j);
    for (let i = 0; i < 4; i++) v.line(x, y - 21 + i, u, w - 21 + i, [edge, light, side, edge][i]);
  };
  if (!highlight)
    v.poly(
      [at(v, q(0, -1), min), at(v, q(1, -1), min), at(v, q(1, 1), min), at(v, q(0, 1), min)],
      '#33191940',
    );
  railing(-near);
  for (let k = 0; k < n; k++) {
    const i = order === 1 ? k : n - k - 1;
    const a = i / n,
      b = (i + 1) / n;
    const u = ramp ? a : b;
    const l = flat(a, -1, u),
      r = flat(a, 1, u),
      top = flat(b, 1),
      far = flat(b, -1);
    const riser = () => {
      if (!ramp) v.poly([flat(a, -1), l, r, flat(a, 1)], side, edge);
    };
    v.poly([flat(a, near, 0), flat(a, near, u), flat(b, near), flat(b, near, 0)], side, edge);
    if (order === 1) riser();
    v.poly(
      [l, r, top, far],
      highlight ? highlight : shade(step, i % 2 ? 0.96 : 1.04),
      ramp ? '#5c32293b' : edge,
    );
    if (order !== 1) riser();
    v.line(l[0], l[1], r[0], r[1], ramp ? '#ead9b267' : light);
  }
  railing(near);
}
export function terrace(v) {
  for (const p of v.lot.platforms ?? [])
    if (p.level === v.level) {
      boards(v, p);
      for (const run of p.stairs) drawRun(v, run, Math.min(p.height, 0), Math.max(p.height, 0));
    }
  for (const f of v.lot.flights ?? []) if (f.level === v.level) drawRun(v, f, 0, 3);
}
// Plan ghosts are never added to the backing canvas.
export function stepDraft(v, pen) {
  if (!pen?.preview) return;
  const data = pen.preview,
    g = v.ctx,
    ink = pen.ok ? '#68d19e88' : '#fb6553b2';
  const old = v.deckLevel;
  v.deckLevel = 0;
  g.save();
  g.globalAlpha = 0.76;
  if (data.rings) {
    trace(v, data.rings, data.height);
    g.fillStyle = ink;
    g.fill('evenodd');
    g.strokeStyle = '#fff6d8';
    g.stroke();
    for (const r of data.rings) for (const p of r) v.line(...at(v, p), ...at(v, p, data.height), '#71413a9e');
    for (const s of data.stairs) drawRun(v, s, Math.min(data.height, 0), Math.max(data.height, 0), ink);
  } else drawRun(v, data, 0, 3, ink);
  g.restore();
  v.deckLevel = old;
}
