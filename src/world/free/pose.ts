import type { ObjectDef } from '../../content/types';
import type { PlacedObject, FurniturePose, Rot } from '../../core/types';
import { normalizeAngle, rotatedSize, type Footprint } from '../../core/geometry';
import type { Tile } from '../../core/nav';
import { add, sub, point, rotate, corners, type Point } from './math';

type Obj = Pick<PlacedObject, 'x' | 'z' | 'rot' | 'pose' | 'trim'>;
export const rad = (a: number) => (a * Math.PI) / 180;
export const exact = (p: Point): Tile => ({ x: Math.floor(p.x), z: Math.floor(p.z), at: point(p.x, p.z) });
export const position = (t: Tile): Point => t.at ?? point(t.x + 0.5, t.z + 0.5);

export function poseOf(o: Obj, fp: Footprint): FurniturePose {
  if (o.pose) return o.pose;
  const size = rotatedSize(fp, o.rot),
    trim = o.trim,
    scale = (trim?.size ?? 100) / 100;
  return {
    x: o.x + size.w * 0.5 + (trim?.dx ?? 0) / 100,
    z: o.z + size.d * 0.5 + (trim?.dz ?? 0) / 100,
    angle: o.rot * 90 + (trim?.angle ?? 0),
    sx: scale,
    sz: scale,
    sy: scale,
    lift: (trim?.lift ?? 0) / 100,
    flip: !!trim?.flip,
  };
}
export function localToWorld(p: FurniturePose, fp: Footprint, x: number, z: number) {
  return add(
    p,
    rotate(point((x - fp.w * 0.5) * p.sx * (p.flip ? -1 : 1), (z - fp.d * 0.5) * p.sz), rad(p.angle)),
  );
}
export function worldToLocal(p: FurniturePose, fp: Footprint, q: Point) {
  const a = rotate(sub(q, p), -rad(p.angle));
  return point(fp.w * 0.5 + (a.x / p.sx) * (p.flip ? -1 : 1), fp.d * 0.5 + a.z / p.sz);
}
export function bearing(p: FurniturePose, local: number) {
  return normalizeAngle(
    rad(p.angle) + Math.atan2(Math.sin(local) * p.sx * (p.flip ? -1 : 1), Math.cos(local) * p.sz),
  );
}
export function footprint(o: Obj, fp: Footprint) {
  const pose = poseOf(o, fp);
  return corners(0, 0, fp.w, fp.d).map((q) => localToWorld(pose, fp, q.x, q.z));
}
/** Preserve real gaps in the footprint (e.g. a corner sofa). */
export function shapes(o: Obj, def: Pick<ObjectDef, 'footprint' | 'openCells'>): Point[][] {
  const fp = def.footprint,
    pose = poseOf(o, fp);
  if (!def.openCells?.length) return [footprint(o, fp)];
  const result: Point[][] = [];
  for (let z = 0; z < fp.d; z++)
    for (let x = 0; x < fp.w; x++) {
      if (def.openCells.some(([u, v]) => x === u && z === v)) continue;
      result.push(corners(x, z, 1, 1).map((q) => localToWorld(pose, fp, q.x, q.z)));
    }
  return result;
}
export function place(pose: FurniturePose, fp: Footprint, width: number, depth: number) {
  const rot = (((Math.round(pose.angle / 90) % 4) + 4) % 4) as Rot;
  const { w, d } = rotatedSize(fp, rot);
  return {
    rot,
    x: Math.max(0, Math.min(width - w, Math.round(pose.x - w / 2))),
    z: Math.max(0, Math.min(depth - d, Math.round(pose.z - d / 2))),
    pose: { ...pose, angle: ((pose.angle % 360) + 360) % 360 },
  };
}
export function follows(
  parent: FurniturePose,
  to: FurniturePose,
  child: FurniturePose,
  fp: Footprint,
): FurniturePose {
  const q = worldToLocal(parent, fp, child),
    flip = to.flip !== parent.flip;
  const at = localToWorld(to, fp, q.x, q.z);
  const sideways = Math.abs(Math.sin(rad(child.angle - parent.angle))) > 0.707;
  return {
    ...child,
    ...at,
    angle: to.angle + (flip ? -1 : 1) * (child.angle - parent.angle),
    flip: flip ? !child.flip : child.flip,
    sx: child.sx * (sideways ? to.sz / parent.sz : to.sx / parent.sx),
    sz: child.sz * (sideways ? to.sx / parent.sx : to.sz / parent.sz),
    sy: (child.sy * to.sy) / parent.sy,
    lift: to.lift + ((child.lift - parent.lift) * to.sy) / parent.sy,
  };
}
