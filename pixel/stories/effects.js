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
import { perform } from './rig';
import { workAt } from './counter';
const limit = (x) => Math.max(0, Math.min(x, 1));
function steam(g, m) {
  const x = m.clip.left === '-' ? m.x - 6 : m.l + 5;
  const y = m.clip.left === '-' ? m.y : m.h;
  g.save();
  for (let i = 0; i < 3; i++) {
    const k = (i / 3 + m.t * 1.9) % 1;
    const u = x + i * 4 - 4 + sin(k * 9) * 1.6,
      v = y - 6 - k * 14;
    g.globalAlpha *= 0.79;
    line(g, u, v, u + sin(k * 9 + 1.5) * 1.7, v - 2, cream, 2);
    box(g, u + 1, v, 1, 1, snow);
  }
  g.restore();
}
function shower(colours, n = 6, spark = false) {
  return (g, m) => {
    const t = m.t,
      h = m.right;
    for (let i = 0; i < n; i++) {
      const f = (t * 2 + i / n) % 1;
      const x = h.x - 4 + sin(i * 4.6) * (3 + f * 7),
        y = h.y - 2 + (spark ? -13 * f : 12 * f * f);
      if (spark && i % 3 === 0) cross(g, x, y, 1, colours[i % colours.length]);
      else box(g, x, y, i % 2 ? 2 : 1, 2, colours[i % colours.length]);
    }
  };
}
function pour(c) {
  return (g, m) => {
    if (m.t < 0.3 || m.t > 0.77) return;
    const sx = m.x - 4,
      sy = m.y - 4;
    const ex = m.l,
      ey = m.h - 4;
    if (ey < sy) return;
    const len = limit((m.t - 0.28) * 9);
    for (let i = 0; i <= Math.ceil((ey - sy + 3) * len); i++) {
      const f = i / (ey - sy + 3);
      const x = sx + (ex - sx) * Math.sqrt(f);
      box(g, x, sy + i, 2, 2, c);
      if ((r(m.t * 24) + i) % 4 === 1) box(g, x, sy + i, 1, 1, cream);
    }
  };
}
// The pan keeps moving after take-off. Interpolate the actual contact
// points in the actor's ground frame and transform back for drawing.
function ballistics(m, start, end, dx, dy, height, right = false) {
  const point = (pose) => {
    const hand = right ? pose.right : pose.left;
    const a = pose.tilt,
      u = hand.x + dx,
      v = hand.y + dy + 9;
    return [pose.hipX + u * cos(a) - v * sin(a), pose.hipY - 9 + u * sin(a) + v * cos(a)];
  };
  if (m.t < start || m.t > end) {
    const hand = right ? m.right : m.left;
    return [hand.x + dx, hand.y + dy];
  }
  const at = (t) => {
    const a = perform(m.clip, t, m.age, m.seat);
    return point(m.target ? workAt(a, m.target) : a);
  };
  const [x0, y0] = at(start),
    [x1, y1] = at(end),
    f = (m.t - start) / (end - start);
  const x = x0 + (x1 - x0) * f + 4 * f * (1 - f) * (m.target ? 3 : right ? 14 : 16) - m.hipX,
    y = y0 + (y1 - y0) * f - 4 * height * f * (1 - f) - m.hipY + 9;
  return [x * cos(m.tilt) + y * sin(m.tilt), y * cos(m.tilt) - x * sin(m.tilt) - 9];
}
function flip(pancake) {
  return (g, m) => {
    const f = limit((m.t - 0.25) / 0.54);
    const [x, y] = ballistics(m, 0.25, 0.79, 10, -5, pancake ? 32 : 17);
    g.save();
    g.translate(r(x), r(y));
    g.rotate(tau * f);
    if (pancake) {
      disk(g, 0, 0, 6, 2, tan);
      line(g, -3, -1, 3, -1, cream);
    } else {
      tile(g, -6, -2, 12, 5, tan, cream);
      box(g, -5, 1, 9, 1, honey);
      box(g, 4, 0, 1, 2, gold);
    }
    g.restore();
  };
}
function leap(g, m, colors, fried) {
  const [cx, cy] = fried ? ballistics(m, 0.24, 0.8, -10, -3, 16, true) : [m.l, m.h - 6];
  for (let i = 0; i < 5; i++) {
    const f = limit((m.t - 0.22 - i * 0.03) / 0.49);
    const a = 4 * f * (1 - f);
    const x = cx + (i - 2) * (1 + 1.6 * a),
      y = cy - a * ((fried ? -3 : 10) + 4 * (i % 3));
    disk(g, x, y, 2, 1 + (i % 2), colors[i % colors.length]);
  }
}
import { pole } from './props/garden';
function fishing(g, m) {
  const [dx, dy] = pole(m),
    fx = m.clip.fx;
  const p = m.pond || { x: 32, y: -1 },
    t = m.t;
  const sx = r(m.x) + dx,
    sy = r(m.y) + dy;
  const k = fx === 'cast' ? limit((t - 0.18) * 2.1) : fx === 'bank' ? 1 - limit((t - 0.35) * 1.8) : 1;
  const x = sx + (p.x + sin(t * tau) * (fx === 'wake' ? 6 : 2) - sx) * k;
  const y =
    sy + (p.y + sin(t * tau * 2) * 0.75 - sy) * k + 5 * (1 - k) - (fx === 'cast' ? sin(k * Math.PI) * 14 : 0);
  const sag = 2 + 2 * sin(t * Math.PI);
  let a = sx,
    b = sy;
  for (let i = 1; i <= 8; i++) {
    const f = i / 8,
      u = sx + (x - sx) * f,
      v = sy + (y - sy) * f + sag * 4 * f * (1 - f);
    line(g, a, b, u, v, cream);
    a = u;
    b = v;
  }
  if (k === 1) {
    const l = 2 + ((t * 2) % 1) * 5;
    for (const dir of [-1, 1]) line(g, x + dir * l * 0.45, y + 2, x + dir * l, y, sky);
  }
  disk(g, x, y - 1, 2, 2, snow);
  box(g, x - 1, y - 3, 3, 2, red);
}
export const effects = {
  soil: shower([chestnut, wood, tan], 7),
  seed: shower([gold, cream, wood], 4),
  leaves: shower([honey, red, tan, leaf], 12, true),
  sprinkle(g, m) {
    const c = cos(m.twist),
      s = sin(m.twist),
      size = 0.65 + 0.35 * m.scale;
    const x = m.x + (11 * c + 5 * s) * size,
      y = m.y + (11 * s - 5 * c) * size;
    const dy = (9 - r(m.hipY) - sin(m.tilt) * x) / cos(m.tilt) - 9 - y;
    if (dy <= 1) return;
    for (let i = 0; i < 9; i++) {
      const f = (i / 9 + m.t * 3) % 1;
      box(g, x + f * (2 + 3 * sin(i * 3.1)), y + dy * f * f, 1, 2, i % 2 ? sky : blue);
    }
  },
  cast: fishing,
  float: fishing,
  wake: fishing,
  bank: fishing,
  stream(g, m) {
    const x = (m.x + m.l) * 0.5;
    for (let i = 0; i < 4; i++) {
      const y = (m.t * 3 + i / 4) % 1;
      line(g, x + cos(y * 8), m.y - 2 + y * 11, x, m.y + y * 11, i % 2 ? sky : snow, 2);
    }
  },
  lather(g, m) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * tau + m.t * tau;
      oval(g, (m.x + m.l) * 0.5 + 5 * cos(a), (m.h + m.y) * 0.5 - 2 + 3 * sin(a), 2, 2, i % 2 ? cream : sky);
    }
  },
  mist(g, m) {
    for (let i = 0; i < 8; i++) {
      const d = (m.t * 2 + i / 8) % 1;
      box(g, m.x - 6 - 10 * d, m.y - 10 + sin(i * 4) * 6 * d, 1, 1 + d, i % 3 ? sky : snow);
    }
  },
  beam(g, m) {
    g.save();
    g.translate(m.x, m.y);
    g.rotate(m.twist);
    for (let i = 0; i < 17; i++) line(g, 9 + i, -2 - i * 0.39, 9 + i, 2 + i * 0.39, '#fff6b04c');
    g.restore();
  },
  popToast(g, m) {
    const t = limit((m.t - 0.15) / 0.65);
    const h = t * (1 - t) * 4;
    g.save();
    g.translate(12 + 6 * h, -8 - h * 25);
    g.rotate((t - 0.5) * 0.8);
    tile(g, -5, -7, 10, 10, tan, cream);
    box(g, -3, -5, 6, 5, wood);
    g.restore();
  },
  steam,
  flip: flip(false),
  toss: flip(true),
  pour: pour(cream),
  oil: pour(gold),
  syrup: pour(chestnut),
  drop: shower([gold, cream, sky], 3),
  dust: shower([cream, snow, tan], 8),
  crumbs: shower([chestnut, tan, gold], 6),
  froth: shower([snow, sky, cream], 5, true),
  slice: shower([green, red, honey], 5),
  leaf: shower([green, leaf, pine], 5),
  zest: shower([gold, honey, cream], 6),
  ember: shower([honey, gold, red], 6, true),
  veggies: (g, m) => leap(g, m, [leaf, red, honey, gold], true),
  berries: (g, m) => leap(g, m, [red, rose, violet], false),
  noodle(g, m) {
    const len = m.h - m.y;
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < len; i++)
        box(
          g,
          m.x - 6 + j * 2 + ((m.l - m.x + 4) * i) / len + sin(i * 0.7 + m.t * 14 + j),
          m.y - 5 + i,
          1,
          2,
          j ? gold : cream,
        );
  },
  peel(g, m) {
    let x = m.l - 2,
      y = m.h;
    for (let i = 0; i < 8; i++) {
      const d = x + sin(i * 1.11 + m.t * 14) * 2;
      line(g, x, y, d, y + 1, honey, 2);
      x = d;
      y++;
    }
  },
  gleam(g, m) {
    for (let j = 0; j < 3; j++) {
      const v = (j * tau) / 3 + tau * m.t;
      cross(g, m.x + 9 * cos(v), m.y - 8 + 8 * sin(v), 1 + (j % 2), gold);
    }
  },
};
