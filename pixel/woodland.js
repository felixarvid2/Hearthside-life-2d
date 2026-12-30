import { blooms } from '../src/world/woodland';
const ink = '#4c3034',
  paper = '#fff1cc';
const square = (g, x, y, w, h, c) => {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), w, h);
};
function dot(g, x, y, w, c) {
  for (let dy = -w; dy <= w; dy++) {
    const dx = Math.round(Math.sqrt(w * w - dy * dy));
    square(g, x - dx, y + dy, dx * 2 + 1, 1, c);
  }
}
export function botanical(g, index, x = 12, y = 8, clock = 0) {
  const data = blooms[index];
  if (!data) return;
  const [, , petals, kind, petal, heart, leaf] = data;
  const swaying = Math.sin(clock * 1.7);
  for (let row = 0; row < 14; row++) {
    const stem = x + Math.sin(row * 0.4 + kind) + swaying * (1 - row / 14);
    square(g, stem - 1, y + row, 3, 1, '#365849');
    square(g, stem, y + row, 1, 1, '#9cc475');
  }
  for (const d of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const w = [2, 1, 3, 2][kind] - (i > 4 ? 1 : 0);
      const h = Math.max(0, Math.round(w * Math.sin(i * 0.48)));
      const b = y + 11 - i * 0.46 + (d === -1 ? -1 : 2);
      const a = x + d * (2 + i);
      square(g, a, b - h - 1, 1, 2 * h + 3, '#334c42');
      square(g, a, b - h, 1, 2 * h + 1, leaf);
      if (i % 2 !== 0) square(g, a, b, 1, 1, '#afcc76');
    }
  }
  for (const c of [0, 1])
    for (let i = 0; i < petals; i++) {
      const k = (i * Math.PI * 2) / petals - Math.PI / 2 + kind * 0.14;
      const x0 = x + swaying + Math.cos(k) * (kind === 1 ? 4 : 5),
        y0 = y + Math.sin(k) * 4;
      dot(g, x0, y0, (kind === 2 ? 3 : 2) + 1 - c, c ? petal : ink);
      if (c) square(g, x0 - 1, y0 - 1, 2, 1, paper);
    }
  dot(g, x + swaying, y, 3, ink);
  dot(g, x + swaying, y, 2, heart);
  square(g, x + swaying - 1, y - 1, 2, 1, paper);
}
export function sampleFlower(index) {
  const c = document.createElement('canvas');
  c.width = 25;
  c.height = 25;
  botanical(c.getContext('2d'), index);
  return c;
}
const zones = [
  '#f7edce',
  '#efe1bc',
  '#40334b',
  '#2c223a',
  '#3c88a5',
  '#69b9c9',
  '#ad3945',
  '#e3554c',
  '#f5a833',
  '#ffdc56',
];
export function drawRings(g, x, y, radius) {
  dot(g, x, y, radius + 2, ink);
  zones.forEach((c, j) => dot(g, x, y, Math.round((radius * (10 - j)) / 10), c));
  square(g, x, y, 1, 1, ink);
}
export function rangeScene(v, s, lot, add, t) {
  const g = v.ctx;
  for (const j of s.journal.chapters.jobs) {
    if (!j.practice || j.lot !== lot.id) continue;
    const trial = j.practice;
    const age = j.started === undefined ? 0 : Math.min(1, (s.clock.minutes - j.started) / j.duration);
    const [x, y] = v.project(trial.tx + 0.5, trial.tz + 0.5);
    const garden = j.key === 'square.plants';
    add(y, () => {
      v.oval(x, y + 3, 15, 4, '#532c3f56');
      if (garden) {
        botanical(g, trial.herb, x, y - 21, t);
        for (const d of [-1, 1]) botanical(g, trial.herb, x + d * 10, y - 13, t + 2);
      } else {
        for (const d of [-1, 1]) {
          for (let k = 0; k < 14; k++) {
            const a = x + d * (5 + Math.round(0.36 * k));
            square(g, a - 1, y - 13 + k, 3, 1, ink);
            square(g, a, y - 13 + k, 1, 1, '#c3744c');
          }
        }
        drawRings(g, x, y - 17, 12);
      }
      v.hits.push({
        test: (u, b) => Math.abs(u - x) < 16 && b >= y - 32 && b < y + 3,
        p: { kind: 'range', lotId: lot.id },
      });
    });
    if (garden) continue;
    for (const [i, id] of trial.members.entries()) {
      const p = s.people[id]?.location;
      if (p?.kind !== 'lot') continue;
      const mark = trial.marks[id];
      const [u, w] = v.project(p.x, p.z);
      const move = (age - 0.38 - (i * 0.18) / trial.members.length) * 5;
      if (move < 0) continue;
      const f = v.opts.reducedMotion ? 1 : Math.min(1, move);
      const a = u + (x + mark.x * 0.13 - u) * f;
      const b = w - 15 + (y - 2 + mark.y * 0.13 - w) * f - 11 * Math.sin(f * Math.PI);
      const dx = x - u,
        dz = y - w,
        n = Math.hypot(dx, dz) || 1;
      add(Math.max(y, w) + 2, () => {
        const color = i % 2 ? '#96cee8' : '#ffaf50';
        for (let q = 0; q < 12; q++) {
          const l = a - (dx * q) / n,
            r = b - (dz * q) / n;
          square(g, l, r, 2, 2, ink);
          square(g, l, r, 1, 1, q < 9 ? paper : color);
        }
        square(g, a - (dx * 10) / n - 1, b - (dz * 10) / n - 1, 3, 3, color);
      });
    }
  }
}
