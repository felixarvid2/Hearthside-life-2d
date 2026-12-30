import {joinery} from '../../world/woodshop'
import {copyLayers} from '../../building/facings';
import {barePose,geometry} from './contours';
import type { ContentDB } from '../../content/types';
import type { FinishRef, TilePos } from '../../core/types';
import { fail, ref } from '../shared';
import { type Blueprint, costs, validBlueprint } from './model';

export const designBytes = 4 * 1024 * 1024;
const format = 'hearthside.design';
const invalid = 'Choose a valid Hearthside house or room file.';
const sizeError = 'This design exceeds the 4 MB limit.';
export const byteLength = (text: string) => new TextEncoder().encode(text).byteLength;
const pos = ({ x, z, level }: TilePos) => ({ x, z, level });
const finish = ({ designId, paletteId, tint, pattern }: FinishRef): FinishRef => ({
  designId,
  paletteId,
  ...(tint ? { tint } : {}),
  ...(pattern ? { pattern } : {}),
});
const sameEdge = <T extends TilePos & { dir: 'v' | 'h' }>(w: T) => ({ ...pos(w), dir: w.dir });
const bounds = (v: { x0: number; x1: number; z0: number; z1: number }) => ({
  x0: v.x0,
  x1: v.x1,
  z0: v.z0,
  z1: v.z1,
});

/** White-list the building data in both directions. In particular never embed a library id,
 * a thumbnail supplied by another player, pricing, or information from their save. */
export function cleanPlan(db: ContentDB, a: Blueprint): Blueprint | null {
  if (!validBlueprint(db, a) || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(a.name)) return null;
  const plan: Blueprint = {
    ...geometry(a),kind: a.kind,
    name: a.name.trim(),
    width: a.width,
    depth: a.depth,
    cells: a.cells.map((v) => ({
      ...pos(v),
      ...(v.ceiling ? { ceiling: v.ceiling } : {}),
      ...(v.finish ? { finish: finish(v.finish) } : {}),
      ...(v.balcony === true ? { balcony: true } : {}),
      ...(v.patio === true ? { patio: true } : {}),
    })),
    walls: a.walls.map((w) => ({
      ...sameEdge(w),
      height: w.height,
      path: w.path,
      corner: w.corner,
      sideA: finish(w.sideA),
      sideB: finish(w.sideB),
    })),
    openings: a.openings.map((o) => ({ ...sameEdge(o), defId: o.defId, flip: o.flip, ...([1,2,3].includes(o.trim??0)?{trim:o.trim}:{}) })),
    objects: a.objects.map((o) => ({
      ...pos(o),
      ...(o.pose?{pose:barePose(o.pose)}:{}),defId:o.defId,
      rot:o.rot,
      finishes: { ...o.finishes },
      ...(o.trim
        ? {
            trim: {
              dx: o.trim.dx,
              dz: o.trim.dz,
              lift: o.trim.lift,
              size: o.trim.size,
              angle: o.trim.angle,
              flip: o.trim.flip,
              ink: o.trim.ink,
              pattern: o.trim.pattern,
              pixels: o.trim.pixels,
            },
          }
        : {}),
      ...(o.joinery?{joinery:joinery(o)}:{}),
      ...(o.facings?{facings:copyLayers(o.facings)}:{}),
      ...(o.dyes ? { dyes: { body: o.dyes.body, detail: o.dyes.detail } } : {}),
    })),
  };
  if (a.basement) {
    const { x, z, dx, dz } = a.basement;
    plan.basement = { x, z, dx, dz };
  }
  if (a.fences?.length)
    plan.fences = a.fences.map((f) => ({
      ...sameEdge(f),
      defId: f.defId,
      ...(f.variant !== undefined ? { variant: f.variant } : {}),
    }));
  if (a.roofs?.length)
    plan.roofs = a.roofs.map((r) => ({
      ...bounds(r),
      level: r.level,
      ...(r.rings?{rings:r.rings.map(loop=>loop.map(p=>({x:p.x,z:p.z}))),bearing:r.bearing}:{}),
      ...(r.attic?{attic:true}:{}),
      ...(r.dormer?{dormer:true,dormerWidth:r.dormerWidth}:{}),
      ridge: r.ridge,
      pitch: r.pitch,
      eaves:r.eaves,
      styleId: r.styleId,
      finish: { designId: r.finish.designId, paletteId: r.finish.paletteId },
    }));
  if (a.pools?.length)
    plan.pools = a.pools.map((p) => ({
      ...bounds(p),
      level: 0,
      styleId: p.styleId,
      ladders: p.ladders.map((l) => ({ x: l.x, z: l.z, side: l.side })),
    }));
  if (!plan.openings.every((o) => ref(o.defId)) || !Number.isSafeInteger(costs(db, plan).total)) return null;
  return plan;
}
export function requirements(db:ContentDB,a:Blueprint){
  return [...new Set(a.objects.map(o=>o.defId))].map(id=>{
    const d=db.objects[id]
    return {id,group:d.category,kind:d.subcategory||'',w:d.footprint.w,d:d.footprint.d,layer:d.layer,
      wall:!!d.needsWall,solid:d.blocksMovement,slots:d.slots.length,stair:d.stair?.kind||'',
      actions:d.interactions.slice(0,12)}
  })
}

export function designFile(db: ContentDB, a: Blueprint) {
  const plan = cleanPlan(db, a);
  if (!plan) return fail(invalid);
  const text = JSON.stringify({ format, version: 1, plan, requirements:requirements(db,plan) });
  if (byteLength(text) > designBytes) return fail(sizeError);
  return { ok: true as const, text };
}
export function readDesign(db: ContentDB, text: string) {
  if (typeof text !== 'string') return fail(invalid);
  if (text.length > designBytes || byteLength(text) > designBytes) return fail(sizeError);
  try {
    const data = JSON.parse(text.replace(/^\uFEFF/, ''));
    if (data?.format !== format || data.version !== 1) return fail(invalid);
    const plan = cleanPlan(db, data.plan);
    if (!plan) return fail(invalid);
    return { ok: true as const, plan };
  } catch {
    return fail(invalid);
  }
}
