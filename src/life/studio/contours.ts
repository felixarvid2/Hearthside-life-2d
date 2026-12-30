import {gradeValid, priceTier, priceSteps, type BareFlight, type BarePlatform} from '../../building/steps';
import {staircase} from '../../world/free/steps';
import type {Steps} from '../../core/types';
import { intersection } from '../../world/free/surfaces';
// Relative, public architecture only. Fresh ids, prices and access policies
// are assigned in the destination world, never accepted from the file.
import type { ContentDB } from '../../content/types';
import type { Stroke, Lot, FinishRef, FinishPatch, FurniturePose, Inset, WorldState } from '../../core/types';
import { newId } from '../../core/ids';
import { lineSane, saneInsets, allowedFinish, conflict, roomKey } from '../../building/freeBuild';
import { chargeFor } from '../../building/plans';
import { structurePrice, isValidWallHeight } from '../../building/buildPlans';
import { validLevel } from '../../world/levels';
import { computeRooms, type Room } from '../../world/rooms';
import {
  add,
  along,
  contains,
  dist,
  flatten,
  lengthOf,
  near,
  point,
  signedArea,
  splitBezier,
  EPS,
  type Point,
} from '../../world/free/math';
import type { Blueprint } from './model';

export type PlannedStroke = Pick<Stroke, 'height' | 'level' | 'points' | 'sideA' | 'sideB'> & {
  insets: Pick<Inset, 'defId' | 'width' | 'at' | 'flip' | 'trim'>[];
};
export interface Contours {
  strokes?: PlannedStroke[];
  platforms?:BarePlatform[];
  flights?:BareFlight[];
  terrainHeights?:{x:number;z:number;level:number;offset:number}[];
  patches?: Omit<FinishPatch, 'walls'>[];
}
export const barePose = ({ x, z, angle, sx, sy, sz, lift, flip }: FurniturePose) => ({
  x,
  z,
  angle,
  sx,
  sy,
  sz,
  lift,
  flip,
});
const pointOnly = ({ x, z }: Point) => point(x, z);
const surface = ({ designId, paletteId, tint, pattern }: FinishRef): FinishRef => ({
  designId,
  paletteId,
  ...(tint ? { tint } : {}),
  ...(pattern ? { pattern } : {}),
});
function bareStroke(w: PlannedStroke, map: (p: Point) => Point): PlannedStroke {
  return {
    points: w.points.map(map),
    level: w.level,
    height: w.height,
    sideA: surface(w.sideA),
    sideB: surface(w.sideB),
    insets: w.insets.map(({ defId, width, at, flip, trim }) => ({
      defId,
      width,
      at,
      flip,
      ...(trim !== undefined ? { trim } : {}),
    })),
  };
}
export function geometry(data: Contours, map: (p: Point) => Point = pointOnly): Contours {
  const out: Contours = {};
  const run=({from,to,width,rail,style}:Steps):Steps=>({from:map(from),to:map(to),width,rail,style});
  if(data.platforms?.length)out.platforms=data.platforms.map(q=>({level:q.level,height:q.height,rings:q.rings.map(r=>r.map(map)),stairs:q.stairs.map(run),finish:surface(q.finish)}));
  if(data.flights?.length)out.flights=data.flights.map(f=>({...run(f),level:f.level}));
  if(data.terrainHeights?.length)out.terrainHeights=data.terrainHeights.map(q=>{const p=map(point(q.x+.5,q.z+.5));return {x:Math.floor(p.x),z:Math.floor(p.z),level:q.level,offset:q.offset}});
  if (data.strokes?.length) out.strokes = data.strokes.map((w) => bareStroke(w, map));
  if (data.patches?.length)
    out.patches = data.patches.map((p) => ({
      level: p.level,
      rings: p.rings.map((r) => r.map(map)),
      ...(p.finish ? { finish: surface(p.finish) } : {}),
      ...(p.ceiling ? { ceiling: p.ceiling } : {}),
    }));
  return out;
}
export function houseContours(lot: Lot) {
  return geometry({strokes:Object.values(lot.strokes??{}),patches:lot.patches,platforms:lot.platforms,flights:lot.flights,
    terrainHeights:Object.entries(lot.elevations??{}).map(([k,offset])=>{const [level,x,z]=k.split(':').map(Number);return{x,z,level,offset}})});
}
/** Only the interval facing this room is copied at T joints. Split Bezier
 * controls exactly and anchor endpoints at the original subdivision. */
export function roomContours(lot: Lot, room: Room, at: Point) {
  const strokes: PlannedStroke[] = [],
    seen = new Set<string>();
  const relative = (q: Point) => point(q.x - at.x, q.z - at.z);
  for (const span of room.spans ?? []) {
    const w = lot.strokes?.[span.wallId];
    const key = [span.wallId, span.start.toFixed(5), span.end.toFixed(5)].join(':');
    if (!w || seen.has(key)) continue;
    seen.add(key);
    const path = flatten(w.points);
    const a = along(path, span.start),
      b = along(path, span.end);
    const points = splitBezier(splitBezier(w.points, a.t)[1], (b.t - a.t) / (1 - a.t))[0];
    points[0] = a.p;
    points[points.length - 1] = b.p;
    strokes.push({
      ...bareStroke(w, pointOnly),
      points,
      level: 0,
      insets: w.insets
        .filter((o) => o.at - o.width / 2 >= span.start - EPS && o.at + o.width / 2 <= span.end + EPS)
        .map((o) => ({ ...o, at: o.at - span.start })),
    });
  }
  const patches: FinishPatch[] = [];
  if (room.rings) {
    for (const p of lot.patches ?? [])
      if (p.level === room.level)
        for (const rings of intersection([p.rings], [room.rings])) patches.push({ ...p, level: 0, rings });
  }
  const inRoom=(p:Point)=>room.rings?contains(room.rings,p):room.tiles.some(t=>t.x===Math.floor(p.x)&&t.z===Math.floor(p.z));
  const platforms=lot.platforms?.filter(f=>f.level===room.level&&f.rings.flat().every(p=>inRoom(p))&&f.stairs.every(s=>staircase(s).shape.every(inRoom))).map(q=>({...q,level:0}));
  return geometry({strokes,patches,platforms},relative);
}
export function validContours(db: ContentDB, data: Contours & { width: number; depth: number }) {
  if(!gradeValid(data,db))return false;
  if(data.terrainHeights!==undefined&&(!Array.isArray(data.terrainHeights)||data.terrainHeights.length>data.width*data.depth*5||data.terrainHeights.some(q=>!q||!validLevel(q.level)||![q.x,q.z,q.offset].every(Number.isInteger)||q.x<0||q.z<0||q.x>=data.width||q.z>=data.depth||Math.abs(q.offset)>4)))return false;
  const { strokes, patches } = data;
  if (strokes !== undefined && (!Array.isArray(strokes) || strokes.length > 7200)) return false;
  if (patches !== undefined && (!Array.isArray(patches) || patches.length > 2400)) return false;
  let segments = 0,
    vertices = 0;
  for (const w of strokes ?? []) {
    if (
      !w ||
      !validLevel(w.level) ||
      !isValidWallHeight(w.height) ||
      !lineSane(w.points, data) ||
      !allowedFinish(db, w.sideA, 'wall') ||
      !allowedFinish(db, w.sideB, 'wall') ||
      !saneInsets(db, w as Stroke) ||
      !w.insets.every(
        (o) => typeof o.flip === 'boolean' && (o.trim === undefined || [0, 1, 2, 3].includes(o.trim)),
      )
    )
      return false;
    segments += flatten(w.points).length;
    if (segments > 48000) return false;
  }
  for (const p of patches ?? []) {
    if (
      !p ||
      !validLevel(p.level) ||
      !Array.isArray(p.rings) ||
      !p.rings.length ||
      p.rings.length > 2048 ||
      (p.finish && !allowedFinish(db, p.finish, 'floor')) ||
      (p.ceiling && !/^#[a-f0-9]{6}$/i.test(p.ceiling))
    )
      return false;
    for (const r of p.rings) {
      if (
        !Array.isArray(r) ||
        r.length < 3 ||
        (vertices += r.length) > 120000 ||
        !r.every(
          (q) =>
            q &&
            Number.isFinite(q.x) &&
            Number.isFinite(q.z) &&
            q.x >= -EPS &&
            q.z >= -EPS &&
            q.x <= data.width + EPS &&
            q.z <= data.depth + EPS,
        )
      )
        return false;
    }
    if (patchArea(p) <= 0 || patchArea(p) > data.width * data.depth + EPS) return false;
  }
  return true;
}
function patchArea(p: Omit<FinishPatch, 'walls'>) {
  return p.rings.reduce((n, r) => n + signedArea(r), 0);
}
export const wallValue = (w: PlannedStroke) =>
  Math.round(lengthOf(flatten(w.points)) * structurePrice(w.height));
const openingValue = (db: ContentDB, o: PlannedStroke['insets'][number]) =>
  Math.round((db.openings[o.defId].price * o.width) / Math.max(1, db.openings[o.defId].width));
export function geometryValue(db: ContentDB, a: Contours) {
  const floors = (a.patches ?? []).reduce(
    (n, p) => n + (p.finish ? Math.round(db.floorDesigns[p.finish.designId].price * patchArea(p)) : 0),
    0,
  );
  const walls = (a.strokes ?? []).reduce((n, w) => n + wallValue(w), 0);
  const openings = (a.strokes ?? []).reduce(
    (n, w) => n + w.insets.reduce((v, o) => v + openingValue(db, o), 0),
    0,
  );
  const grades=(a.platforms??[]).reduce((n,f)=>n+priceTier(f,db),0)+(a.flights??[]).reduce((n,f)=>n+priceSteps(f,3),0)+(a.terrainHeights??[]).reduce((n,q)=>n+Math.abs(q.offset)*100,0);
  return { floors:floors+grades,walls,openings };
}
export function applyContours(
  state: WorldState,
  db: ContentDB,
  lot: Lot,
  level: number,
  source: Blueprint,
  offset: Point,
) {
  if(!source.strokes?.length&&!source.patches?.length&&!source.platforms?.length&&!source.flights?.length&&!source.terrainHeights?.length)return;
  const data = geometry(source, (p) => add(offset, p)),
    next = { ...lot, strokes: { ...lot.strokes }, patches: [...(lot.patches ?? [])] };
  const changed: Stroke[] = [],
    boughtAt = state.clock.minutes;
  for(const f of data.platforms??[])if(f.level===level){
    next.platforms=[...next.platforms??[],{...f,id:newId(state,'tier'),boughtAt,purchasePrice:chargeFor(state,priceTier(f,db))}];
  }
  for(const f of data.flights??[])if(f.level===level){
    next.flights=[...next.flights??[],{...f,id:newId(state,'flight'),boughtAt,purchasePrice:chargeFor(state,priceSteps(f,3))}];
  }
  if(data.terrainHeights){
    next.elevations={...next.elevations};
    for(const q of data.terrainHeights)if(q.level===level)next.elevations[[level,q.x,q.z].join(':')]=q.offset;
  }
  for (const w of data.strokes ?? [])
    if (w.level === level) {
      const id = newId(state, 'stroke');
      const stroke: Stroke = {
        ...w,
        id,
        boughtAt,
        purchasePrice: chargeFor(state, wallValue(w)),
        insets: w.insets.map((o) => ({
          ...o,
          id: newId(state, 'opn'),
          boughtAt,
          purchasePrice: chargeFor(state, openingValue(db, o)),
        })),
      };
      next.strokes[id] = stroke;
      changed.push(stroke);
    }
  if (data.patches?.some((p) => p.level === level)) {
    const rooms = computeRooms(next, level);
    for (const patch of data.patches.filter((p) => p.level === level)) {
      const shape = rooms.find(
        (r) =>
          r.rings?.[0].some((q) => near(q, patch.rings[0][0], 0.001)) &&
          Math.abs((r.area ?? 0) - patchArea(patch)) < 0.01,
      );
      next.patches.push({ ...patch, ...(shape ? { walls: roomKey(shape) } : {}) });
    }
  }
  const reason = conflict(state, db, lot, next, level, changed, true);
  if (reason) return reason;
  lot.strokes = next.strokes;
  lot.patches = next.patches;
  if(next.platforms)lot.platforms=next.platforms;
  if(next.flights)lot.flights=next.flights;
  if(next.elevations)lot.elevations=next.elevations;
}
