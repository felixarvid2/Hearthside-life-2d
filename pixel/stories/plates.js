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
import { kitchen } from './props/kitchen';
export function menuArt(g, id) {
  g.imageSmoothingEnabled = false;
  g.save();
  g.translate(13, 17);
  oval(g, 0, 2, 11, 3, '#96543875');
  disk(g, 0, 0, 11, 4, sea);
  oval(g, 0, -1, 10, 3, snow);
  oval(g, 0, -1, 8, 2, sky);
  if (id === 'grilled-cheese') kitchen.toast(g);
  else if (id === 'pancakes') kitchen.stack(g);
  else if (id === 'veggie-stir-fry') {
    oval(g, 0, -3, 8, 4, green);
    for (let i = 0; i < 12; i++)
      oval(g, 6 * Math.cos(i * 1.35), -6 + (i % 5), 1.8, 1, [gold, leaf, red, honey][i % 4]);
  } else if (id === 'spaghetti') {
    for (let j = 0; j < 4; j++) disk(g, 0, -2 - j * 1.5, 8 - j, 2, gold);
    oval(g, -1, -7, 4, 2, red);
    box(g, 1, -10, 4, 2, green);
    box(g, -4, -7, 1, 5, red);
  } else if (id === 'roast-chicken') kitchen.roast(g);
  else if (id === 'lemon-salmon' || id === 'pan-fried-fish') {
    kitchen.fish(g);
    disk(g, 6, -5, 3, 3, gold);
    line(g, 6, -7, 6, -3, cream);
  } else if (id === 'rustic-bread') kitchen.loaf(g);
  else if (id === 'apple-pie') kitchen.pie(g);
  else if (id === 'berry-muffins') {
    tile(g, -5, -9, 10, 9, tan);
    disk(g, 0, -9, 6, 3, chestnut);
    g.translate(0, -3);
    kitchen.berries(g);
  } else if (id === 'celebration-cake') {
    tile(g, -7, -9, 14, 9, rose, cream);
    disk(g, 0, -9, 7, 3, snow);
    for (let i = -1; i <= 1; i++) {
      box(g, i * 4, -13, 1, 5, red);
      box(g, i * 4, -15, 1, 2, honey);
    }
  } else if (id === 'buttermilk-scones') {
    for (let i = -1; i <= 1; i++) disk(g, i * 5, -3 - 3 * (i === 0), 4, 3, tan);
  }
  g.restore();
}
