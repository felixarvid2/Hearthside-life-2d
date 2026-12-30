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
import { kitchen } from './kitchen';

function bottle(g, c) {
  tile(g, -4, -7, 9, 10, c, cream);
  tile(g, -2, -10, 5, 4, c);
  box(g, -3, -5, 7, 5, cream);
  box(g, -1, -4, 3, 2, sea);
}
function metalBrush(g, m, mop) {
  // End of the pole rests on the local ground plane, also when the
  // actor leans to push the mop. Follow the signed angle of the hips.
  const down = (9 - m.hipY) / Math.cos(m.tilt) - 9 - m.y - m.x * Math.tan(m.tilt);
  const lead = 5 + sin(tau * m.t * 1.6) * 6 + m.foot;
  const u = lead,
    v = down - lead * Math.tan(m.tilt);
  stick(g, -lead * 0.6, -11, u, v - 2, tan, 2);
  line(g, -lead * 0.6 - 1, -11, u - 1, v - 2, cream, 1);
  if (mop) {
    disk(g, u, v - 3, 4, 2, sea);
    for (let i = -4; i <= 4; i += 2) {
      const end = u + i * 2 + sin(tau * m.t * 1.6) * 3;
      line(g, u + i, v - 2, end, v + 1, metal, 3);
      line(g, u + i, v - 2, end, v, sky, 2);
    }
  } else {
    for (let i = -4; i <= 4; i++) line(g, u + i, v - 5, u + i * 1.6, v, i % 2 ? tan : gold);
    tile(g, u - 6, v - 7, 13, 4, red, rose);
  }
}
export function cog(g, m) {
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8 + m.t * 3;
    box(g, 5 * cos(a) - 1, -4 + 5 * sin(a), 3, 3, ink);
  }
  disk(g, 0, -3, 5, 5, metal);
  disk(g, 0, -3, 2, 2, steel);
  box(g, 0, -4, 1, 2, ink);
}
function rag(g, m) {
  tile(g, -6, -5, 12, 10, rose, cream);
  for (let i = -4; i < 5; i += 3) box(g, i, -3, 1, 10 + sin(m.t * tau + i), red);
}
function paper(g, c) {
  tile(g, -6, -11, 12, 15, c, tan);
  tile(g, -5, -9, 10, 12, cream, snow);
  for (let i = 0; i < 3; i++) box(g, -3, -7 + i * 3, 5 + (i % 2), 1, metal);
  tile(g, -3, -12, 6, 4, steel);
}
function fabric(g, m, dye, length = 5) {
  tile(g, -7, -5, 14, 9 + length, dye, cream);
  box(g, -5, 1 + length, 10, 1, cream);
  box(g, -4, -3, 1, 3 + length, cream);
  for (let i = -5; i < 6; i += 2) box(g, i, 3 + length, 1, 2 + sin(m.t * tau + i), tan);
}
export const chores = {
  soap(g) {
    bottle(g, rose);
    stick(g, 0, -9, 0, -12, sky, 1);
    line(g, -4, -12, 2, -12, sea, 2);
  },
  dirty(g) {
    kitchen.plate(g);
    for (let i = -2; i < 3; i++) box(g, i * 2, -4 + (i % 2), 2, 1, i % 2 ? green : chestnut);
  },
  spatula: (g) => kitchen.turner(g),
  sponge(g) {
    tile(g, -5, -4, 11, 7, gold, cream);
    box(g, -4, 1, 9, 1, green);
    box(g, -2, -1, 2, 1, tan);
  },
  spray(g) {
    bottle(g, blue);
    tile(g, -6, -12, 10, 4, red, cream);
    line(g, -3, -10, -4, -6, red, 2);
  },
  bucket(g) {
    disk(g, 0, 3, 6, 6, metal);
    tile(g, -7, 3, 15, 12, sea, sky);
    disk(g, 0, 4, 7, 3, metal);
    oval(g, 0, 4, 6, 2, blue);
    line(g, -4, 8, -4, 12, sky);
  },
  mop: (g, m) => metalBrush(g, m, true),
  broom: (g, m) => metalBrush(g, m, false),
  duster(g, m) {
    stick(g, 0, 2, -1, -10, wood);
    for (let i = 0; i < 5; i++) {
      const dx = 2 * sin(i * 1.4 + tau * m.t) - 2;
      disk(g, dx, -8 - 2 * i, 4, 3, i % 2 ? rose : lilac);
    }
  },
  dustpan(g) {
    stick(g, 0, -3, -1, 2, sea);
    tile(g, -4, 1, 13, 5, blue, sky);
    line(g, -4, 0, 6, 0, sea, 2);
  },
  cushion(g) {
    tile(g, -9, -10, 19, 15, sea, sky);
    tile(g, -7, -8, 15, 11, green, leaf);
    disk(g, 0, -3, 2, 2, gold);
  },
  toolbox(g) {
    tile(g, -4, -7, 8, 7, shade);
    tile(g, -10, -4, 20, 12, red, rose);
    box(g, -9, 0, 18, 1, chestnut);
    for (const i of [-5, 4]) tile(g, i, -1, 4, 5, steel);
  },
  torch(g) {
    tile(g, -6, -3, 11, 6, red, honey);
    tile(g, 4, -5, 5, 10, metal, cream);
    box(g, 7, -4, 2, 8, gold);
  },
  screw(g) {
    stick(g, 0, 2, -1, -7, steel, 1);
    tile(g, -4, -9, 6, 4, metal, steel);
  },
  driver(g) {
    stick(g, 2, 1, -1, -13, steel, 1);
    stick(g, 2, 2, 0, -4, red, 3);
    box(g, -3, -14, 4, 2, metal);
  },
  rag,
  wrench(g) {
    stick(g, 1, 3, -4, -9, metal, 2);
    disk(g, -5, -10, 4, 4, steel);
    box(g, -7, -14, 4, 5, ink);
    box(g, -6, -14, 2, 3, metal);
    box(g, -4, -8, 2, 1, snow);
  },
  wire(g, m) {
    line(g, -7, 1, -4, -5, red, 2);
    line(g, -4, -5, 4, -6, red, 2);
    line(g, 4, -6, 6, -6 + sin(m.t * tau), gold, 2);
  },
  pliers(g, m) {
    for (const i of [-1, 1]) {
      const k = i * (3 + 1.5 * sin(m.t * tau * 2));
      stick(g, 0, -4, k, -10, steel, 1);
      stick(g, -k, 3, 0, -4, red, 2);
    }
    disk(g, 0, -4, 2, 2, metal);
  },
  tape(g) {
    disk(g, -1, -4, 5, 5, blue);
    disk(g, -1, -4, 3, 3, steel);
    box(g, 1, 0, 8, 2, blue);
  },
  gear: cog,
  nail(g) {
    stick(g, 0, 3, 0, -6, steel, 1);
    box(g, -3, -7, 7, 2, metal);
  },
  hammer(g) {
    stick(g, 1, 4, -2, -11, wood);
    tile(g, -9, -13, 14, 6, metal, steel);
    box(g, -9, -12, 2, 4, steel);
    line(g, 3, -9, 7, -7, steel, 2);
  },
  pen(g) {
    stick(g, 0, 3, 3, -9, blue, 1);
    box(g, 2, -10, 3, 2, gold);
    line(g, -1, 4, 0, 2, ink);
  },
  clipboard: (g) => paper(g, wood),
  can(g) {
    tile(g, -3, -8, 7, 11, metal, steel);
    box(g, -1, -10, 3, 2, red);
    line(g, 0, -10, -7, -11, red);
  },
  filter(g) {
    tile(g, -6, -9, 13, 10, steel);
    for (let i = -4; i < 6; i += 2) box(g, i, -7, 1, 6, metal);
  },
  oilcan(g) {
    bottle(g, red);
    stick(g, -1, -7, -10, -11, steel, 1);
  },
  laundry(g, m) {
    for (let i = 0; i < 5; i++) tile(g, -8 + (i % 3), -10 + i * 2, 16, 6, [cream, sea, gold, rose, sky][i]);
    box(g, -6, -9, 2, 8, cream);
    box(g, 6, -2, 2, 7 + 2 * sin(tau * m.t), blue);
  },
  shirt(g, m) {
    tile(g, -6, -8, 13, 14, sea, sky);
    for (const i of [-1, 1]) tile(g, i * 8 - 2, -7, 6, 7 + sin(tau * m.t) * i, sea, sky);
    disk(g, 0, -8, 3, 2, cream);
    box(g, -4, 3, 8, 1, cream);
  },
  jeans(g) {
    tile(g, -6, -8, 12, 6, blue, sky);
    tile(g, -6, -4, 6, 13, blue);
    tile(g, 0, -4, 6, 13, blue);
    box(g, -1, -7, 2, 1, gold);
  },
  scoop: (g) => kitchen.ladle(g),
  rope(g, m) {
    disk(g, 0, -3, 5, 5, wood);
    disk(g, 0, -3, 3, 3, tan);
    line(g, 2, 0, 13, 4 * sin(m.t * tau), tan, 2);
  },
  peg(g) {
    stick(g, -2, 2, -1, -7, wood, 1);
    stick(g, 1, 2, 1, -7, tan, 1);
    box(g, -3, -4, 6, 1, metal);
  },
  sock(g, m) {
    tile(g, -3, -5, 7, 11, cream, red);
    tile(g, -2, 2, 10, 6, sky);
    box(g, 4, 3, 2, 4, blue);
  },
  towel: (g, m) => fabric(g, m, blue),
};
