// A roof keeps an integer bounding box for old save readers. Its actual
// plan, including courtyards, is shared by the planner, weather and renderer.
import type { Lot, Roof } from '../../core/types';
import type { RoofRect } from '../roofs';
import { faces } from './faces';
import { boundaries } from './edges';
import { floorShapes, joined, intersection, measured, without } from './surfaces';
import {
  point,
  bounds,
  sub,
  add,
  dot,
  dist,
  mix,
  rotate,
  left,
  mul,
  unit,
  clamp,
  signedArea,
  distance2,
  near,
  EPS,
  corners,
  contains,
  type Point,
} from './math';

type Shape = Point[][];
export const roofShape = (r: RoofRect) => r.rings ?? [corners(r.x0, r.z0, r.x1 - r.x0, r.z1 - r.z0)];
export const coveredBy = (r: RoofRect, q: Point) =>
  q.x >= r.x0 && q.z >= r.z0 && q.x < r.x1 && q.z < r.z1 && (!r.rings || contains(r.rings, q));
export const roofBox = (rings: Shape) => {
  const b = bounds(rings[0]);
  return {
    x0: Math.floor(b.x0 + EPS),
    z0: Math.floor(b.z0 + EPS),
    x1: Math.ceil(b.x1 - EPS),
    z1: Math.ceil(b.z1 - EPS),
    rings,
  };
};
export function validCover(r: RoofRect, width: number, depth: number) {
  if (r.bearing !== undefined && (!Number.isFinite(r.bearing) || Math.abs(r.bearing) > 3600)) return false;
  if (r.eaves !== undefined && (!Number.isInteger(r.eaves) || r.eaves < 0 || r.eaves > 80)) return false;
  if (!r.rings) return r.rings === undefined;
  if (!Array.isArray(r.rings) || !r.rings.length || r.rings.length > 96) return false;
  let count = 0;
  for (const ring of r.rings) {
    if (!Array.isArray(ring) || ring.length < 3 || (count += ring.length) > 8192) return false;
    if (
      !ring.every(
        (p) =>
          p &&
          Number.isFinite(p.x) &&
          Number.isFinite(p.z) &&
          p.x >= -EPS &&
          p.z >= -EPS &&
          p.x <= width + EPS &&
          p.z <= depth + EPS,
      )
    )
      return false;
  }
  const b = roofBox(r.rings);
  if (b.x0 !== r.x0 || b.z0 !== r.z0 || b.x1 !== r.x1 || b.z1 !== r.z1 || measured([r.rings]) < 0.01)
    return false;
  try {
    const clean = joined([r.rings]);
    return (
      clean.length === 1 &&
      clean[0].length === r.rings.length &&
      Math.abs(measured(clean) - measured([r.rings])) < 0.0005
    );
  } catch {
    return false;
  }
}
export const coverage = (lot: Lot, level: number) =>
  joined([
    ...faces(lot, level)
      .filter((r) => !r.outdoor)
      .map((r) => r.rings!),
    ...floorShapes(lot, level),
  ]);
export function roofIntersectsUpper(lot: Lot, level: number, r: RoofRect) {
  for (let l = level + 1; l < Math.min(4, lot.levels); l++) {
    if (measured(intersection([roofShape(r)], coverage(lot, l))) > 0.0001) return true;
  }
  return false;
}
export function ridgeDirection(rings: Shape) {
  // Align to the longest straight section. For an ellipse, use its principal axis.
  const ring = rings[0],
    mid = ring.reduce((a, b) => add(a, b), point(0, 0)),
    m = mul(mid, 1 / ring.length);
  let length = 0,
    d = point(1, 0),
    xx = 0,
    zz = 0,
    xz = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length],
      q = sub(a, m);
    xx += q.x * q.x;
    zz += q.z * q.z;
    xz += q.x * q.z;
    if (dist(a, b) > length) {
      length = dist(a, b);
      d = sub(b, a);
    }
  }
  const theta =
    length < 0.22 * Math.sqrt(Math.abs(signedArea(ring)))
      ? 0.5 * Math.atan2(2 * xz, xx - zz)
      : Math.atan2(d.z, d.x);
  return ((((-theta * 180) / Math.PI) % 180) + 180) % 180;
}
export function contourRoofs(lot: Lot, level?: number) {
  const out: (RoofRect & { level: number })[] = [];
  let above: Shape[] = [];
  const max = Math.min(
    3,
    Math.max(
      0,
      lot.levels - 1,
      level ?? 0,
      ...Object.values(lot.strokes ?? {}).map((w) => w.level),
      ...Object.values(lot.walls).map((w) => w.level),
    ),
  );
  for (let l = max; l >= 0; l--) {
    const closed = joined(
      faces(lot, l)
        .filter((r) => !r.outdoor)
        .map((r) => r.rings!),
    );
    if (level === undefined || l === level)
      for (const rings of without(closed, above))
        if (measured([rings]) > 0.01)
          out.push({ ...roofBox(rings), bearing: ridgeDirection(rings), level: l });
    above = joined([...above, ...closed, ...floorShapes(lot, l)]);
  }
  return out.sort((a, b) => a.level - b.level || a.z0 - b.z0 || a.x0 - b.x0);
}
export function wallTop(lot: Lot, level: number, r: RoofRect) {
  let h = 0;
  const source = roofShape(r);
  for (const e of boundaries(lot, level)) {
    if (e.wall.height <= h) continue;
    const q = mix(e.a, e.b, 0.5);
    if (
      coveredBy(r, q) ||
      source.some((a) => a.some((p, i) => distance2(q, p, a[(i + 1) % a.length]) < 0.02 ** 2))
    )
      h = e.wall.height;
  }
  return h;
}

export type CoverProfile = Pick<
  Roof,
  | 'styleId'
  | 'pitch'
  | 'ridge'
  | 'bearing'
  | 'rings'
  | 'eaves'
  | 'x0'
  | 'z0'
  | 'x1'
  | 'z1'
  | 'attic'
  | 'dormer'
  | 'dormerWidth'
>;
export function roofProfile(r: CoverProfile) {
  const rings = roofShape(r);
  const angle = ((r.bearing ?? (r.ridge === 'h' ? 0 : 90)) * Math.PI) / 180;
  const u = rotate(point(1, 0), angle),
    v = left(u);
  const projected = rings[0].map((p) => point(dot(p, u), dot(p, v)));
  const b = bounds(projected),
    midX = (b.x0 + b.x1) * 0.5,
    midZ = (b.z0 + b.z1) * 0.5;
  const span = b.z1 - b.z0,
    long = b.x1 - b.x0;
  const axis = (q: Point) => point(dot(q, u) - midX, dot(q, v) - midZ);
  const world = (x: number, z: number) => add(mul(u, x + midX), mul(v, z + midZ));
  const tilt = Math.tan((Math.PI * r.pitch) / 180);
  const depth = (q: Point) => {
    let d = Infinity;
    for (const a of rings)
      for (let i = 0; i < a.length; i++) d = Math.min(d, distance2(q, a[i], a[(i + 1) % a.length]));
    return (contains(rings, q) ? 1 : -1) * Math.sqrt(d);
  };
  const rise = (q: Point, loft = false) => {
    const a = axis(q),
      s = a.z,
      t = a.x;
    const half = span * 0.5,
      e = half - Math.abs(s);
    if (loft && r.dormer && Math.abs(t) <= (r.dormerWidth ?? 2) * 0.5 && s >= 0) return 2.4;
    if (r.styleId === 'flat') return 0;
    if (r.styleId === 'shed') return tilt * (half - s);
    if (r.styleId === 'hip') return tilt * depth(q);
    if (r.styleId === 'pyramid') return tilt * Math.min(e, half - (Math.abs(t) * span) / long);
    if (r.styleId === 'dutch-gable')
      return tilt * Math.min(e, Math.max(depth(q), e - 0.23 * half) + Math.max(0, e - half * 0.56) * 0.6);
    if (r.styleId === 'mansard' || r.styleId === 'gambrel') {
      const x = r.styleId === 'mansard' ? depth(q) : e;
      return tilt * (Math.min(x, span * 0.216) * 1.32 + Math.max(0, x - span * 0.216) * 0.38);
    }
    if (r.styleId === 'butterfly') return tilt * Math.abs(s);
    if (r.styleId === 'saltbox') return tilt * Math.min((half + s) * 0.72, (half - s) * 1.32);
    if (r.styleId === 'clerestory') return tilt * e + clamp((s + 0.05) * 10) * 0.62;
    return tilt * e;
  };
  return { axis, world, span, long, rise, angle };
}

export function extendedEdges(rings: Shape, e: number) {
  if (!e) return [rings];
  const out: Shape = [];
  // A mitred join on straight edges and a bounded bevel on tight concave
  // corners keep eaves from shooting across the lot at acute angles.
  for (const ring of rings) {
    const loop: Point[] = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[(i + ring.length - 1) % ring.length],
        b = ring[i],
        c = ring[(i + 1) % ring.length];
      if (near(a, b) || near(b, c)) continue;
      const m = left(unit(sub(b, a))),
        n = left(unit(sub(c, b))),
        scale = 1 + dot(m, n);
      if (scale < 0.32) {
        loop.push(sub(b, mul(m, e)), sub(b, mul(n, e)));
      } else loop.push(sub(b, mul(add(m, n), e / scale)));
    }
    if (loop.length >= 3 && Math.sign(signedArea(loop)) === Math.sign(signedArea(ring))) out.push(loop);
  }
  try {
    const clean = joined([out]);
    if (clean.length) return clean;
  } catch {}
  return [rings];
}
