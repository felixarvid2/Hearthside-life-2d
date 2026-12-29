// Paint directly into the same 2:1 pixel grid as the lot. Frames share their hit mask and thumbnail.
import { railPath } from '../src/life/evening';
export function gameTable(train, rotation, frame, dyes, layout) {
  const w = 82,
    h = 62,
    c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d'),
    ink = '#452735',
    wood = dyes?.body || '#b85f37';
  function point(a, b, y = 0) {
    const [x, z] = [
      [a, b],
      [b, -a],
      [-a, -b],
      [-b, a],
    ][rotation];
    return [Math.round(41 + x - z), Math.round(40 + (x + z) / 2 - y)];
  }
  function dot(x, y, col, width = 1, height = 1) {
    g.fillStyle = col;
    g.fillRect(x, y, width, height);
  }
  function layer(u, v, y, col) {
    for (let a = -u; a < u; a++) for (let b = -v; b < v; b++) dot(...point(a, b, y), col, 2);
  }
  for (const a of [-19, 19])
    for (const b of [-8, 8]) {
      const [x, y] = point(a, b);
      dot(x - 2, y - 14, ink, 5, 15);
      dot(x - 1, y - 14, wood, 3, 13);
      dot(x - 1, y - 2, '#ffd57b', 3, 2);
    }
  for (let i = 11; i <= 17; i++) layer(23, 11, i, i === 11 ? ink : i === 16 ? '#ffcd72' : wood);
  layer(23, 11, 18, ink);
  layer(22, 10, 18, '#e69652');
  layer(20, 8, 18, ink);
  layer(19, 7, 18, dyes?.detail || (train ? '#96c864' : '#238761'));
  if (train) {
    const path = layout ? railPath(layout.tiles, layout.alternate) : [];
    const rail = (t) => {
      if (!path.length) return point(Math.cos(t) * 16, Math.sin(t) * 5, 19);
      const n = (t / (Math.PI * 2)) * path.length,
        i = path[Math.floor(n) % path.length],
        j = path[Math.ceil(n) % path.length];
      const x = (i % 6) + ((j % 6) - (i % 6)) * (n % 1),
        z = Math.floor(i / 6) + (Math.floor(j / 6) - Math.floor(i / 6)) * (n % 1);
      return point(x * 6 - 15, z * 5 - 5, 19);
    };
    for (let i = 0; i < 120; i++) {
      const [x, y] = rail((i * Math.PI) / 60);
      dot(x, y, ink, 2, 2);
      dot(x, y, i % 4 ? '#ceb08a' : '#745344');
    }
    if (layout)
      for (let i = 0; i < 18; i++) {
        const n = +layout.stops[i];
        if (!n) continue;
        const [x, y] = point((i % 6) * 6 - 15, Math.floor(i / 6) * 5 - 5, 20);
        dot(x - 3, y - 5, n === 3 ? '#1a6257' : '#613739', 7, 6);
        dot(x - 2, y - 4, n === 2 ? '#211e36' : '#ffe6a7', 5, 4);
        dot(x - 4, y - 6, n === 1 ? '#e45b44' : '#7b7465', 9, 2);
      }
    if (!layout)
      for (const a of [-6, 5]) {
        const [x, y] = point(a, 0, 20);
        dot(x - 1, y - 4, '#714532', 2, 5);
        for (let k = 0; k < 4; k++)
          dot(x - 3 + k, y - 4 - k * 2, k % 2 ? '#1e644c' : '#32834a', 7 - 2 * k, 2);
      }
    const cars = ['#ffe063', '#459fde', '#e94434'].map((col, i) => [
      ...rail((frame / 32) * 2 * Math.PI + i * 0.52),
      col,
      i,
    ]);
    for (const [x, y, col, i] of cars.sort((a, b) => a[1] - b[1])) {
      dot(x - 3, y - 5, ink, 7, 6);
      dot(x - 2, y - 4, col, 5, 4);
      dot(x - 2, y - 4, '#fff4cd', 3, 2);
      if (i === 2) {
        dot(x, y - 8, ink, 2, 4);
        dot(x - 1, y - 8, ink, 4);
        dot(x + 1, y - 11, '#fffae4', 3, 2);
      }
    }
  } else {
    for (const a of [-19, 0, 19])
      for (const b of [-7, 7]) {
        const [x, y] = point(a, b, 19);
        dot(x - 1, y - 1, ink, 4, 3);
      }
    const t = frame / 32,
      roll = Math.max(0, Math.sin((Math.PI * (t - 0.3)) / 0.7));
    const ball = (a, b, col) => {
      const [x, y] = point(a, b, 19);
      dot(x - 2, y - 2, ink, 5, 4);
      dot(x - 1, y - 2, col, 3, 3);
      dot(x - 1, y - 2, '#fff');
    };
    for (const [i, col] of ['#ffda48', '#ee443c', '#389cea', '#171433', '#cf62a9', '#ffb54d'].entries())
      ball(4 + i * 2 + (i % 2 ? 4 : -6) * roll, ((i % 3) - 1) * (3 + 2 * roll), col);
    ball(-13 + 14 * Math.min(1, t / 0.3) - roll * 8, roll * 4, '#fff6db');
    for (let i = 0; i < 18; i++) dot(...point(-22 + i, 8, 20), '#fff3c8', 2);
  }
  return { c, w, h, dx: -41, dy: -40, mask: g.getImageData(0, 0, w, h).data };
}

// The foot is on the south edge and the landing turns east, as in stairPathCells.
export function cornerStair(rotation, dyes) {
  const w = 106,
    h = 114,
    c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d'),
    line = '#542e30';
  function project(x, z, y) {
    const [a, b] = [
      [x, z],
      [z, -x],
      [-x, -z],
      [-z, x],
    ][rotation];
    return [53 + (a - b), 82 + (a + b) / 2 - y];
  }
  function face(points, color) {
    g.beginPath();
    for (const [x, y] of points) g.lineTo(x + 0.5, y + 0.5);
    g.closePath();
    g.fillStyle = color;
    g.fill();
    g.strokeStyle = line;
    g.stroke();
  }
  const blocks = [[-24, -24, 0, 0, 26]];
  for (let i = 0; i < 4; i++) {
    blocks.push([-24, 18 - i * 6, 0, 24 - i * 6, 6 + i * 5], [6 * i, -24, 6 * i + 6, 0, 32 + 6 * i]);
  }
  const depth = ([x, z, u, v]) => project((x + u) / 2, (z + v) / 2, 0)[1];
  for (const block of blocks.sort((a, b) => depth(a) - depth(b))) {
    const [x, z, u, v, height] = block;
    const top = [
      [x, z],
      [u, z],
      [u, v],
      [x, v],
    ].map(([a, b]) => project(a, b, height));
    for (let i = 0; i < 4; i++) {
      const a = top[i],
        b = top[(i + 1) % 4];
      if (b[0] >= a[0]) continue;
      face([a, b, [b[0], b[1] + height], [a[0], a[1] + height]], b[1] > a[1] ? '#885044' : '#b77148');
      face([a, b, [b[0], b[1] + 2], [a[0], a[1] + 2]], '#e29758');
    }
    face(top, dyes?.body || '#f1b673');
  }
  return { c, w, h, dx: -53, dy: -82, mask: g.getImageData(0, 0, w, h).data };
}
