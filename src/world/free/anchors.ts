import type { ObjectDef, ObjectSlot } from '../../content/types';
import type { PlacedObject } from '../../core/types';
import type { Tile, WorldSlot } from '../../core/nav';
import type { AccessContext, SlotAccess } from '../slots';
import { facingDir } from '../../core/geometry';
import { bearing, exact, localToWorld, poseOf, position } from './pose';
import { add, sub, mul, point, dot, dist, unit, clamp, type Point } from './math';
import type { Space } from './space';

export function metricSlot(o: PlacedObject, d: ObjectDef, s: ObjectSlot): WorldSlot {
  const fp = d.footprint,
    p = poseOf(o, fp),
    at = localToWorld(p, fp, s.pos[0], s.pos[1]);
  const level = o.level ? { level: o.level } : {};
  return {
    objectId: o.id,
    slotId: s.id,
    kind: s.kind,
    ...at,
    height: s.height * p.sy + p.lift,
    facing: bearing(p, s.facing),
    approach: { ...exact(localToWorld(p, fp, s.approach[0] + 0.5, s.approach[1] + 0.5)), ...level },
    posture: s.posture,
    ...level,
    ...(s.excludes ? { excludes: s.excludes } : {}),
  };
}

/** Approach from the face nearest an anchor. The margin beside a bed or
 * chair is a human distance and is independent of the furniture scale. */
function sides(o: PlacedObject, d: ObjectDef, anchor: Point) {
  const fp = d.footprint,
    p = poseOf(o, fp),
    { w, d: depth } = fp;
  const out: Point[] = [];
  const x = clamp(anchor.x, 0.5, w - 0.5),
    z = clamp(anchor.z, 0.5, depth - 0.5);
  for (const gap of [0.36, 0.24, 0.52]) {
    const dx = gap / p.sx,
      dz = gap / p.sz;
    for (const [u, v] of [
      [x, depth + dz],
      [-dx, z],
      [w + dx, z],
      [x, -dz],
    ])
      out.push(localToWorld(p, fp, u, v));
  }
  return out;
}

export function approachPoints(space: Space, o: PlacedObject, d: ObjectDef): Tile[] {
  const fp = d.footprint,
    p = poseOf(o, fp);
  const choices: Point[] = [];
  if (!d.blocksMovement) choices.push(p);
  for (let x = 0; x < fp.w; x++)
    for (let z = 0; z < fp.d; z++) {
      if (x === 0 || x === fp.w - 1 || z === 0 || z === fp.d - 1)
        choices.push(...sides(o, d, point(x + 0.5, z + 0.5)));
    }
  const used = new Set<string>(),
    out: Tile[] = [];
  for (const a of choices) {
    const key = a.x.toFixed(2) + ',' + a.z.toFixed(2);
    if (used.has(key) || !space.clear(a) || space.wall(a, p)) continue;
    used.add(key);
    out.push(exact(a));
  }
  return out;
}

export function metricAccess(
  ctx: AccessContext,
  obj: PlacedObject,
  def: ObjectDef,
  allowSeat = true,
): SlotAccess[] {
  const space = ctx.grid.space!,
    fp = def.footprint,
    p = poseOf(obj, fp);
  return def.slots.map((s): SlotAccess => {
    const slot = metricSlot(obj, def, s),
      approach = position(slot.approach);
    const local = point(s.pos[0], s.pos[1]);
    const inside = local.x >= 0 && local.x < fp.w && local.z >= 0 && local.z < fp.d;
    const anchor = localToWorld(p, fp, clamp(local.x, 0.1, fp.w - 0.1), clamp(local.z, 0.1, fp.d - 0.1));
    const clear = (q: Point) =>
      space.clear(q) && !space.hit(q, slot, 0.105, obj.id, obj.supportId) && !space.wall(slot, anchor);
    if (clear(approach)) return { slot, usable: true, via: 'definition' };
    if (allowSeat && def.layer === 'surface' && !inside) {
      const id = space.hit(approach),
        seat = id ? ctx.objectById(id) : undefined;
      const sd = seat && ctx.content.objects[seat.defId];
      if (seat && sd && seat !== obj && seat.id !== obj.supportId)
        for (const a of metricAccess(ctx, seat, sd, false)) {
          if (!a.usable || a.slot.kind !== 'sit') continue;
          const sit = a.slot;
          if (
            dist(sit, p) > 2.25 ||
            dot(facingDir(sit.facing), unit(sub(p, sit))) < 0.5 ||
            space.wall(sit, p)
          )
            continue;
          return {
            slot: {
              ...slot,
              x: sit.x,
              z: sit.z,
              height: sit.height,
              facing: sit.facing,
              approach: sit.approach,
              posture: sit.posture,
            },
            usable: true,
            via: 'seat',
            seatId: seat.id,
          };
        }
    }
    if (inside) {
      const candidates = sides(obj, def, local);
      const merit = (q: Point) => dist(q, slot) + dist(q, approach) * 0.65;
      candidates.sort((a, b) => merit(a) - merit(b));
      const q = candidates.find(clear);
      if (q)
        return {
          slot: { ...slot, approach: { ...slot.approach, ...exact(q) } },
          usable: true,
          via: 'nearby',
        };
    }
    return { slot, usable: false, via: 'none' };
  });
}
