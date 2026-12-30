import { polishes, stations } from '../src/world/baths';
import { pixels, stripe, inside } from './piste';

const walnut = '#673849',
  honey = '#eeb668',
  white = '#fffae5',
  plum = '#a95760',
  mint = '#55ac99',
  teal = '#236778',
  slate = '#6d697e';
export function pools(v, s, lot, add, t) {
  const g = v.ctx,
    p = pixels(g);
  const at = (x, z, h = 0) => v.project(x, z, h);
  const corners = (x, z, w, d, h = 0) => [at(x, z, h), at(x + w, z, h), at(x + w, z + d, h), at(x, z + d, h)];
  function slab(x, z, w, d, h, c, side) {
    const lower = corners(x, z, w, d),
      upper = corners(x, z, w, d, h);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      if (lower[i][1] + lower[j][1] > lower[0][1] + lower[2][1])
        v.poly([lower[i], lower[j], upper[j], upper[i]], side, walnut);
    }
    v.poly(upper, c, walnut);
  }
  function steam(pt, i) {
    for (let j = 0; j < 4; j++) {
      const a = ((t * 7 + j * 8 + i * 12) % 30) / 30;
      p(
        pt[0] + Math.sin(a * 7 + i) * 3,
        pt[1] - a * 28,
        3 + Math.round(a * 2),
        3,
        a > 0.75 ? '#fff9e627' : '#fffdf764',
      );
    }
  }
  for (const [i, { x, z, w, d }] of stations.entries()) {
    const key = 'spa' + i;
    const outline = corners(x, z, w, d);
    const hit = (pts) =>
      v.hits.push({ test: (u, w) => inside(u, w, pts), p: { kind: 'resort', key, lotId: lot.id } });
    hit(outline);
    if (i === 0) {
      v.poly(outline, '#7d786e', '#4c4251');
      v.tile(x + 0.18, z + 0.18, w - 0.36, d - 0.36, '#98ddcb', '#dedbbe');
      v.tile(x + 0.32, z + 0.32, w - 0.64, d - 0.64, '#51b7ba');
      for (let j = 0; j < 59; j++) {
        const a = x + 0.37 + ((j * 193) % 399) / 100,
          b = z + 0.4 + ((j * 139) % 311) / 100;
        const pt = at(a, b);
        p(pt[0] + Math.sin(t * 2 + j) * 1.8, pt[1], (j % 4) + 3, 1, j % 3 === 0 ? '#abf7df' : '#8adfd6');
        if (j % 6 === 0) add(pt[1] + 1, () => steam(pt, j));
      }
      for (const side of [0, 1, 2, 3]) {
        const count = side % 2 ? 7 : 9;
        for (let j = 0; j < count; j++) {
          const ux = (j + 0.5) / count;
          const pt = at(
            x + (side % 2 === 0 ? w * ux : side === 1 ? w - 0.07 : 0.05),
            z + (side % 2 ? d * ux : side === 0 ? 0.04 : d - 0.05),
          );
          const n = (j + side) % 3;
          add(pt[1], () => {
            const [u, vv] = pt;
            v.oval(u, vv, 8 + n, 4 + n, slate);
            v.oval(u, vv - 2, 7 + n, 3 + n, n === 0 ? '#b4a9a0' : '#bcb5a0');
            p(u - 5, vv - 4, 5, 1, white);
            if (n === 1 && j % 2) {
              p(u - 3, vv - 9, 3, 7, '#588454');
              p(u, vv - 11, 3, 8, '#3b725e');
              p(u + 3, vv - 7, 4, 4, '#a4bf63');
            }
          });
        }
      }
    } else if (i === 1) {
      for (let a = 0; a < 8; a++)
        v.tile(x + (a * w) / 8, z, w / 8, d, a % 2 ? '#ce8458' : '#da9161', '#934f46');
      for (const b of [z, z + 2]) slab(x + 0.08, b + 0.22, w - 0.16, 0.73, 0.32, '#fcd189', '#a46148');
      const pt = at(x + w - 0.45, z + 1.5);
      add(pt[1], () => {
        slab(x + w - 0.84, z + 1.13, 0.72, 0.72, 0.7, slate, '#93535a');
        hit(corners(x + w - 0.84, z + 1.13, 0.72, 0.72, 0.7));
        for (let j = 0; j < 4; j++) {
          const [u, b] = at(x + w - 0.4, z + 1.54, 0.72);
          v.oval(u - 6 + j * 4, b - 3 * (j % 2), 5, 4, walnut);
          v.oval(u - 6 + j * 4, b - 2 - 3 * (j % 2), 4, 3, j % 2 ? '#e68449' : '#fdc054');
          steam([u - 6 + j * 4, b], j);
        }
      });
      slab(x + 0.2, z + 1.35, 0.61, 0.48, 0.42, '#93d1cd', '#856357');
      stripe(g, at(x + 0.6, z + 1.6, 0.41), at(x + 0.24, z + 1.75, 0.91), 2, walnut);
    } else if (i === 2) {
      v.poly(outline, '#487e83', '#5d454a');
      v.tile(x + 0.14, z + 0.14, w - 0.28, d - 0.28, '#96cabb', '#f5e1b5');
      v.tile(x + 0.21, z + 0.21, w - 0.42, d - 0.42, '#57958b');
      slab(17.16, 19.1, 0.71, 0.83, 0.31, white, teal);
      slab(x + w - 0.68, z + 0.24, 0.48, d - 0.49, 0.46, honey, plum);
      for (let j = 0; j < 4; j++) {
        const pt = at(x + w - 0.43, z + 0.45 + 0.46 * j, 0.51),
          [u, b] = pt;
        if (j === 0 || j === 3) {
          p(u - 4, b - 8, 8, 8, plum);
          p(u - 3, b - 7, 6, 6, white);
          p(u - 1, b - 12, 3, 4, honey);
          p(u, b - 12, 1, 2, '#fffa8a');
        } else slab(x + w - 0.64, z + 0.3 + 0.47 * j, 0.42, 0.3, 0.57, white, teal);
      }
    } else if (i === 3) {
      v.poly(outline, '#c27b72', walnut);
      v.tile(x + 0.08, z + 0.1, w - 0.16, d - 0.2, '#eeb69a', '#ffebac');
      slab(x + 0.17, z + 0.21, w - 0.34, 0.49, 0.5, honey, plum);
      for (let j = 0; j < 7; j++) {
        const [u, b] = at(x + 0.3 + j * 0.24, z + 0.4, 0.53);
        p(u - 2, b - 6, 5, 7, walnut);
        p(u - 1, b - 5, 3, 5, polishes[j][0]);
        p(u - 1, b - 8, 3, 3, white);
      }
      slab(12.8, 17.04, 0.4, 0.86, 0.54, '#fde1c6', plum);
    } else if (i === 4) {
      v.poly(outline, '#589875', '#446a5c');
      v.tile(x + 0.31, z + 0.15, w - 0.62, d - 0.3, plum, white);
      for (const b of [z + 0.37, z + d - 0.44]) v.tile(x + 0.4, b, w - 0.8, 0.1, honey);
      v.tile(x + 1.09, z + 1.38, 0.29, 0.26, white);
    } else {
      const [u, b] = at(13.5, 13.5);
      v.oval(u, b, 22, 11, walnut);
      v.oval(u, b - 3, 21, 10, teal);
      v.oval(u, b - 4, 19, 9, honey);
      v.oval(u, b - 4, 16, 8, '#c35867');
      for (const k of [-1, 1]) {
        const [a, y] = at(13.5 + 0.69 * k, 13.5 - 0.61 * k);
        p(a - 3, y - 8, 7, 9, walnut);
        p(a - 2, y - 7, 5, 7, white);
        p(a - 1, y - 12, 3, 5, honey);
        p(a, y - 11, 2, 4, white);
      }
    }
  }
}
// The hands used for treatment reach the shoulder or the polish table in
// screen space. Both people stay at their own anchors when the view turns.
export function spaPose(v, s, p, a, dir, size, time) {
  if (a?.phase !== 'perform' || !a.data.ready || !/^square\.spa[0-5]$/.test(a.data.chapter)) return null;
  const i = +a.data.chapter.slice(-1),
    pro = !!a.data.roleIndex;
  const k = Math.sin(time * 3.2),
    u = Math.sin(time * 1.25),
    pulse = Math.cos(time * 2.15);
  const m = {
    scene: -1,
    verb: 'resort',
    prop: '',
    down: 1,
    head: 0,
    turn: 0,
    tilt: 0,
    foot: 0,
    x: 8,
    y: -10,
    l: -8,
    h: -10,
    seated: false,
    pro,
    i,
  };
  if (i === 0)
    return { ...m, x: 13 + k * 2, l: -13 + k, y: -16 + u, h: -15 - u, tilt: k * 0.03, head: pulse };
  if (i === 1)
    return {
      ...m,
      seated: true,
      tilt: 0.04 + u * 0.06,
      down: 2,
      x: 12,
      y: -14 + k * 2,
      l: -6,
      h: -12,
      head: u * 1.5,
    };
  if (i === 4) {
    const inhale = (Math.cos(time * 1.2) + 1) / 2;
    return {
      ...m,
      down: 4 * inhale,
      foot: u * 6,
      tilt: pulse * 0.22,
      turn: u * 0.19,
      x: 18 - inhale * 6,
      l: -18 + inhale * 6,
      y: -11 - 19 * inhale,
      h: -11 - 19 * inhale,
      head: k,
    };
  }
  if (i === 5)
    return {
      ...m,
      seated: true,
      down: 4 + u,
      foot: 6,
      head: u,
      turn: pulse * 0.08,
      x: 10,
      l: -10,
      y: -8 + u,
      h: -8 + u,
    };
  const j = s.journal.chapters.jobs.find((j) => j.pending.includes(a.id));
  if (!j) return m;
  const q = s.people[j.who[pro ? 0 : 1]]?.location;
  const l = p.location;
  if (q?.kind !== 'lot' || l.kind !== 'lot') return m;
  const here = v.project(l.x, l.z),
    there = v.project(q.x, q.z);
  const dx = ((there[0] - here[0]) * (Math.sin(dir) < Math.cos(dir) ? -1 : 1)) / size;
  const dy = (there[1] - here[1]) / size;
  if (i === 2) {
    if (!pro) return { ...m, seated: true, down: 2, tilt: u * 0.05, head: 2 + u };
    return {
      ...m,
      tilt: Math.sign(dx) * 0.08,
      x: dx - Math.sign(dx) * 3 + k,
      y: dy - 24 - 2 * k,
      l: dx - Math.sign(dx) * 10 - k,
      h: dy - 24 + 2 * k,
      down: 2 + k,
      head: u,
    };
  }
  return {
    ...m,
    seated: !pro,
    x: dx * 0.5 + 1,
    y: dy * 0.5 - 10 + k,
    l: dx * 0.5 - 4,
    h: dy * 0.5 - 11 - k,
    head: u,
    polish: polishes[+j.id]?.[0],
  };
}
export function spaDetails(g, m, t) {
  const p = pixels(g);
  if (m.i === 1) {
    for (let i = 0; i < 3; i++) p(m.x + i * 2 - 3, m.y - 6 + i, 3, 6, i === 1 ? '#87c878' : '#4c925d');
  } else if (m.i === 3) {
    p(m.x - 1, m.y - 2, 3, 2, m.polish || white);
    if (m.pro) {
      p(m.x, m.y - 10, 2, 9, plum);
      p(m.x - 1, m.y - 10, 4, 5, walnut);
    }
  } else if (m.i === 5) {
    for (let j = 0; j < 3; j++) {
      const angle = t * 1.7 + j * 2.1;
      p(Math.cos(angle) * 14, -38 + Math.sin(angle) * 4, 3, 2, honey);
    }
  }
}
