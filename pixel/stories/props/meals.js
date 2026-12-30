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
import { menuArt } from '../plates';
import { kitchen } from './kitchen';
export function drink(g, c = red) {
  tile(g, 3, -7, 6, 6, chestnut, cream);
  box(g, 5, -5, 2, 2, ink);
  tile(g, -5, -9, 10, 11, c, cream);
  disk(g, 0, -8, 5, 2, cream);
  oval(g, 0, -8, 3, 1, chestnut);
  box(g, -3, -5, 1, 5, rose);
}
export function bag(g, m) {
  tile(g, -6, -10, 12, 14, tan, cream);
  tile(g, -7, -12, 14, 4, wood, tan);
  tile(g, -4, -7, 8, 7, red, rose);
  box(g, -1, -5, 3, 2, gold);
  box(g, 3, -8, 1, 9, wood);
}
function glass(g, m) {
  tile(g, -4, -11, 9, 13, sky, snow);
  box(g, -3, m.t > 0.7 ? -4 : -7, 7, m.t > 0.7 ? 5 : 8, rose);
  line(g, -2, -9, -2, -1, snow);
  stick(g, 1, -6, 3, -14, red, 1);
}
function wallet(g) {
  tile(g, -6, -8, 12, 9, chestnut, wood);
  tile(g, -5, -10, 8, 5, green, leaf);
  tile(g, -6, -6, 13, 8, wood, tan);
  box(g, 2, -4, 4, 3, chestnut);
  box(g, 3, -3, 1, 1, gold);
}
function receipt(g, m) {
  const k = r(2 * sin(m.t * tau));
  tile(g, -4, -10, 8, 13, cream, snow);
  for (let i = 0; i < 4; i++) box(g, -3, -8 + 2 * i, 4 + (i % 2), 1, metal);
  box(g, k - 3, 1, 6, 2, snow);
}
function basket(g) {
  disk(g, 0, -7, 7, 6, wood);
  oval(g, 0, -7, 5, 4, ink);
  tile(g, -8, -6, 16, 10, tan, cream);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) box(g, i * 3 - 6 + (j % 2), -4 + 2 * j, 2, 1, wood);
  box(g, -7, -6, 14, 2, red);
  box(g, 4, -6, 2, 6, rose);
}
export const meals = {
  meal(g, m) {
    g.save();
    g.scale(0.71, 0.71);
    g.translate(-13, -18);
    menuArt(g, m.recipe || 'spaghetti');
    g.restore();
  },
  cup: (g) => drink(g),
  bag,
  glass,
  wallet,
  receipt,
  basket,
  crumb: (g) => disk(g, -1, -3, 2, 1, gold),
  crisp(g) {
    disk(g, -1, -4, 4, 3, gold);
    line(g, -3, -4, 0, -6, cream);
  },
  bar(g) {
    tile(g, -3, -9, 7, 12, chestnut, tan);
    box(g, -2, -3, 5, 6, red);
    box(g, -2, -2, 5, 1, cream);
  },
  wrapper(g, m) {
    tile(g, -5, -5, 10, 7, red, rose);
    for (let i = 0; i < 4; i++) box(g, i * 2 - 4, -6, 1, 2, cream);
    line(g, -3, -3, 2, -2, gold);
  },
  apple(g) {
    disk(g, 0, -4, 5, 4, red);
    box(g, -3, -6, 2, 2, rose);
    box(g, 0, -10, 1, 3, chestnut);
    line(g, 1, -8, 4, -10, green, 2);
  },
  tin(g) {
    tile(g, -5, -10, 11, 13, sea, sky);
    disk(g, 0, -9, 5, 2, metal);
    box(g, -3, -5, 7, 4, cream);
    disk(g, 0, -4, 2, 1, chestnut);
  },
  sugar: (g) => tile(g, -2, -5, 5, 5, snow, cream),
  coin(g, m) {
    disk(g, 0, -3, 3, 3, gold);
    box(g, 0, -4, 1, 3, chestnut);
    if (m.t < 0.4) cross(g, 2, -6, 1, snow);
  },
  bankcard(g) {
    tile(g, -6, -6, 12, 7, blue, sky);
    box(g, -3, -4, 2, 2, gold);
    box(g, 1, -2, 3, 1, cream);
  },
  order(g, m) {
    if (m.interaction === 'buyVendingDrink') glass(g, m);
    else if (m.interaction === 'buyPastry') kitchen.pie(g);
    else if (m.interaction === 'buySandwich') kitchen.toast(g);
    else drink(g, sea);
  },
  ice: (g) => tile(g, -3, -6, 6, 6, sky, snow),
  straw(g) {
    stick(g, 1, -9, -3, 5, rose, 1);
    line(g, 1, -8, 3, -10, red);
  },
  box(g) {
    tile(g, -8, -6, 16, 9, blue, sky);
    tile(g, -7, -8, 14, 5, cream);
    box(g, -5, -6, 5, 2, green);
    box(g, 1, -6, 4, 2, honey);
  },
  blanket(g, m) {
    const w = Math.min(11, Math.floor(Math.abs(m.x - m.l) / 2) + 3);
    tile(g, -w, -2, 2 * w, 11, cream, red);
    for (let i = -w + 2; i < w - 1; i += 3) box(g, i, 0, 1, 8, rose);
    for (let j = 1; j < 8; j += 3) box(g, -w + 1, j, 2 * w - 2, 1, red);
  },
  vase(g) {
    tile(g, -3, -10, 6, 9, sky, cream);
    disk(g, 0, -2, 5, 4, blue);
    box(g, -2, -4, 2, 4, sky);
    box(g, -4, -11, 9, 2, sea);
  },
  candle(g, m) {
    tile(g, -3, -10, 6, 12, cream, gold);
    box(g, 0, -12, 1, 3, chestnut);
    if (m.t > 0.38) {
      oval(g, 0, -13, 2, 3, honey);
      box(g, 0, -15, 1, 3, gold);
    }
  },
};
