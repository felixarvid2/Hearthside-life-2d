// Sprite units are pixels at the ordinary world zoom. Feet are anchored to
// the ground, the spine rises above them and a mounted rider follows the
// saddle. Near and far legs have different timing and light.
import { hashString } from '../src/sim/context';
const ink = '#492938',
  milk = '#fff0c9',
  shine = '#fff6d8',
  brick = '#aa5141',
  flax = '#ffb549';
const coats = [
  ['#fbecd3', '#d7ad90', '#fff6cf'],
  ['#ebb579', '#b37351', '#fbd89b'],
  ['#ad6047', '#77384a', '#ed9660'],
  ['#72424a', '#4d2e3e', '#b77456'],
  ['#9392a4', '#646477', '#bfbbc1'],
  ['#f5d992', '#cb876a', '#fff3b2'],
];
function pencil(g) {
  const r = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  function round(x, y, w, h, c, glow, shadow) {
    r(x + 2, y, w - 4, h, ink);
    r(x + 1, y + 1, w - 2, h - 2, ink);
    r(x, y + 2, w, h - 4, ink);
    r(x + 2, y + 1, w - 4, h - 2, c);
    r(x + 1, y + 2, w - 2, h - 4, c);
    if (glow) r(x + 2, y + 1, w - 4, 1, glow);
    if (shadow) {
      r(x + 2, y + h - 3, w - 4, 2, shadow);
      r(x + 1, y + h - 4, 1, 2, shadow);
    }
  }
  function line(x, y, X, Y, w, c) {
    const steps = Math.max(1, Math.ceil(Math.abs(x - X)), Math.ceil(Math.abs(y - Y)));
    for (let i = 0; i <= steps; i++) r(x + ((X - x) * i) / steps, y + ((Y - y) * i) / steps, w, w, c);
  }
  return { r, round, line };
}
function chicken(p, a, t, age, step, blink, rest, graze, front, back) {
  const { r, round, line } = p,
    chick = age < 2 && a.index > 0;
  const [light, dark, high] = coats[chick ? 5 : [1, 0, 2, 4, 0, 5, 3, 2][a.index % 8]];
  const bob = Math.round(Math.abs(step) * 1.5);
  const x = front ? 0 : 4,
    y = (chick ? -9 : -14) - bob + (rest ? 2 : 0);
  if (!rest) {
    for (const dir of [-1, 1]) {
      const foot = (chick ? 1 : 2) * dir + Math.round(1.7 * step * dir);
      const u = Math.min(0, Math.round(step * dir * 2));
      line(dir * 2, -4 - bob, foot, u - 1, 2, ink);
      r(foot + 1, -3, 1, 3 + u, flax);
      r(foot, u, 4, 1, ink);
      r(foot + 1, u - 1, 3, 1, flax);
    }
  }
  if (!chick) {
    const f = Math.round(Math.sin(3 * t));
    line(-4, -7 - bob, -8, -11 - bob + f, 4, ink);
    line(-3, -8 - bob, -7, -10 - bob + f, 2, dark);
    r(-9, -12 - bob + f, 2, 4, ink);
    r(-8, -11 - bob + f, 2, 3, high);
  }
  const yb = (chick ? -8 : -11) + (rest ? 1 : 0) - bob;
  round(chick ? -5 : -7, yb, chick ? 10 : 14, chick ? 7 : 10, light, high, dark);
  const wing = a.task === 'care' ? Math.round(Math.sin(6 * t) * 2) : 0;
  if (!chick) {
    r(-5, yb + 3 + wing, 7, 3, dark);
    r(-4, yb + 6 + wing, 5, 1, dark);
    r(-5, yb + 3 + wing, 5, 2, high);
    r(-3, yb + 5 + wing, 4, 1, light);
  }
  const u = x + Math.round(graze * 3),
    v = y + Math.round(graze * (chick ? 4 : 8));
  if (!chick && !rest) {
    r(u - 2, v - 3, 6, 5, ink);
    r(u - 1, v - 4, 2, 4, ink);
    r(u + 2, v - 4, 2, 4, ink);
    r(u - 1, v - 2, 4, 2, '#ee5543');
    r(u + 2, v - 3, 1, 3, '#ff8361');
    r(u + 2, v + 6, 3, 3, ink);
    r(u + 3, v + 6, 1, 2, '#df4240');
  }
  round(u - 4, v, 9, chick ? 7 : 8, light, high, dark);
  if (back && front) return;
  const eye = blink || rest ? 1 : 2;
  r(u + (front ? 2 : 1), v + 3, eye === 1 ? 2 : 1, eye, ink);
  if (front) r(u - 2, v + 3, eye === 1 ? 2 : 1, eye, ink);
  const b = front ? u : u + 4;
  r(b, v + 4, front ? 2 : 4, 3, ink);
  r(b + 1, v + 5, front ? 1 : 3, 1, flax);
}
export function stockSprite(g, a, age, t, walking, u, v, rider) {
  const p = pencil(g),
    { r, line, round } = p,
    name = a.species;
  const horse = name === 'horse',
    cow = name === 'cow',
    goat = name === 'goat';
  const sheep = name === 'sheep',
    llama = name === 'llama',
    wool = llama || sheep;
  const front = Math.abs(u - v) < 0.43,
    back = u + v < -0.28;
  const seed = hashString(a.id);
  const rest = !walking && a.task === 'sleep';
  const gallop = horse && a.task === 'race';
  const time = t * (gallop ? 12.4 : horse ? 8 : goat ? 10.3 : 6.3) + (seed % 81) * 0.1;
  const step = walking ? Math.sin(time) : 0,
    blink = (t + (seed % 5) * 0.53) % 3.87 < 0.12 && t > 0;
  const graze =
    !walking && a.task === 'graze'
      ? Math.max(0, Math.min(1, Math.sin(t * (name === 'hen' ? 5.8 : 2.6)) * 0.82 + 0.64))
      : 0;
  const doze = rest ? Math.round(Math.cos(t * 2.35)) : 0;
  r(-7, 1, 15, 2, '#35253b40');
  r(-10, 0, 21, 2, '#41294c45');
  if (name === 'hen') {
    chicken(p, a, t, age, step, blink, rest, graze, front, back);
    return;
  }
  const opt = horse
    ? [2, 3, 4, 1][seed % 4]
    : cow
      ? 0
      : goat
        ? [1, 3, 2][seed % 3]
        : llama
          ? 5
          : a.index % 3
            ? 4
            : 0;
  const [c, d, h] = coats[opt],
    mark = cow ? [ink, brick, '#99523b', '#745046'][a.index % 4] : wool ? '#956757' : horse ? '#673547' : d;
  const small = (horse && age < 3) || goat || sheep;
  const steady = rest
    ? 0
    : walking
      ? Math.round(Math.abs(Math.cos(time)) * (gallop ? 3 : 2))
      : Math.round(Math.sin(t * 2.35));
  const up = horse ? 6 : llama ? 3 : 0;
  const base = (rest ? -3 : -8 - up) - steady + doze;
  const top = base - (horse ? 13 : 14);
  const span = front ? 8 : horse ? 15 : cow ? 13 : 11;
  if (small) g.scale(0.78, 0.78);
  r(-span - 1, -1, 2 * span + 3, 3, '#371d3340');
  function tail() {
    const dx = Math.round(Math.sin(3.2 * t + seed) * (horse ? 4 : 2)),
      x = front ? 0 : -span;
    if (wool || goat) {
      round(x - 4, top + 2 + dx, 6, 6, wool ? milk : c, h, d);
    } else {
      const end = x + (front ? 0 : -5) + dx,
        y = rest ? base - 4 : base + (horse ? 5 : 1);
      line(x - 1, top + 4, end, y - 3, horse ? 6 : 3, ink);
      line(x, top + 5, end + 1, y - 2, horse ? 4 : 1, horse ? mark : d);
      if (horse) line(x, top + 7, end + 2, y - 2, 2, '#8e4542');
      r(end, y - 1, 4, 4, ink);
      r(end + 1, y, 2, 2, mark);
    }
  }
  function legs(far) {
    for (const k of [-1, 1]) {
      const pace = walking
        ? Math.sin(time + (far ? Math.PI : 0) + (k > 0 ? (gallop ? 1.5 : Math.PI) : 0))
        : 0;
      const x = front ? k * (far ? 3 : 6) - 2 : k * (span - (horse ? 5 : 4)) - 2 + (far ? 2 : -1);
      const endY = (far ? -3 : 0) - Math.round(Math.max(0, pace) * (horse ? 5 : 3));
      const coat = far ? d : c;
      if (rest) {
        if (!far) round(x - 1, -6, 9, 6, coat, h, d);
        continue;
      }
      const dx = Math.round((front ? 1 : horse ? 6 : 3) * pace);
      const foot = x + dx,
        mid = Math.round((base + endY) / 2) - 2;
      const knee = x + Math.round(dx * 0.4) + k * (horse ? 2 : 1);
      line(x, base - 6, knee, mid - 2, 5, ink);
      line(knee, mid - 2, foot, endY - 4, 4, ink);
      line(x + 1, base - 5, knee + 1, mid - 1, 3, coat);
      line(knee + 1, mid - 1, foot + 1, endY - 4, 2, coat);
      r(foot, endY - 2, 5, 3, ink);
      r(foot + 1, endY - 2, 3, 1, far ? '#995856' : '#c08465');
      if (horse) r(foot + 1, endY - 5, 2, 2, k > 0 ? milk : d);
    }
  }
  function head() {
    const eye = blink || rest,
      hang = rest ? 0.84 : graze;
    const high = horse ? 11 : llama ? 13 : goat ? 6 : 5;
    const x = (front ? 0 : span - 1) + Math.round((front ? 0 : 6) * hang);
    const y =
      top -
      high +
      Math.round((high + 8 + up) * hang) +
      Math.round(step * 1.7) +
      (front && !back ? 4 : 0) +
      (rest ? -6 : 0);
    const face = sheep ? d : llama ? '#f8deb4' : c;
    const root = front ? 0 : span - 6;
    line(root - 4, top + 3, x - 4, y + 5, 10, ink);
    line(root - 3, top + 3, x - 3, y + 6, 8, face);
    line(root - 4, top + 4, x - 4, y + 5, 3, horse ? mark : d);
    if (horse) {
      for (let i = 0; i < 5; i++) {
        const v = i * 0.2;
        r(
          Math.round(x * (1 - v) + root * v) - 6,
          Math.round((y + 1) * (1 - v) + (top + 3) * v),
          4,
          6,
          i % 2 ? ink : mark,
        );
      }
    }
    for (const sign of [-1, 1]) {
      const xx = x + sign * (horse || llama ? 4 : 6) - 2;
      const extra = horse || llama ? 4 : goat ? 2 : 0;
      const twitch = sign === 1 && t > 0 && (t + (seed % 6)) % 3.3 < 0.26 ? 2 : 0;
      if (goat || cow) {
        line(x + sign * 3 - 1, y, x + sign * 5 - 1, y - (goat ? 6 : 3), 3, ink);
        line(x + sign * 3, y + 1, x + sign * 5, y - (goat ? 4 : 2), 1, milk);
      }
      round(xx, y - extra + 1 + twitch, 5, 5 + extra, sign < 0 ? d : face, h);
      r(xx + 2, y - extra + 2 + twitch, 1, extra + 1, '#e28d7e');
    }
    round(x - 6, y, 14, 12, face, h, d);
    if (horse || cow) r(x - 4, y + 1, 5, 3, mark);
    if (horse) r(x + 2, y + 1, 2, 8, shine);
    if (wool) for (let i = -1; i <= 1; i++) round(x - 2 + i * 4, y - 2 + (i ? 1 : 0), 6, 5, milk, shine, d);
    if (front && back) return;
    if (goat) {
      r(x + 1, y + 11, 4, 5, ink);
      r(x + 2, y + 11, 2, 4, milk);
    }
    const noseX = front ? x + 1 : x + 5,
      ny = y + 8;
    for (const j of front ? [-3, 4] : [3]) {
      r(x + j, y + 5, eye ? 3 : 2, eye ? 1 : 3, ink);
      if (!eye) r(x + j, y + 5, 1, 1, shine);
    }
    round(
      noseX - 5,
      ny,
      11,
      7,
      cow ? '#f4af9d' : horse ? '#cd8d6a' : '#ffe0ab',
      horse ? null : shine,
      '#c57962',
    );
    r(noseX - 2, ny + 2, 1, 2, ink);
    r(noseX + 2, ny + 2, 1, 2, ink);
    if (hang > 0.38) r(noseX, ny + 5, 4, 2, '#7cbb4b');
    if (rider) {
      r(x - 3, y + 7, 10, 2, '#366672');
      r(x - 3, y + 1, 2, 7, '#366672');
      r(x - 3, y + 7, 2, 2, flax);
    }
  }
  legs(true);
  if (!back) tail();
  if (front && back) head();
  if (cow) round(-7, base - 4, 10, 7, '#f3a292', null, '#d57067');
  round(-span, top, 2 * span + 1, base - top + 1, c, h, d);
  if (cow) {
    const patch = (x, y) => {
      r(x + 1, y, 5, 7, mark);
      r(x - 1, y + 1, 8, 4, mark);
      r(x + 2, y + 4, 5, 3, mark);
    };
    patch(-span + 3, top + 2);
    patch(front ? 1 : 3, top + 6);
    if (seed % 2) r(-3, top + 1, 4, 3, mark);
  }
  if (wool) {
    for (let i = -span + 3; i < span; i += 5) {
      round(i - 3, top - 2 + (i & 1), 7, 6, c, shine);
      r(i - 2, top + 2, 6, 3, c);
      r(i - 1, top + 6, 3, 1, h);
    }
  }
  if (goat) {
    r(-span + 2, top + 1, 5, 6, d);
    r(-span + 4, top + 3, 3, 5, d);
  }
  legs(false);
  if (back) tail();
  if (!front || !back) head();
  if (rider) {
    round(-8, top - 1, 16, 8, '#25898d', '#ffc363', '#24555d');
    r(-6, top - 2, 13, 4, ink);
    r(-5, top - 2, 11, 2, '#ab583f');
    rider(0, top - 1, step);
  }
  if (!walking && a.term && a.task === 'care') {
    const offset = Math.round((Math.sin(t * 3) + 1) * 1.7);
    for (let i = 0; i < 3; i++) {
      const x = 1 + i * 3,
        y = top - 1 - offset - (i % 2) * 2;
      r(x - 1, y, 3, 1, shine);
      r(x, y - 1, 1, 3, shine);
    }
  }
}
