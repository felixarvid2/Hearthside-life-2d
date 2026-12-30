import type { ContentDB } from '../../content/types';
import type { Lot, Wall, Stroke, Inset, Opening } from '../../core/types';
import { segment } from '../chamfer';
import { openingEdgeKeys } from '../walls';
import { flatten, lengthOf, point, mix, EPS, type Point } from './math';

export interface Boundary {
  a: Point;
  b: Point;
  wall: Wall | Stroke;
  /** Side looking towards the left normal in (x,z) coordinates. */
  side: 'a' | 'b';
  start: number;
  end: number;
  opening?: Inset | Opening;
  door?: boolean;
}

export function hasContours(lot: Lot, level: number) {
  return (
    Object.values(lot.strokes ?? {}).some((s) => s.level === level) ||
    Object.values(lot.walls).some((w) => w.level === level && (w.path || w.corner !== undefined))
  );
}

/** The same centreline and jambs are used for topology, collision, picking,
 * shadows and the visible wall. A window is a light source, never a shortcut. */
export function boundaries(lot: Lot, level: number, db?: ContentDB): Boundary[] {
  const out: Boundary[] = [];
  const byEdge = new Map<string, Opening>();
  if (db) for (const o of Object.values(lot.openings)) for (const id of openingEdgeKeys(o)) byEdge.set(id, o);
  for (const wall of Object.values(lot.walls)) {
    if (wall.level !== level) continue;
    const [p, q] = segment(wall),
      a = point(p[0], p[1]),
      b = point(q[0], q[1]);
    const side = wall.dir === 'h' ? (b.x >= a.x ? 'b' : 'a') : b.z >= a.z ? 'a' : 'b';
    const opening = byEdge.get(wall.id);
    out.push({
      a,
      b,
      wall,
      side,
      start: 0,
      end: Math.hypot(b.x - a.x, b.z - a.z),
      opening,
      door: !!opening && db?.openings[opening.defId]?.kind === 'door',
    });
  }
  for (const wall of Object.values(lot.strokes ?? {})) {
    if (wall.level !== level) continue;
    const path = flatten(wall.points);
    const holes = db
      ? wall.insets.map((op) => ({ op, start: op.at - op.width * 0.5, end: op.at + op.width * 0.5 }))
      : [];
    const cuts = holes.flatMap((o) => [o.start, o.end]).sort((a, b) => a - b);
    for (const e of path) {
      const marks = [e.start, ...cuts.filter((x) => x > e.start + EPS && x < e.end - EPS), e.end];
      for (let i = 1; i < marks.length; i++) {
        const start = marks[i - 1],
          end = marks[i],
          mid = (start + end) * 0.5;
        const at = (s: number) => mix(e.a, e.b, (s - e.start) / (e.end - e.start));
        const opening = holes.find((o) => mid > o.start && mid < o.end)?.op;
        out.push({
          a: at(start),
          b: at(end),
          wall,
          side: 'b',
          start,
          end,
          opening,
          door: !!opening && db?.openings[opening.defId]?.kind === 'door',
        });
      }
    }
  }
  return out;
}

export function lengthIn(lot: Lot, id: string) {
  const w = lot.strokes?.[id];
  if (w) return lengthOf(flatten(w.points));
  const edge = lot.walls[id];
  if (!edge) return 0;
  const [a, b] = segment(edge);
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}
