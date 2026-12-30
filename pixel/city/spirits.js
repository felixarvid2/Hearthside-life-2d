import { importAppearance } from '../../src/characters/creator';
import { currentOutfit } from '../../src/characters/outfits';
import { echoOf, positionOfEcho } from '../../src/world/city/spirits';
import { canvas, avatar } from '../figures';
const looks = new WeakMap();
const colors = {
  '⚡': ['#ecd5ff', '#b4a1ed'],
  '🌊': ['#bbfaff', '#53a0cc'],
  '🔥': ['#ffd597', '#f58566'],
  '☾': ['#acffde', '#649ea6'],
};
function portrait(v, e, back) {
  if (!e?.t.echoLook) return;
  let frames = looks.get(e);
  if (!frames) {
    const imported = importAppearance(e.t.echoLook, v.content);
    if (!imported.ok || !imported.outfits) return;
    frames = { imported };
    looks.set(e, frames);
  }
  const key = back ? 'back' : 'front';
  if (frames[key]) return frames[key];
  const stage = ['youngAdult', 'adult', 'elder', 'teen', 'child'].includes(e.t.echoStage)
    ? e.t.echoStage
    : 'adult';
  const a = frames.imported;
  const fig = avatar(a.appearance, currentOutfit(a), 0, back, false, false, '', stage);
  const c = canvas(40, 56),
    g = c.getContext('2d');
  g.drawImage(fig, 0, 0);
  const image = g.getImageData(0, 0, 40, 56),
    px = image.data;
  for (let k = 0; k < px.length; k += 4) {
    const row = Math.floor(k / 160);
    if (!px[k + 3]) continue;
    const l = px[k] * 0.3 + px[k + 1] * 0.5 + px[k + 2] * 0.2;
    px[k] = Math.round(42 + px[k] * 0.36 + l * 0.32);
    px[k + 1] = Math.round(120 + px[k + 1] * 0.22 + l * 0.41);
    px[k + 2] = Math.round(132 + px[k + 2] * 0.29 + l * 0.31);
    px[k + 3] = Math.min(230, Math.max(0, 230 - 15 * Math.max(0, row - 35)));
  }
  g.putImageData(image, 0, 0);
  frames[key] = c;
  return c;
}
function draw(f, a, q, x, y, e) {
  const v = f.v,
    g = v.ctx,
    now = v.opts.reducedMotion ? 0 : v.clock;
  const [lit, base] = colors[e?.t.echoCause] || colors['☾'];
  const pilot = a.pilot === v.selected && a.owner === f.s.activeHouseholdId;
  const dir = Math.atan2(q.direction.x, q.direction.z) + (Math.PI / 2) * v.r;
  const face = portrait(v, e, q.moving && Math.sin(dir) + Math.cos(dir) < -0.1);
  const bob = Math.round(Math.sin(now * 3.1) * 2);
  const box = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  g.save();
  g.translate(x, y);
  v.oval(0, 1, 11, 3, base + '60');
  g.translate(0, bob - 5);
  for (let i = 0; i < 5; i++) {
    const k = i * 1.25 + now * 2;
    box(Math.sin(k) * 9, -i * 2 + Math.cos(k) * 2, 4, 3, i % 2 ? base : lit);
  }
  if (face) {
    g.save();
    if (q.moving && Math.sin(dir) < Math.cos(dir)) g.scale(-1, 1);
    g.drawImage(face, -20, -50);
    g.restore();
  } else {
    v.oval(0, -21, 10, 14, base + 'bd');
    v.oval(0, -28, 11, 11, lit + 'db');
    for (const k of [-5, 3]) box(k, -29, 3, 5, '#48566a');
    box(-2, -22, 4, 1, base);
  }
  const active = a.spell > 0;
  for (let i = 0; i < (active ? 14 : 4); i++) {
    const t = i * 1.77 + now * 2,
      d = (active ? 19 : 12) + 3 * Math.sin(t);
    const px = Math.cos(t) * d,
      py = -22 + Math.sin(t * 1.2) * d * 1.25;
    const c = a.kind === 'garden' ? '#8fdf86' : a.kind === 'spark' ? '#ffee96' : lit;
    box(px, py, 2, 2, c);
    if (active && i % 3 === 0) {
      box(px - 1, py, 5, 1, c);
      box(px + 1, py - 2, 1, 5, c);
    }
  }
  if (pilot) {
    box(-6, -56, 12, 2, base);
    box(-5, -56, 10, 1, lit);
    box(-1, -60, 2, 8, lit);
    box(-3, -58, 6, 5, lit);
    box(-1, -57, 2, 3, base);
  }
  g.restore();
  v.hits.push({
    p: { kind: 'spirit', owner: a.owner },
    test: (u, w) => Math.abs(u - x) <= 13 && w >= y - 54 && w <= y + 2,
  });
}
function framePoint(f, a) {
  const q = positionOfEcho(a, f.v.betweenTicks || 0);
  const [x, y] = f.project(q.x, q.z, q.height);
  return { x, y, q };
}
export function spirits(f) {
  for (const a of Object.values(f.s.journal?.square?.echoes || {})) {
    if (!echoOf(f.s, a.owner)) continue;
    const { x, y, q } = framePoint(f, a);
    if (!f.visible(x, y, 36, 72)) continue;
    const e = f.s.journal.square.books['late.' + a.id];
    const paint = () => draw(f, a, q, x, y, e);
    if (!q.lotId || !q.level) f.queue.push([y + 9, paint, x]);
    else (f.shades ??= []).push({ lot: q.lotId, level: q.level, paint, x, y });
  }
}
