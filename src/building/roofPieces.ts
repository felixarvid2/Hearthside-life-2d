// A room may share part of an old rectangular roof with its neighbour.
// Clip on the party wall. A cut never creates two copies of the paid value.
import type { Lot, Roof, WorldState } from '../core/types';
import type { ContentDB } from '../content/types';
import type { Room } from '../world/rooms';
import { newId } from '../core/ids';
import { point, rotate, type Point } from '../world/free/math';
import { joined, without, measured, intersection, roomKey, sameKeys } from '../world/free/surfaces';
import { roofShape, roofBox, roofIntersectsUpper, validCover } from '../world/free/canopy';
import { roofsOverlap, roofArea } from '../world/roofs';
import { chargeFor } from './plans';
import { roofPrice } from './exteriorPlans';

type Shape = Point[][];
const area = (q: Shape) => measured([q]);
type Budget = { s: WorldState; db: ContentDB; lot: Lot; next: Lot; cost: number };
function check(next: Lot, parts: Roof[]) {
  for (const p of parts) {
    if (!validCover(p, next.width, next.depth)) return 'Check the roof contour.';
    if (roofIntersectsUpper(next, p.level, p)) return 'Put the roof on the highest floor.';
    if (Object.values(next.roofs ?? {}).some((r) => r !== p && r.level === p.level && roofsOverlap(r, p)))
      return 'That roof would overlap another one.';
  }
}
function resize(job: Budget, roof: Roof, source: Shape, dest: Shape, copy = false) {
  const { s, db } = job;
  const price = (q: Shape) => roofPrice(roof.styleId, roof.finish, roofBox(q), db);
  const from = price(source),
    to = price(dest);
  const delta = chargeFor(s, copy ? to : Math.max(0, to - from));
  job.cost += delta;
  const cost = copy
    ? delta
    : Math.min(
        to,
        (roof.purchasePrice === undefined
          ? from
          : Math.round((roof.purchasePrice * area(source)) / roofArea(roof))) + delta,
      );
  return { ...roof, ...roofBox(dest), ...(copy ? { boughtAt: s.clock.minutes } : {}), purchasePrice: cost };
}
export function moveCovers(
  job: Budget & { counter: { nextId: number } },
  level: number,
  source: Shape,
  target: Shape,
  copy: boolean,
  vector: (v: Point) => Point,
  region: (v: Shape) => Shape,
) {
  const { lot, next, counter } = job,
    changed: Roof[] = [];
  if (!lot.roofs) return;
  const out = (next.roofs = { ...lot.roofs });
  for (const r of Object.values(lot.roofs)) {
    if (r.level !== level) continue;
    const plan = roofShape(r),
      inside = intersection([plan], [source]);
    if (measured(inside) < 0.00001) continue;
    const remaining = copy ? [plan] : without([plan], [source]).filter((d) => area(d) > 0.00001);
    if (!copy) delete out[r.id];
    let reuse = !copy;
    const key = () => {
      if (reuse) {
        reuse = false;
        return r.id;
      }
      return newId(counter, 'roof');
    };
    if (!copy)
      for (const d of remaining) {
        const id = key();
        changed.push((out[id] = { ...resize(job, r, d, d), id }));
      }
    const axis = vector(rotate(point(1, 0), ((r.bearing ?? (r.ridge === 'h' ? 0 : 90)) * Math.PI) / 180));
    const bearing = (-Math.atan2(axis.z, axis.x) * 180) / Math.PI;
    for (const part of inside) {
      if (area(part) < 0.00001) continue;
      const dest = Math.abs(area(part) - area(source)) < 0.00005 ? target : region(part);
      const id = key();
      changed.push((out[id] = { ...resize(job, r, part, dest, copy), id, bearing }));
    }
  }
  return check(next, changed);
}

// When dragging a shared wall, update both halves together. A free canopy
// or a porch has its own outline and must not cling to nearby walls.
export function refitCovers(job: Budget, level: number, before: Room[], after: Room[]) {
  const { lot, next } = job;
  if (!lot.roofs) return;
  const old = before.filter((r) => !r.outdoor && r.rings),
    now = after.filter((r) => !r.outdoor && r.rings);
  const out = (next.roofs = { ...lot.roofs }),
    changed: Roof[] = [];
  for (const cover of Object.values(lot.roofs)) {
    if (cover.level !== level) continue;
    const plan = roofShape(cover);
    const group = old.filter((r) => measured(without([r.rings!], [plan])) < 0.00001);
    if (!group.length || Math.abs(measured(group.map((r) => r.rings!)) - area(plan)) > 0.00001) continue;
    const replacements = group.map((r) => now.find((n) => sameKeys(roomKey(r), roomKey(n))));
    if (replacements.some((r) => !r)) continue;
    const rings = joined(replacements.map((r) => r!.rings!));
    if (rings.length !== 1) continue;
    if (measured(without([plan], rings)) + measured(without(rings, [plan])) < 0.00001) continue;
    changed.push((out[cover.id] = resize(job, cover, plan, rings[0])));
  }
  return check(next, changed);
}
