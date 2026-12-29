import type { ContentDB } from '../../content/types';
import type { Lot, Rot, TilePos, WorldState } from '../../core/types';
import { tileKey } from '../../core/ids';
import { exteriorOf } from '../../content/exterior';
import { defaultRoofSpec } from '../../building/exteriorPlans';
import { longRidge, roofsOverlap } from '../../world/roofs';
import { edgeOnSide, edgeTiles } from '../../world/walls';
import { stairLinks, stairGeometry } from '../../world/levels';
import { isFree } from '../../world/navgrid';
import { findPathAll, usableLinks } from '../../world/levelNav';
import { levelReach } from '../../world/structure';
import { type Blueprint, type Cover, type XY, edge, key } from './model';
import { baseFloor, drawRoom, furnish, rect } from './draw';
import { propose } from './build';
import { active, fail, ok } from '../shared';
import type { Scheme } from './palettes';

export function staircase(db: ContentDB, a: Blueprint, p: XY, level: number, rot: Rot, defId: string) {
  const def = db.objects[defId];
  if (!def?.stair || level >= 4) return fail('Place the stairs one floor below their destination.');
  const result = furnish(db, a, p, level, defId, rot);
  if (!result.ok) return result;
  const last = a.objects.at(-1)!;
  const geo = stairGeometry(
    {
      ...last,
      id: 'stairs',
      purchasePrice: 0,
      ownerHouseholdId: null,
      boughtAt: 0,
      condition: { dirt: 0, broken: false },
    },
    def,
  )!;
  if (
    !geo.links.some(
      (k) =>
        a.cells.some((t) => key(t) === tileKey(level, k.foot.x, k.foot.z)) &&
        k.head.x >= 0 &&
        k.head.z >= 0 &&
        k.head.x < a.width &&
        k.head.z < a.depth,
    )
  ) {
    a.objects.pop();
    return fail('Leave a clear floor tile at each end of the stairs.');
  }
  return ok;
}
export function balcony(a: Blueprint, p: XY, q: XY, level: number, scheme?: Scheme) {
  if (!level) return fail('Draw the balcony on an upper floor.');
  const { x, z, w, d } = rect(p, q);
  const old = new Set(a.cells.map(key));
  const below = a.cells.filter((t) => t.level === level - 1 && !t.balcony);
  const points: TilePos[] = [];
  for (let i = x; i < x + w; i++)
    for (let j = z; j < z + d; j++) {
      const t = { x: i, z: j, level };
      if (old.has(key(t))) return fail('Rooms may touch but cannot overlap.');
      if (!below.some((b) => Math.max(Math.abs(i - b.x), Math.abs(j - b.z)) <= 2))
        return fail('A balcony can extend two tiles beyond the floor below.');
      points.push(t);
    }
  const touched = new Set(points.map(key)),
    lines = new Set(a.walls.map(edge));
  const shared = a.walls.filter(
    (l) => l.level === level && edgeTiles(l).some((t) => touched.has(tileKey(level, t.x, t.z))),
  );
  if (!shared.length) return fail('Draw the balcony directly beside an upper room.');
  const entrance = shared[Math.floor(shared.length / 2)]!;
  a.openings = a.openings.filter((o) => edge(o) !== edge(entrance));
  a.openings.push({
    x: entrance.x,
    z: entrance.z,
    dir: entrance.dir,
    level,
    defId: 'door-glazed',
    flip: false,
  });
  a.fences ??= [];
  for (const t of points) {
    a.cells.push({ ...t, finish: baseFloor(scheme), balcony: true });
    for (const dir of ['n', 'e', 's', 'w'] as const) {
      const f = edgeOnSide(level, t, dir);
      if (lines.has(f.key) || edgeTiles(f).every((v) => touched.has(tileKey(level, v.x, v.z)))) continue;
      if (a.fences.some((v) => edge(v) === f.key)) a.fences = a.fences.filter((v) => edge(v) !== f.key);
      else a.fences.push({ x: f.x, z: f.z, level, dir: f.dir, defId: 'glass-frameless', variant: 0 });
    }
  }
  return ok;
}
export function cover(
  db: ContentDB,
  a: Blueprint,
  p: XY,
  q: XY,
  level: number,
  styleId: string,
  finishId: string,adjust=0,
) {
  const { x, z, w, d } = rect(p, q),
    spec = defaultRoofSpec(styleId, db);
  const f = exteriorOf(db).roofFinishes[finishId];
  if (!f || !exteriorOf(db).roofStyles[styleId]) return fail('Choose a roof.');
  const roof: Cover = {
    x0: x,
    z0: z,
    x1: x + w,
    z1: z + d,
    level,
    ridge: longRidge(w, d),
    styleId,
    pitch: Math.max(exteriorOf(db).roofStyles[styleId]!.pitchMin,Math.min(exteriorOf(db).roofStyles[styleId]!.pitchMax,spec.pitch!+adjust)),
    finish: { designId: f.id, paletteId: f.palettes[0]!.id },
  };
  const inside = (t: TilePos) => t.x >= x && t.z >= z && t.x < x + w && t.z < z + d;
  if (a.cells.some((t) => t.level > level && inside(t))) return fail('Put the roof on the highest floor.');
  if (a.cells.filter((t) => t.level === level && inside(t)).length !== w * d)
    return fail('Draw a floor under the whole roof.');
  a.roofs = (a.roofs ?? []).filter((r) => r.level !== level || !roofsOverlap(r, roof));
  a.roofs.push(roof);
  return ok;
}
export function routeTo(lot: Lot, db: ContentDB, goal: TilePos) {
  const { grids } = levelReach(lot, db),
    links = usableLinks(grids, stairLinks(lot, db));
  if (!grids[goal.level]) return null;
  const route = findPathAll(
    { grids, links },
    lot.entry,
    [goal],
    (level) => (x, z) => isFree(grids[level]!, x, z),
  );
  return route ? [lot.entry, ...route.map((p) => ({ x: p.x, z: p.z, level: p.level ?? 0 }))] : null;
}
/** Use ordinary build and navigation rules on an unoccupied test site. */
export function walkPreview(s: WorldState, db: ContentDB, a: Blueprint, goal?: TilePos) {
  const owner = active(s);
  const id = 'planningSite',
    at = { x: 2, z: 2 };
  const plot: Lot = {
    id,
    width: a.width + 4,
    depth: a.depth + 4,
    ownerHouseholdId: owner.id,
    kind: 'residential',
    name: a.name,
    address: '',
    entry: { x: 2 + Math.floor(a.width / 2), z: 3 + a.depth, level: 0 },
    levels: 1,
    landValue: 0,
    ground: 'grass',
    walls: {},
    openings: {},
    floors: {},
    objects: {},
  };
  const temp = {
    ...s,
    activeLotId: id,
    households: { ...s.households, [owner.id]: { ...owner, homeLotId: id } },
    lots: { ...s.lots, [id]: plot },
  };
  const check = propose(temp, db, a, at);
  if (!check.ok) return check;
  const { lot } = check;
  const { grids, masks } = levelReach(lot, db);
  const candidates = a.cells.filter((t) => masks[t.level]?.[(t.z + at.z) * lot.width + t.x + at.x]);
  const top = candidates.sort(
    (u, v) => v.level - u.level || Number(!!v.balcony) - Number(!!u.balcony) || u.z - v.z,
  )[0];
  const dest = goal ?? top;
  if (!dest || !candidates.some((v) => key(v) === key(dest))) return fail('Pick an accessible floor tile.');
  const route = routeTo(lot, db, { level: dest.level, x: dest.x + at.x, z: dest.z + at.z });
  if (!route) return fail('Leave a clear way from the front gate.');
  return {
    ok: true as const,
    lot,
    route: route.map((t) => ({ ...t, x: t.x - at.x, z: t.z - at.z })),
    goal: dest,
  };
}
export function townhouse(db: ContentDB, name: string, a: Blueprint) {
  drawRoom(a, { x: 2, z: 2 }, { x: 6, z: 7 }, 0);
  drawRoom(a, { x: 2, z: 2 }, { x: 6, z: 7 }, 1);
  staircase(db, a, { x: 3, z: 3 }, 0, 0, 'stair-oak-open');
  balcony(a, { x: 3, z: 8 }, { x: 5, z: 8 }, 1);
  cover(db, a, { x: 2, z: 2 }, { x: 6, z: 7 }, 1, 'gable', 'cedar-shake');
  furnish(db, a, { x: 5, z: 3 }, 1, 'bed-single-pine', 0);
  a.name = name;
  return a;
}
