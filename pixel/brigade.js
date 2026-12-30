import { centre } from '../src/sim/emergency/heat';
import { bodyOf } from '../src/world/city/body';
const ink = '#4c303a',
  gold = '#ffd464',
  light = '#fff9c7';
function paint(g) {
  return (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
}
export function equipment(g, responder, ev, back) {
  if (!ev && !responder) return;
  const r = paint(g);
  if (responder) {
    r(-9, -16, 19, 10, ink);
    r(-8, -15, 17, 8, '#285062');
    r(-7, -14, 14, 2, gold);
    r(-8, -9, 16, 2, gold);
    r(-13, -34, 27, 9, ink);
    r(-10, -38, 21, 6, ink);
    r(-8, -40, 17, 5, ink);
    r(-7, -39, 15, 7, '#c43b2c');
    r(-9, -37, 19, 7, '#c43b2c');
    r(-12, -34, 25, 6, '#ac312d');
    r(-10, -33, 21, 2, '#de5031');
    r(-5, -38, 4, 2, '#f57e37');
    r(-2, -39, 3, 11, gold);
    r(-15, -29, 31, 3, ink);
    r(-14, -29, 29, 1, '#ffb445');
    if (!back) {
      r(0, -35, 7, 7, ink);
      r(1, -34, 5, 5, gold);
      r(3, -34, 1, 3, light);
    } else {
      r(-5, -19, 11, 14, ink);
      r(-4, -18, 9, 11, '#899e9a');
      r(-4, -15, 9, 3, '#374652');
    }
  }
  if (ev?.mode === 'fight') {
    r(-10, -13, 7, 12, ink);
    r(-9, -12, 5, 10, '#c6373d');
    r(-8, -11, 2, 7, '#fd7646');
    r(-10, -9, 6, 2, light);
    r(6, -14, 8, 4, ink);
    r(7, -13, 8, 2, '#8aaba4');
  }
  if (ev?.mode === 'shelter' && !ev.guard) {
    r(-3, -48, 7, 12, ink);
    r(-2, -47, 5, 10, '#fcaf41');
    r(0, -46, 1, 5, ink);
    r(0, -40, 1, 2, ink);
  }
}
export function hazard(v, s, lot, add) {
  const a = s.journal?.square?.alarms?.[lot.id];
  if (!a) return;
  const t = v.opts.reducedMotion ? 0 : v.clock,
    g = v.ctx,
    r = paint(g),
    now = s.clock.minutes;
  for (const [id, b] of Object.entries(a.fires)) {
    const o = lot.objects[id];
    if (!o || o.level !== v.level || !b.lit) continue;
    const c = centre(v.content, o);
    const [x, y] = v.project(c.x, c.z, c.lift);
    add(y + 13, () => {
      const size = b.heat / 100;
      v.oval(x, y - 11, 13 + size * 5, 6, '#f0923766');
      for (let i = 0; i < 5; i++) {
        const h = Math.round(
          (7 + 17 * size) * (1 + 0.37 * Math.sin(t * 7 + i * 2)) * (1 - 0.12 * Math.abs(i - 2)),
        );
        const sx = x - 10 + i * 4;
        const sy = y - 10 + Math.abs(i - 2) * 2;
        const phase = (t * 12 + 7 * i) % 38;
        if (size > 0.38) r(sx + 5 * Math.sin(phase / 11), sy - h - 6 - phase, 6, 5, '#4a3e545d');
        r(sx, sy - h, 6, h, '#cc422a');
        r(sx + 1, sy - h - 3, 3, 8, '#e25329');
        r(sx + 1, sy - h * 0.75, 5, Math.ceil(h * 0.73), '#ff9627');
        r(sx + 1, sy - h * 0.45, 3, Math.max(3, Math.ceil(h * 0.48)), light);
        r(sx + 2, sy - h - 4 - phase * 0.6, 2, 1, gold);
      }
      if (a.dampened && now - a.dampened < 1.6) {
        for (let i = -5; i < 6; i++) r(x + i * 4, y - 42 + ((i * 72 + t * 38 + 370) % 31), 1, 4, '#a5eaff');
      }
    });
  }
  for (const [id, u] of Object.entries(a.people)) {
    const l = bodyOf(s.people[id]);
    if (!l || l.lotId !== lot.id) continue;
    const [x, y] = v.project(l.x, l.z, l.rise || 0);
    if (u.mode === 'wait' && v.level === l.level)
      add(y - 3, () => {
        v.oval(x, y, 9, 5, '#247362');
        v.oval(x, y, 7, 3, '#ffc752');
      });
    const d = u.ladder;
    if (d && u.since !== undefined && v.level >= d.to.level && v.level <= d.from.level) {
      const frac = d.began < 0 ? Math.min(1, (now - u.since) / -d.began) : 1;
      const [x0, y0] = v.project(d.to.x, d.to.z, 3 * (d.to.level - v.level));
      const [x1, y1] = v.project(d.from.x, d.from.z, 3 * (d.from.level - v.level) + 0.9);
      const n = Math.max(2, Math.ceil(Math.hypot(x0 - x1, y0 - y1) / 6));
      add(Math.max(y1, y0) - 2, () => {
        const line = (a, b, c, d, w, color) => {
          g.beginPath();
          g.strokeStyle = color;
          g.lineWidth = w;
          g.moveTo(Math.round(a), Math.round(b));
          g.lineTo(Math.round(c), Math.round(d));
          g.stroke();
        };
        g.save();
        for (let i = 0; i <= n * frac; i++) {
          const px = x0 + ((x1 - x0) * i) / n,
            py = y0 + ((y1 - y0) * i) / n;
          r(px - 5, py - 1, 12, 3, ink);
          r(px - 5, py, 12, 1, light);
        }
        for (const j of [-6, 6]) {
          const tx = x0 + (x1 - x0) * frac + j,
            ty = y0 + (y1 - y0) * frac;
          line(x0 + j, y0, tx, ty, 4, ink);
          line(x0 + j, y0, tx, ty, 2, '#f7b348');
        }
        g.restore();
      });
    }
    if (
      u.mode !== 'fight' ||
      u.since === undefined ||
      !u.source ||
      v.level !== l.level ||
      now - u.since < 0.75
    )
      continue;
    const o = lot.objects[u.source];
    if (!o || !a.fires[o.id]?.lit) continue;
    const spot = centre(v.content, o);
    const [sx, sy] = v.project(spot.x, spot.z, spot.lift);
    add(Math.max(y, sy) + 20, () => {
      for (let i = 0; i < 26; i++) {
        const f = (i + ((t * 11) % 1)) / 26;
        const px = x + (sx - x) * f;
        const py = y - 13 + (sy - y - 2) * f - 38 * f * (1 - f);
        r(px, py + 1, 4, 3, '#6ccaff');
        r(px, py, 3, 1, '#defafa');
      }
      for (let i = 0; i < 9; i++) {
        const a = t * 3 + i * 2.7;
        r(sx + Math.cos(a) * 10, sy - 13 + Math.sin(a) * 8, 2, 3, '#bcfaff');
      }
    });
  }
}
