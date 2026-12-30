// Plan a complete room as one change. The source lot and nextId stay
// untouched while dragging. Even old grid rooms can become arbitrary shapes.
import type { ContentDB } from '../content/types';
import type {
  Lot,
  WorldState,
  PlacedObject,
  FinishPatch,
  WorldItem,
  Steps,
  FurniturePose,
} from '../core/types';
import type { CommandContext } from '../core/commands';
import { newId, tileKey } from '../core/ids';
import { transact } from '../core/state';
import { fail, ok, type LifeContext } from '../life/shared';
import { faces } from '../world/free/faces';
import { roomAtPoint, roomAddress, type Room } from '../world/rooms';
import {
  roomKey,
  measured,
  joined,
  intersection,
  without,
  rebind,
  paintSurface,
} from '../world/free/surfaces';
import {
  add,
  sub,
  mul,
  rotate,
  left,
  unit,
  point,
  corners,
  bounds,
  dist,
  len,
  contains,
  near,
  EPS,
  type Point,
} from '../world/free/math';
import { poseOf, localToWorld, place, follows, rad, footprint } from '../world/free/pose';
import { fits } from '../world/free/fit';
import { validLevel, syncLevels, LEVEL_HEIGHT } from '../world/levels';
import { chargeFor, editAccess } from './plans';
import { emit } from './commands';
import { splitShell, remakeShell, type Counter } from './roomShell';
import { moveCovers } from './roofPieces';
import { conflict } from './freeBuild';
import { gradeValid, stepProblem, priceTier, priceSteps } from './steps';
import { staircase } from '../world/free/steps';

export interface ArrangeRoom {
  kind: 'arrangeRoom';
  level: number;
  /** The finger can pick up any position inside the space, even a thin L. */
  from: Point;
  at: Point;
  angle: number;
  sx: number;
  sz: number;
  mirror: boolean;
  copy: boolean;
  furnished: boolean;
  scaleContents: boolean;
}

export function transformMap(a: ArrangeRoom) {
  const vector = (p: Point) => rotate(point(p.x * a.sx * (a.mirror ? -1 : 1), p.z * a.sz), rad(a.angle));
  const map = (q: Point) => add(a.at, vector(sub(q, a.from)));
  const region = (rings: Point[][]) => rings.map((r) => (a.mirror ? r.map(map).reverse() : r.map(map)));
  return { vector, map, region };
}
export function selectRoom(lot: Lot, level: number, from: Point) {
  const rooms = faces(lot, level);
  const room = roomAtPoint(rooms, from);
  if (!room?.rings || room.outdoor || !room.sides.length) return;
  return { rooms, room };
}
type Job = {
  s: WorldState;
  db: ContentDB;
  lot: Lot;
  next: Lot;
  room: Room;
  a: ArrangeRoom;
  counter: Counter;
  cost: number;
};
type Region = Point[][];
const area = (q: Region) => measured([q]);
function materials(job: Job, destination: Room, all: Room[]) {
  const { s, db, lot, next, room, a } = job,
    level = a.level,
    { region } = transformMap(a);
  const source = room.rings!,
    target = destination.rings!;
  const b = bounds(source[0]),
    grid = new Map<string, { material: Pick<FinishPatch, 'finish' | 'ceiling'>; pieces: Region[] }>();
  const out: FinishPatch[] = [],
    pieces: FinishPatch[] = [];
  const filled = { ceiling: [] as Region[], finish: [] as Region[] };
  // First preserve all free patches, including island patterns and holes.
  for (const p of lot.patches ?? []) {
    if (p.level !== level) {
      out.push(p);
      continue;
    }
    const part = intersection([p.rings], [source]);
    for (const section of part) {
      pieces.push({ ...p, rings: section });
      if (p.finish) filled.finish.push(section);
      if (p.ceiling) filled.ceiling.push(section);
    }
    if (a.copy || !part.length) out.push(p);
    else
      for (const rest of without([p.rings], [source]))
        out.push({ level, rings: rest, finish: p.finish, ceiling: p.ceiling });
  }
  // Old tile floors under a diagonal wall may be only partially selected.
  // Split those tiles instead of erasing the other side.
  for (let z = Math.floor(b.z0); z < Math.ceil(b.z1); z++)
    for (let x = Math.floor(b.x0); x < Math.ceil(b.x1); x++) {
      const k = tileKey(level, x, z),
        f = lot.floors[k],
        c = lot.ceilings?.[k];
      if (!f && !c) continue;
      const rect = [corners(x, z, 1, 1)],
        part = intersection([rect], [source]);
      if (!part.length) continue;
      for (const field of ['finish', 'ceiling'] as const) {
        const value = field === 'finish' ? f : c;
        if (!value) continue;
        const name = field + JSON.stringify(value);
        const record = grid.get(name) ?? { material: { [field]: value }, pieces: [] as Region[] };
        record.pieces.push(...part);
        grid.set(name, record);
      }
      if (!a.copy) {
        delete next.floors[k];
        if (next.ceilings) delete next.ceilings[k];
        for (const rest of without([rect], [source])) {
          if (f) out.push({ level, rings: rest, finish: f });
          if (c) out.push({ level, rings: rest, ceiling: c });
        }
      }
    }
  for (const { material, pieces: q } of grid.values()) {
    const visible = without(joined(q), material.finish ? filled.finish : filled.ceiling);
    for (const rings of visible) pieces.push({ ...material, level, rings });
  }
  next.patches = out;
  const prevArea = area(source);
  for (const p of pieces) {
    const full = Math.abs(area(p.rings) - prevArea) < 0.00004;
    const shapes = full ? [target] : intersection([region(p.rings)], [target]);
    if (!shapes.length) continue;
    if (p.finish) {
      const paint = paintSurface(next, level, shapes, 'finish', p.finish, full ? destination : undefined);
      const needed = Math.max(0, paint.chargedArea - (a.copy ? 0 : area(p.rings)));
      job.cost += chargeFor(s, Math.round((db.floorDesigns[p.finish.designId]?.price ?? 0) * needed));
      next.patches = paint.patches;
    }
    if (p.ceiling)
      next.patches = paintSurface(
        next,
        level,
        shapes,
        'ceiling',
        p.ceiling,
        full ? destination : undefined,
      ).patches;
  }
  next.patches = rebind(next.patches, all, level);
}

function transformObjects(job: Job) {
  const { a, s, db, lot, next, room, counter } = job,
    { map, vector } = transformMap(a);
  const ids = new Map<string, string>(),
    results: PlacedObject[] = [];
  const here = (q: Point) => contains(room.rings!, q);
  if (!a.copy || a.furnished) {
    const selected = Object.values(lot.objects).filter(
      (o) =>
        o.level === a.level &&
        db.objects[o.defId] &&
        here(
          poseOf(
            o.supportId ? (lot.objects[o.supportId] ?? o) : o,
            db.objects[lot.objects[o.supportId ?? '']?.defId ?? o.defId].footprint,
          ),
        ),
    );
    for (const o of selected) ids.set(o.id, a.copy ? newId(counter, 'obj') : o.id);
    for (const o of selected.sort((x, y) => Number(!!x.supportId) - Number(!!y.supportId))) {
      const d = db.objects[o.defId],
        fp = d.footprint,
        p = poseOf(o, fp);
      const u = vector(rotate(point(1, 0), rad(p.angle))),
        v = vector(rotate(point(0, 1), rad(p.angle)));
      const scale = a.scaleContents;
      const wall = d.needsWall || d.layer === 'wall';
      // For a wall fitting keep the back face flush. Other objects stay
      // upright when the architectural axes are stretched independently.
      const facing = wall ? mul(left(unit(u)), a.mirror ? -1 : 1) : unit(v);
      let q: FurniturePose = {
        ...p,
        ...map(p),
        angle: (Math.atan2(facing.x, facing.z) * 180) / Math.PI,
        flip: a.mirror ? !p.flip : p.flip,
        sx: p.sx * (scale ? len(u) : 1),
        sz: p.sz * (scale ? len(v) : 1),
      };
      if (wall) {
        const back = map(localToWorld(p, fp, fp.w / 2, 0));
        q = { ...q, ...add(back, mul(facing, (q.sz * fp.d) / 2)) };
      }
      if (o.supportId) {
        const base = lot.objects[o.supportId],
          moved = next.objects[ids.get(o.supportId)!];
        if (!moved || !base) return fail('Select the supporting surface too.');
        const size = db.objects[base.defId].footprint;
        q = follows(poseOf(base, size), poseOf(moved, size), p, size);
      }
      const out: PlacedObject = { ...o, ...place(q, fp, lot.width, lot.depth), id: ids.get(o.id)! };
      if (o.supportId) out.supportId = ids.get(o.supportId);
      if (a.copy) {
        out.finishes = { ...o.finishes };
        if (o.trim) out.trim = { ...o.trim };
        if (o.facings) out.facings=o.facings.map(layer=>({...layer}));
        if (o.dyes) out.dyes = { ...o.dyes };
        out.condition = { dirt: 0, broken: false };
        out.ownerHouseholdId = s.activeHouseholdId;
        out.purchasePrice = chargeFor(s, d.price);
        out.boughtAt = s.clock.minutes;
        delete out.garden;
        if (o.snowman) out.snowman = { ...o.snowman };
        job.cost += out.purchasePrice;
      }
      next.objects[out.id] = out;
      results.push(out);
    }
  }
  const items: Record<string, WorldItem['position']> = {};
  if (!a.copy)
    for (const itm of Object.values(s.items)) {
      const q = itm.position;
      if (itm.lotId !== lot.id || q.level !== a.level) continue;
      if (q.onObjectId ? !ids.has(q.onObjectId) : !here(point(q.x + 0.5, q.z + 0.5))) continue;
      let t = map(point(q.x + 0.5, q.z + 0.5));
      if (q.onObjectId) {
        const base = next.objects[q.onObjectId];
        if (base) t = poseOf(base, db.objects[base.defId].footprint);
      }
      items[itm.id] = { ...q, x: Math.floor(t.x), z: Math.floor(t.z) };
    }
  return { ok: true as const, results, ids, items };
}

function levels(job: Job) {
  const { a, room, lot, next, counter, db, s } = job,
    { map, region, vector } = transformMap(a);
  const run = (r: Steps) => ({
    ...r,
    from: map(r.from),
    to: map(r.to),
    width: r.width * len(vector(left(unit(sub(r.to, r.from))))),
  });
  const platforms = next.platforms ?? [];
  for (const pad of lot.platforms ?? []) {
    if (pad.level !== a.level) continue;
    const clip = measured(intersection([pad.rings], [room.rings!]));
    if (clip < EPS) continue;
    if (Math.abs(clip - area(pad.rings)) > 0.001) return 'A platform crosses the room boundary.';
    const z = { ...pad, stairs: pad.stairs.map(run), rings: region(pad.rings) };
    if (a.copy) {
      z.id = newId(counter, 'tier');
      z.boughtAt = s.clock.minutes;
      z.purchasePrice = chargeFor(s, priceTier(z, db));
      job.cost += z.purchasePrice;
      platforms.push(z);
    } else {
      const delta = chargeFor(s, Math.max(0, priceTier(z, db) - priceTier(pad, db)));
      job.cost += delta;
      z.purchasePrice += delta;
      platforms[platforms.indexOf(pad)] = z;
    }
  }
  const flights = next.flights ?? [];
  for (const f of lot.flights ?? []) {
    if (f.level !== a.level) continue;
    const q = [staircase(f).shape],
      amount = measured(intersection([q], [room.rings!]));
    if (amount < EPS) continue;
    if (Math.abs(amount - area(q)) > 0.001) return 'Keep the flight in one room.';
    const dest = { ...f, ...run(f) };
    if (!a.copy) flights[flights.indexOf(f)] = dest;
    else {
      dest.id = newId(counter, 'flight');
      dest.boughtAt = s.clock.minutes;
      dest.purchasePrice = chargeFor(s, priceSteps(dest, LEVEL_HEIGHT));
      job.cost += dest.purchasePrice;
      flights.push(dest);
    }
  }
  if (!gradeValid(next, db)) return 'Allow room for a landing.';
}

function propose(s: WorldState, db: ContentDB, a: ArrangeRoom, thorough: boolean) {
  const lot = s.lots[s.activeLotId],
    owner = s.activeHouseholdId;
  if (
    !lot ||
    !validLevel(a.level) ||
    !a.from ||
    !a.at ||
    ![a.from.x, a.from.z, a.at.x, a.at.z, a.sx, a.sz, a.angle].every(Number.isFinite) ||
    Math.min(a.sx, a.sz) < 0.2 ||
    Math.max(a.sx, a.sz) > 5 ||
    Math.abs(a.angle) > 3600
  )
    return fail('Choose valid dimensions.');
  const access = editAccess(s, lot.id, owner);
  if ('reason' in access) return fail(access.reason);
  const source = selectRoom(lot, a.level, a.from);
  if (!source) return fail('Choose an enclosed room.');
  const { room, rooms } = source,
    { map, region } = transformMap(a);
  const target = region(room.rings!);
  if (target.flat().some((p) => p.x < -EPS || p.z < -EPS || p.x > lot.width + EPS || p.z > lot.depth + EPS))
    return fail('Keep the room inside the lot.');
  if (
    !a.copy &&
    near(a.from, a.at) &&
    Math.abs(a.angle % 360) < EPS &&
    !a.mirror &&
    Math.abs(a.sx - 1) < EPS &&
    Math.abs(a.sz - 1) < EPS
  )
    return fail('Choose a new position, angle or size.');
  for (const r of rooms) {
    if (r.outdoor || (!a.copy && r === room)) continue;
    if (measured(intersection([r.rings!], [target])) > 0.00003) return fail('Leave the other room clear.');
  }
  for (const p of Object.values(s.people)) {
    const q = p.location;
    if (
      q.kind === 'lot' &&
      q.lotId === lot.id &&
      q.level === a.level &&
      (contains(target, q) || (!a.copy && contains(room.rings!, q)))
    )
      return fail(p.firstName + ' is standing there.');
  }
  const shell = splitShell(lot, room, rooms, db);
  if (!shell.ok) return shell;
  const next: Lot = {
    ...lot,
    walls: { ...lot.walls },
    strokes: { ...lot.strokes },
    openings: { ...lot.openings },
    floors: { ...lot.floors },
    objects: { ...lot.objects },
    ceilings: { ...lot.ceilings },
    patches: [...(lot.patches ?? [])],
    platforms: [...(lot.platforms ?? [])],
    flights: [...(lot.flights ?? [])],
  };
  const counter = { nextId: s.nextId };
  const structure = remakeShell(s, db, next, shell.sources, counter, a.copy, a.mirror, a.scaleContents, map);
  if (!structure.ok) return structure;
  const all = faces(next, a.level),
    destination = roomAtPoint(all, a.at);
  if (
    !destination?.rings ||
    destination.outdoor ||
    Math.abs(area(target) - area(destination.rings)) > Math.max(0.006, area(target) * 0.0015)
  )
    return fail('Keep the room outline clear.');
  const job: Job = { s, db, lot, next, room, a, counter, cost: structure.cost };
  materials(job, destination, all);
  const { vector } = transformMap(a);
  const invalid =
    moveCovers(job, a.level, room.rings!, destination.rings!, a.copy, vector, region) ?? levels(job);
  if (invalid) return fail(invalid);
  const placed = transformObjects(job);
  if (!placed.ok) return placed;
  syncLevels(next);
  for (const o of placed.results) {
    const test = fits(s, db, next, { ...o, ignoreObjectId: o.id }, true);
    if (!test.ok) return fail(test.reasons[0] ?? 'Choose another position.');
  }
  if (next.platforms?.length || next.flights?.length) {
    const bad = stepProblem(next, db, thorough);
    if (bad) return fail(bad);
  }
  const reason = conflict(s, db, lot, next, a.level, structure.changed, thorough);
  if (reason) return fail(reason);
  if (!Number.isSafeInteger(job.cost) || (job.cost > 0 && job.cost > s.households[owner].funds))
    return fail('Not enough household funds.');
  return {
    ok: true as const,
    lot: next,
    nextId: counter.nextId,
    cost: job.cost,
    room: destination,
    objects: placed.results,
    items: placed.items,
    ids: placed.ids,
    prior: room,
    area: area(destination.rings),
    changed: structure.changed,
  };
}
export function roomQuote(s: WorldState, db: ContentDB, a: ArrangeRoom, thorough = false) {
  // Polygon clipping may reject self-touching rings from an imported plan.
  // A failed preview must never commit a partial room or stop the game loop.
  try {
    return propose(s, db, a, thorough);
  } catch (error) {
    if (error instanceof Error && /segment|sweep|ring|polygon|intersection/i.test(error.message))
      return fail('Keep the room outline clear.');
    throw error;
  }
}

export function arrangeRoom(c: LifeContext, a: ArrangeRoom) {
  const { s, db } = c,
    owner = s.activeHouseholdId,
    lot = s.lots[s.activeLotId];
  if (
    !c.build ||
    !lot ||
    !(
      lot.id === s.households[owner].homeLotId ||
      lot.buildSiteFor === owner ||
      s.journal?.arc.cafes[owner]?.some((q) => q.lot === lot.id)
    )
  )
    return fail('Choose your home or building site.');
  const q = roomQuote(s, db, a, true);
  if (!q.ok) return q;
  const old = { ...lot };
  const keys = [
    'walls',
    'openings',
    'strokes',
    'objects',
    'floors',
    'ceilings',
    'patches',
    'platforms',
    'flights',
    'roofs',
  ] as const;
  const positions = Object.fromEntries(Object.keys(q.items).map((id) => [id, s.items[id].position]));
  const rails = s.journal?.evening.rails;
  const trainCopies = a.copy && rails ? [...q.ids].filter(([id]) => rails[id]) : [];
  const study = s.journal?.arc.designs[lot.id]?.choice;
  const source = roomAddress(q.prior),
    target = roomAddress(q.room);
  const shiftStudy = study && study.study === source && !a.copy;
  const put = (ctx: CommandContext, r: Lot, after: boolean) => {
    const l = ctx.state.lots[lot.id];
    for (const k of keys) {
      const layer = r[k];
      if (
        !layer ||
        ((k === 'strokes' || k === 'ceilings' || Array.isArray(layer)) &&
          !Object.keys(layer).length &&
          !old[k])
      )
        delete l[k];
      else Object.assign(l, { [k]: layer });
    }
    for (const [id, p] of Object.entries(after ? q.items : positions))
      if (ctx.state.items[id]) ctx.state.items[id].position = p;
    if (rails)
      for (const [id, to] of trainCopies) {
        if (after) rails[to] = { ...rails[id] };
        else delete rails[to];
      }
    if (study && shiftStudy) study.study = after ? target : source;
    emit(ctx, l.id, 'all');
  };
  let charged = 0;
  const apply = (ctx: CommandContext) => {
    const state = ctx.state,
      prior = state.households[owner].funds;
    if (
      q.cost &&
      !transact(state, ctx.events, owner, -q.cost, q.cost < 0 ? 'sale' : 'build', 'Arrange room').ok
    )
      return fail('Not enough household funds.');
    charged = prior - state.households[owner].funds;
    state.nextId = Math.max(state.nextId, q.nextId);
    put(ctx, q.lot, true);
    return ok;
  };
  return c.build({
    label: 'Arrange room',
    apply,
    reapply: apply,
    revert(ctx) {
      put(ctx, old, false);
      if (charged)
        transact(ctx.state, ctx.events, owner, charged, charged > 0 ? 'refund' : 'sale', 'Undo room', {
          allowDebt: true,
        });
      charged = 0;
    },
  });
}
