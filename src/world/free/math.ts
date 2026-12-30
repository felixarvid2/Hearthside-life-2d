// Metric geometry shared by plans, rendering, room topology and locomotion.
// Do not round to the display pixels or the simulation's legacy tile grid here.
import type { PointXZ as Point } from '../../core/types';
export type { Point };
export const EPS = 1e-7;
export const point = (x: number, z: number): Point => ({ x, z });
export const add = (a: Point, b: Point) => point(a.x + b.x, a.z + b.z);
export const sub = (a: Point, b: Point) => point(a.x - b.x, a.z - b.z);
export const mul = (a: Point, k: number) => point(a.x * k, a.z * k);
export const left = (a: Point) => point(-a.z, a.x);
export const mix = (a: Point, b: Point, t: number) => point(a.x + t * (b.x - a.x), a.z + t * (b.z - a.z));
export const dot = (a: Point, b: Point) => a.x * b.x + a.z * b.z;
export const cross = (a: Point, b: Point) => a.x * b.z - a.z * b.x;
export const len = (v: Point) => Math.hypot(v.x, v.z);
export const unit = (v: Point) => mul(v, 1 / (len(v) || 1));
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
export const near = (a: Point, b: Point, e = EPS) => Math.abs(a.x - b.x) < e && Math.abs(a.z - b.z) < e;
export const rotate = (p: Point, r: number) =>
  point(Math.cos(r) * p.x + Math.sin(r) * p.z, Math.cos(r) * p.z - Math.sin(r) * p.x);
export const corners = (x: number, z: number, w: number, d: number) => [
  point(x, z),
  point(x + w, z),
  point(x + w, z + d),
  point(x, z + d),
];
export function project(p: Point, a: Point, b: Point) {
  const dir = sub(b, a);
  return clamp(dot(sub(p, a), dir) / (dot(dir, dir) || 1));
}
export function distance2(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    u = p.x - a.x,
    v = p.z - a.z;
  const t = clamp((u * dx + v * dz) / (dx * dx + dz * dz || 1));
  return (u - dx * t) ** 2 + (v - dz * t) ** 2;
}
export function intersect(a: Point, b: Point, c: Point, d: Point) {
  const r = sub(b, a),
    s = sub(d, c),
    w = sub(c, a),
    k = cross(r, s);
  if (Math.abs(k) < 1e-12) return;
  const t = cross(w, s) / k,
    u = cross(w, r) / k;
  if (t < -EPS || t > 1 + EPS || u < -EPS || u > 1 + EPS) return;
  return { t: clamp(t), u: clamp(u), p: mix(a, b, clamp(t)) };
}
/** Squared shortest distance between two line segments including parallel overlap. */
export function gap2(a: Point, b: Point, c: Point, d: Point) {
  if (intersect(a, b, c, d)) return 0;
  return Math.min(distance2(a, c, d), distance2(b, c, d), distance2(c, a, b), distance2(d, a, b));
}
export function signedArea(r: readonly Point[]) {
  let sum = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) sum += cross(r[j], r[i]);
  return sum * 0.5;
}
export function inside(p: Point, r: readonly Point[]) {
  let hit = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[j],
      b = r[i];
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) hit = !hit;
  }
  return hit;
}
export function contains(rings: readonly Point[][], p: Point) {
  let hit = false;
  for (const ring of rings) if (inside(p, ring)) hit = !hit;
  return hit;
}
export function bounds(r: readonly Point[]) {
  let x0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    z1 = -Infinity;
  for (const p of r) {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    z0 = Math.min(z0, p.z);
    z1 = Math.max(z1, p.z);
  }
  return { x0, z0, x1, z1 };
}
/** Separating axes for convex shapes. A shared edge is a valid placement. */
export function overlaps(a: Point[], b: Point[], margin = 0) {
  for (const ring of [a, b])
    for (let i = 0; i < ring.length; i++) {
      const n = unit(left(sub(ring[(i + 1) % ring.length], ring[i])));
      let minA = Infinity,
        maxA = -Infinity,
        minB = Infinity,
        maxB = -Infinity;
      for (const p of a) {
        const x = dot(n, p);
        minA = Math.min(x, minA);
        maxA = Math.max(x, maxA);
      }
      for (const p of b) {
        const x = dot(n, p);
        minB = Math.min(x, minB);
        maxB = Math.max(x, maxB);
      }
      if (maxA + margin <= minB + EPS || maxB + margin <= minA + EPS) return false;
    }
  return true;
}
/** Segment against a convex footprint. A flush wall along a cupboard is fine. */
export function cuts(ring: Point[], a: Point, b: Point) {
  const sign = Math.sign(signedArea(ring));
  let lo = 0,
    hi = 1;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i],
      q = ring[(i + 1) % ring.length],
      dir = sub(q, p);
    const x = sign * cross(dir, sub(a, p)),
      y = sign * cross(dir, sub(b, p));
    if (Math.max(x, y) <= EPS) return false;
    if (x <= EPS) lo = Math.max(lo, (EPS - x) / (y - x));
    if (y <= EPS) hi = Math.min(hi, (x - EPS) / (x - y));
    if (lo >= hi - EPS) return false;
  }
  return true;
}
export function splitBezier(control: readonly Point[], t: number) {
  let q = [...control];
  const first: Point[] = [],
    last: Point[] = [];
  while (q.length) {
    first.push(q[0]);
    last.unshift(q[q.length - 1]);
    q = q.slice(1).map((b, i) => mix(q[i], b, t));
  }
  return [first, last];
}
export function bezier(control: readonly Point[], t: number) {
  return splitBezier(control, t)[0].at(-1)!;
}
export interface Piece {
  a: Point;
  b: Point;
  start: number;
  end: number;
  t0: number;
  t1: number;
}
/** Adaptive de Casteljau subdivision. Control-hull bound includes tight S-curves
 * and inflections, unlike a midpoint flatness test. Default error under 1 mm. */
export function flatten(control: readonly Point[], tol = 0.0008) {
  const result: Piece[] = [];
  let total = 0;
  function step(p: readonly Point[], t0: number, t1: number, depth: number) {
    const a = p[0],
      b = p[p.length - 1],
      len = dist(a, b);
    if (depth < 14 && p.slice(1, -1).some((q) => distance2(q, a, b) > tol * tol)) {
      const [l, r] = splitBezier(p, 0.5),
        m = (t0 + t1) * 0.5;
      step(l, t0, m, depth + 1);
      step(r, m, t1, depth + 1);
    } else if (len > EPS) {
      result.push({ a, b, t0, t1, start: total, end: total + len });
      total += len;
    }
  }
  if (control.length > 1) step(control, 0, 1, 0);
  return result;
}
export const lengthOf = (path: Piece[]) => path.at(-1)?.end ?? 0;
export function along(path: Piece[], s: number) {
  const piece = path.find((e) => e.end >= s) ?? path[path.length - 1];
  const t = clamp((s - piece.start) / (piece.end - piece.start));
  return {
    p: mix(piece.a, piece.b, t),
    dir: unit(sub(piece.b, piece.a)),
    t: piece.t0 + t * (piece.t1 - piece.t0),
  };
}
export function closest(path: Piece[], p: Point) {
  let distance = Infinity,
    at = 0;
  for (const e of path) {
    const t = project(p, e.a, e.b),
      d = dist(mix(e.a, e.b, t), p);
    if (d < distance) {
      distance = d;
      at = e.start + t * (e.end - e.start);
    }
  }
  return { ...along(path, at), distance, at };
}
export function toGrid(p: Point, pitch: number, angle: number, origin: Point) {
  if (!pitch) return p;
  const r = (angle * Math.PI) / 180,
    q = rotate(sub(p, origin), -r);
  return add(origin, rotate(point(Math.round(q.x / pitch) * pitch, Math.round(q.z / pitch) * pitch), r));
}
