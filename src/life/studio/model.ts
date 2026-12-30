import {joinery,type Joinery} from '../../world/woodshop'
import {validLayers} from '../../building/facings';
import {roomContours,geometryValue,validContours,type Contours} from './contours';
import {validPose} from '../../world/free/fit';
import {contains,point,bounds} from '../../world/free/math';
import {poseOf} from '../../world/free/pose';
import { exteriorOf } from '../../content/exterior';
import { poolPrice } from '../../building/poolPlans';
import { isPoolEdgeTile, POOL_MAX_EDGE, POOL_MIN_LONG, POOL_MIN_SHORT } from '../../world/pools';
import {validCover} from '../../world/free/canopy';
import { roofPrice } from '../../building/exteriorPlans';
import type { Fence, Roof, Pool } from '../../core/types';
import type { ContentDB } from '../../content/types';
import type { Dyes, EdgeDir, FinishRef, Lot, Rot, TilePos } from '../../core/types';
import { edgeKey, parseEdgeKey, tileKey } from '../../core/ids';
import { objectTiles } from '../../world/placement';
import { resolveFinishes } from '../../world/objects';
import { computeRooms, type Room } from '../../world/rooms';
import { structurePrice } from '../../building/buildPlans';
import { validLevel } from '../../world/levels';
import { natural, ref } from '../shared';

// Plans carry catalogue selections and relative positions only. Never copy a resident, an
// ownership id, a bill, perishable food, the condition of an object or a purchase price.
export interface Cell extends TilePos {
  ceiling?: string;
  finish?: FinishRef;
  balcony?: boolean;
  patio?: boolean;
}
export type Railing = Omit<Fence, 'id' | 'purchasePrice' | 'boughtAt'>;
export type Basin = Omit<Pool, 'id' | 'purchasePrice' | 'boughtAt'>;
export type Cover = Omit<Roof, 'id' | 'purchasePrice' | 'boughtAt'>;
export interface Line extends TilePos {
  path?: number[];
  corner?: number;
  dir: EdgeDir;
  height: number;
  sideA: FinishRef;
  sideB: FinishRef;
}
export interface Aperture extends TilePos {
  trim?: number;
  dir: EdgeDir;
  defId: string;
  flip: boolean;
}
export interface Piece extends TilePos {
  joinery?:Joinery;
  pose?:import('../../core/types').FurniturePose;
  trim?: import('../../core/types').PlacedObject['trim'];
  dyes?: Dyes;
  facings?:import('../../building/facings').Facing[];
  defId: string;
  rot: Rot;
  finishes: Record<string, string>;
}
export interface Blueprint extends Contours {
  basement?: Lot['basement'];
  kind: 'room' | 'house';
  name: string;
  width: number;
  depth: number;
  pools?: Basin[];
  roofs?: Cover[];
  fences?: Railing[];
  cells: Cell[];
  walls: Line[];
  openings: Aperture[];
  objects: Piece[];
}
export type Design = Blueprint & { id: string };
export type XY = { x: number; z: number };
export const key = (a: TilePos) => tileKey(a.level, a.x, a.z);
export const edge = (a: Line | Aperture | Railing) => edgeKey(a.level, a.dir, a.x, a.z);
export const levels = (plan: Blueprint) => 1 + Math.max(0, ...[...plan.cells,...plan.strokes??[],...plan.patches??[],...plan.platforms??[],...plan.terrainHeights??[]].map(t=>t.level),...(plan.flights??[]).map(t=>t.level+1));
export const maxDesigns = 48;
export const copy = <T>(a: T): T => JSON.parse(JSON.stringify(a));

export function captureRoom(lot: Lot, db: ContentDB, room: Room, name: string): Blueprint {
  const box=room.rings?bounds(room.rings[0]):undefined;
  const x0=box?Math.floor(box.x0):Math.min(...room.tiles.map(t=>t.x));
  const z0=box?Math.floor(box.z0):Math.min(...room.tiles.map(t=>t.z));
  const width=box?Math.ceil(box.x1)-x0:Math.max(...room.tiles.map(t=>t.x))-x0+1;
  const depth=box?Math.ceil(box.z1)-z0:Math.max(...room.tiles.map(t=>t.z))-z0+1;
  const relative = (t: XY) => ({ x: t.x - x0, z: t.z - z0, level: 0 });
  const tile = (t: XY) => tileKey(room.level, t.x, t.z);
  const coords = new Set(room.tiles.map(tile));
  const cells:Cell[] = room.tiles.map((t) => ({
    ...relative(t),
    finish: lot.floors[tile(t)],
    ceiling: lot.ceilings?.[tile(t)],
  }));
  const lines = new Set(room.sides.map((s) => s.wallId));
  const walls = [...lines].filter(id=>lot.walls[id]).map((id) => {
    const w = lot.walls[id]!;
    return {
      ...relative(w),
      dir: w.dir,
      corner: w.corner,
      path: w.path?.map((n, i) => n - (i % 2 ? z0 : x0)),
      height: w.height,
      sideA: w.sideA,
      sideB: w.sideB,
    };
  });
  const openings = Object.values(lot.openings)
    .filter((o) => lines.has(o.wallId))
    .map((o) => {
      const w = parseEdgeKey(o.wallId);
      return { ...relative(w), dir: w.dir, defId: o.defId, flip: o.flip };
    });
  const objects = Object.values(lot.objects)
    .filter(
      (o) =>
        o.level === room.level &&
        !o.snowman &&
        db.objects[o.defId] &&
        (room.rings?contains(room.rings,poseOf(o,db.objects[o.defId].footprint)):
        objectTiles(o, db.objects[o.defId]).every((t) => coords.has(tile(t)))) ,
    )
    .map((o) => ({
      ...relative(o),
      ...(o.pose?{pose:{...o.pose,x:o.pose.x-x0,z:o.pose.z-z0}}:{}),
      defId: o.defId,
      rot: o.rot,
      finishes: o.finishes,
      joinery:o.joinery,
      dyes: o.dyes,
      facings:o.facings,
      trim: o.trim,
    }));
  for(const o of objects)for(const t of objectTiles(o,db.objects[o.defId])){
    if(t.x<0||t.z<0||t.x>=width||t.z>=depth||cells.some(c=>c.x===t.x&&c.z===t.z))continue;
    cells.push({x:t.x,z:t.z,level:0,finish:undefined,ceiling:undefined});
  }
  return copy({ kind: 'room', name, width, depth, cells, walls, openings, objects,...roomContours(lot,room,{x:x0,z:z0}) });
}
export function allRooms(lot: Lot) {
  return Array.from({ length: lot.levels }, (_, i) => computeRooms(lot, i))
    .flat()
    .filter((r) => !r.outdoor);
}
export function wallPrice(db: ContentDB, w: Line) {
  const scale = w.path ? Math.hypot(w.path[2] - w.path[0], w.path[3] - w.path[1]) : 1;
  return Math.round(
    scale *
      (structurePrice(w.height) +
        db.wallDesigns[w.sideA.designId]!.price +
        db.wallDesigns[w.sideB.designId]!.price),
  );
}
export function holes(db: ContentDB, a: Blueprint) {
  const keys = new Set<string>();
  for (const o of a.objects)
    if (db.objects[o.defId]?.stair)
      for (const t of objectTiles(o, db.objects[o.defId])) keys.add(tileKey(o.level + 1, t.x, t.z));
  return keys;
}
export function costs(db: ContentDB, a: Blueprint) {
  const extra=geometryValue(db,a);
  const skip = holes(db, a);
  const pools = (a.pools ?? []).reduce((n, r) => n + poolPrice(r.styleId, r, db), 0);
  const roofs = (a.roofs ?? []).reduce((n, r) => n + roofPrice(r.styleId, r.finish, r, db), 0);
  const fences = (a.fences ?? []).reduce((n, f) => n + exteriorOf(db).fences[f.defId]!.price, 0);
  const floors = extra.floors+a.cells.reduce(
    (n, t) => n + (t.finish && !skip.has(key(t)) ? db.floorDesigns[t.finish.designId]!.price : 0),
    a.basement ? 25000 + 1250 * a.cells.filter((t) => t.level === 4 && t.finish).length : 0,
  );
  const walls = extra.walls+a.walls.reduce((n, w) => n + wallPrice(db, w), 0);
  const openings = extra.openings+a.openings.reduce((n, o) => n + db.openings[o.defId]!.price, 0);
  const furniture = a.objects.reduce((n, o) => n + db.objects[o.defId]!.price, 0);
  return {
    floors,
    walls,
    openings,
    furniture,
    roofs,
    fences,
    pools,
    total: pools + floors + walls + openings + furniture + roofs + fences,
  };
}
export const hex = (v: unknown): v is string => typeof v === 'string' && /^#[a-fA-F0-9]{6}$/.test(v);
export function validFinish(db: ContentDB, a: FinishRef, wall = false) {
  return (
    !!a &&
    (a.tint === undefined || hex(a.tint)) &&
    (a.pattern === undefined ||
      (wall ? ['plain', 'stripe', 'panel', 'brick'] : ['plain', 'wood', 'tile']).includes(a.pattern)) &&
    ref(a.designId) &&
    (wall ? db.wallDesigns : db.floorDesigns)[a.designId]?.palettes.some((p) => p.id === a.paletteId) === true
  );
}
export function validBlueprint(db: ContentDB, a: Blueprint): boolean {
  try {
    if (
      !a ||
      !['room', 'house'].includes(a.kind) ||
      typeof a.name !== 'string' ||
      !a.name.trim() ||
      a.name.length > 42 ||
      !natural(a.width) ||
      !natural(a.depth) ||
      !a.width ||
      !a.depth ||
      a.width > 48 ||
      a.depth > 48
    )
      return false;
    if (
      ![a.cells, a.walls, a.openings, a.objects].every(Array.isArray) ||
      (!a.cells.length&&!a.strokes?.length&&!a.patches?.length&&!a.platforms?.length&&!a.terrainHeights?.length) ||
      !validContours(db,a) ||
      a.cells.length > 6912 ||
      a.walls.length > 7200 ||
      a.openings.length > 800 ||
      a.objects.length > 600
    )
      return false;
    const inside = (t: TilePos) =>
      natural(t.x) && natural(t.z) && t.x < a.width && t.z < a.depth && validLevel(t.level);
    if (a.basement !== undefined) {
      if (a.kind !== 'house' || !a.basement) return false;
      const { x, z, dx, dz } = a.basement;
      if (![x, z, dx, dz].every(Number.isSafeInteger) || Math.abs(dx) + Math.abs(dz) !== 1) return false;
      if (
        ![
          [0, x, z],
          [4, x, z],
          [4, x + dx, z + dz],
        ].every(([l, i, j]) => a.cells.some((t) => t.level === l && t.x === i && t.z === j && t.finish))
      )
        return false;
      if (
        a.cells.filter((t) => t.level === 4 && t.finish).length < 4 ||
        a.objects.some((o) => o.level >= 3 && db.objects[o.defId]?.stair)
      )
        return false;
    }
    const tiles = new Set(a.cells.map(key));
    if (
      tiles.size !== a.cells.length ||
      !a.cells.every(
        (t) =>
          inside(t) &&
          (t.ceiling === undefined || hex(t.ceiling)) &&
          (t.finish === undefined || validFinish(db, t.finish)),
      )
    )
      return false;
    const lines = new Set(a.walls.map(edge));
    if (
      lines.size !== a.walls.length ||
      !a.walls.every(
        (w) =>
          validLevel(w.level) &&
          (w.path === undefined ||
            (Array.isArray(w.path) &&
              w.path.length === 4 &&
              w.path.every((v, i) => Number.isFinite(v) && Math.abs(v - (i % 2 ? w.z : w.x)) <= 2))) &&
          (w.corner === undefined || [0, 1, 2, 3].includes(w.corner)) &&
          natural(w.z) &&
          natural(w.x) &&
          (w.dir === 'h'
            ? w.x < a.width && w.z <= a.depth
            : w.dir === 'v' && w.x <= a.width && w.z < a.depth) &&
          Number.isFinite(w.height) &&
          w.height >= 0.3 &&
          w.height <= 6 &&
          validFinish(db, w.sideA, true) &&
          validFinish(db, w.sideB, true),
      )
    )
      return false;
    if (
      new Set(a.openings.map(edge)).size !== a.openings.length ||
      !a.openings.every(
        (o) =>
          ref(o.defId) &&
          !!db.openings[o.defId] &&
          typeof o.flip === 'boolean' &&
          lines.has(edge(o)) &&
          validLevel(o.level) &&
          natural(o.x) &&
          natural(o.z),
      )
    )
      return false;
    const ex = exteriorOf(db);
    if (
      a.pools !== undefined &&
      (!Array.isArray(a.pools) ||
        a.pools.length > 32 ||
        !a.pools.every((p) => {
          const w = p.x1 - p.x0 + 1,
            d = p.z1 - p.z0 + 1;
          if (
            p.level !== 0 ||
            !ref(p.styleId) ||
            !ex.poolStyles[p.styleId] ||
            ![p.x0, p.x1, p.z0, p.z1].every(natural) ||
            p.x1 >= a.width ||
            p.z1 >= a.depth ||
            Math.min(w, d) < POOL_MIN_SHORT ||
            Math.max(w, d) < POOL_MIN_LONG ||
            Math.max(w, d) > POOL_MAX_EDGE
          )
            return false;
          for (let x = p.x0; x <= p.x1; x++)
            for (let z = p.z0; z <= p.z1; z++) if (!tiles.has(tileKey(0, x, z))) return false;
          return (
            Array.isArray(p.ladders) &&
            p.ladders.length > 0 &&
            p.ladders.length <= 48 &&
            p.ladders.every(
              (l) =>
                natural(l.x) &&
                natural(l.z) &&
                isPoolEdgeTile(p as Pool, l.x, l.z) &&
                (l.side === 'n'
                  ? l.z === p.z0
                  : l.side === 'w'
                    ? l.x === p.x0
                    : l.side === 'e'
                      ? l.x === p.x1
                      : l.side === 's' && l.z === p.z1),
            )
          );
        }))
    )
      return false;
    if (
      a.roofs !== undefined &&
      (!Array.isArray(a.roofs) ||
        a.roofs.length > 128 ||
        !a.roofs.every((r) => {
          const style = ref(r.styleId) && ex.roofStyles[r.styleId],
            finish = ref(r.finish?.designId) && ex.roofFinishes[r.finish.designId];
          return (
            style &&
            finish &&
            finish.palettes.some((x) => x.id === r.finish.paletteId) &&
            validLevel(r.level) &&
            validCover(r,a.width,a.depth) &&
            (r.dormerWidth===undefined||Number.isFinite(r.dormerWidth)&&r.dormerWidth>=1&&r.dormerWidth<=6) &&
            [r.x0, r.x1, r.z0, r.z1].every(natural) &&
            r.x0 < r.x1 &&
            r.z0 < r.z1 &&
            r.x1 <= a.width &&
            r.z1 <= a.depth &&
            (r.eaves===undefined||Number.isInteger(r.eaves)&&r.eaves>=0&&r.eaves<=80)&&
            Number.isFinite(r.pitch) &&
            r.pitch >= style.pitchMin &&
            r.pitch <= style.pitchMax &&
            (r.ridge === 'h' || r.ridge === 'v')
          );
        }))
    )
      return false;
    if (
      a.fences !== undefined &&
      (!Array.isArray(a.fences) ||
        a.fences.length > 4096 ||
        new Set(a.fences.map(edge)).size !== a.fences.length ||
        !a.fences.every(
          (f) =>
            ref(f.defId) &&
            ex.fences[f.defId] &&
            validLevel(f.level) &&
            natural(f.z) &&
            natural(f.x) &&
            (f.variant === undefined ||
              (natural(f.variant) && f.variant < ex.fences[f.defId]!.variants.length)) &&
            !lines.has(edge(f)) &&
            (f.dir === 'h'
              ? f.x < a.width && f.z <= a.depth
              : f.dir === 'v' && f.x <= a.width && f.z < a.depth),
        ))
    )
      return false;
    return a.objects.every(
      (o) =>
        inside(o) &&
        (o.pose===undefined||validPose(o.pose))&&
        (o.joinery===undefined||!!joinery(o))&&
        (o.facings===undefined||validLayers(o.facings))&&
        (o.trim === undefined ||
          ([o.trim.dx, o.trim.dz, o.trim.lift, o.trim.size, o.trim.angle ?? 0].every(
            (n) => Number.isFinite(n) && Math.abs(n) <= 150,
          ) &&
            (!o.trim.pixels || /^[a-f0-9]{864}$/i.test(o.trim.pixels)))) &&
        (o.dyes === undefined || (hex(o.dyes.body) && hex(o.dyes.detail))) &&
        ref(o.defId) &&
        !!db.objects[o.defId] &&
        [0, 1, 2, 3].includes(o.rot) &&
        !!o.finishes &&
        typeof o.finishes === 'object' &&
        !Array.isArray(o.finishes) &&
        resolveFinishes(db.objects[o.defId]!, o.finishes).ok &&
        objectTiles(o, db.objects[o.defId]).every((t) => tiles.has(tileKey(o.level, t.x, t.z))),
    );
  } catch {
    return false;
  }
}
