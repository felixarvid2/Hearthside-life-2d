// Share the actual rails, posts, hinges and colours between the three
// dimensional catalogue and the pixel camera. Cache an edge at each angle.
import { fencePieces, rodColor } from '../src/world/fencePieces';
import { fenceContinues } from '../src/world/fences';
import { exteriorOf } from '../src/content/exterior';
import { bodyOf } from '../src/world/city/body';
import { passenger } from '../src/world/city/itinerary';
import raster from './raster.cjs';

const cache = new Map();
const unit = (v) => {
  const d = Math.hypot(...v) || 1;
  return v.map((t) => t / d);
};
const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u];
function rod(tri, k, r, angle) {
  const { a, b } = r;
  const axis = unit(b.map((x, i) => x - a[i]));
  const u = unit(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])),
    v = unit(cross(axis, u));
  // The end posts and lintel stay fixed when the leaf swings.
  const moving =
    angle > 0 &&
    !(Math.abs(a[0] - b[0]) < 0.001 && (Math.min(a[0], b[0]) < 0.06 || Math.max(a[0], b[0]) > 0.94));
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const ring = (p) =>
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([i, j]) => {
      const t = p.map(
        (q, n) => q + u[n] * Math.max(0.028, r.w) * i * 0.5 + v[n] * Math.max(0.028, r.t) * j * 0.5,
      );
      if (!moving) return t;
      const [x, y, z] = t;
      return [0.06 + (x - 0.06) * c - z * s, y, (x - 0.06) * s + z * c];
    });
  const r0 = ring(a),
    r1 = ring(b);
  function face(a, b, c, d) {
    tri.push([a, b, c, k], [a, c, d, k]);
  }
  face(...r0);
  face(...r1);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    face(r0[i], r0[j], r1[j], r1[i]);
  }
}
const def = { model: { scale: 1, yaw: 0, offset: [0, 0, 0] }, footprint: { w: 0, d: 0 } };
export function railPixels(d, variant, post, turn, opening = 0) {
  const palette = [null],
    ids = new Map(),
    parts = fencePieces(d, { variant, endPost: post }),
    tri = [];
  for (const piece of parts) {
    if (!ids.has(piece.part)) {
      const rgb = parseInt(rodColor(d, variant, piece.part).slice(1), 16);
      ids.set(piece.part, palette.length);
      palette.push([rgb >> 16, (rgb >> 8) & 255, rgb & 255, piece.part === 'glass' ? 112 : 255]);
    }
    rod(tri, ids.get(piece.part), piece, (opening * Math.PI) / 14);
  }
  if (d.kind === 'gate' && !/stoneArch|hedgeArch/.test(d.style)) {
    const buckle = palette.length;
    palette.push([255, 191, 65, 255], [72, 42, 37, 255]);
    for (const z of [-0.12, 0.12]) {
      const h = d.height * 0.55;
      rod(tri, buckle + 1, { a: [0.69, h, z], b: [0.93, h, z], w: 0.065, t: 0.14 }, (opening * Math.PI) / 14);
      rod(
        tri,
        buckle,
        { a: [0.76, h, z * 1.35], b: [0.91, h, z * 1.35], w: 0.08, t: 0.081 },
        (opening * Math.PI) / 14,
      );
      for (const y of [h * 0.35, h * 1.45])
        rod(
          tri,
          buckle + 1,
          { a: [0.04, y, z], b: [0.28, y, z], w: 0.06, t: 0.07 },
          (opening * Math.PI) / 14,
        );
    }
  }
  const { pix, frame } = raster(tri, def, turn);
  const W = frame[2],
    H = frame[3],
    data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < pix.length / 2; i++) {
    const k = pix[i * 2];
    if (!k) continue;
    const c = palette[k],
      t = 0.58 + pix[i * 2 + 1] * 0.075;
    const rim = !pix[i * 2 - 2] || !pix[i * 2 + 2] || !pix[(i - W) * 2] || !pix[(i + W) * 2];
    for (let j = 0; j < 3; j++) data[4 * i + j] = rim ? (c[j] * 0.56 + [44, 21, 35][j] * 0.5) * t : c[j] * t;
    data[4 * i + 3] = c[3];
  }
  return { data, frame };
}
export function bodies(v, s, lot) {
  const result = [];
  for (const p of Object.values(s.people)) {
    const d = bodyOf(p);
    if (d?.lotId === lot.id && d.level === v.level) result.push(d);
  }
  for (const a of Object.values(s.animals ?? {}))
    if (!a.bound && a.lotId === lot.id && a.level === v.level) result.push(a);
  const plot = v.cityPart;
  if (plot)
    for (const r of Object.values(s.passages ?? {})) {
      if (r.from !== lot.id && r.to !== lot.id) continue;
      for (let i = 0; i < r.people.length; i++) {
        const q = passenger(r, v.cityFrame.now, i);
        if (Math.abs(q.height - v.base) < 1) result.push({ x: q.x - plot.x, z: q.z - plot.z });
      }
    }
  return result;
}
function aperture(v, f, d) {
  if (d.kind !== 'gate' || /stoneArch|hedgeArch/.test(d.style) || !v.gateBodies) return 0;
  const x = f.x + (f.dir === 'h' ? 0.5 : 0),
    z = f.z + (f.dir === 'v' ? 0.5 : 0);
  let distance = Infinity;
  for (const a of v.gateBodies) distance = Math.min(distance, Math.hypot(a.x - x, a.z - z));
  const n = Math.max(0, Math.min(7, Math.round((1.45 - distance) * 9)));
  return v.opts.reducedMotion ? (n > 3 ? 7 : 0) : n;
}
export function rail(v, f) {
  const d = exteriorOf(v.content).fences[f.defId];
  if (!d) return false;
  const post = !fenceContinues(v.lot, f),
    r = (v.r + (f.dir === 'h' ? 0 : 3)) % 4;
  const open = aperture(v, f, d);
  const key = [d.id, f.variant || 0, post, r, open].join(':');
  let piece = cache.get(key);
  if (!piece) {
    const {
      data,
      frame: [x, y, w, h],
    } = railPixels(d, f.variant || 0, post, r, open);
    const image = document.createElement('canvas');
    image.width = w;
    image.height = h;
    image.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0);
    piece = { image, x, y };
    if (cache.size >= 620) cache.delete(cache.keys().next().value);
    cache.set(key, piece);
  }
  const [x, y] = v.project(f.x, f.z);
  v.ctx.drawImage(piece.image, x + piece.x, y + piece.y);
  return true;
}
