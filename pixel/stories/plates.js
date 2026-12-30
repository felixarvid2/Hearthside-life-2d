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

export function tableItem(g, it, x, y, now, still) {
  g.save();
  g.translate(x, y);
  const t = still ? 0 : (now - it.createdAt) * 1.6;
  if (it.kind === 'mess') {
    if (it.recipeId === 'crumbs') {
      for (let i = 0; i < 14; i++) {
        const u = ((i * 17) % 19) - 9,
          v = ((i * 15) % 7) - 3;
        box(g, u, v, 2, 2, chestnut);
        box(g, u, v, 1, 1, gold);
      }
    } else {
      const water = it.recipeId === 'puddle';
      for (let i = -1; i < 2; i++)
        oval(g, i * 6, i - 1, 6 - Math.abs(i), i === 0 ? 4 : 2, water ? '#78d8eea0' : '#a44b32ce');
      box(g, -6, -2, 4, 1, water ? snow : tan);
      box(g, 3, -4, 4, 1, water ? sky : honey);
      if (water) cross(g, 3 + r(4 * cos(t)), -1, 1, snow);
    }
  } else if (it.kind === 'dishes') {
    for (let i = 0; i < Math.min(4, it.portions); i++) {
      g.save();
      g.translate(i % 2, -i * 2);
      kitchen.plate(g);
      for (let k = 0; k < 4; k++) box(g, -5 + k * 3, -4 + (k % 2), 2, 1, k % 2 ? chestnut : red);
      g.restore();
    }
    stick(g, 0, -2, 8, -6, metal, 1);
  } else if (it.kind === 'gift') {
    tile(g, -8, -13, 16, 14, red, rose);
    tile(g, -9, -14, 18, 5, rose, cream);
    box(g, -1, -13, 3, 13, gold);
    box(g, -7, -7, 14, 2, gold);
    for (const dir of [-1, 1]) disk(g, dir * 3, -15, 3, 2, gold);
    cross(g, -5, -16 + sin(t) * 2, 1, cream);
  } else if (it.kind === 'fish') {
    for (let i = 0; i < Math.min(3, it.portions); i++) {
      g.save();
      g.translate((i % 2) * 4 - 2, -i * 3);
      kitchen.fish(g);
      g.restore();
    }
  } else {
    g.save();
    g.scale(0.83, 0.83);
    g.translate(-13, -17);
    menuArt(g, it.recipeId);
    g.restore();
    if (now >= it.spoilsAt) {
      for (let i = 0; i < 3; i++) box(g, -6 + i * 5 + cos(t * 3 + i), -10 + sin(t * 3 + i) * 3, 2, 1, pine);
    } else if (now - it.createdAt < 32) {
      for (let i = -1; i < 2; i++) {
        const f = (((t * 0.19 + (i + 1) / 3) % 1) + 1) % 1;
        const u = i * 5 + sin(f * 9);
        line(g, u, -8 - f * 10, u + 1, -10 - f * 10, '#fff6d8bc');
      }
    }
  }
  g.restore();
}
