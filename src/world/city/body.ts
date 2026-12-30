import type { WorldState, Person, Posture } from '../../core/types';
import type { AnimId } from '../../core/anim';
import type { Tile, WorldSlot } from '../../core/nav';
import type { Point } from '../free/math';

// Only one of a person's position, a timed street passage and an indoor
// assignment is active. The latter preserves the shift and attendance clock.
export type Loc = Point & {
  level: number;
  rise?: number;
  facing: number;
  posture: Posture;
  kind: 'lot';
  lotId: string;
};
export type Mark = Point & { level?: number; rise?: number };
export type Post = Loc & {
  type: 'school' | 'work' | 'pickup' | 'shop' | 'customer' | 'errand';
  route: Mark[];
  change: number;
  activity: string;
  gesture: AnimId;
  key: string;
  since: number;
  failed?: number;
  slot?: WorldSlot;
  back?: Mark;
  destination?: Tile;
  tool?: string;
  look?: Point;
  reached?: number;
  breakAt?: number;
  manual?: { x: number; z: number; station: number; until?: number };
};
export function postOf(p?: Person): Post | undefined {
  return p?.location.kind === 'offlot' ? p.location.post : undefined;
}
export function bodyOf(p?: Person): Loc | undefined {
  return p?.location.kind === 'lot' ? p.location : postOf(p);
}
export function validatePost(s: WorldState, p: Person, d: Post) {
  const lot = s.lots[d?.lotId];
  if (
    !lot ||
    d.lotId !== p.location.lotId ||
    d.kind !== 'lot' ||
    !['school', 'pickup', 'work', 'shop', 'customer', 'errand'].includes(d.type)
  )
    return false;
  const inside = (q: Mark) =>
    !!q &&
    Number.isFinite(q.x) &&
    Number.isFinite(q.z) &&
    q.x >= 0 &&
    q.z >= 0 &&
    q.x < lot.width &&
    q.z < lot.depth &&
    (q.level === undefined || (Number.isInteger(q.level) && q.level >= 0 && q.level <= 4)) &&
    (q.rise === undefined || (Number.isFinite(q.rise) && Math.abs(q.rise) <= 4));
  return (
    inside(d) &&
    Number.isInteger(d.level) &&
    Number.isFinite(d.facing) &&
    [d.change, d.since].every(Number.isFinite) &&
    typeof d.activity === 'string' &&
    typeof d.key === 'string' &&
    Array.isArray(d.route) &&
    d.route.length <= 4096 &&
    d.route.every(inside) &&
    (!d.back || inside(d.back)) &&
    (!d.manual ||
      (inside(d.manual) &&
        Number.isInteger(d.manual.station) &&
        d.manual.station >= 0 &&
        d.manual.station <= 6)) &&
    (!d.destination || inside(d.destination)) &&
    (!d.slot ||
      (inside(d.slot) &&
        inside(d.slot.approach) &&
        !!lot.objects[d.slot.objectId] &&
        typeof d.slot.slotId === 'string'))
  );
}
