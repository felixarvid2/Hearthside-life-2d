import { CROP_BY_ID } from '../src/world/gardenGrowth';
import { bodyOf } from '../src/world/city/body';
const ink = '#4b293a',
  sun = '#ffc95a',
  cream = '#fff0c8';
function kit(g) {
  const r = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  function jar(x, y, color) {
    r(x - 3, y - 10, 7, 10, ink);
    r(x - 2, y - 14, 5, 6, ink);
    r(x - 2, y - 9, 5, 8, color);
    r(x - 1, y - 12, 3, 7, color);
    r(x - 2, y - 5, 5, 3, cream);
    r(x - 1, y - 9, 1, 3, cream);
    r(x - 2, y - 14, 5, 2, '#ac6542');
    r(x - 2, y - 12, 5, 1, sun);
  }
  function fruit(x, y, crop) {
    const d = CROP_BY_ID[crop];
    const w = crop === 'pumpkin' ? 4 : crop === 'carrot' ? 1 : 3;
    const c = d?.fruit || '#d4463d';
    r(x - w, y - 1, w * 2 + 1, 5, ink);
    r(x - w + 1, y - 2, w * 2 - 1, 7, ink);
    r(x - w + 1, y - 1, w * 2 - 1, 5, c);
    r(x - w + 1, y, w * 2, 3, c);
    r(x, y - 5, 1, 4, ink);
    r(x + 1, y - 4, 2, 2, d?.leaf || '#73b753');
    r(x - 1, y, 1, 2, cream);
  }
  function wood(x, y) {
    r(x - 15, y, 30, 4, ink);
    r(x - 13, y + 1, 26, 2, '#ad623f');
    for (const i of [-13, 9]) {
      r(x + i, y, 4, 11, ink);
      r(x + i + 1, y + 1, 2, 9, '#b36e48');
    }
    r(x - 16, y - 3, 32, 5, ink);
    r(x - 15, y - 2, 30, 3, '#ecaa58');
  }
  return { r, jar, fruit, wood };
}
export function localProduce(v, s, lot, add) {
  const x = s.journal?.square;
  if (!x) return;
  const kit0 = kit(v.ctx),
    { r, jar, fruit, wood } = kit0;
  const t = v.opts.reducedMotion ? 0 : v.clock;
  for (const a of Object.values(x.entries ?? {})) {
    if (a.address !== lot.id || v.level !== 0 || !a.spot) continue;
    const host = bodyOf(s.people[a.who]),
      judge = bodyOf(s.people[a.judge]);
    const job = s.journal.chapters.jobs.find((j) => j.key === 'fair.judge' && j.id === a.id && j.started);
    const centre =
      job && host && judge
        ? { x: (host.x + judge.x) * 0.5, z: (host.z + judge.z) * 0.5 }
        : { x: a.spot.x + 0.5, z: a.spot.z + 0.5 };
    const [u, w] = v.project(centre.x, centre.z);
    add(w + 10, () => {
      const item = a.item;
      v.oval(u, w, 17, 5, '#5e3b4e55');
      wood(u, w - 11);
      for (let i = 0; i < 6; i++) r(u - 15 + 5 * i, w - 10, 5, 4, i % 2 ? cream : '#d5443b');
      r(u + 9, w - 18, 1, 17, ink);
      r(u + 6, w - 20, 8, 7, ink);
      r(u + 7, w - 19, 6, 5, sun);
      r(u + 8, w - 18, 4, 3, '#e47845');
      if (item.kind === 'bottle') jar(u - 2, w - 14, CROP_BY_ID[item.bottle.fruit[0]]?.fruit || '#eeb04b');
      else if (item.kind === 'harvest') {
        for (let i = -1; i <= 1; i++) fruit(u - 2 + i * 6, w - 19 - (i ? 0 : 4), item.batch.crop);
      } else if (item.i === 1) {
        jar(u - 4, w - 14, '#f3ffff');
        jar(u + 2, w - 14, '#f0fcf8');
      } else if (item.i === 2) {
        for (let i = -1; i <= 1; i++) {
          const h = w - 17 + (i ? 0 : -6);
          v.oval(u - 2 + i * 6, h, 5, 5, ink);
          v.oval(u - 2 + i * 6, h, 4, 4, i === 1 ? '#e4ad76' : cream);
          r(u - 2 + i * 6, h - 3, 1, 5, '#c1825e');
        }
      } else {
        for (let i = 0; i < 4; i++) {
          const j = u - 11 + i * 5;
          r(j, w - 19, 5, 6, ink);
          r(j + 1, w - 20, 3, 6, cream);
        }
      }
      if (job && t > 0) {
        const x = u + 10 + Math.round(Math.sin(4 * t) * 3),
          y = w - 24 - Math.floor((3 * t) % 5);
        r(x - 2, y, 5, 1, sun);
        r(x, y - 2, 1, 5, cream);
      }
    });
  }
  for (const j of s.journal.chapters.jobs) {
    if (j.lot !== lot.id || !j.started || !['square.crush', 'square.press', 'square.juice'].includes(j.key))
      continue;
    const p = s.people[j.who[0]],
      l = bodyOf(p);
    if (!l || l.level !== v.level) continue;
    const [u, y] = v.project(l.x, l.z);
    const z = y - 10,
      dx = u + (p.location.facing > 0 ? 10 : -10);
    const batch = s.journal.arc.homes[j.house]?.harvests?.find((b) => j.id.startsWith(b.id + '.'));
    add(y + 4, () => {
      if (j.key === 'square.juice') {
        jar(dx, z - 4, '#e49335');
        return;
      }
      const d = Math.round((1 + Math.sin(5 * t)) * 2);
      wood(dx, z);
      r(dx - 10, z - 14, 18, 14, ink);
      r(dx - 9, z - 13, 16, 12, '#b46543');
      for (let i = 0; i < 3; i++) r(dx - 8 + i * 5, z - 13, 2, 12, '#e4954f');
      r(dx - 10, z - 10, 18, 2, ink);
      r(dx - 10, z - 4, 18, 1, ink);
      fruit(dx - 5, z - 16, batch?.crop);
      fruit(dx + 1, z - 16, batch?.crop);
      r(dx - 3, z - 28 + d, 3, 12, ink);
      r(dx - 9, z - 27 + d, 15, 2, ink);
      r(dx - 8, z - 19 + d, 14, 3, ink);
      jar(dx + 10, z - 1, CROP_BY_ID[batch?.crop]?.fruit || '#ec8c36');
    });
  }
}
