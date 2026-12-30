// Stage-relative pixel accessories. Wings and capes sit behind the actor.
// The mask follows the head transform, including the lean of a hand action.
const shades = [
  ['#285369', '#318b97', '#69d8ba', '#bcffe4'],
  ['#6b3446', '#b35d41', '#ec9852', '#ffdb83'],
  ['#4c325e', '#7c559e', '#b589db', '#ffd3f8'],
  ['#27365a', '#4c64a8', '#75acff', '#c4efff'],
  ['#762f57', '#b43c67', '#f57b9d', '#ffd7c3'],
  ['#875133', '#c28e37', '#f5d960', '#fcffb9'],
];
const ink = '#422c42',
  milk = '#fff4cc',
  white = '#fffcde',
  r = Math.round,
  sin = Math.sin,
  cos = Math.cos;
function spot(g, x, y, w, h, c) {
  g.fillStyle = c;
  g.fillRect(r(x), r(y), w, h);
}
function ray(g, x, y, u, v, c, n = 1) {
  const len = Math.max(1, Math.ceil(Math.hypot(u - x, v - y)));
  for (let i = 0; i <= len; i++) spot(g, x + ((u - x) * i) / len, y + ((v - y) * i) / len, n, n, c);
}
function pix(g, lines, x, y, palette, flip = 1) {
  for (const [j, row] of lines.entries())
    for (let i = 0; i < row.length; i++) {
      const c = palette[row[i]];
      if (c) spot(g, x + i * flip, y + j, 1, 1, c);
    }
}
function glint(g, x, y, c) {
  spot(g, x - 1, y, 3, 1, c);
  spot(g, x, y - 1, 1, 3, c);
  spot(g, x, y, 1, 1, white);
}
function wing(g, side, b, t, closed) {
  const [edge, joint, tip, shine] = b;
  const f = (Math.sin(t * 10) + 1) * 0.5;
  const w = closed ? 7 : 13 + r(f * 7);
  const rise = closed ? 1 : 13 + r(f * 6);
  const x = side * 3,
    y = -15;
  const petal = (dx, dy, k) => {
    const ex = x + side * dx,
      ey = y + dy;
    for (let outline = 1; outline >= 0; outline--) {
      for (let i = 0; i <= 18; i++) {
        const u = i / 18,
          cx = x + (ex - x) * u,
          cy = y + (ey - y) * u;
        const h = r(Math.sqrt(Math.max(0, 1 - (u - 0.57) ** 2 / 0.25)) * k);
        spot(
          g,
          cx - outline,
          cy - h - outline,
          2 + 2 * outline,
          2 * h + 1 + 2 * outline,
          outline ? edge : u < 0.55 ? tip : shine,
        );
      }
    }
    ray(g, x, y, ex, ey, joint);
    for (let i = 1; i <= 3; i++) {
      let at = i * 0.22;
      ray(
        g,
        x + (ex - x) * at,
        y + dy * at,
        x + (ex - x) * (at + 0.13),
        y + dy * (at + 0.13) - Math.sign(dy) * r(k * 0.85),
        joint,
      );
    }
    spot(g, ex - side * 2, ey - 1, 2, 2, white);
  };
  g.save();
  g.globalAlpha *= 0.84;
  petal(r(w * 0.84), closed ? 5 : 7, closed ? 2 : 4);
  petal(w, -rise, closed ? 2 : 5);
  g.restore();
  if (!closed) glint(g, x + side * (w + 3), y - rise + 4 * sin(t * 4 + side), shine);
}
const ear = ['...00', '..0210', '..03210', '.023210', '01232210', '01122110', '01111110', '..11111'];
const snout = ['..000...', '.333300.', '33333330', '33330030', '.3330030', '..33330.', '...00...'];
function lupine(g, t, front, back, b, seat) {
  const e = [ink, '#865043', '#d0815d', '#f6c391'];
  if (!front && !seat) {
    let last = [-5, -8];
    for (let i = 0; i < 10; i++) {
      const x = -9 - i,
        y = -8 + 3 * sin(i * 0.36) - i * i * 0.085 + sin(t * 5) * i * 0.25;
      const w = 1 + r(3 * sin((Math.PI * i) / 10));
      ray(g, last[0] - w, last[1] - w, x - w, y - w, ink, 2 * w + 2);
      ray(g, last[0] - w + 1, last[1] - w + 1, x - w + 1, y - w + 1, i < 7 ? e[1] : e[3], w * 2);
      last = [x, y];
    }
  }
  if (!front) return;
  for (const d of [-1, 1]) {
    pix(g, ear, d * 7, -45 + r(sin(t * 4 + d) * 0.6), e, d);
    if (!back) {
      for (let j = 0; j < 4; j++)
        spot(g, d * 10 - (d === 1 ? 2 : 0), -30 + j * 2, 4 - (j % 2), 3, e[j & 1 ? 1 : 2]);
      ray(g, d * 4, -32, d * 9, -34, b[1], 1);
    }
  }
  if (!back) {
    pix(g, snout, -3, -26, e);
    spot(g, 1, -24, 3, 2, ink);
    spot(g, 1, -24, 1, 1, b[3]);
  }
}
export function magicalLook(g, b, form, t, front, m, seat, water, back, c) {
  const n = b.n,
    k = shades[n.hue] || shades[0],
    pulse = r(sin(t * 5) * 1.5);
  const pulseSize = (n.power??100)>0;
  if (!front) {
    if (form === 'fairy') {
      if (!seat && !water && !m.p.carriedBy && pulseSize && !n.landed && !c) g.translate(0, pulse - 3);
      for (const d of [-1, 1]) wing(g, d, k, t, n.landed || seat || water || !pulseSize);
    }
    if (form === 'wolf' && n.changed) lupine(g, t, false, back, k, seat);
    if (form === 'vampire' && !n.mask) {
      for (let i = 0; i < 20; i++) {
        const w = 13 + r(2 * cos(i * 0.28)),
          x = r(sin(i * 0.17 + t * 4) * (m.moving ? 3 : 1));
        spot(g, x - w, -22 + i, w * 2, 1, ink);
        if (i !== 19) spot(g, x - w + 1, -22 + i, 2 * w - 2, 1, i < 5 ? '#ae354d' : '#65243f');
        if (i > 10) spot(g, x - w + 2, -22 + i, 2, 1, k[1]);
      }
    }
    return;
  }
  const baby = m.p.lifeStage === 'baby';
  if (form === 'mermaid' && water) {
    if (m.act?.data?.stage === 'swim') fin(g, t, k, m.id === 'relaxInPool' ? 0.7 : 1);
    else for (const i of [-1, 1]) glint(g, i * 10, -19 + pulse, k[3]);
  }
  g.save();
  if (c && !baby) {
    g.translate(seat ? 0 : r(c.foot * 0.35), r((seat ? 2 : 0) + c.down * 0.5));
    g.rotate(c.tilt);
    g.scale(1 - Math.abs(c.turn) * 0.12, 1);
    g.translate(r(c.head * 0.75), r(c.head * 0.25));
  } else {
    g.translate(0, (seat ? 3 : 0) + (water ? 10 : 0) + (m.nod || 0));
  }
  if (form === 'wolf' && n.changed) lupine(g, t, true, back, k, seat);
  if (form === 'vampire' && !n.mask) {
    for (let d of [-1, 1]) {
      if (!back) spot(g, d * 2, -22, 1, 2, milk);
      const x = d * 12;
      spot(g, x - 2, -30, 4, 3, ink);
      spot(g, x - 1, -29, 2, 4, k[2]);
    }
    glint(g, 0, -16, k[2]);
    if (n.shade && !back) {
      for (const d of [-1, 1]) {
        spot(g, d * 5 - 4, -30, 9, 5, ink);
        spot(g, d * 5 - 3, -29, 7, 3, '#554468');
        spot(g, d * 5 - 2, -29, 2, 1, k[3]);
      }
      spot(g, -1, -29, 2, 2, ink);
    }
  }
  if (form === 'alien') {
    for (const d of [-1, 1]) {
      const tx = d * 7 + r(sin(t * 3 + d) * 2),
        ty = -44 + pulse;
      ray(g, d * 6, -37, tx, ty, ink, 2);
      spot(g, tx - 2, ty - 1, 5, 4, ink);
      spot(g, tx - 1, ty - 2, 3, 6, ink);
      spot(g, tx - 1, ty - 1, 3, 4, k[2]);
      spot(g, tx, ty, 2, 1, k[3]);
      if (!back) {
        if (!n.mark) {
          spot(g, d * 6, -25, 2, 1, k[1]);
          spot(g, d * 8, -26, 1, 1, k[2]);
        }
        if (n.mark === 1) {
          spot(g, d * 7, -26, 2, 2, k[3]);
          spot(g, d * 7, -26, 1, 1, k[1]);
        }
        if (n.mark === 2) glint(g, d * 7, -25, k[2]);
      }
    }
  }
  if (form === 'fairy' || form === 'plant') {
    for (const d of [-1, 1]) {
      const x = d * 10;
      ray(g, x, -27, x + d * 4, -32, ink, 2);
      ray(g, x, -26, x + d * 3, -30, k[2], 2);
      spot(g, x, -28, 2, 1, k[3]);
    }
    glint(g, -9, -34, k[2]);
  }
  if (form === 'witch') {
    for (let i = 0; i < 12; i++) {
      const w = i + 1,
        x = r(6 * (1 - i / 12) ** 2);
      spot(g, x - w, -50 + i, 2 * w, 1, ink);
      if (i) spot(g, x - w + 1, -50 + i, 2 * w - 2, 1, i > 9 ? k[2] : '#714577');
    }
    spot(g, -15, -38, 30, 3, ink);
    spot(g, -14, -37, 28, 1, '#91578b');
    glint(g, 5, -41, k[3]);
  }
  if (form === 'plant') {
    pix(
      g,
      ['..000.....', '..0230..00', '..02310030', '..02223320', '...013320.', '...00100..', '.....0....'],
      -4,
      -45,
      [ink, '#48804b', '#70ab55', '#c1eb6e'],
    );
    for (const d of [-1, 1]) ray(g, d * 5, -17, d * 11, -20, k[2], 2);
  }
  g.restore();
}
function fin(g, t, b, speed) {
  const f = t * 5 * speed;
  for (let i = 0; i < 14; i++) {
    const h = Math.max(1, r(4 - i * 0.25)),
      y = r(-4 + sin(i * 0.28 - f) * (1 + i / 6));
    spot(g, -1 - i, y - h, 3, 2 * h + 2, b[0]);
    spot(g, -1 - i, y - h + 1, 3, 2 * h, b[i % 4 === 0 ? 2 : 1]);
    if (i % 3 === 0) spot(g, -i, y - h + 1, 2, 1, b[3]);
  }
  const a = -4 + sin(3.64 - f) * 3;
  for (const d of [-1, 1]) {
    ray(g, -14, a, -19, a + d * 5, b[0], 3);
    ray(g, -14, a, -19, a + d * 5, b[2], 2);
    spot(g, -18, a + d * 4, 2, 1, b[3]);
  }
  spot(g, -19, -2, 7, 1, '#d9fffa');
  spot(g, -11, -1, 5, 1, '#aff7fd');
}
