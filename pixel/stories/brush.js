// Pixel primitives for hand-held tools. The local origin is the grip.
export const ink = '#492936',
  shade = '#804148',
  chestnut = '#a45236',
  wood = '#c57b43',
  tan = '#eda957';
export const green = '#339166',
  leaf = '#87c751',
  pine = '#226052',
  blue = '#469bc6',
  sea = '#2b767f';
export const cream = '#fff2ca',
  snow = '#fff8e4',
  gold = '#ffd164',
  honey = '#ea8633',
  red = '#d34641',
  rose = '#ff8d8a';
export const violet = '#935895',
  lilac = '#d49fdd',
  sky = '#a2e3e5',
  metal = '#70859a',
  steel = '#c0d0d5';
export const { round: r, sin, cos, PI } = Math;
export const tau = PI * 2;
export function box(g, x, y, w, h, c) {
  g.fillStyle = c;
  g.fillRect(r(x), r(y), Math.max(1, r(w)), Math.max(1, r(h)));
}
export function line(g, x, y, u, v, c, n = 1) {
  const len = Math.max(1, r(Math.max(Math.abs(u - x), Math.abs(v - y))));
  g.fillStyle = c;
  const bias = Math.floor(n / 2);
  for (let i = 0; i <= len; i++)
    g.fillRect(r(x + ((u - x) * i) / len) - bias, r(y + ((v - y) * i) / len) - bias, n, n);
}
export function stick(g, x, y, u, v, c, n = 2) {
  line(g, x, y, u, v, ink, n + 2);
  line(g, x, y, u, v, c, n);
}
export function oval(g, x, y, w, h, c) {
  const n = r(h);
  for (let j = -n; j <= n; j++) {
    const dx = r(w * Math.sqrt(1 - (j / (n + 0.22)) ** 2));
    box(g, x - dx, y + j, 2 * dx + 1, 1, c);
  }
}
export function disk(g, x, y, w, h, c) {
  oval(g, x, y, w, h, ink);
  oval(g, x, y, w - 1, h - 1, c);
}
export function tile(g, x, y, w, h, c, glint) {
  box(g, x + 1, y, w - 2, h, ink);
  box(g, x, y + 1, w, h - 2, ink);
  box(g, x + 1, y + 1, w - 2, h - 2, c);
  if (glint) box(g, x + 2, y + 1, w - 4, 1, glint);
}
export function cross(g, x, y, w, c) {
  box(g, x - w, y, 2 * w + 1, 1, c);
  box(g, x, y - w, 1, 2 * w + 1, c);
  box(g, x, y, 1, 1, snow);
}
export function heart(g, x, y, c = red) {
  box(g, x - 2, y - 2, 2, 2, c);
  box(g, x + 1, y - 2, 2, 2, c);
  for (let j = 0; j < 3; j++) box(g, x - 2 + j, y + j, 5 - 2 * j, 1, c);
  box(g, x - 1, y - 2, 1, 1, snow);
}
export function turn(g, theta, x = 0, y = 0) {
  g.translate(r(x), r(y));
  g.rotate(theta);
  g.translate(-r(x), -r(y));
}
