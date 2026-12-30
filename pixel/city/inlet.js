import { passenger, waterborne } from '../../src/world/city/itinerary';
import { QUAY, ISLAND, BANK, BLOCK } from '../../src/world/city/blocks';
const light = '#fef5d6',
  ink = '#614350',
  gold = '#ffa748';
export function shipping(f) {
  const wakes = [];
  for (const r of Object.values(f.s.passages || {})) {
    if (f.now < r.start || f.now > r.end) continue;
    const q = passenger(r, f.now, 0);
    if (waterborne(q.by)) wakes.push(q);
  }
  return wakes;
}
function near(wakes, x, z, range) {
  let threat = 0;
  for (const q of wakes) {
    const d = Math.hypot(x - q.x, z - q.z);
    if (d < range) threat = Math.max(threat, 1 - d / range);
  }
  return Math.sin((threat * Math.PI) / 2);
}
function shoal(f, x, z, t, seed, hurry, n) {
  const { v } = f;
  const angle = Math.cos(t * 0.21 + seed);
  const [u, w] = f.project(x + 0.9 * Math.sin(t * 0.21 + seed), z + 0.78 * Math.cos(t * 0.21 + seed));
  if (!f.visible(u, w, 143, 80)) return;
  const size = v.scale < 0.4 ? 2 : n;
  const sign = angle < 0 ? -1 : 1;
  for (let j = 0; j < size; j++) {
    const k = t * 6 + seed + j;
    const px = Math.round(u - j * 8 * sign + 4 * Math.sin(k * 0.5) + hurry * ((j % 3 === 0 ? -1 : 1) * 44));
    const py = Math.round(w + (j % 3) * 6 + Math.sin(k * 1.3) + hurry * ((j % 2 ? -1 : 1) * 25));
    const length = 4 + ((j * seed) % 6);
    v.oval(px, py, length, length * 0.38, '#0e647483');
    v.box(px - sign * (length + 1) - 1, py + Math.round(Math.sin(k * 1.9)) - 1, 3, 3, '#1c8195a3');
    v.box(px - 1, py - 2, 4, 1, j === 0 ? '#a6efccad' : '#75d7cfa7');
  }
}
function gull(f, x, z, t, flight, i) {
  const { v } = f;
  const side = i % 2 ? -1 : 1,
    h = 0.1 + flight * 4.2;
  const [a, b] = f.project(x + side * flight * 3, z + flight * 1.7);
  if (!f.visible(a, b, 42, 199)) return;
  const w = Math.round(Math.sin(t * 7 + i) * 8);
  const y = b - Math.round(h * 30);
  v.oval(a, b, 8, 2.4, '#23658474');
  if (!flight) v.box(a - 5, b + 2, 11, 1, '#98fff2a1');
  f.queue.push([
    b + flight * 182,
    () => {
      if (flight) {
        for (const k of [-1, 1]) {
          v.poly(
            [
              [a, y],
              [a + 6 * k, y - 5],
              [a + k * 15, y + w - 3],
              [a + 6 * k, y - 2],
              [a, y + 2],
            ],
            '#d6dedb',
            ink,
          );
          v.box(a + k * 15 - 1, y + w - 4, 3, 2, '#483b4a');
        }
      }
      v.box(a - 5, y - 3, 11, 5, ink);
      v.box(a - 4, y - 2, 9, 3, light);
      v.box(a + side * 4 - 2, y - 6, 5, 5, ink);
      v.box(a + side * 4 - 1, y - 5, 3, 4, light);
      v.box(a + side * 5, y - 5, 1, 1, ink);
      v.box(a + side * 7 - 1, y - 4, 3, 2, gold);
      v.box(a - 2 - side * 2, y - 2, 5, 2, '#9babb4');
    },
  ]);
}
function beacon(f, x, z, t, i) {
  const v = f.v;
  const [a, b] = f.project(x, z);
  if (!f.visible(a, b, 28, 66)) return;
  const k = Math.round(1.6 * Math.sin(t * 2 + i));
  const paint = i % 2 ? '#e35239' : '#227361';
  f.queue.push([
    b,
    () => {
      v.oval(a, b + 2, 12, 4, '#1f789693');
      v.oval(a, b + 2, 9, 3, '#80e2d9');
      v.oval(a, b + k - 2, 7, 5, ink);
      v.oval(a, b + k - 2, 6, 4, paint);
      v.box(a - 4, b - 11 + k, 9, 9, ink);
      v.box(a - 3, b - 10 + k, 7, 8, paint);
      v.box(a - 3, b - 7 + k, 7, 3, light);
      v.box(a - 1, b - 17 + k, 3, 7, ink);
      if (f.night && Math.sin(t * 2 + i) > 0.2) v.oval(a, b - 17 + k, 10, 10, '#ffc25153');
      v.box(a - 2, b - 18 + k, 5, 4, '#ffe691');
      v.box(a - 6, b + 7, 6, 1, '#a1fdfb');
      v.box(a + 3, b + 9 + k, 5, 1, '#a0f4e1');
    },
  ]);
}
export function inlet(f, i, wakes, t) {
  const { v } = f;
  const edge = i * BLOCK,
    inn = i * BLOCK + 12;
  for (const sign of [-1, 1]) {
    const bank = sign === 1 ? QUAY + BANK : ISLAND - BANK;
    const seed = 324 + Math.abs(i * 12 + sign * 7);
    const x = edge + 6 + (seed % 7);
    const z = bank + 1.5 * sign;
    const [a, b] = f.project(x, z);
    if (f.visible(a, b, 167, 100))
      for (let k = 0; k < 22; k++) {
        const u = a + Math.round(Math.sin(seed * k * 5) * k * 4),
          w = b + Math.round(Math.cos(k * 11 + seed) * k * 2);
        v.oval(u, w, 3 + (k % 8), 2 + (k % 4), '#298b965d');
        v.box(u - 1, w - 2, 3 + (k % 6), 1, '#83dac380');
        if (k % 3 === 0)
          for (let j = 0; j < 4; j++)
            v.line(
              u,
              w,
              u - 4 + j * 3 + Math.round(Math.cos(t * 2 + j) * 2),
              w - 6 - (j % 3) * 3,
              '#248c7bb2',
            );
      }
    beacon(f, inn + (sign > 0 ? 0 : 18), bank + sign * 3.1, t, seed + Number(sign > 0));
    const gx = edge + (sign === 1 ? 15 : 31),
      gz = bank + sign * 3.9;
    for (let k = 0; k < 3; k++) {
      const x = gx + 0.8 * k + Math.sin(t * 0.6 + i + k) * 0.28,
        z = gz + 0.71 * k;
      gull(f, x, z, t, near(wakes, x, z, 8), seed + k);
    }
    for (let k = 0; k < 3; k++) {
      const x = edge + 3 + 13 * k + (seed % 6),
        z = bank + sign * (4 + k * 3.25);
      shoal(f, x, z, t, seed + k, near(wakes, x, z, 5), 4 + (seed % 5));
    }
  }
}
