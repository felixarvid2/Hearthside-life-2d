// A flight is defined by the risers, not by an object pivot. Its walkable
// landings, step count, collision prism and image all use these measures.
import { wells } from './catalogueStairs';
import type { Lot, Platform, Steps } from '../../core/types';
import {
  add,
  clamp,
  contains,
  cross,
  dist,
  dot,
  left,
  mix,
  mul,
  point,
  project,
  sub,
  unit,
  intersect,
  EPS,
  type Point,
} from './math';

type Terrain = Pick<Lot, 'platforms' | 'flights'> & Partial<Pick<Lot, 'objects'>>;
type Shape = Point[][];
export const RISER = 0.18;
export const TREAD = 0.26;
export const stepCount = (rise: number) => Math.max(1, Math.ceil(Math.abs(rise) / RISER - 1e-8));
export const runFor = (rise: number, style: Steps['style']) =>
  Math.round((style === 'ramp' ? Math.abs(rise) * 3.2 : stepCount(rise) * TREAD) * 1000) / 1000;

export function staircase(s: Steps) {
  const dir = unit(sub(s.to, s.from)),
    span = mul(left(dir), s.width * 0.5);
  const vertex = (t: number, side: number) => add(mix(s.from, s.to, t), mul(span, side));
  const shape = [vertex(0, -1), vertex(1, -1), vertex(1, 1), vertex(0, 1)];
  return {
    dir,
    span,
    shape,
    vertex,
    foot: add(s.from, mul(dir, -0.37)),
    head: add(s.to, mul(dir, 0.37)),
    length: dist(s.from, s.to),
  };
}

export function fraction(s: Steps, p: Point) {
  const dir = sub(s.to, s.from),
    sq = dot(dir, dir);
  if (!sq) return;
  const q = sub(p, s.from),
    t = dot(q, dir) / sq;
  if (t < -EPS || t > 1 + EPS || Math.abs(cross(dir, q)) > Math.sqrt(sq) * s.width * 0.5 + EPS) return;
  return clamp(t);
}
export function splitHeight(lot: Terrain, level: number, p: Point) {
  for (const a of lot.platforms ?? []) {
    if (a.level !== level) continue;
    for (const s of a.stairs) {
      const t = fraction(s, p);
      if (t !== undefined) return Math.min(a.height, 0) + Math.abs(a.height) * t;
    }
    if (contains(a.rings, p)) return a.height;
  }
  return 0;
}
export function slopeAt(lot: Terrain, level: number, p: Point) {
  return lot.platforms?.some((a) => a.level === level && a.stairs.some((s) => fraction(s, p) !== undefined));
}
export function wellShapes(lot: Terrain, level: number) {
  return [
    ...wells(lot, level),
    ...(lot.flights ?? []).filter((f) => f.level + 1 === level).map((f) => [staircase(f).shape]),
  ];
}
export function hasSteps(lot: Terrain, level: number) {
  return (
    wells(lot, level).length > 0 ||
    lot.platforms?.some((p) => p.level === level) ||
    lot.flights?.some((s) => s.level === level || s.level + 1 === level)
  );
}

/** The lip is where the run meets a platform. The entire run extends on
 * the lower side. An optional custom run is never shorter than safe treads. */
export function snapSteps(
  rings: Shape,
  height: number,
  near: Point,
  width: number,
  style: Steps['style'],
  rail: boolean,
  run = 0,
) {
  const candidates: Steps[] = [];
  for (const ring of rings)
    for (const [i, p] of ring.entries()) {
      const b = ring[(i + 1) % ring.length],
        l = dist(p, b);
      if (l < width - 0.0001) continue;
      const dir = unit(sub(b, p)),
        normal = left(dir);
      const margin = width / 2 / l;
      const middle = mix(p, b, clamp(project(near, p, b), margin, 1 - margin));
      const inside = contains(rings, add(middle, mul(normal, 0.001))) ? 1 : -1;
      const travel = mul(normal, inside * Math.sign(height));
      const from = add(middle, mul(travel, -Math.max(run, runFor(height, style))));
      candidates.push({ from, to: middle, width, style, rail });
    }
  return candidates.sort((a, b) => dist(a.to, near) - dist(b.to, near));
}
export function retarget(s: Steps, prior: number, height: number, run = 0) {
  const dir = unit(sub(s.to, s.from));
  return {
    ...s,
    from: add(s.to, mul(dir, -Math.max(run, runFor(height, s.style)) * Math.sign(prior * height))),
  };
}
/** Split the retaining wall at every landing. The long edges of a flight
 * prevent a sideways jump, including when a handrail is hidden. */
export function edgesOfTier(platform: Pick<Platform, 'rings' | 'stairs'>) {
  const result: { a: Point; b: Point; side?: boolean }[] = [];
  const holes = platform.stairs.map(staircase);
  for (const r of platform.rings)
    r.forEach((a, i) => {
      const b = r[(i + 1) % r.length];
      const points = [0, 1];
      for (const s of holes)
        for (const sign of [-1, 1]) {
          const p = add(s.vertex(1, sign), mul(s.dir, 0.1));
          const q = add(s.vertex(1, sign), mul(s.dir, -0.1));
          const hit = intersect(a, b, p, q);
          if (hit) points.push(clamp(hit.t));
        }
      points.sort((a, b) => a - b);
      for (let i = 1; i < points.length; i++) {
        const lo = points[i - 1],
          hi = points[i];
        if (hi - lo < 1e-7) continue;
        const p = mix(a, b, (lo + hi) * 0.5);
        if (platform.stairs.some((s) => fraction(s, p) !== undefined)) continue;
        result.push({ a: mix(a, b, lo), b: mix(a, b, hi) });
      }
    });
  for (const s of holes)
    for (const sign of [-1, 1]) result.push({ a: s.vertex(0, sign), b: s.vertex(1, sign), side: true });
  return result;
}
export function slopeObstacles(lot: Terrain, level: number) {
  const result: Point[][] = [];
  for (const platform of lot.platforms ?? [])
    if (platform.level === level) for (const s of platform.stairs) result.push(staircase(s).shape);
  for (const f of lot.flights ?? [])
    if (f.level === level || f.level + 1 === level) result.push(staircase(f).shape);
  return result;
}
export function crossesTier(lot: Terrain, level: number, shape: Point[]) {
  return lot.platforms?.some(
    (p) =>
      p.level === level &&
      edgesOfTier(p).some(({ a, b }) => {
        for (let i = 0; i < shape.length; i++) {
          const hit = intersect(shape[i], shape[(i + 1) % shape.length], a, b);
          if (hit && hit.t > EPS && hit.t < 1 - EPS) return true;
        }
        return false;
      }),
  );
}

/** Smooth earth between the old terrain handles and use a flat datum on
 * raised floors. The native land mesh and the new decks remain distinct. */
export function groundHeight(lot: Pick<Lot, 'elevations'>, level: number, x: number, z: number) {
  if (!lot.elevations) return 0;
  const ix = Math.floor(x - 0.5),
    iz = Math.floor(z - 0.5),
    tx = x - 0.5 - ix,
    tz = z - 0.5 - iz;
  const h = (dx: number, dz: number) =>
    clamp(lot.elevations![level + ':' + (ix + dx) + ':' + (iz + dz)] || 0, -4, 4);
  return 0.3 * ((1 - tz) * ((1 - tx) * h(0, 0) + tx * h(1, 0)) + tz * ((1 - tx) * h(0, 1) + tx * h(1, 1)));
}
