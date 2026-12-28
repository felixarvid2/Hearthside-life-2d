// A 48-pixel launcher tile. Generate all the app resources with the same palette and hard pixel edges.
import { deflateSync } from 'node:zlib';
const paint = {
  s: 0x5bc6bb,
  r: 0x8cddd0,
  c: 0xe9ffe4,
  d: 0x3c3540,
  b: 0x317568,
  j: 0x219484,
  a: 0x89b94a,
  g: 0xc2dc56,
  t: 0x6ba341,
  y: 0xffdd6b,
  w: 0xffedc5,
  h: 0xe69d69,
  m: 0xa95645,
  e: 0xe35b5d,
  f: 0xff956b,
  p: 0xbc404f,
  l: 0x95e1dc,
  u: 0x3f8490,
  n: 0x67404a,
  k: 0xffffff,
};
const pixels = Array.from({ length: 48 }, () => Array(48).fill('s'));
function rect(x, y, width, height, key) {
  for (let i = y; i < y + height; i++)
    for (let j = x; j < x + width; j++) if (pixels[i] && j >= 0 && j < 48) pixels[i][j] = key;
}
function stamp(x, y, rows) {
  rows.forEach((s, i) =>
    [...s].forEach((a, j) => {
      if (a !== '.') rect(x + j, y + i, 1, 1, a);
    }),
  );
}
rect(0, 12, 48, 13, 'r');
for (const [x, y] of [
  [-1, 12],
  [36, 9],
  [7, 10],
  [28, 15],
])
  stamp(x, y, ['..ccc...', 'cccccc..', 'cccccccc']);
for (let i = 0; i < 10; i++) rect(0, 26 - i, i * 3, 2, i > 3 ? 'j' : 'b');
for (let i = 0; i < 10; i++) rect(48 - 3 * i, 18 + i, i * 3, 2, 'b');
rect(0, 28, 48, 20, 't');
rect(0, 31, 48, 9, 'a');
rect(7, 33, 34, 4, 'g');
for (const x of [6, 41]) {
  rect(x - 1, 24, 2, 9, 'n');
  for (let i = 0; i < 10; i++) rect(x - 1 - Math.floor(i / 2), 19 + i, 2 + Math.floor(i / 2) * 2, 1, 'b');
  for (let i = 0; i < 9; i++) rect(x - 1 - Math.floor(i / 2), 18 + i, 1 + Math.floor(i / 2), 1, 'j');
}
for (let i = 0; i < 14; i++) rect(21 - (i >> 1), 34 + i, 6 + 2 * (i >> 1), 1, i % 4 === 0 ? 'h' : 'w');
rect(11, 33, 26, 2, 'b');
rect(12, 21, 24, 13, 'd');
rect(14, 22, 20, 10, 'h');
rect(14, 23, 18, 8, 'w');
rect(20, 25, 8, 9, 'd');
rect(21, 26, 6, 7, 'm');
rect(21, 26, 5, 6, 'h');
rect(25, 29, 1, 1, 'y');
for (const x of [15, 29]) stamp(x, 25, ['dddd', 'dkld', 'dlud', 'daad', 'mmmm']);
rect(30, 12, 6, 10, 'd');
rect(31, 13, 4, 8, 'm');
rect(31, 13, 4, 2, 'f');
for (let i = 0; i < 13; i++) {
  rect(23 - i, 9 + i, 2 + i * 2, 4, 'd');
  if (i >= 2) rect(25 - i, 9 + i, i * 2 - 2, 3, 'p');
  if (i >= 2) rect(25 - i, 9 + i, i * 2 - 2, 2, 'e');
  if (i >= 3) rect(25 - i, 9 + i, 2, 1, 'f');
}
for (let i = 0; i <= 7; i++) {
  rect(22 - i, 17 + i, 4 + i * 2, 2, 'h');
  if (i > 0) rect(23 - i, 18 + i, 2 + i * 2, 1, 'w');
}
stamp(20, 18, ['.pp..pp.', 'pfppeeep', 'pfeeeeep', '.peeeep.', '..peep..', '...pp...']);
for (const [x, y] of [
  [8, 35],
  [35, 33],
  [14, 38],
  [31, 41],
  [4, 29],
  [41, 37],
])
  stamp(x, y, ['.y.', 'yky', '.y.', 'btb']);
function uint(n) {
  const out = Buffer.alloc(4);
  out.writeUInt32BE(n >>> 0);
  return out;
}
function chunk(name, data) {
  const b = Buffer.concat([Buffer.from(name), data]);
  let crc = -1;
  for (const byte of b) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return Buffer.concat([uint(data.length), b, uint(~crc)]);
}
export function icon(size) {
  const buf = Buffer.alloc(size * (size * 3 + 1));
  for (let i = 0; i < size; i++)
    for (let j = 0; j < size; j++) {
      const color = paint[pixels[Math.floor((i * 48) / size)][Math.floor((j * 48) / size)]];
      buf.writeUIntBE(color, i * (size * 3 + 1) + j * 3 + 1, 3);
    }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', Buffer.concat([uint(size), uint(size), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(buf, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
