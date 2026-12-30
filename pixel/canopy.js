// An indexed, depth-tested roof with real valleys and punched courtyards.
// Texture coordinates are recovered from the same z-buffer as the mesh,
// so seams stay on their slopes when the camera rotates.
import earcut from 'earcut';
import raster from './raster.cjs';
import { roofProfile, extendedEdges, roofShape, wallTop } from '../src/world/free/canopy';
import { intersection } from '../src/world/free/surfaces';
import { add, sub, mul, dist, mix, contains, point } from '../src/world/free/math';
import { canvas, rgb, tone } from './figures';
import { ROOF_FINISHES } from '../src/content/exterior';

function triangles(shape) {
  const list = shape.flat(),
    holes = [];
  let offset = 0;
  for (const r of shape.slice(0, -1)) {
    offset += r.length;
    holes.push(offset);
  }
  const array = earcut(
      list.flatMap((p) => [p.x, p.z]),
      holes,
      2,
    ),
    out = [];
  for (let i = 0; i < array.length; i += 3)
    out.push([list[array[i]], list[array[i + 1]], list[array[i + 2]]]);
  return out;
}
export function rafters(r, base) {
  const profile = roofProfile(r),
    { span, long, world, rise } = profile;
  const e = (r.eaves ?? 0) / 100,
    shape = roofShape(r),
    cover = extendedEdges(shape, e);
  const heights = new WeakMap(),
    tris = [];
  const h = (q) => {
    let n = heights.get(q);
    if (n === undefined) heights.set(q, (n = base + rise(q)));
    return n;
  };
  const edges = (q, y) => [q.x, y, q.z],
    tile = (p, y = h(p)) => edges(p, y);
  const quad = (a, b, c, d, material) => tris.push([a, b, c, material], [a, c, d, material]);
  function cap(a, b, c, depth = 0) {
    const ps = [a, b, c];
    let best = 0.018,
      j = -1,
      next;
    if (depth < 15 && tris.length < 50000)
      for (let i = 0; i < 3; i++) {
        const v = ps[i],
          w = ps[(i + 1) % 3],
          mid = mix(v, w, 0.5);
        const err = Math.abs(h(mid) - (h(v) + h(w)) * 0.5);
        if (err > best) {
          best = err;
          j = i;
          next = mid;
        }
      }
    if (j === -1) {
      const center = mul(add(add(a, b), c), 1 / 3);
      if (depth < 7 && tris.length < 50000 && Math.abs(h(center) - (h(a) + h(b) + h(c)) / 3) > 0.022) {
        cap(a, b, center, depth + 1);
        cap(b, c, center, depth + 1);
        cap(c, a, center, depth + 1);
      } else tris.push([tile(a), tile(b), tile(c), 1]);
      return;
    }
    cap(ps[j], next, ps[(j + 2) % 3], depth + 1);
    cap(next, ps[(j + 1) % 3], ps[(j + 2) % 3], depth + 1);
  }
  const shaped = ['hip', 'mansard', 'pyramid', 'dutch-gable'].includes(r.styleId);
  const breaks =
    r.styleId === 'gambrel'
      ? [-0.284 * span, 0, 0.284 * span]
      : r.styleId === 'saltbox'
        ? [span * (1.32 / (1.32 + 0.72) - 0.5)]
        : r.styleId === 'clerestory'
          ? [-0.05, 0.05]
          : [0];
  const facets = [-span - 4, ...breaks, span + 4];
  const sheets =
    shaped || ['flat', 'shed'].includes(r.styleId)
      ? cover
      : facets.slice(1).flatMap((t, i) => {
          const w = long + 5;
          return intersection(cover, [
            [[world(-w, facets[i]), world(w, facets[i]), world(w, t), world(-w, t)]],
          ]);
        });
  for (const s of sheets)
    for (const [a, b, c] of triangles(s)) {
      if (shaped) cap(a, b, c);
      else {
        const glass =
          r.styleId === 'clerestory' && [a, b, c].every((q) => Math.abs(profile.axis(q).z) <= 0.0501);
        tris.push([tile(a), tile(b), tile(c), glass ? 4 : 1]);
      }
    }
  const outline = (ring, plaster) => {
    for (let i = 0; i < ring.length; i++) {
      const l = ring[i],
        q = ring[(i + 1) % ring.length],
        n = Math.max(1, Math.ceil(dist(l, q) / 0.108));
      let a = l;
      for (let j = 1; j <= n; j++) {
        const b = mix(l, q, j / n);
        if (plaster) {
          if (h(a) > base - 0.006 || h(b) > base - 0.006)
            quad(tile(a), tile(b), tile(b, base - 0.14), tile(a, base - 0.14), 2);
        } else {
          quad(tile(a), tile(b), tile(b, h(b) - 0.109), tile(a, h(a) - 0.109), 3);
        }
        a = b;
      }
    }
  };
  for (const wall of shape) outline(wall, true);
  for (const sheet of cover) for (const ring of sheet) outline(ring, false);
  if (r.dormer) {
    // Find a genuine roof face near the front, not the centre of a courtyard.
    const d = Math.min(long * 0.27, Math.max(0.4, (r.dormerWidth || 2) / 2)),
      z = span * 0.275;
    for (const x of [0, -long * 0.225, long * 0.225]) {
      const a = world(x - d, z),
        b = world(x + d, z),
        c = world(x + d, z - 0.59),
        f = world(x - d, z - 0.59);
      if (![a, b, c, f, world(x, z)].every((q) => contains(shape, q))) continue;
      const y = Math.max(h(c), h(f), h(b), h(a)) + 0.45;
      quad(tile(a), tile(b), tile(b, y), tile(a, y), 2);
      quad(tile(b), tile(c), tile(c, y), tile(b, y), 2);
      quad(tile(a), tile(f), tile(f, y), tile(a, y), 2);
      for (const t of [-1, 1]) {
        const u = world(x + t * 0.06, z + 0.02),
          v = world(x + t * d * 0.74, z + 0.02);
        quad(tile(u, y - 0.43), tile(v, y - 0.43), tile(v, y - 0.057), tile(u, y - 0.057), 4);
      }
      const u = world(x, z + 0.075),
        v = world(x, z - 0.685);
      for (const t of [-1, 1]) {
        const s = world(x + t * (d + 0.1), z + 0.075),
          w = world(x + t * (d + 0.1), z - 0.685);
        quad(tile(s, y), tile(u, y + 0.3), tile(v, y + 0.3), tile(w, y), 1);
        tris.push([tile(u, y + 0.3), tile(s, y), tile(u, y), 3]);
      }
      break;
    }
  }
  return { profile, tris };
}
const cache = new WeakMap(),
  fract = (x) => x - Math.floor(x);
const shade = [0.52, 0.62, 0.7, 0.78, 0.85, 0.94, 1.04, 1.13];
function toneOf(tex, x, z) {
  const u = x * 3.1,
    v = z * 4.8,
    t = Math.floor(v),
    offset = u + (t % 2) * 0.5;
  switch (tex) {
    case 'thatch':
      return Math.sin(x * 63 + z * 2) * 0.107 + (fract(v) < 0.13 ? -0.13 : 0);
    case 'seam':
    case 'copper':
      return fract(x * 1.95) < 0.088
        ? -0.23
        : fract(x * 1.95) < 0.152
          ? 0.14
          : tex === 'copper' && fract(z) < 0.08
            ? -0.12
            : 0;
    case 'corrugated':
      return Math.sin(x * 29) * 0.102;
    case 'sedum':
      return Math.sin(Math.floor(x * 12) * 104 + Math.floor(z * 14) * 5.7) * 0.09;
    case 'tile':
      return Math.sin(x * 28) * 0.089 + (fract(v) < 0.14 ? -0.19 : 0);
    case 'membrane':
      return fract(x) < 0.044 || fract(z * 1.25) < 0.057 ? -0.09 : 0;
    default:
      return fract(v) < 0.13
        ? -0.19
        : fract(v) < 0.25
          ? 0.067
          : fract(offset) < 0.106
            ? -0.138
            : Math.sin(Math.floor(offset) * 39.8 + t * 163.1) * 0.045;
  }
}
function picture(r, view, base) {
  const { profile, tris } = rafters(r, base);
  if (!tris.length) return;
  const centre = point((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);
  const {
    pix,
    uv,
    frame: [dx, dy, w, h],
  } = raster(
    tris,
    { model: { offset: [-centre.x, 0, -centre.z], yaw: 0, scale: 1 }, footprint: { w: 0, d: 0 } },
    view,
    null,
    null,
    true,
  );
  const c = canvas(w, h),
    g = c.getContext('2d'),
    im = g.createImageData(w, h);
  const def = ROOF_FINISHES.find((t) => t.id === r.finish.designId),
    pal = def?.palettes.find((q) => q.id === r.finish.paletteId) || def?.palettes[0];
  const colors = [
    null,
    rgb(pal?.colors[0] || '#b5574a'),
    rgb('#f6cb9a'),
    rgb(pal?.colors[2] || '#9f5841'),
    rgb('#99d7db'),
  ];
  const ink = [73, 41, 46, 255],
    inverse = (4 - view) % 4;
  for (let i = 0; i < w * h; i++) {
    const m = pix[2 * i];
    if (!m) {
      if (pix[(i + 1) * 2] || pix[(i - 1) * 2] || pix[(i + w) * 2] || pix[(i - w) * 2])
        im.data.set(ink, i * 4);
      continue;
    }
    const a = uv[i * 2],
      b = uv[i * 2 + 1];
    const x = [a, b, -a, -b][inverse],
      z = [b, -a, -b, a][inverse];
    const q = profile.axis(point(x + centre.x, z + centre.z));
    let k = shade[pix[i * 2 + 1]];
    if (m === 1) {
      k += toneOf(def?.texture, q.x, q.z);
      if (Math.abs(q.z) < 0.074 && !['hip', 'mansard', 'flat', 'shed', 'butterfly'].includes(r.styleId))
        k += 0.125;
    }
    if (m === 2 && fract(q.x * 3 + q.z * 3) < 0.1) k -= 0.08;
    if (m === 3) k += 0.09;
    if (pix[2 * (i + w)] !== m) k -= 0.12;
    im.data.set([...tone(colors[m], k), 255], i * 4);
  }
  g.putImageData(im, 0, 0);
  return { c, dx, dy, centre };
}
export function canopy(v, r) {
  let byView = cache.get(r);
  if (!byView) cache.set(r, (byView = new Map()));
  const key = [
    v.r,
    r.pitch,
    r.eaves,
    r.styleId,
    r.bearing,
    r.dormer,
    r.dormerWidth,
    r.finish.designId,
    r.finish.paletteId,
  ].join('_');
  let pic = byView.get(key);
  if (!pic) {
    if (byView.size >= 6) byView.delete(byView.keys().next().value);
    pic = picture(r, v.r, ((wallTop(v.lot, r.level, r) || 2.8) * 22) / 30 + 0.046);
    if (!pic) return;
    byView.set(key, pic);
  }
  const { centre, dx, dy, c } = pic;
  const [x, y] = v.project(centre.x, centre.z, -v.terrainHeight(centre.x, centre.z));
  v.ctx.drawImage(c, x + dx, y + dy);
}
