import { avatar } from '../figures';
import { currentOutfit, outfitFor } from '../../src/characters/outfits';
import { perform } from './rig';
import { drawPerformance } from './actor';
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
} from './brush';
const scales = { baby: 0.64, toddler: 0.7, child: 0.8, teen: 0.92, youngAdult: 1, adult: 1, elder: 0.94 };
function studio(g, theme, outdoor) {
  if (outdoor) {
    box(g, 0, 0, 154, 90, '#99d6dc');
    for (const [x, y, w] of [
      [15, 14, 24],
      [125, 17, 28],
      [84, 6, 9],
    ]) {
      tile(g, x, y, w, 4, cream);
      box(g, x + 3, y - 3, w - 7, 5, cream);
    }
    for (let i = 0; i < 15; i++) oval(g, i * 12, 56, 17, 10 + (i % 4) * 3, i % 2 ? green : pine);
    box(g, 0, 55, 154, 35, '#9bca6e');
    for (const x of [0, 20, 129, 150]) {
      box(g, x - 1, 18, 6, 46, chestnut);
      box(g, x, 32, 2, 31, wood);
      disk(g, x, 20, 13, 22, green);
      oval(g, x - 3, 13, 9, 13, leaf);
      oval(g, x + 2, 25, 6, 10, green);
    }
    for (let i = 0; i < 41; i++) {
      const x = (i * 57 + 10) % 154,
        y = 62 + ((i * 37 + 4) % 25);
      box(g, x, y, 3, 1, i % 2 ? leaf : green);
      if (i % 4 === 0) cross(g, x + 1, y - 2, 1, i % 3 ? cream : rose);
    }
  } else {
    box(g, 0, 0, 154, 90, '#efcd98');
    for (let i = 0; i < 16; i++) {
      box(g, i * 10, 0, 1, 55, '#dcb785');
      box(g, i * 10 + 1, 0, 1, 55, '#fce0ac');
    }
    box(g, 0, 55, 154, 6, shade);
    box(g, 0, 56, 154, 3, wood);
    box(g, 0, 61, 154, 29, tan);
    for (let i = 0; i < 5; i++) {
      box(g, 0, 61 + i * 7, 154, 1, wood);
      box(g, 0, 62 + i * 7, 154, 1, '#ffd582');
      for (let j = 0; j < 4; j++) box(g, (i % 2) * 18 + 41 * j, 61 + i * 7, 1, 7, wood);
    }
    tile(g, 9, 10, 31, 34, wood, tan);
    tile(g, 12, 13, 25, 27, sky);
    box(g, 13, 31, 23, 8, leaf);
    for (let i = 0; i < 4; i++) oval(g, 16 + 6 * i, 34, 3, 4, green);
    box(g, 23, 14, 2, 25, cream);
    box(g, 13, 25, 23, 2, cream);
    tile(g, 6, 41, 37, 5, chestnut, tan);
    tile(g, 114, 19, 32, 5, wood, tan);
    for (let i = 0; i < 3; i++) {
      const x = 117 + i * 10;
      tile(g, x, 10 - i, 8, 10 + i, [red, sea, honey][i]);
      tile(g, x, 8 - i, 8, 4, chestnut, tan);
      box(g, x + 2, 14, 4, 3, cream);
    }
    if (['stove', 'meals'].includes(theme)) {
      tile(g, 121, 37, 40, 26, sea, sky);
      tile(g, 118, 35, 41, 6, cream, snow);
      tile(g, 124, 43, 24, 17, green);
      box(g, 134, 46, 5, 2, gold);
      for (let i = 0; i < 2; i++) {
        tile(g, 126 + 9 * i, 29, 8, 7, i ? blue : red, snow);
        box(g, 126 + 9 * i, 33, 8, 1, cream);
      }
    } else {
      tile(g, 119, 51, 19, 13, chestnut, tan);
      for (let i = 0; i < 7; i++) disk(g, 128 + 9 * sin(i), 39 + 7 * cos(i), 4, 7, i % 2 ? green : leaf);
    }
  }
}
export function paintStage(canvas, p, clip, age, time, back = false) {
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  const flags = clip.scene.flags;
  studio(g, clip.scene.book.id, flags.includes('O'));
  const outfit = flags.includes('W')
    ? outfitFor(p, 'work')
    : flags.includes('A')
      ? outfitFor(p, 'athletic')
      : currentOutfit(p);
  const seated = flags.includes('S');
  const scale = scales[age] || 1;
  const a = perform(clip, time, age, seated);
  const mood = time > 0.74 && time < 0.8 ? 'sleep' : flags.includes('J') ? 'joy' : '';
  const fig = avatar(p.appearance, outfit, 0, back, false, false, mood, age);
  g.save();
  g.translate(76, 74);
  g.scale(scale, scale);
  oval(g, 0, 2, 14, 3, '#7e514970');
  if (seated && age !== 'baby') {
    for (const i of [-1, 1]) tile(g, 8 * i - 2, -12, 4, 14, chestnut);
    tile(g, -12, -29, 24, 20, wood, tan);
    tile(g, -13, -10, 26, 6, sea, sky);
  }
  drawPerformance(g, fig, p, a, outfit, back);
  if (back && seated && age !== 'baby') tile(g, -11, -19, 22, 12, wood, tan);
  g.restore();
}
