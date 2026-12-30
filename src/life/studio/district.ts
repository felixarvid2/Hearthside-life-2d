import {without,measured,tileShapes,holeShapes} from '../../world/free/surfaces';
import {shapes} from '../../world/free/pose';
import {staircase} from '../../world/free/steps';
import {houseContours} from './contours';
import {flatten,contains,point} from '../../world/free/math';
import type { ContentDB } from '../../content/types';
import type { Lot, TilePos, WorldState } from '../../core/types';
import { newId, parseEdgeKey, parseTileKey } from '../../core/ids';
import { createLot } from '../../world/lots';
import { stairHoles } from '../../world/levels';
import { objectTiles } from '../../world/placement';
import { buildVenueLot } from '../../world/venues';
import { isVenueType, type VenueType } from '../../world/neighbourhood';
import { furnishStarterHouse, furnishNeighborHouse } from '../../world/starter';
import { active, fail, natural, note, ok, ref, type LifeContext } from '../shared';
import { copy, key, validBlueprint, type Blueprint, type Cell } from './model';
import { translate } from './draw';
import { propose } from './build';

export interface District {
  id: string;
  name: string;
  plots: (string | null)[];
}
export const districtLimit = 4;
export const plotCount = 9;
export type PlotSource = { venue: VenueType } | { plan: Blueprint; tenure: 'sale' | 'rent' };
export type DistrictCommand =
  | { kind: 'district'; name: string; id?: string }
  | { kind: 'develop'; districtId: string; index: number; name: string; source: PlotSource }
  | { kind: 'clearPlot'; districtId: string; index: number; lotId: string }
  | { kind: 'swapPlots'; districtId: string; index: number; destination: number };

const validName = (v: string, max = 32) =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max && !/[\u0000-\u001f]/.test(v);
export function validDistrict(s: WorldState, a: District) {
  return (
    ref(a.id) &&
    validName(a.name) &&
    Array.isArray(a.plots) &&
    a.plots.length === plotCount &&
    a.plots.every((v, i) => v === null || (ref(v) && !!s.lots[v] && a.plots.indexOf(v) === i))
  );
}
export function districtOf(s: WorldState, id: string | null | undefined) {
  return id ? s.journal?.districts.find((d) => d.plots.includes(id)) : undefined;
}

/** Free only unused property. A destination may be referenced by an old address,
 * future trip, reunion, renovation, object, or memory even after everyone leaves.
 * The district cell itself is the only permitted external reference. */
export function canClear(s: WorldState, d: District, i: number) {
  const id = d.plots[i],
    lot = id && s.lots[id];
  if (!id || !lot || s.activeLotId === id || lot.ownerHouseholdId) return false;
  if (Object.values(lot.objects).some((o) => o.ownerHouseholdId)) return false;
  const ids = new Set([id, ...Object.keys(lot.objects), ...Object.keys(lot.openings)]);
  function refers(x: unknown): boolean {
    if (typeof x === 'string') return ids.has(x);
    if (!x || typeof x !== 'object' || x === lot || x === d.plots) return false;
    return Object.values(x).some(refers);
  }
  return !refers(s);
}

/** Architectural snapshot of a whole lot. No object ids, occupants, consumables, or transaction data. */
export function captureHouse(lot: Lot, db: ContentDB, name: string, wholeLot = false): Blueprint {
  const cells = new Map<string, Cell>();
  const cell = (pos: TilePos) => {
    const k = key(pos);
    if (!cells.has(k)) cells.set(k, { ...pos, finish: lot.floors[k], ceiling: lot.ceilings?.[k] });
  };
  for (const k in lot.floors) cell(parseTileKey(k));
  const objects = Object.values(lot.objects)
    .filter((o) => !o.snowman && db.objects[o.defId])
    .map((o) => {
      for (const t of objectTiles(o, db.objects[o.defId])) cell({ level: o.level, x: t.x, z: t.z });
      return {
        x: o.x,
        z: o.z,
        level: o.level,
        defId: o.defId,
        rot: o.rot,
        finishes: o.finishes,
        joinery:o.joinery,dyes: o.dyes,facings:o.facings,
        trim: o.trim,pose:o.pose,
      };
    });
  const pools = Object.values(lot.pools ?? {}).map(({ level, x0, z0, x1, z1, styleId, ladders }) => {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) cell({ x, z, level });
    return { level, x0, z0, x1, z1, styleId, ladders };
  });
  const walls = Object.values(lot.walls).map(({ x, z, level, dir, height, sideA, sideB, corner, path }) => ({
    path,
    corner,
    x,
    z,
    level,
    dir,
    height,
    sideA,
    sideB,
  }));
  const openings = Object.values(lot.openings).map((o) => ({
    ...parseEdgeKey(o.wallId),
    defId: o.defId,
    flip: o.flip,
    trim: o.trim,
  }));
  const roofs = Object.values(lot.roofs ?? {}).map(
    ({ level, x0, z0, x1, z1, styleId, ridge, pitch, finish, dormer,eaves,rings,bearing,attic,dormerWidth }) => ({
      ...(rings?{rings:rings.map(loop=>loop.map(p=>({x:p.x,z:p.z}))),bearing}:{}),attic,dormerWidth,
      eaves,
      dormer,
      level,
      x0,
      z0,
      x1,
      z1,
      styleId,
      ridge,
      pitch,
      finish,
    }),
  );
  const fences = Object.values(lot.fences ?? {}).map(({ level, x, z, dir, defId, variant }) => ({
    level,
    x,
    z,
    dir,
    defId,
    variant,
  }));
  const a: Blueprint = {
    ...houseContours(lot),
    kind: 'house',
    name: name.slice(0, 42),
    width: lot.width,
    depth: lot.depth,
    cells: [...cells.values()],
    objects,
    pools,
    walls,
    openings,
    roofs,
    fences,
  };
  if (lot.basement) a.basement = { ...lot.basement };
  if (wholeLot) return copy(a);
  const points = [
    ...(a.strokes??[]).flatMap(w=>flatten(w.points).flatMap(e=>[e.a,e.b])),
    ...(a.patches??[]).flatMap(f=>f.rings.flat()),
    ...(a.platforms??[]).flatMap(f=>f.rings.flat()),
    ...(a.terrainHeights??[]).flatMap(t=>[t,point(t.x+1,t.z+1)]),
    ...[...a.flights??[],...(a.platforms??[]).flatMap(p=>p.stairs)].flatMap(s=>{const g=staircase(s);return [g.head,g.foot,...g.shape]}),
    ...a.cells.flatMap((p) => [p, { x: p.x + 1, z: p.z + 1 }]),
    ...[...fences, ...walls].flatMap((p) => [
      p,
      { x: p.x + Number(p.dir === 'h'), z: p.z + Number(p.dir === 'v') },
    ]),
    ...roofs.flatMap((r) => [
      { x: r.x0, z: r.z0 },
      { x: r.x1, z: r.z1 },
    ]),
  ];
  if (!points.length) return a;
  const xs = points.map((p) => p.x),
    zs = points.map((p) => p.z),
    x = Math.max(0,Math.floor(Math.min(...xs)+1e-7)),
    z = Math.max(0,Math.floor(Math.min(...zs)+1e-7));
  return copy(translate(a, { x: -x, z: -z }, Math.ceil(Math.max(...xs)-1e-7) - x, Math.ceil(Math.max(...zs)-1e-7) - z));
}
// Copy in lot coordinates so a translated or asymmetrical house stays aligned.
export function upperFloor(lot: Lot, db: ContentDB, source: number, furnish: boolean): Blueprint {
  const a = captureHouse(lot, db, 'Upper floor', true),
    level = source + 1;
  const holes = stairHoles(lot, db, level);
  const lift = <T extends {level:number}>(pieces: T[]) =>
    pieces.filter((t) => t.level === source).map((t) => ({ ...t, level }));
  const cells = lift(a.cells).filter((t) => t.finish && !holes.has(t.x + ',' + t.z) && !lot.floors[key(t)]);
  const included = new Set(cells.map(key));
  const cuts=holeShapes(holes);
  const patches=lift(a.patches??[]).flatMap(f=>without([f.rings],cuts).map(rings=>({...f,rings})));
  const coverage=[...tileShapes(cells),...patches.filter(f=>f.finish).map(f=>f.rings)];
  const objects = furnish
    ? lift(a.objects).filter(
        (o) =>
          !db.objects[o.defId].stair &&
          (patches.length||o.pose?
            measured(without(shapes(o,db.objects[o.defId]).map(r=>[r]),coverage))<1e-6:
            objectTiles(o, db.objects[o.defId]).every((t) => included.has(key({ ...t, level })))),
      )
    : [];
  return {
    name: a.name,
    kind: 'house',
    width: a.width,
    depth: a.depth,
    cells,
    objects,
    ...(a.strokes?{strokes:lift(a.strokes)}:{}),
    ...(a.platforms?{platforms:lift(a.platforms)}:{}),
    ...(patches.length?{patches}:{}),
    walls: lift(a.walls),
    openings: lift(a.openings),
  };
}
function emptyLot(s: WorldState, side: number, name: string, venueType?: VenueType) {
  const t = { ...s, lots: { ...s.lots }, settings: { ...s.settings, unlimitedFunds: false } };
  const lot = createLot(t, {
    name,
    address: '',
    width: side,
    depth: side,
    landValue: side * side * 450,
    kind: venueType ? 'venue' : 'residential',
    entry: { x: side / 2, z: side - 1, level: 0 },
    venueType,
  });
  return { t, lot };
}
export function modelHome(s: WorldState, db: ContentDB, name: string, large: boolean) {
  const { t, lot } = emptyLot(s, 24, name);
  (large ? furnishStarterHouse : furnishNeighborHouse)(t, db, lot.id);
  return captureHouse(lot, db, name);
}

export function previewPlot(s: WorldState, db: ContentDB, name: string, source: PlotSource) {
  if (!validName(name, 42)) return fail('Give the building a name.');
  if ('venue' in source) {
    const v = source.venue;
    if (!isVenueType(v)) return fail('Choose a public place.');
    const side = ['gym', 'library', 'cafe'].includes(v) ? 24 : 32;
    const { t, lot } = emptyLot(s, side, name.trim(), v);
    buildVenueLot(t, db, lot.id, v);
    lot.built = true;
    return { ok: true as const, lot, nextId: t.nextId };
  }
  const a = source.plan;
  if (!validBlueprint(db, a) || a.kind !== 'house' || !['sale', 'rent'].includes(source.tenure))
    return fail('Choose a house plan.');
  const size = [24, 32, 48].find((n) => n >= Math.max(a.depth, a.width) + 2) ?? 48;
  const { t, lot } = emptyLot(s, size, name.trim()),
    hh = active(s);
  t.activeLotId = lot.id;
  t.households = { ...s.households, [hh.id]: { ...hh, homeLotId: lot.id } };
  const built = propose(t, db, a, {
    x: Math.floor((size - a.width) / 2),
    z: Math.floor((size - a.depth) / 2),
  });
  if (!built.ok) return built;
  const house = built.lot;
  house.built = true;
  const value = house.landValue + built.cost;
  if (source.tenure === 'rent') house.rent = Math.max(8500, Math.ceil(value / 10000) * 100);
  else house.price = value;
  for (const o of Object.values(house.objects)) o.ownerHouseholdId = null;
  return built;
}

export function position(s: WorldState, d: District) {
  d.plots.forEach((id, i) => {
    if (!id) return;
    const lot = s.lots[id]!;
    lot.address = d.name + ' ' + (i + 1);
    lot.map = { x: 20 + 30 * (i % 3), y: 18 + 31 * Math.floor(i / 3) };
  });
}
export function districtCommand(c: LifeContext, a: DistrictCommand) {
  const { s, db } = c,
    ds = s.journal!.districts;
  if (a.kind === 'district') {
    if (!validName(a.name)) return fail('Give the neighbourhood a name.');
    const name = a.name.trim();
    if (ds.some((d) => d.id !== a.id && d.name.toLowerCase() === name.toLowerCase()))
      return fail('There is already a neighbourhood with this name.');
    if (!a.id) {
      if (ds.length >= districtLimit) return fail('All neighbourhoods are in use.');
      ds.push({ id: newId(s, 'plan'), name, plots: Array(plotCount).fill(null) });
    } else {
      const d = ds.find((x) => x.id === a.id);
      if (!d) return fail('Choose a neighbourhood.');
      d.name = name;
      position(s, d);
    }
    return ok;
  }
  const d = ds.find((x) => x.id === a.districtId);
  if (!d || !natural(a.index) || a.index >= plotCount) return fail('Choose a plot.');
  if (a.kind === 'clearPlot') {
    if (a.lotId !== d.plots[a.index] || !canClear(s, d, a.index))
      return fail('This address is in use or part of the family history.');
    d.plots[a.index] = null;
    delete s.lots[a.lotId];
    return ok;
  }
  if (a.kind === 'swapPlots') {
    const k = a.destination;
    if (!natural(k) || k >= plotCount || !d.plots[a.index]) return fail('Choose a plot.');
    [d.plots[k], d.plots[a.index]] = [d.plots[a.index]!, d.plots[k]!];
    position(s, d);
    return ok;
  }
  if (d.plots[a.index] !== null) return fail('Choose an empty plot.');
  const preview = previewPlot(s, db, a.name, a.source);
  if (!preview.ok) return preview;
  const { lot, nextId } = preview;
  s.lots[lot.id] = lot;
  s.nextId = nextId;
  d.plots[a.index] = lot.id;
  position(s, d);
  note(c, lot.name + ' · ' + lot.address);
  return ok;
}
