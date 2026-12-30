import { wellShapes } from './steps';
// Planar surfaces are disjoint layers. Vector paint cuts a hole in the
// previous material. This also keeps area, stair openings and refunds exact
// after a room has acquired a partition or an internal courtyard.
import clip from 'polygon-clipping';
import type { MultiPolygon, Polygon, Pair } from 'polygon-clipping';
import type { FinishPatch, FinishRef, Lot } from '../../core/types';
import type { Room } from '../rooms';
import { parseTileKey, tileKey } from '../../core/ids';
import { point, corners, contains, signedArea, bounds, near, type Point } from './math';

type Shape = Point[][];
const scale = 1e6;
const numeric = (s: Shape): Polygon =>
  s.map((r) => r.map((p) => [Math.round(p.x * scale), Math.round(p.z * scale)] as Pair));
const clean = (m: MultiPolygon): Shape[] =>
  m
    .map((poly) =>
      poly
        .map((r) => {
          const pts: Point[] = [];
          for (const a of r) {
            const p = point(Math.round(a[0]) / scale, Math.round(a[1]) / scale);
            if (!pts.length || !near(pts.at(-1)!, p)) pts.push(p);
          }
          if (pts.length > 1 && near(pts[0], pts.at(-1)!)) pts.pop();
          return pts;
        })
        .filter((r) => r.length >= 3 && Math.abs(signedArea(r)) > 1e-8),
    )
    .filter((a) => a.length && signedArea(a[0]) > 0);

export function joined(shapes: Shape[]): Shape[] {
  if (!shapes.length) return [];
  return clean(clip.union(shapes.map(numeric)));
}
export function without(subject: Shape[], cuts: Shape[]) {
  if (!subject.length || !cuts.length) return subject;
  return clean(clip.difference(subject.map(numeric), cuts.map(numeric)));
}
export function intersection(subject: Shape[], region: Shape[]) {
  if (!subject.length || !region.length) return [];
  return clean(clip.intersection(subject.map(numeric), region.map(numeric)));
}
export const measured = (shapes: Shape[]) =>
  shapes.reduce((a, s) => a + s.reduce((n, r) => n + signedArea(r), 0), 0);
export const roomKey = (r: Room) => r.sides.map((s) => s.wallId + '|' + s.side).sort();
export const sameKeys = (a?: string[], b?: string[]) =>
  a && b && a.length === b.length && a.every((id, i) => b[i] === id);
export function patchFor(r: Room, finish?: FinishRef, ceiling?: string): FinishPatch {
  return {
    level: r.level,
    rings: r.rings!,
    walls: roomKey(r),
    ...(finish ? { finish } : {}),
    ...(ceiling ? { ceiling } : {}),
  };
}

export function paintSurface(
  lot: Lot,
  level: number,
  region: Shape[],
  field: 'finish' | 'ceiling',
  value?: FinishRef | string,
  room?: Room,
) {
  const shapes = joined(region),
    a = shapes.map((s) => bounds(s[0]));
  const out: FinishPatch[] = [];
  let unchanged = 0;
  for (const p of lot.patches ?? []) {
    if (p.level !== level || !p[field]) {
      out.push(p);
      continue;
    }
    const b = bounds(p.rings[0]);
    if (!a.some((c) => b.x0 < c.x1 && b.z0 < c.z1 && c.x0 < b.x1 && c.z0 < b.z1)) {
      out.push(p);
      continue;
    }
    const rest = without([p.rings], shapes);
    const overlap = measured([p.rings]) - measured(rest);
    if (overlap < 1e-7) {
      out.push(p);
      continue;
    }
    if (JSON.stringify(p[field]) === JSON.stringify(value)) unchanged += overlap;
    // Preserve any other layer on old combined records.
    const other = { ...p };
    delete other[field];
    if (other.finish || other.ceiling) out.push(other);
    for (const rings of rest) out.push({ level, rings, [field]: p[field] });
  }
  if (value)
    for (const rings of shapes)
      out.push({
        level,
        rings,
        [field]: value,
        ...(room && shapes.length === 1 && Math.abs(measured(shapes) - room.area!) < 0.0001
          ? { walls: roomKey(room) }
          : {}),
      });
  return { patches: out, area: measured(shapes), chargedArea: Math.max(0, measured(shapes) - unchanged) };
}

export function floorAt(lot: Lot, level: number, p: Point): FinishRef | undefined {
  return (
    lot.patches?.findLast((q) => q.level === level && q.finish && contains(q.rings, p))?.finish ??
    lot.floors[tileKey(level, Math.floor(p.x), Math.floor(p.z))]
  );
}
export function tileShapes(tiles: { x: number; z: number }[]): Shape[] {
  const sorted = tiles.slice().sort((a, b) => a.z - b.z || a.x - b.x);
  const out: Shape[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const { x, z } = sorted[i];
    let end = x + 1;
    while (i + 1 < sorted.length && sorted[i + 1].z === z && sorted[i + 1].x === end) {
      i++;
      end++;
    }
    out.push([corners(x, z, end - x, 1)]);
  }
  return out;
}
export function floorShapes(lot: Lot, level: number, holes?: Set<string>) {
  const cells = Object.keys(lot.floors)
    .map(parseTileKey)
    .filter((t) => t.level === level);
  const floors = joined([
    ...tileShapes(cells),
    ...(lot.patches ?? []).filter((p) => p.level === level && p.finish).map((p) => p.rings),
  ]);
  return without(floors, [...(holes?.size ? holeShapes(holes) : []), ...wellShapes(lot, level)]);
}
export const holeShapes = (holes: Set<string>) =>
  tileShapes(
    Array.from(holes, (k) => {
      const [x, z] = k.split(',').map(Number);
      return { x, z };
    }),
  );
export function floorArea(lot: Lot) {
  if (
    !lot.flights?.length &&
    !Object.values(lot.objects ?? {}).some((o) => o.pose && o.defId.startsWith('stair-')) &&
    !lot.patches?.some((p) => p.finish)
  )
    return Object.keys(lot.floors).length;
  let total = 0;
  for (let i = 0; i < lot.levels; i++) total += measured(floorShapes(lot, i));
  return Math.round(total * 10000) / 10000;
}
// An unbroken chain of panels can be split at a doorway or dragged. Keep
// matching surfaces attached, and bind fragments to both new rooms.
export function rebind(patches: FinishPatch[], rooms: Room[], level: number) {
  const enclosed = rooms.filter((r) => !r.outdoor && r.rings).map((r) => ({ r, keys: roomKey(r) }));
  const mapped: FinishPatch[] = [];
  for (const p of patches) {
    if (p.level !== level) {
      mapped.push(p);
      continue;
    }
    const match = p.walls && enclosed.find((q) => sameKeys(p.walls, q.keys));
    if (match) {
      mapped.push(patchFor(match.r, p.finish, p.ceiling));
      continue;
    }
    const oldArea = measured([p.rings]);
    let covered = 0;
    const parts: FinishPatch[] = [];
    for (const q of enclosed) {
      if (q.r.area! > oldArea + 0.00001) continue;
      const clip = intersection([p.rings], [q.r.rings!]);
      const size = measured(clip);
      if (size > 0 && Math.abs(size - q.r.area!) < 0.00005) {
        parts.push(patchFor(q.r, p.finish, p.ceiling));
        covered += size;
      }
    }
    if (parts.length && Math.abs(covered - oldArea) < 0.00005) mapped.push(...parts);
    else {
      const rest = { ...p };
      delete rest.walls;
      mapped.push(rest);
    }
  }
  return mapped;
}

export const intersectsTile = (rings: Shape, t: Point) =>
  measured(intersection([rings], [[corners(t.x, t.z, 1, 1)]])) > 1e-7;
