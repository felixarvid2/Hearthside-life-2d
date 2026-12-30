import {ridgeHeight} from '../src/world/ridge'
import { startZ, boardZ, baseZ, runX, terrain, course } from '../src/world/downhill';
const ink = '#44283a',
  snow = '#fffce7',
  cream = '#ffecb9',
  amber = '#efaa4e',
  red = '#bc443d';
const flag = ['#248064', '#345cac', '#b44250'];
const mix = (a, b, t) => a + (b - a) * t;
export function elevation(s, loc) {
  if (loc.level !== 0 || s.journal?.square?.books.town?.t.site1 !== loc.lotId) return 0;
  return terrain(loc.x, loc.z)||ridgeHeight(loc.x,loc.z);
}
export const pixels = (g) => (x, y, w, h, c) => {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), w, h);
};
export function stripe(g, a, b, width, color) {
  const n = Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), 1);
  const pixel = pixels(g);
  for (let j = 0; j <= n; j++) {
    const u = j / n;
    pixel(mix(a[0], b[0], u) - width * 0.5, mix(a[1], b[1], u) - width * 0.5, width, width, color);
  }
}
export function inside(x, y, points) {
  let hit = false;
  for (let i = 0, k = points.length - 1; i < points.length; k = i++) {
    const [a, b] = points[i],
      [c, d] = points[k];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit;
  }
  return hit;
}
export function mountain(v, s, lot, add, t) {
  const g = v.ctx,
    p = pixels(g);
  const at = (x, z, h = 0) => v.project(x, z, terrain(x, z) + h);
  const strip = (x, z, w, d, c, edge) =>
    v.poly([at(x, z), at(x + w, z), at(x + w, z + d), at(x, z + d)], c, edge);
  const ground = (x, z) => v.project(x, z)[1];
  const hit = (grade, test) => v.hits.push({ test, p: { kind: 'piste', lotId: lot.id, grade } });
  // Rocky sides under a snow cap. Back-facing cameras see the cut bank.
  const edges = [
    [4.38, 4.38],
    [11.62, 11.62],
  ];
  const side = (a, b, base, shade, c) => {
    const q = [at(...a), at(...b), v.project(...b), v.project(...a)];
    const front = ground(...a) + ground(...b) > base;
    if (front) v.poly(q, shade, c);
  };
  const centre = 2 * ground(8, 6.8);
  const walls = () => {
    for (const x of [4.38, 11.62]) {
      for (let n = 0; n < 9; n++) {
        const z = 2.95 + n * 0.96;
        side([x, z], [x, z + 0.97], centre, n % 2 ? '#717994' : '#858da2', '#636b8c');
      }
    }
    side([4.38, 2.95], [11.62, 2.95], centre, '#6b738d', '#595a7c');
  };
  const a = 4.38,
    b = 11.62;
  strip(a, 2.95, b - a, baseZ - 2.95, '#d7e9ef', '#a2bbc6');
  for (let j = 0; j < 20; j++) {
    const h = (baseZ - 2.95) / 20,
      z = 2.95 + j * h;
    strip(a, z, b - a, h + 0.04, j % 3 === 0 ? '#d7e9ef' : '#eaf6ff');
    for (let i = 0; i < 5; i++) {
      const x = 4.48 + ((i * 97 + j * 53) % 660) / 100;
      const [u, w] = at(x, z + 0.1);
      p(u, w, 2 + (i % 4), 1, i % 2 ? '#afcddd' : '#fff');
    }
  }
  for (const x of [6.8, 9.24]) stripe(g, at(x, startZ), at(x, baseZ), 2, '#b4d5e0');
  strip(4.4, baseZ - 0.36, 7.2, 0.36, '#d9e8ef');
  for (let j = 0; j < 24; j++) strip(4.4 + 0.3 * j, baseZ - 0.36 + (j % 2) * 0.18, 0.3, 0.18, '#526880');
  walls();
  for (let grade = 1; grade <= 3; grade++) {
    const k = flag[grade - 1],
      centre = runX(grade);
    const job = s.journal.chapters.jobs.find((j) => j.lot === lot.id && j.descent?.grade === grade);
    const run = job?.descent,
      marks = run?.gates || course(grade, grade);
    const x0 = centre - 1.18;
    const outline = [at(x0, 3), at(x0 + 2.36, 3), at(x0 + 2.36, baseZ), at(x0, baseZ)];
    hit(grade, (x, y) => inside(x, y, outline));
    let prev;
    // The lift follows the same arc as the moving passenger.
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      const x =
        centre +
        (Math.floor(centre) + 0.5 - centre) * (1 - u) -
        0.98 * Math.min(1, Math.sin(Math.PI * u) * 3);
      const z = boardZ + (startZ - boardZ) * u;
      const [a, b] = at(x, z);
      const cable = at(x, z, 2.25 + Math.min(1, Math.sin(Math.PI * u) * 4) * 0.68);
      if (prev) stripe(g, prev, cable, 1, '#615068');
      prev = cable;
      if (i !== 0 && i !== 6 && i !== 12) continue;
      add(ground(x, z) - 2, () => {
        const h = b - cable[1],
          c = a - 5;
        p(c - 2, b - h, 4, h + 1, '#463042');
        p(c - 1, b - h + 1, 2, h - 2, '#956957');
        for (let j = 0; j < 4; j++) p(c - 5 + j * 3, b - h - 2, 3, 5, j % 2 ? '#613d49' : amber);
        p(c - 4, b - 4, 9, 6, '#675267');
        p(c - 3, b - 3, 7, 2, snow);
        if (i !== 0) return;
        p(c - 7, b - 42, 21, 15, ink);
        p(c - 6, b - 41, 19, 13, k);
        for (let n = 0; n < grade; n++) {
          const u = c + 2 - (grade - 1) * 3 + n * 6;
          p(u - 2, b - 36, 5, 3, snow);
          p(u - 1, b - 37, 3, 5, snow);
        }
        hit(grade, (x, y) => x > c - 7 && x < c + 14 && y > b - 42 && y < b - 27);
      });
    }
    for (const [i, m] of marks.entries()) {
      const x = centre + m.side * 0.88;
      const [a, b] = at(x, m.z);
      const done = m.result,
        active = run && i === run.next;
      const c = done === 'clean' ? '#478f68' : done ? '#a38c8b' : active ? '#e59b19' : k;
      add(ground(x, m.z) - 0.8, () => {
        if (m.jump) {
          const u = [
            at(x - 0.36, m.z + 0.11),
            at(x + 0.36, m.z + 0.11),
            at(x + 0.36, m.z - 0.31),
            at(x - 0.36, m.z - 0.31),
          ];
          v.poly(u, '#f3bf83', '#976563');
          p(a - 1, b - 4, 4, 3, snow);
          p(a, b - 5, 2, 1, snow);
        }
        for (const side of [-1, 1]) {
          const [u, w] = at(x + side * 0.35, m.z);
          p(u - 1, w - 15, 2, 16, ink);
          p(u, w - 13, 1, 7, cream);
          const wind = Math.round(1.3 * Math.sin(t * 5 + i));
          for (let j = 0; j < 6; j++) {
            p(u + j + 1, w - 15 + Math.round((wind * j) / 6), 1, 6, c);
          }
          if (done === 'clean') p(u + 2, w - 13, 3, 1, snow);
        }
        if (active) {
          const lift = Math.round(Math.sin(t * 5) * 1.5);
          for (let j = 0; j < 5; j++) p(a + j - 4, b - 23 + j + lift, 9 - j * 2, 1, j === 4 ? ink : amber);
        }
      });
    }
  }
}
// The hands, skis and board follow the actual turn, lift and vertical speed.
export function snowClip(r, t) {
  const chair = r.phase === 'lift';
  const carving = r.phase === 'down';
  const lean = r.turn,
    grab = r.sport === 1 && r.air > 0.21;
  const seated = chair || r.sport === 2;
  const f = carving ? Math.sin(r.units * 5.2) : 0;
  const foot = chair ? Math.sin(t * 4) * 1.2 : r.sport === 1 ? 2.3 : lean * 1.6;
  const bent = seated ? 3 : 2 + (r.crouch ? 4 : 0) + r.air * 4 + (r.slip ? 2 : 0);
  const reach = seated ? 8 : r.sport === 1 ? 14 : 10;
  const swing = carving ? (r.slip > 0 ? 4 * f : f * 2) : 0;
  return {
    down: bent,
    foot,
    tilt: chair ? 0 : lean * 0.16 + (r.crouch ? 0.17 : 0) + r.slip * 0.08,
    turn: lean * 0.4,
    head: lean * 2,
    x: grab ? 6 : reach + swing,
    y: grab ? -5 : seated ? -9 : -13 - swing - lean * 3,
    l: seated ? -5 : -reach + swing,
    h: seated ? -11 : -12 + swing + lean * 3,
    scene: -1,
    verb: 'slope',
    prop: '',
    sport: r.sport,
    seated,
    chair,
  };
}
export function snowKit(g, r, c, t, front) {
  const px = pixels(g);
  const panel = (x, y, w, h, c) => {
    px(x - 1, y - 1, w + 2, h + 2, ink);
    px(x, y, w, h, c);
  };
  if (!front) {
    if (c.chair) {
      px(-2, -65, 3, 37, ink);
      panel(-12, -27, 24, 24, '#7f5546');
      for (let i = 0; i < 4; i++) px(-11, -25 + i * 5, 22, 1, '#ca8452');
      panel(-15, -4, 30, 4, '#e1ae66');
    }
    if (!c.chair && r.sport === 2) {
      stripe(g, [-14, 4], [12, 2], 3, ink);
      stripe(g, [10, 2], [16, -4], 3, ink);
      panel(-11, -1, 22, 4, '#cf5e3d');
    }
    if (c.chair || r.sport === 2) return;
    const down = Math.round(c.foot);
    const board = r.sport === 1;
    for (const sign of board ? [0] : [-1, 1]) {
      const dy = sign * 2;
      stripe(g, [-15, dy + 2 + down], [15, dy + 2 - down], board ? 7 : 4, ink);
      stripe(g, [-14, dy + 2 + down], [14, dy + 2 - down], board ? 5 : 2, board ? '#317c95' : red);
      for (let i = -1; i <= 1; i++) px(10 + i, dy + 1 - down - i, 4, 1, amber);
    }
    if (r.phase === 'down' && r.air < 0.05) {
      for (let j = 0; j < 9; j++) {
        const a = (t * 4 + 0.3 * j) % 1;
        px(-10 - a * 13, 1 - a * 4 + (j % 3), 2, 2, snow);
      }
    }
  } else {
    if (c.chair) panel(-14, -10, 28, 2, '#d86147');
    else if (r.sport === 0) {
      for (const side of [-1, 1]) {
        const x = side < 0 ? c.l : c.x,
          y = side < 0 ? c.h : c.y;
        stripe(g, [x, y], [x - 7 + side * 2, 1], 2, ink);
        stripe(g, [x, y], [x - 7 + side * 2, 1], 1, '#c38f4e');
        px(x - 9 + side * 2, 0, 5, 2, ink);
      }
    } else if (r.sport === 2) stripe(g, [14, -2], [7, -9], 1, '#edc698');
  }
}
