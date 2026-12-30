import type { ContentDB } from '../content/types';
import type { WorldState, FurniturePose } from '../core/types';
import type { PlacementState } from '../game/api';
import { guideFor } from './sketch';
import { boundaries } from '../world/free/edges';
import { localToWorld, poseOf, worldToLocal } from '../world/free/pose';
import {
  sub,
  dist,
  unit,
  add,
  mul,
  left,
  dot,
  mix,
  clamp,
  project,
  toGrid,
  point,
  type Point,
} from '../world/free/math';

export function moveGhost(s: WorldState, db: ContentDB, p: PlacementState, aim: Point): FurniturePose {
  const lot = s.lots[s.activeLotId],
    d = db.objects[p.defId],
    fp = d.footprint,
    pose = poseOf(p, fp);
  const { pitch, angle, origin } = guideFor(s);
  const q = pitch
    ? toGrid(aim, pitch, angle, origin)
    : point(Math.round(aim.x * 100) / 100, Math.round(aim.z * 100) / 100);
  if (d.layer === 'wall' || d.needsWall) {
    let target = pose,
      best = 1.2;
    for (const e of boundaries(lot, p.level, db)) {
      if (e.opening) continue;
      const joint = mix(e.a, e.b, project(aim, e.a, e.b)),
        gap = dist(joint, aim);
      if (gap > best) continue;
      best = gap;
      const normal = left(unit(sub(e.b, e.a)));
      const dir = dot(sub(aim, joint), normal) >= 0 ? normal : mul(normal, -1);
      target = {
        ...pose,
        ...add(joint, mul(dir, fp.d * pose.sz * 0.5)),
        angle: (Math.atan2(dir.x, dir.z) * 180) / Math.PI,
      };
    }
    if (best < 1.2) return target;
  }
  if (d.layer === 'surface')
    for (const o of Object.values(lot.objects)) {
      if (o.level !== p.level) continue;
      const base = db.objects[o.defId];
      if (!base?.surfaceHeight) continue;
      const bp = poseOf(o, base.footprint),
        u = worldToLocal(bp, base.footprint, aim);
      if (u.x < 0 || u.z < 0 || u.x > base.footprint.w || u.z > base.footprint.d) continue;
      const x = clamp(u.x, fp.w / 2, base.footprint.w - fp.w / 2),
        z = clamp(u.z, fp.d / 2, base.footprint.d - fp.d / 2);
      return {
        ...pose,
        ...localToWorld(bp, base.footprint, x, z),
        angle: bp.angle,
        sx: bp.sx,
        sz: bp.sz,
        sy: bp.sy,
        lift: bp.lift,
        flip: bp.flip,
      };
    }
  return { ...pose, ...q };
}
