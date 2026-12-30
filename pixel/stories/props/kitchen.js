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
function slice(g, c, toast = false) {
  tile(g, -6, -9, 12, 11, chestnut);
  disk(g, 0, -8, 6, 3, chestnut);
  box(g, -4, -8, 9, 9, c);
  oval(g, 0, -8, 4, 2, c);
  for (let i = 0; i < 5; i++) box(g, -3 + ((i * 3) % 7), -8 + ((i * 5) % 8), 2, 1, toast ? wood : tan);
  if (toast) {
    box(g, -5, -3, 10, 2, honey);
    box(g, -3, -3, 9, 1, gold);
    box(g, 3, -2, 2, 2, gold);
  }
}
function pan(g, deep = false) {
  stick(g, 1, 0, -8, 0, chestnut, 2);
  disk(g, -10, deep ? -1 : -2, 7, deep ? 5 : 3, metal);
  oval(g, -10, deep ? -3 : -2, 6, 2, steel);
  oval(g, -10, deep ? -3 : -2, 5, 1, ink);
  line(g, -4, 0, -1, 0, tan);
}
function dish(g, c, food = cream) {
  disk(g, 0, -2, 8, 2, c);
  oval(g, 0, -3, 6, 1, food);
  box(g, -3, 0, 7, 1, steel);
}
function basin(g, c, inside) {
  disk(g, 0, -2, 7, 5, c);
  box(g, -6, -5, 13, 3, c);
  disk(g, 0, -5, 7, 2, cream);
  oval(g, 0, -5, 5, 1, inside);
  box(g, -6, -1, 12, 1, sky);
}
function herb(g) {
  stick(g, 0, 1, -1, -8, green, 2);
  for (let i = -1; i <= 1; i++) {
    oval(g, i * 3, -8 - Math.abs(i), 2, 3, pine);
    oval(g, i * 3, -9 - Math.abs(i), 1, 2, leaf);
  }
}
function pot(g, c, broth) {
  tile(g, -8, -8, 16, 11, c, cream);
  tile(g, -10, -6, 5, 4, metal);
  tile(g, 5, -6, 5, 4, metal);
  disk(g, 0, -7, 8, 3, steel);
  oval(g, 0, -7, 6, 2, broth);
  box(g, -6, -4, 2, 4, cream);
}
function wrist(g, c = wood) {
  stick(g, 1, 2, -3, -4, c);
  box(g, -3, -3, 1, 2, cream);
}
function ovenMitt(g) {
  tile(g, -4, -8, 8, 11, red, rose);
  tile(g, -6, -4, 5, 5, red);
  box(g, -3, 1, 6, 2, cream);
  box(g, -2, -6, 1, 4, rose);
}
function berries(g, x = 0, y = -5) {
  for (let j = 0; j < 4; j++) {
    const u = x + (j % 2) * 4 + (j < 2 ? -2 : -3),
      v = y + (j < 2 ? -3 : 0);
    disk(g, u, v, 2, 2, j % 2 ? red : violet);
    box(g, u - 1, v - 1, 1, 1, cream);
  }
  box(g, x - 1, y - 6, 3, 1, green);
}
export const kitchen = {
  bread(g) {
    slice(g, cream);
  },
  toast(g) {
    slice(g, tan, true);
  },
  knife(g) {
    stick(g, 2, 0, -3, -1, chestnut);
    tile(g, -13, -5, 11, 5, steel, snow);
    box(g, -11, -1, 8, 1, metal);
  },
  cheese(g) {
    tile(g, -6, -7, 12, 8, gold, cream);
    for (const [x, y] of [
      [-4, -3],
      [2, -5],
      [0, -2],
    ])
      box(g, x, y, 2, 2, honey);
  },
  pan: (g) => pan(g),
  wok: (g) => pan(g, true),
  turner(g) {
    wrist(g, red);
    stick(g, -3, -3, -7, -6, steel, 1);
    tile(g, -13, -10, 8, 6, metal, cream);
    for (let i = 0; i < 3; i++) box(g, -11 + i * 2, -8, 1, 3, steel);
  },
  fork(g) {
    stick(g, 1, 1, -6, -7, steel, 1);
    for (let j = -1; j < 2; j++) stick(g, -5, -6, -7 + j * 2, -9 - j * 1.5, cream, 1);
  },
  plate: (g) => dish(g, blue),
  bowl: (g) => basin(g, sea, tan),
  flour(g) {
    tile(g, -5, -10, 10, 13, cream, snow);
    box(g, -5, -8, 10, 3, red);
    line(g, -2, -1, 1, -4, wood);
    box(g, -1, -3, 2, 2, tan);
  },
  egg: (g) => disk(g, 0, -3, 3, 4, cream),
  jug(g) {
    tile(g, 3, -6, 6, 7, steel);
    box(g, 4, -4, 3, 3, ink);
    tile(g, -5, -8, 11, 11, sky, snow);
    box(g, -4, -4, 9, 5, cream);
    box(g, -7, -8, 6, 2, steel);
    box(g, -3, -7, 1, 6, snow);
  },
  whisk(g) {
    stick(g, 1, -4, -2, 4, chestnut);
    disk(g, -3, 6, 3, 4, steel);
    box(g, -4, 4, 1, 6, metal);
    box(g, -2, 4, 1, 6, metal);
  },
  ladle(g) {
    stick(g, 1, -3, -5, 5, metal, 1);
    disk(g, -6, 6, 4, 2, steel);
    oval(g, -6, 5, 3, 1, tan);
  },
  butter: (g) => tile(g, -4, -6, 9, 7, gold, cream),
  cake(g) {
    disk(g, 0, -3, 7, 3, chestnut);
    oval(g, 0, -4, 6, 2, tan);
    box(g, -2, -5, 4, 2, gold);
  },
  stack(g) {
    dish(g, sea);
    for (let i = 0; i < 3; i++) disk(g, 0, -5 - i * 2, 6, 2, tan);
    box(g, -2, -10, 4, 2, gold);
    box(g, 3, -9, 1, 6, chestnut);
  },
  jar(g) {
    tile(g, -4, -9, 8, 11, honey, gold);
    tile(g, -5, -12, 10, 5, red, rose);
    box(g, -3, -5, 6, 4, cream);
    box(g, -1, -4, 2, 2, green);
  },
  carrot(g) {
    stick(g, -2, -7, 3, 3, honey, 3);
    line(g, 2, 2, 5, 6, honey, 2);
    for (let i = -1; i <= 1; i++) line(g, -2, -7, -3 + i * 3, -12 + Math.abs(i), green, 2);
    line(g, -2, -5, 0, -2, tan);
  },
  pepper(g) {
    for (let i = -1; i <= 1; i++) disk(g, i * 2, -4 + (i % 2), 3, 4, red);
    box(g, -1, -10, 2, 3, pine);
    box(g, -3, -7, 1, 4, rose);
  },
  peeler(g) {
    wrist(g, green);
    stick(g, -3, -4, -7, -3, steel, 1);
    stick(g, -7, -3, -9, -8, steel, 1);
    stick(g, -9, -8, -5, -9, steel, 1);
  },
  leek: (g) => herb(g),
  sticks(g) {
    stick(g, 3, -3, -8, 6, wood, 1);
    stick(g, 3, -3, -4, 8, tan, 1);
  },
  lid(g) {
    disk(g, 0, -3, 8, 3, steel);
    tile(g, -3, -7, 6, 4, ink);
    line(g, -6, -3, -2, -3, snow);
  },
  pot: (g) => pot(g, red, sky),
  pasta(g) {
    for (let i = -2; i <= 2; i++) line(g, i + 2, 5, i * 2 - 3, -14 + (i % 2), i % 2 ? tan : gold, 2);
  },
  spoon(g) {
    stick(g, 1, -3, -4, 5, tan, 1);
    disk(g, -5, 6, 2, 3, wood);
    box(g, -6, 5, 2, 1, tan);
  },
  tomato(g) {
    disk(g, 0, -4, 5, 5, red);
    box(g, -3, -6, 1, 2, rose);
    box(g, -3, -9, 6, 2, green);
    box(g, 0, -11, 2, 2, pine);
  },
  mitten: (g) => ovenMitt(g),
  colander(g) {
    basin(g, metal, gold);
    for (let i = -3; i <= 3; i += 2) box(g, i, -2, 1, 1, ink);
    box(g, -10, -5, 4, 2, steel);
    box(g, 7, -5, 4, 2, steel);
  },
  tray(g) {
    tile(g, -9, -4, 18, 6, metal, steel);
    box(g, -7, -2, 14, 2, ink);
  },
  lemon(g) {
    disk(g, 0, -4, 5, 4, gold);
    box(g, -3, -6, 4, 2, cream);
    box(g, 2, -8, 4, 2, leaf);
  },
  brush(g) {
    wrist(g);
    tile(g, -7, -9, 6, 7, cream, tan);
    box(g, -6, -6, 5, 2, steel);
  },
  roast(g) {
    dish(g, steel, green);
    disk(g, 0, -6, 7, 4, chestnut);
    oval(g, -1, -7, 5, 2, wood);
    stick(g, 4, -5, 8, -9, cream, 2);
    disk(g, 3, -5, 3, 2, honey);
    box(g, 7, -10, 3, 2, snow);
  },
  timer(g, m) {
    disk(g, 0, -5, 5, 5, red);
    disk(g, 0, -5, 4, 4, cream);
    line(g, 0, -5, 3 * sin(m.t * tau), -5 - 3 * cos(m.t * tau), ink);
    box(g, -1, -12, 2, 2, metal);
  },
  probe(g) {
    stick(g, 0, -3, -4, 7, steel, 1);
    tile(g, -3, -8, 5, 9, sky, snow);
    box(g, -2, -6, 3, 2, ink);
  },
  cloth(g, m) {
    tile(g, -5, -4, 11, 9, sky, cream);
    box(g, -4, 3, 8, 1, blue);
    box(g, 3, -1, 3, 8 + r(sin(m.t * tau)), sea);
  },
  fish(g) {
    disk(g, -1, -4, 6, 3, blue);
    oval(g, -1, -3, 4, 1, sky);
    for (let d = -1; d < 2; d += 2) line(g, 4, -4, 8, -4 + d * 3, sea, 2);
    box(g, -5, -5, 2, 1, snow);
    box(g, -4, -5, 1, 1, ink);
  },
  grater(g) {
    tile(g, -4, -12, 8, 5, ink);
    tile(g, -5, -9, 10, 12, steel, snow);
    for (let i = 0; i < 9; i++) box(g, -3 + (i % 3) * 2, -6 + Math.floor(i / 3) * 3, 1, 1, metal);
  },
  tongs(g, m) {
    for (let i = -1; i <= 1; i += 2) stick(g, 2, 1, -10, -5 + i * (2 + sin(tau * 2 * m.t)), steel, 1);
    tile(g, -2, -3, 6, 5, red);
  },
  fan(g) {
    wrist(g);
    disk(g, -5, -8, 6, 5, red);
    for (let i = -2; i <= 2; i++) line(g, -3, -4, -4 + i * 2, -11 + Math.abs(i), gold);
  },
  dough: (g) => disk(g, 0, -4, 7, 4, cream),
  roller(g) {
    stick(g, 3, 0, -15, 0, wood);
    tile(g, -13, -4, 12, 9, tan, cream);
  },
  loaf(g) {
    disk(g, 0, -4, 8, 5, wood);
    oval(g, 0, -5, 7, 3, tan);
    for (let i = -1; i <= 1; i++) line(g, i * 4, -7, i * 4 - 2, -4, cream);
  },
  berries: (g) => berries(g),
  sieve(g) {
    stick(g, 0, 0, -8, -3, tan);
    disk(g, -8, -4, 6, 3, steel);
    oval(g, -8, -5, 5, 2, cream);
    line(g, -9, -3, -8, -2, metal);
  },
  pie(g) {
    dish(g, metal);
    disk(g, 0, -5, 7, 3, tan);
    box(g, -4, -7, 9, 3, red);
    for (let i = -3; i < 5; i += 3) line(g, i, -7, i + 1, -5, gold);
  },
};
