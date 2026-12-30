// Support checks use the same planar floor union as walking, including holes.
// A balcony measures its reach from a real bearing edge, even on an arc.
import type { Lot } from '../../core/types';
import type { LevelProblem } from '../levels';
import { computeRooms } from '../rooms';
import { boundaries } from './edges';
import { floorShapes, joined, intersection, measured, tileShapes, holeShapes, without } from './surfaces';
import { add, sub, corners, cross, dist, contains, left, mul, mix, unit, type Point } from './math';

type Shape = Point[][];
function expandedEdge(a: Point, b: Point, w: number): Shape {
  const pts = [...corners(a.x - w, a.z - w, 2 * w, 2 * w), ...corners(b.x - w, b.z - w, 2 * w, 2 * w)].sort(
    (a, b) => a.x - b.x || a.z - b.z,
  );
  function chain(points: Point[]) {
    const arr: Point[] = [];
    for (const p of points) {
      while (arr.length > 1 && cross(sub(arr.at(-1)!, arr.at(-2)!), sub(p, arr.at(-1)!)) <= 0) arr.pop();
      arr.push(p);
    }
    return arr.slice(0, -1);
  }
  return [[...chain(pts), ...chain(pts.reverse())]];
}
export function reachOf(shape: Shape[], radius: number) {
  const envelope = shape.slice();
  for (const island of shape)
    for (const ring of island)
      ring.forEach((v, i) => envelope.push(expandedEdge(v, ring[(i + 1) % ring.length], radius)));
  return joined(envelope);
}
export function wallOnFloor(floors: Shape[], a: Point, b: Point) {
  const dir = unit(sub(b, a)),
    n = mul(left(dir), 0.02);
  for (let j = 0, k = Math.max(1, Math.ceil(dist(a, b) / 0.08)); j < k; j++) {
    const p = mix(a, b, (j + 0.5) / k);
    if (!floors.some((s) => contains(s, add(p, n)) || contains(s, sub(p, n)))) return false;
  }
  return true;
}
export function supportIssues(
  lot: Lot,
  level: number,
  holes: (level: number) => Set<string>,
  reach: number,
  height: number,
): LevelProblem[] {
  const result: LevelProblem[] = [];
  if (
    !(
      lot.patches?.some((q) => q.finish && q.level === level) ||
      Object.values(lot.strokes ?? {}).some((s) => s.level === level || s.level === level - 1)
    )
  )
    return result;
  const floors = floorShapes(lot, level, holes(level));
  const missing = new Set<string>();
  for (const e of boundaries(lot, level)) {
    if (missing.has(e.wall.id) || wallOnFloor(floors, e.a, e.b)) continue;
    result.push({
      kind: 'wall',
      level,
      key: e.wall.id,
      text: 'An upper wall needs floor on at least one side.',
    });
    missing.add(e.wall.id);
  }
  if (!floors.length || (level === 4 && lot.basement)) return result;
  const below = level - 1;
  const edges = boundaries(lot, below);
  for (const e of edges)
    if (
      e.wall.height > height + 0.05 &&
      floors.some(
        (p) =>
          contains(p, mix(e.a, e.b, 0.5)) ||
          measured(intersection([p], [expandedEdge(e.a, e.b, 0.025)])) > 1e-6,
      )
    ) {
      result.push({
        kind: 'wall',
        level: below,
        key: 'tall:' + e.wall.id,
        text: 'A wall under an upper floor must be the standard height.',
      });
      break;
    }
  const patches = lot.patches?.filter((f) => f.level === level && f.finish) ?? [];
  if (!patches.length) return result;
  const rooms = computeRooms(lot, below).filter((q) => !q.outdoor);
  const inside = joined(rooms.flatMap((q) => (q.rings ? [q.rings] : tileShapes(q.tiles))));
  const walls = edges
    .filter((e) => Math.abs(e.wall.height - height) < 0.05)
    .map((e) => expandedEdge(e.a, e.b, 1));
  const foundation = joined([...floorShapes(lot, below), ...holeShapes(holes(below)), ...walls]);
  const anchor = intersection(inside, foundation);
  const allowed = joined([...anchor, ...walls, ...without(reachOf(anchor, reach), inside)]);
  for (const f of patches) {
    if (measured(without([f.rings], allowed)) > 0.00001)
      result.push({
        kind: 'floor',
        level,
        key: 'patch:' + level + ':' + f.rings[0][0].x + ',' + f.rings[0][0].z,
        text: 'An upper floor needs a wall or a floored room below it.',
      });
  }
  return result;
}
