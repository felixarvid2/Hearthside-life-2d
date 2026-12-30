// Transient overlays, keyed by world identity so previews are never serialized.
import type { PointXZ as Point, WorldState } from '../core/types';
export interface Guide {
  pitch: number;
  angle: number;
  origin: Point;
}
export interface Sketch {
  guide: Guide;
  level: number;
  paths: Point[][];
  handles: Point[];
  ok: boolean;
  fill?: Point[][];
  preview?: import('../core/types').Platform | import('../core/types').Flight;
  inset?: { a: Point; b: Point; door: boolean; flip: boolean };
  mark?: Point;
  active?: number;
  closed?: boolean;
  arrange?: boolean;
  cover?:import('../core/types').Roof;
  ghost?: import('../core/types').PlacedObject[];
}
export const sketches = new WeakMap<WorldState, Sketch>();
export const guides = new WeakMap<WorldState, Guide>();
export function guideFor(s: WorldState) {
  let guide = guides.get(s);
  if (!guide) {
    guide = { pitch: 0, angle: 0, origin: { x: 0, z: 0 } };
    guides.set(s, guide);
  }
  return guide;
}
