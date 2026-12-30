import { paths, ridgeHeight } from '../src/world/ridge';
import { pixels, stripe, inside } from './piste';

const bark = '#573746',
  base = '#787487',
  ice = '#f3feff',
  sun = '#ffcd62',
  rose = '#be4645';
const flags = ['#399276', '#3965ad', rose];
export function ridge(v, s, lot, add, t) {
  const g = v.ctx,
    p = pixels(g);
  const at = (x, z, h = 0) => v.project(x, z, ridgeHeight(x, z) + h);
  const real = (x, z) => v.project(x, z)[1];
  const hit = (pts) =>
    v.hits.push({ test: (x, y) => inside(x, y, pts), p: { kind: 'resort', lotId: lot.id, key: 'peak' } });
  const stone = ['#80768a', '#908998', '#666785', '#9999ac', '#786b84'];
  const center = real(16.7, 6);
  // Build the ridge in depth order. The side faces and the route markings
  // share the elevation field with walkers and their shadows.
  const mesh = [];
  const xx = [13, 13.7, 14.4, 15.2, 16, 16.9, 17.6, 18.3, 19.1, 19.8, 20.5];
  const zz = [0.2, 1.15, 1.7, 2.5, 3.55, 4.4, 5.1, 6.1, 7.15, 8.05, 9.1, 10, 10.8];
  for (let i = 1; i < xx.length; i++)
    for (let j = 1; j < zz.length; j++) {
      const x = xx[i - 1],
        z = zz[j - 1],
        X = xx[i],
        Z = zz[j];
      const pts = [at(x, z), at(X, z), at(X, Z), at(x, Z)];
      const edge = i <= 2 || i > 8 || j < 3;
      if (edge && real((x + X) / 2, (Z + z) / 2) < center - 9) continue;
      const n = (i * 17 + j * 31) % 5;
      const c = edge
        ? stone[n]
        : j < 6
          ? ['#d8e6f4', ice, '#d7e5ef', '#e1e9fa', '#ebf1fa'][n]
          : j < 10
            ? ['#aba1a5', '#c1b6b5', '#aca8a7', '#b8b2bc', '#d5d0ca'][n]
            : ['#8d9e69', '#9fa979', '#aeb781', '#a9b779', '#95a46a'][n];
      mesh.push({ d: real((x + X) / 2, (z + Z) / 2), c, pts, n, edge });
    }
  for (const { pts, c, n, edge } of mesh.sort((a, b) => a.d - b.d)) {
    v.poly(pts, c, c);
    hit(pts);
    if (n === 0 || n === 2) {
      const [a, b] = pts[0];
      p(a, b, 5 + n, 2, edge ? '#9998a3' : '#ece5dc');
      p(a + 3, b - 1, 2 + n, 1, edge ? '#c3c4c9' : ice);
    }
  }
  const jobs = s.journal.chapters.jobs.filter((j) => j.ascent && j.lot === lot.id);
  const active = jobs.find((j) => j.who.includes(v.selected)) || jobs[0];
  for (const [i, path] of paths.entries()) {
    if (active && active.ascent.path !== i) continue;
    const route = path.stations,
      k = flags[i];
    for (const [j, [x, z]] of route.entries()) {
      const pt = at(x + 0.5, z + 0.5);
      if (j) {
        const [a, b] = route[j - 1];
        stripe(g, at(a + 0.5, b + 0.5), pt, 3, '#765069');
        stripe(g, at(a + 0.5, b + 0.5), pt, 1, active ? sun : k);
      }
      if (j === 0 || j === route.length - 1) continue;
      const [u, w] = at(x + 0.89, z + 0.7);
      add(real(x + 0.89, z + 0.7), () => {
        p(u - 1, w - 13, 3, 14, bark);
        p(u, w - 12, 1, 11, '#bc9668');
        p(u, w - 15, 9, 7, bark);
        p(u + 1, w - 14, 7, 5, k);
        if (active?.ascent.at === j) p(u + 2, w - 18, 5, 4, sun);
        if (i === 1) {
          p(u - 9, w - 13, 2, 14, bark);
          for (let n = 0; n < 3; n++) p(u - 9, w - 11 + n * 4, 9, 2, '#dba672');
        }
      });
    }
  }
  for (const [x, z, height, top] of [
    [17.8, 2.25, 44, true],
    [16.4, 10.5, 20, false],
  ]) {
    const [u, w] = at(x, z);
    add(real(x, z) - 1, () => {
      p(u - 1, w - height, 3, height, bark);
      p(u, w - height + 1, 1, height - 3, '#d78e4f');
      const a = w - height;
      if (top) {
        for (let i = 0; i < 16; i++) {
          const dy = Math.sin(i * 0.39 + t * 4) * 1.7;
          p(u + 1 + i, a + dy, 1, 11, bark);
          p(u + 1 + i, a + 1 + dy, 1, 9, rose);
          p(u + 1 + i, a + 4 + dy, 1, 2, sun);
        }
        p(u - 2, a - 2, 5, 5, sun);
      } else {
        p(u - 13, a - 2, 26, 14, bark);
        p(u - 12, a - 1, 24, 12, '#b5764c');
        for (let i = 0; i < 3; i++) {
          p(u - 10 + 7 * i, a, 6, 9, flags[i]);
          p(u - 8 + 7 * i, a + 1, 2, 5, ice);
        }
      }
      hit([
        [u - 13, a - 5],
        [u + 18, a - 5],
        [u + 18, w + 2],
        [u - 13, w + 2],
      ]);
    });
  }
  for (const j of jobs) {
    let prev = null;
    for (const id of j.who) {
      const l = s.people[id]?.location;
      if (l?.kind !== 'lot' || l.lotId !== lot.id) continue;
      const pt = at(l.x, l.z, 0.73);
      if (prev && Math.hypot(prev[0] - pt[0], prev[1] - pt[1]) < 160) {
        const mid = [(pt[0] + prev[0]) / 2, (pt[1] + prev[1]) / 2 + 7];
        for (const a of [prev, pt]) {
          stripe(g, a, mid, 2, bark);
          stripe(g, a, mid, 1, sun);
        }
      }
      prev = pt;
    }
  }
}
export function trekClip(a, t) {
  const phase = t * 6 + Number(a.data.roleIndex) * 1.5;
  const u = Math.sin(phase),
    v = Math.cos(phase);
  const wait = a.phase === 'perform';
  const pause = a.data.ledge && wait;
  const reach = wait ? u * 3 : u * 6;
  return {
    down: pause ? 4 : Math.abs(u) * 2,
    foot: wait ? 0 : 4 * u,
    tilt: pause ? 0 : 0.1 + 0.05 * v,
    turn: 0.3 * v,
    head: v * 2,
    x: pause ? 8 : 10 + v * 3,
    y: pause ? -15 - v * 3 : -16 + reach,
    l: pause ? -3 : -9 - v * 2,
    h: pause ? -10 : -15 - reach,
    scene: -1,
    verb: 'clamber',
    prop: '',
    seated: pause,
  };
}
export function climbingKit(g, a, c, t, front, stage) {
  const p = pixels(g);
  if (!front) {
    p(-14, -25, 19, 21, bark);
    p(-13, -24, 17, 19, '#567066');
    p(-16, -28, 20, 6, bark);
    p(-15, -27, 18, 4, rose);
    return;
  }
  const y = -14 + c.down;
  p(-7, y, 14, 3, bark);
  p(-6, y, 11, 1, sun);
  if (c.seated) {
    p(c.x - 3, c.y - 5, 7, 6, '#386878');
    p(c.x - 3, c.y - 5, 7, 2, ice);
    return;
  }
  g.save();
  g.translate(Math.round(c.foot * 0.35), Math.round(c.down * 0.5));
  g.rotate(c.tilt);
  g.translate(Math.round(c.head * 0.75), Math.round(c.head * 0.25));
  const dy = stage === 'child' ? 11 : stage === 'teen' ? 9 : 8;
  for (let i = -1; i <= 1; i++) {
    p(-16 + Math.abs(i) * 2, -50 + i * 3 + dy, 32 - Math.abs(i) * 4, 4, bark);
    p(-15 + Math.abs(i) * 2, -50 + i * 3 + dy, 30 - Math.abs(i) * 4, 3, i === -1 ? '#ffde72' : '#ed8d37');
  }
  p(-18, -45 + dy, 36, 3, bark);
  p(-17, -45 + dy, 34, 2, sun);
  p(-3, -51 + dy, 6, 7, bark);
  p(-2, -50 + dy, 4, 4, ice);
  g.restore();
  for (const [x, h, d] of [
    [c.x, c.y, 1],
    [c.l, c.h, -1],
  ]) {
    const end = [x + d * 2, Math.min(1, h + 16)];
    stripe(g, [x - d, h - 4], end, 2, bark);
    p(x - 2, h, 4, 4, '#723b39');
    p(end[0] - 2, end[1], 5, 2, '#443451');
  }
}
