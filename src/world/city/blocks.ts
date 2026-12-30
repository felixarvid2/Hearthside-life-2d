// City metres use the same axes and the same metre as furniture and paths.
// A parcel is stable once assigned. New sites fill vacant blocks rather than
// sliding an existing street out from underneath somebody on the way home.
import type { WorldState, Lot, PointXZ as Point } from '../../core/types';
import { point, add, sub } from '../free/math';

export const BLOCK = 42,
  HALF_ROAD = 2.75,
  WALK = 3.9,
  LANE = 1.36;
export const QUAY = 4 * BLOCK,
  ISLAND = 5 * BLOCK;
export const BANK = 5.8;
export type Parcel = { col: number; row: number; wide: number; deep: number };
export type Plot = Parcel & {
  id: string;
  lot: Lot;
  x: number;
  z: number;
  right: number;
  bottom: number;
  left: number;
  back: number;
  east: number;
  front: number;
  entry: Point;
  curb: Point;
  island: boolean;
  // Linked homes share a parcel and a stop. Each has its own rooms, leases,
  // entry and level navigation, at this base height in city metres.
  root?: string;
  lift?: number;
  levels?: string[];
  steps?: { x: number; z: number };
  storeys?: number;
};
export type City = {
  plots: Map<string, Plot>;
  blocks: Map<string, Plot>;
  west: number;
  north: number;
  east: number;
  south: number;
};
const spans = (n: number) => Math.max(1, Math.ceil((n + 10) / BLOCK));
const cell = (col: number, row: number) => col + ',' + row;
const parcelOk = (p: Parcel, l: Lot, water: boolean) =>
  p &&
  Number.isInteger(p.col) &&
  Number.isInteger(p.row) &&
  Math.abs(p.col) <= 128 &&
  Math.abs(p.row) <= 128 &&
  p.wide === spans(l.width) &&
  p.deep === spans(l.depth) &&
  (water ? p.row >= 5 : p.row + p.deep <= 4);

export function beyondChannel(s: WorldState, id: string) {
  const j = s.journal,
    town = j?.square?.books.town?.t;
  return !!(j?.coast?.lots.includes(id) || j?.chapters?.island === id || town?.site2 === id || town?.harbour===id&&town?.islandPort==='yes' || town?.portHome===id&&town?.islandPort==='yes');
}
function available(city: City, p: Parcel) {
  for (let x = p.col; x < p.col + p.wide; x++)
    for (let z = p.row; z < p.row + p.deep; z++) if (city.blocks.has(cell(x, z))) return false;
  return true;
}
function include(city: City, lot: Lot, p: Parcel, stair?: Plot, lift = 0) {
  const { col, row, wide, deep } = p;
  const front = (row + deep) * BLOCK,
    back = row * BLOCK,
    left = col * BLOCK,
    east = (col + wide) * BLOCK;
  const x = left + Math.floor((east - left - lot.width) / 2),
    z = front - 5 - lot.depth;
  const entry = point(x + lot.entry.x + 0.5, z + lot.entry.z + 0.5);
  const plot: Plot = {
    col,
    row,
    wide,
    deep,
    id: lot.id,
    lot,
    x,
    z,
    right: x + lot.width,
    bottom: z + lot.depth,
    left,
    back,
    east,
    front,
    entry,
    curb: point(entry.x, front - WALK),
    island: row >= 5,
  };
  city.plots.set(lot.id, plot);
  if (stair) {
    plot.root = stair.id;
    plot.lift = lift;
    plot.curb = stair.curb;
    plot.steps = stair.steps;
    plot.storeys = lot.levels;
    stair.levels!.push(lot.id);
    return plot;
  }
  for (let i = col; i < col + wide; i++)
    for (let j = row; j < row + deep; j++) city.blocks.set(cell(i, j), plot);
  city.west = Math.min(city.west, col);
  city.north = Math.min(city.north, row);
  city.east = Math.max(city.east, col + wide);
  city.south = Math.max(city.south, row + deep);
  return plot;
}
const before = (s: WorldState, id: string) => {
  const h = s.journal?.square?.books.town?.t;
  return h?.harbour === id;
};
function locate(s: WorldState, city: City, lot: Lot) {
  const island = beyondChannel(s, lot.id),
    wide = spans(lot.width),
    deep = spans(lot.depth);
  const origin = lot.map ?? { x: 50, y: 55 };
  let tr = Math.max(-4, Math.min(4 - deep, Math.round((origin.y - 16) / 22)));
  let tc = Math.max(-6, Math.min(9, Math.round((origin.x - 20) / 20)));
  if (!Number.isFinite(tc)) tc = 1;
  if (!Number.isFinite(tr)) tr = 2;
  if (island) {
    tr = 5;
    tc = s.journal?.chapters?.island === lot.id ? 5 : tc;
  } else if (before(s, lot.id)) {
    tr = 4 - deep;
    tc = 2;
  } else if(lot.venueType==='school'&&lot.schoolCatchment&&s.addresses?.[lot.schoolCatchment]&&city.plots.has(lot.schoolCatchment)){
    const address=city.plots.get(lot.schoolCatchment)!;
    tc=address.col+1;tr=address.row;
  } else if (s.journal?.chapters?.school === lot.id) {
    tr = 1;
    tc = 1;
  } else {
    const district = s.journal?.districts?.find((d) => d.plots.includes(lot.id));
    if (district) {
      const n = s.journal!.districts.indexOf(district),
        index = district.plots.indexOf(lot.id);
      tc = 6 + (n % 3) * 6 + (index % 3) * 2;
      tr = -2 - 6 * Math.floor(n / 3) + 2 * Math.floor(index / 3);
    }
  }
  // Prefer the same street. A quay address keeps its frontage on the water.
  for (let ring = 0; ring <= 128; ring++) {
    const choices: Parcel[] = [];
    for (let dx = -ring; dx <= ring; dx++) {
      const dy = ring - Math.abs(dx);
      for (const dz of dy ? [dy, -dy] : [0]) {
        const p = { col: tc + dx, row: tr + dz, wide, deep };
        if ((island || before(s, lot.id)) && p.row !== tr && ring < 40) continue;
        if (parcelOk(p, lot, island) && available(city, p)) choices.push(p);
      }
    }
    if (choices.length) {
      choices.sort(
        (a, b) =>
          Math.abs(a.row - tr) - Math.abs(b.row - tr) || Math.abs(a.col - 1.5) - Math.abs(b.col - 1.5),
      );
      return include(city, lot, choices[0]);
    }
  }
}
const cached = new WeakMap<WorldState, { city: City; records: Record<string, Parcel> | undefined }>();
function calculate(s: WorldState) {
  const city: City = { plots: new Map(), blocks: new Map(), west: 0, east: 2, north: 0, south: 4 };
  const pending: Lot[] = [];
  const links = s.journal?.city;
  const joined = new Map<string, string[]>(),
    secondary = new Set<string>();
  for (const [id, lot] of Object.entries(s.lots)) {
    if (secondary.has(id)) continue;
    const set = [links?.cellars?.[id], ...(links?.apartments?.[id] ?? [])].filter((x): x is string => {
      const a = x && s.lots[x];
      return (
        !!a &&
        x !== id &&
        !secondary.has(x) &&
        !joined.has(x) &&
        spans(a.width) <= spans(lot.width) &&
        spans(a.depth) <= spans(lot.depth)
      );
    });
    if (set.length) {
      joined.set(id, [...new Set(set)]);
      for (const q of set) secondary.add(q);
    }
  }
  for (const l of Object.values(s.lots)) {
    if (secondary.has(l.id)) continue;
    const old = s.addresses?.[l.id];
    if (old && parcelOk(old, l, beyondChannel(s, l.id)) && available(city, old)) include(city, l, old);
    else pending.push(l);
  }
  for (const l of pending) locate(s, city, l);
  for (const [id, units] of joined) {
    const base = city.plots.get(id);
    if (!base) continue;
    base.steps = point(base.entry.x, base.bottom + 0.39);
    base.storeys = base.lot.levels;
    base.levels = [id];
    const above = (l: Lot) => (l.basement ? Math.max(1, l.levels - 1) : Math.max(1, l.levels));
    let at = above(base.lot);
    for (const key of units) {
      const lot = s.lots[key];
      const basement = links?.cellars[id] === key;
      include(city, lot, base, base, 3 * (basement ? -above(lot) : at));
      if (!basement) at += above(lot);
    }
    base.levels.sort((a, b) => (city.plots.get(a)?.lift ?? 0) - (city.plots.get(b)?.lift ?? 0));
  }
  return city;
}
/** Read-only, safe in the render loop and on a world that has never been ticked. */
export function cityOf(s: WorldState): City {
  const old = cached.get(s);
  if (
    old?.records === s.addresses &&
    old &&
    Object.keys(s.lots).length === old.city.plots.size &&
    Array.from(old.city.plots.values()).every(
      (p) =>
        s.lots[p.id] === p.lot &&
        (p.storeys === undefined || p.storeys === p.lot.levels) &&
        (!p.root ||
          s.journal?.city?.cellars?.[p.root] === p.id ||
          s.journal?.city?.apartments?.[p.root]?.includes(p.id)) &&
        p.island === beyondChannel(s, p.id) &&
        p.lot.width === p.right - p.x &&
        p.lot.depth === p.bottom - p.z &&
        p.entry.x === p.x + p.lot.entry.x + 0.5 &&
        p.entry.z === p.z + p.lot.entry.z + 0.5,
    )
  )
    return old.city;
  const city = calculate(s);
  cached.set(s, { city, records: s.addresses });
  return city;
}
export function keepAddresses(s: WorldState) {
  const city = cityOf(s);
  const records = s.addresses;
  if (
    !records ||
    Object.keys(records).length !== city.plots.size ||
    [...city.plots].some(([id, p]) => {
      const a = records[id];
      return !a || p.col !== a.col || p.row !== a.row || p.wide !== a.wide || p.deep !== a.deep;
    })
  ) {
    s.addresses = Object.fromEntries(
      Array.from(city.plots, ([id, { col, row, wide, deep }]) => [id, { col, row, wide, deep }]),
    );
    cached.set(s, { city, records: s.addresses });
  }
  return city;
}
export const doorId = (s: WorldState, id: string) => cityOf(s).plots.get(id)?.root ?? id;
export const internalFloors = (s: WorldState, a: string, b: string) => {
  const city = cityOf(s),
    from = city.plots.get(a),
    to = city.plots.get(b);
  if (from && to && sameBuilding(from, to)) return Math.abs((from.lift ?? 0) - (to.lift ?? 0)) / 3;
  return 0;
};
export const streetId = (p: Plot) => p.root ?? p.id;
export const sameBuilding = (a: Plot, b: Plot) => a.id !== b.id && streetId(a) === streetId(b);
export function flats(city: City, p: Plot) {
  const tower = city.plots.get(streetId(p));
  return (tower?.levels ?? [p.id]).map((id) => city.plots.get(id)).filter((v): v is Plot => !!v);
}
export function cityAt(city: City, q: Point) {
  const p = city.blocks.get(cell(Math.floor(q.x / BLOCK), Math.floor(q.z / BLOCK)));
  return p && q.x >= p.x && q.x < p.right && q.z >= p.z && q.z < p.bottom ? p : undefined;
}
export function streetOpen(city: City, col: number, row: number, axis: 'x' | 'z') {
  if (axis === 'z' && row === 4) return false;
  const a = city.blocks.get(cell(col, row));
  if (!a) return true;
  return axis === 'z' ? a.col === col : a.row === row;
}
export const worldPoint = (p: Plot, local: Point) => add(p, local);
export const localPoint = (p: Plot, q: Point) => sub(q, p);
export const nearestBank = (q: Point) => (q.z < (QUAY + ISLAND) / 2 ? QUAY : ISLAND);
export const pierAt = (q: Point) =>
  Math.abs(q.x - (Math.round(q.x / BLOCK - 0.5) + 0.5) * BLOCK) < 1.5 &&
  Math.abs(q.z - nearestBank(q)) <= BANK + 1.91;
export function channel(q: Point) {
  return q.z > QUAY + BANK && q.z < ISLAND - BANK && !pierAt(q);
}
export const centerOf = (p: Plot) => point(p.x + p.lot.width / 2, p.z + p.lot.depth / 2);
