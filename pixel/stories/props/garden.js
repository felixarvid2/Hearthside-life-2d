import {
  box,
  line,
  disk,
  oval,
  stick,
  tile,
  turn,
  heart,
  cross,
  tau,
  sin,
  cos,
  r,
  ink,
  shade,
  chestnut,
  wood,
  tan,
  green,
  leaf,
  pine,
  blue,
  sea,
  cream,
  snow,
  gold,
  honey,
  red,
  rose,
  violet,
  lilac,
  sky,
  metal,
  steel,
} from '../brush';
function twig(g, x, y, h, c = leaf) {
  line(g, x, y, x + 1, y - h, green, 2);
  for (let i = 0; i < 3; i++) {
    const u = x + (i % 2 ? 3 : -2),
      v = y - (h * (i + 1)) / 3;
    oval(g, u, v, 2, 1, i % 2 ? green : c);
    box(g, u - 1, v - 1, 2, 1, c);
  }
}
function bloom(g, x, y, c = rose) {
  for (const [u, v] of [
    [-2, -1],
    [2, 0],
    [1, -2],
    [-1, 2],
  ])
    oval(g, x + u, y + v, 1, 1, c);
  box(g, x - 1, y - 1, 2, 2, gold);
}
// In actor coordinates. Bending comes from the wrist and the tensile load.
// The line uses the same tip, even in a freely rotated fishing spot.
export function pole(m) {
  const pt = m.pond || { x: 32, y: -1 },
    d = pt.x - m.x;
  const length = (24 + (m.clip.fx ? 4 : -6 * (1 - m.t))) * (0.65 + 0.35 * m.scale);
  const a =
    -0.68 +
    0.46 * sin(m.t * tau - 0.6) -
    0.28 * m.twist -
    (m.clip.fx === 'cast' ? 1.2 * Math.max(0, 1 - m.t * 2) : 0);
  return [Math.sign(d || 1) * cos(a) * length, sin(a) * length];
}
function ground(g, m, lim) {
  const ay = (8 - r(m.hipY) - sin(m.tilt) * (r(m.x) + 8)) / cos(m.tilt) - 9;
  const stop = Math.max(2, Math.min(lim, (ay - r(m.y)) / (0.65 + 0.35 * m.scale)));
  g.rotate(-m.twist);
  return [Math.sqrt(lim * lim - stop * stop), stop];
}
export const garden = {
  seeds(g) {
    tile(g, -3, -7, 8, 10, cream, gold);
    box(g, -2, -1, 6, 2, honey);
    twig(g, 0, -1, 4);
  },
  trowel(g, m) {
    const [x, y] = ground(g, m, 7);
    stick(g, -2, -2, x, y, wood);
    disk(g, x + 1, y, 2, 2, metal);
    box(g, x + 1, y, 2, 1, steel);
  },
  ruler(g) {
    tile(g, -3, -3, 16, 5, gold, cream);
    for (let i = 0; i < 5; i++) box(g, i * 3 - 2, -2, 1, i % 2 ? 1 : 2, chestnut);
  },
  rake(g, m) {
    const [x, y] = ground(g, m, 18);
    stick(g, -x * 0.45, -y * 0.45, x, y - 2, tan);
    line(g, x - 5, y - 2, x + 5, y - 2, shade, 2);
    for (let i = -5; i < 6; i += 2) line(g, x + i, y - 2, x + i + 1, y + 1, metal, 1);
  },
  sign(g) {
    stick(g, 0, -8, 0, 6, wood);
    tile(g, -6, -10, 13, 8, tan, cream);
    box(g, -3, -7, 7, 1, chestnut);
    box(g, -3, -5, 4, 1, shade);
  },
  watering(g) {
    stick(g, -3, -2, -5, -5, pine);
    stick(g, -5, -5, 2, -5, leaf);
    stick(g, 2, -5, 3, -2, green);
    stick(g, 3, 3, 11, -4, green);
    stick(g, 10, -6, 13, -3, leaf);
    tile(g, -6, -2, 12, 9, green, leaf);
    box(g, -3, 0, 1, 5, leaf);
  },
  glove(g) {
    disk(g, 1, -1, 4, 4, gold);
    box(g, -4, 0, 4, 4, green);
    line(g, 0, -2, 3, -4, cream, 2);
    box(g, 4, -1, 1, 2, tan);
  },
  forkhoe(g, m) {
    const [x, y] = ground(g, m, 10);
    stick(g, -2, -4, x - 2, y - 2, chestnut);
    for (let i = -2; i < 3; i += 2) line(g, x - 2, y - 2 + i, x + 1, y + i, metal);
  },
  weed(g, m) {
    twig(g, 0, 0, 9);
    for (let i = 0; i < 5; i++) line(g, 0, 0, i - 2, 2 + (i % 3), chestnut);
  },
  pruner(g, m) {
    const k = 1 + 2 * Math.abs(sin(m.t * tau * 2));
    for (const d of [-1, 1]) {
      line(g, 2, -1, 8, -2 + k * d, ink, 3);
      line(g, 2, -1, 8, -2 + k * d, steel);
      line(g, -3, 2 * d, 2, -1, red, 2);
    }
    box(g, 2, -1, 1, 1, gold);
  },
  shoot(g) {
    twig(g, 0, 2, 13);
  },
  produce(g) {
    disk(g, 2, -3, 4, 4, red);
    box(g, 1, -7, 1, 2, chestnut);
    oval(g, 3, -8, 2, 1, leaf);
    box(g, 0, -5, 2, 2, rose);
  },
  potplant(g) {
    tile(g, -5, -3, 10, 7, chestnut, tan);
    tile(g, -6, -5, 12, 4, wood);
    twig(g, 0, -5, 12);
    bloom(g, 1, -16);
  },
  stake(g) {
    stick(g, 0, -11, 0, 7, tan);
    box(g, -1, -5, 3, 2, pine);
  },
  flower(g) {
    twig(g, 0, 2, 9);
    bloom(g, 1, -7, red);
  },
  leaflet(g) {
    line(g, -2, 2, 4, -4, wood);
    oval(g, 3, -4, 3, 2, honey);
    line(g, 0, -2, 5, -4, gold);
  },
  float(g) {
    line(g, 1, 4, 1, -6, ink);
    disk(g, 1, -2, 2, 3, cream);
    box(g, 0, -4, 3, 3, red);
  },
  hook(g) {
    line(g, 1, -4, 1, 2, metal, 2);
    line(g, 1, 3, 4, 3, metal);
    box(g, 4, 1, 1, 3, steel);
  },
  bait(g) {
    for (let i = 0; i < 6; i++) box(g, i - 1, sin(i * 1.5) - 3, 2, 2, rose);
  },
  tackle(g) {
    tile(g, -7, -5, 14, 9, blue, sky);
    line(g, -6, -2, 5, -2, sea, 2);
    box(g, 2, -3, 2, 3, gold);
    tile(g, -3, -8, 6, 4, metal, steel);
  },
  rod(g, m) {
    g.rotate(-m.twist);
    const k = 0.65 + 0.35 * m.scale;
    g.scale(1 / k, 1 / k);
    const [x, y] = pole(m),
      vx = x * 0.55,
      vy = y * 0.55 - (m.clip.fx ? 3 : 0);
    stick(g, -x * 0.23, -y * 0.23, vx, vy, tan, 1);
    line(g, vx, vy, x, y, ink, 2);
    line(g, vx, vy, x, y, wood);
    disk(g, -1, 3, 2, 2, metal);
    box(g, x - 1, y - 1, 2, 2, red);
  },
  net(g) {
    stick(g, -3, 1, 8, -5, tan);
    disk(g, 12, -7, 6, 5, metal);
    oval(g, 12, -7, 5, 4, sky);
    for (let i = 0; i < 4; i++) {
      line(g, 10 + i, -4, 8 + i, -9, blue);
      line(g, 11 + i, -4, 14 + i, -9, steel);
    }
  },
  lure(g) {
    line(g, 5, -5, 1, 3, steel);
    disk(g, 4, -4, 2, 3, gold);
    box(g, 3, -5, 3, 2, red);
  },
  scale(g, m) {
    line(g, 0, -3, 0, 9, metal);
    disk(g, 0, 3, 4, 4, cream);
    line(g, 0, 3, 2 * sin(m.t * 7), 1, red);
    box(g, 0, 9, 3, 1, ink);
  },
  tagcard(g) {
    tile(g, -3, -5, 10, 7, snow, cream);
    box(g, 0, -2, 5, 1, ink);
    box(g, -2, -4, 2, 2, honey);
  },
  parcel(g) {
    tile(g, -7, -6, 15, 8, cream, snow);
    box(g, -2, -6, 2, 8, red);
    box(g, -7, -3, 15, 1, chestnut);
  },
};
