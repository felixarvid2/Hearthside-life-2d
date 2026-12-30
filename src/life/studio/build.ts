import {needsSpace} from '../../world/free/space';
import {fits as fitShapes} from '../../world/free/fit';
import {accessPoints} from '../../world/placement';
import {findPathGrid} from '../../world/navgrid';
import {levelSeeds} from '../../world/levels';
import {stepProblem} from '../../building/steps';
import {applyContours} from './contours';
import { exteriorOf } from '../../content/exterior';
import { planPool } from '../../building/poolPlans';
import { ladderDeckTile } from '../../world/pools';
import { roofPrice } from '../../building/exteriorPlans';
import {coveredBy,roofIntersectsUpper} from '../../world/free/canopy';
import { roofsOverlap, hasRoofSupport } from '../../world/roofs';
import { stairLinks, newLevelProblems } from '../../world/levels';
import { usableLinks } from '../../world/levelNav';
import type { ContentDB } from '../../content/types';
import type { Lot, TilePos, WorldState } from '../../core/types';
import type { UndoableCommand } from '../../core/commands';
import { newId, tileKey } from '../../core/ids';
import { transact } from '../../core/state';
import { emit } from '../../building/commands';
import { chargeFor, editAccess } from '../../building/plans';
import { applyDiff, levelReach, strandedPerson, validateDiff, type BuildDiff } from '../../world/structure';
import { objectTiles, validatePlacement } from '../../world/placement';
import { makePlacedObject, resolveFinishes } from '../../world/objects';
import { syncLevels } from '../../world/levels';
import { isFree } from '../../world/navgrid';
import { active, fail, natural, ok } from '../shared';
import {
  type Blueprint,
  copy,
  costs,
  edge,
  holes,
  key,
  levels,
  validBlueprint,
  wallPrice,
  type XY,
} from './model';

export type Proposal = { ok: true; lot: Lot; cost: number; nextId: number } | { ok: false; reason: string };
export type Project = { kind: 'construct'; plan: Blueprint; at: XY };
export const moved = <T extends XY>(a: T, at: XY) => ({ ...a, x: a.x + at.x, z: a.z + at.z });

export function occupied(s: WorldState, db: ContentDB, lot: Lot) {
  const used = new Set(Object.keys(lot.floors));
  for (const w of Object.values(lot.walls)) {
    used.add(tileKey(w.level, w.x, w.z));
    used.add(tileKey(w.level, w.x - Number(w.dir === 'v'), w.z - Number(w.dir === 'h')));
  }
  for (const o of Object.values(lot.objects))
    for (const t of objectTiles(o, db.objects[o.defId])) used.add(tileKey(o.level, t.x, t.z));
  for (const pool of Object.values(lot.pools ?? {}))
    for (let z = pool.z0; z <= pool.z1; z++)
      for (let x = pool.x0; x <= pool.x1; x++) used.add(tileKey(0, x, z));
  for (const f of Object.values(lot.fences ?? {})) {
    used.add(tileKey(f.level, f.x, f.z));
    used.add(tileKey(f.level, f.x - Number(f.dir === 'v'), f.z - Number(f.dir === 'h')));
  }
  for (const p of Object.values(s.people)) {
    const pos = p.location;
    if (pos.kind === 'lot' && pos.lotId === lot.id)
      used.add(tileKey(pos.level, Math.floor(pos.x), Math.floor(pos.z)));
  }
  used.add(key(lot.entry));
  return used;
}
export function fits(lot: Lot, used: Set<string>, plan: Blueprint, at: XY) {
  return (
    natural(at.x) &&
    natural(at.z) &&
    at.x + plan.width <= lot.width &&
    at.z + plan.depth <= lot.depth &&
    plan.cells.every((t) => !used.has(key(moved(t, at))))
  );
}

/** Dry run on new collection maps. IDs advance only in the throwaway state.
 * The same function powers the preview, final click and automatic position finder. */
export function propose(
  s: WorldState,
  db: ContentDB,
  plan: Blueprint,
  at: XY,
  continuation = false,
): Proposal {
  const result = editAccess(s, s.activeLotId, s.activeHouseholdId);
  if ('reason' in result) return fail(result.reason);
  const { lot: old, hh } = result;
  if (
    !(s.journal?.coast?.lots[0] === old.id && s.journal.coast.owners.includes(hh.id)) &&
    !s.journal?.arc?.cafes[hh.id]?.some((v) => v.lot === old.id) &&
    old.buildSiteFor !== hh.id &&
    hh.homeLotId !== old.id &&
    s.journal?.city?.cellars[hh.homeLotId || ''] !== old.id
  )
    return fail('Go home before building.');
  if (!validBlueprint(db, plan)) return fail('This design cannot be built.');
  if (!fits(old, continuation ? new Set() : occupied(s, db, old), plan, at))
    return fail('Pick an empty part of the lot.');
  const lot = {
    ...old,
    objects: { ...old.objects },
    floors: { ...old.floors },
    walls: { ...old.walls },
    openings: { ...old.openings },
  };
  if ((plan.basement && (old.basement || old.levels >= 5)) || (old.basement && levels(plan) >= 5))
    return fail('The fifth layer is in use.');
  const state = { ...s, lots: { ...s.lots, [lot.id]: lot } };
  const cost = chargeFor(s, costs(db, plan).total);
  if (!Number.isSafeInteger(cost) || cost < 0) return fail('The estimate is invalid.');
  const skip = holes(db, plan);
  const added = plan.cells.map((t) => moved(t, at));
  if (added.some((t) => t.ceiling)) {
    lot.ceilings = { ...old.ceilings };
    for (const t of added) if (t.ceiling) lot.ceilings[key(t)] = t.ceiling;
  }
  for (let level = 0; level < levels(plan); level++) {
    if (level === 4 && plan.basement) lot.basement = moved(plan.basement, at);
    const diff: BuildDiff = { level, walls: [], openings: [], floors: [] };
    for (const t of added)
      if (t.level === level && t.finish && !skip.has(tileKey(level, t.x - at.x, t.z - at.z)))
        diff.floors.push({ key: key(t), before: null, after: copy(t.finish) });
    for (const line of plan.walls)
      if (line.level === level) {
        const w = moved(line, at),
          id = edge(w);
        if (lot.walls[id] || lot.fences?.[id]) return fail('There is already a wall or fence there.');
        diff.walls.push({
          key: id,
          before: null,
          after: {
            id,
            x: w.x,
            z: w.z,
            dir: w.dir,
            level,
            height: w.height,
            corner: w.corner,
            path: w.path?.map((n, i) => n + (i % 2 ? at.z : at.x)),
            sideA: copy(w.sideA),
            sideB: copy(w.sideB),
            boughtAt: s.clock.minutes,
            purchasePrice: chargeFor(s, wallPrice(db, w)),
          },
        });
      }
    for (const o of plan.openings)
      if (o.level === level) {
        const id = newId(state, 'opn'),
          def = db.openings[o.defId]!;
        diff.openings.push({
          id,
          before: null,
          after: {
            id,
            defId: o.defId,
            wallId: edge(moved(o, at)),
            flip: o.flip,
            trim: o.trim,
            span: def.width,
            purchasePrice: chargeFor(s, def.price),
            boughtAt: s.clock.minutes,
          },
        });
      }
    const check = validateDiff(state, db, lot, diff);
    if (check.reasons.length) return fail(check.reasons[0]!);
    applyDiff(lot, diff);
    const issue=applyContours(state,db,lot,level,plan,at);
    if(issue)return fail(issue);
    syncLevels(lot);
    const sorted = plan.objects
      .filter((t) => t.level === level)
      .sort(
        (a, b) =>
          Number(db.objects[a.defId]!.layer === 'surface') - Number(db.objects[b.defId]!.layer === 'surface'),
      );
    for (const piece of sorted) {
      const req = moved(piece, at),
        def = db.objects[piece.defId]!;
      if(piece.pose)req.pose=moved(piece.pose,at);
      // A furnished blueprint is one atomic edit. Validate bounds and layer
      // collisions per piece, then reachability once on the final layout.
      const test=!def.stair&&(req.pose||needsSpace(lot,level))?fitShapes(state,db,lot,req,true):validatePlacement(state, db, lot.id, req);
      if (!test.ok) return fail(test.reasons[0] ?? 'This furniture does not fit.');
      const fin = resolveFinishes(def, piece.finishes);
      if (!fin.ok) return fail(fin.reason);
      const obj = makePlacedObject(
        state,
        def,
        { x: req.x, z: req.z, rot: req.rot, level, supportId: test.supportId },
        { finishes: fin.finishes, purchasePrice: chargeFor(s, def.price), ownerHouseholdId: hh.id },
      );
      if(req.pose)obj.pose=copy(req.pose);
      if (piece.trim) obj.trim = copy(piece.trim);
      if(piece.joinery)obj.joinery=copy(piece.joinery);
      if(piece.facings)obj.facings=copy(piece.facings);
      if (piece.dyes) obj.dyes = copy(piece.dyes);
      lot.objects[obj.id] = obj;
    }
  }
  if (plan.fences?.length) {
    lot.fences = { ...old.fences };
    for (const f of plan.fences) {
      const post = moved(f, at),
        id = edge(post);
      if (lot.walls[id] || lot.fences[id]) return fail('There is already a wall or fence there.');
      const def = exteriorOf(db).fences[f.defId]!;
      if (
        post.level > 0 &&
        !lot.floors[key(post)] &&
        !lot.floors[tileKey(post.level, post.x - Number(post.dir === 'v'), post.z - Number(post.dir === 'h'))]
      )
        return fail('Add a floor beside the railing.');
      lot.fences[id] = { ...post, id, purchasePrice: chargeFor(state, def.price), boughtAt: s.clock.minutes };
    }
  }
  if (plan.roofs?.length) {
    lot.roofs = { ...old.roofs };
    for (const r of plan.roofs) {
      const id = newId(state, 'roof');
      const roof = {
        ...copy(r),
        id,
        ...(r.rings?{rings:r.rings.map(ring=>ring.map(p=>moved(p,at)))}:{}),
        x0: r.x0 + at.x,
        x1: r.x1 + at.x,
        z0: r.z0 + at.z,
        z1: r.z1 + at.z,
        purchasePrice: chargeFor(s, roofPrice(r.styleId, r.finish, r, db)),
        boughtAt: s.clock.minutes,
      };
      if (
        !hasRoofSupport(lot, r.level, roof) ||
        Object.values(lot.roofs).some((o) => o.level === r.level && roofsOverlap(o, roof))
      )
        return fail('Choose a supported area without another roof.');
      if (
        added.some(
          (t) => t.level > r.level && coveredBy(roof,{x:t.x+.5,z:t.z+.5}),
        )||(roof.rings&&roofIntersectsUpper(lot,r.level,roof))
      )
        return fail('Put the roof on the highest floor.');
      lot.roofs[id] = roof;
    }
  }
  syncLevels(lot);
  const issue = newLevelProblems(old, lot, db)[0];
  if (issue) return fail(issue.text);
  if (plan.pools?.length) {
    // Use the ordinary pool tool's safety checks without charging for each phase of a quote.
    lot.pools = { ...old.pools };
    const temp = {
      ...state,
      households: { ...state.households, [hh.id]: { ...hh, funds: Number.MAX_SAFE_INTEGER } },
    };
    for (const pool of plan.pools) {
      const rect = { x0: pool.x0 + at.x, z0: pool.z0 + at.z, x1: pool.x1 + at.x, z1: pool.z1 + at.z };
      const ladders = pool.ladders.map((l) => moved(l, at));
      const q = planPool(temp, db, lot.id, hh.id, {
        kind: 'pool',
        styleId: pool.styleId,
        rect,
        ladder: ladders[0],
      });
      const built = q.diff.pools[0]?.after;
      if (!q.ok || !built) return fail(q.reasons[0] ?? 'The pool needs a ladder.');
      const id = newId(state, 'pool');
      lot.pools[id] = { ...built, id, ladders };
    }
  }
  const reach = levelReach(lot, db);
  for(const [level,grid] of reach.grids.entries()){
    if(!grid.space)continue;
    const seeds=levelSeeds(lot,db,level);
    for(const obj of Object.values(lot.objects)){
      if(obj.level!==level||old.objects[obj.id])continue;
      const def=db.objects[obj.defId];
      const points=accessPoints({grid,content:db,objectById:id=>lot.objects[id]},obj,def);
      if(!points)continue;
      if(!points.tiles.length||!seeds.some(start=>!!findPathGrid(grid,start,points.tiles)))return fail('Leave a clear way to the '+def.name+'.');
    }
  }
  for (const p of Object.values(lot.pools ?? {}))
    if (!old.pools?.[p.id]) {
      for (const l of p.ladders) {
        const v = ladderDeckTile(l);
        if (!isFree(reach.grids[0]!, v.x, v.z) || !reach.masks[0]?.[v.z * lot.width + v.x])
          return fail('Leave a free deck tile beside each ladder.');
      }
    }
  if(lot.platforms?.length||lot.flights?.length){
    const why=stepProblem(lot,db);if(why)return fail(why);
  }
  const stairs = stairLinks(lot, db);
  const usable = usableLinks(reach.grids, stairs);
  if (stairs.some((k) => !old.objects[k.objectId] && !usable.some((u) => u.objectId === k.objectId)))
    return fail('Leave a clear floor tile at each end of the stairs.');
  const above = plan.basement
    ? 1 + Math.max(0, ...plan.cells.filter((t) => t.level !== 4).map((t) => t.level))
    : levels(plan);
  const extension = plan.cells.every((t) => t.level > 0);
  for (let i = 1; i < above; i++)
    if (!usable.some((l) => l.level === i - 1 && (extension || continuation || !old.objects[l.objectId])))
      return fail('Connect each floor with stairs.');
  const inaccessible = (t: TilePos) => {
    const grid = reach.grids[t.level],
      mask = reach.masks[t.level];
    return !!grid && isFree(grid, t.x, t.z) && !mask?.[t.z * lot.width + t.x];
  };
  if (added.some(inaccessible) || strandedPerson(s, db, old, lot))
    return fail('Leave a clear way from the front gate.');
  return { ok: true, lot, cost, nextId: state.nextId };
}
export function findSite(s: WorldState, db: ContentDB, plan: Blueprint): XY | undefined {
  const lot = s.lots[s.activeLotId]!;
  const used = occupied(s, db, lot);
  // Try plots with a one-tile walking aisle first.
  let attempts = 0;
  for (const gap of [1, 0])
    for (let z = gap; z <= lot.depth - plan.depth - gap; z++)
      for (let x = gap; x <= lot.width - plan.width - gap; x++) {
        if (!gap && x > 0 && z > 0 && x + plan.width < lot.width && z + plan.depth < lot.depth) continue;
        if (!fits(lot, used, plan, { x, z })) continue;
        if (propose(s, db, plan, { x, z }).ok) return { x, z };
        if (++attempts >= 16) return;
      }
}

/** Undo captures only maps edited here. The studio's history is cleared as soon as the simulation advances. */
export interface StageFunds {
  saved: number;
  completed: number;
  spent: number;
}
export function buildProject(s: WorldState, a: Project, work?: StageFunds): UndoableCommand {
  const { activeLotId: id, activeHouseholdId: owner } = s;
  const label = a.plan.name;
  const credit = work?.saved ?? 0;
  let spent = 0;
  const advance = (on: boolean) => {
    if (!work) return;
    const sign = on ? 1 : -1;
    work.saved -= sign * credit;
    work.completed += sign;
    work.spent += sign * spent;
  };
  let before: Lot,
    after: Lot,
    paid = 0;
  const replace = (lot: Lot, from: Lot) => {
    if(from.strokes)lot.strokes=from.strokes;else delete lot.strokes;
    if(from.patches)lot.patches=from.patches;else delete lot.patches;
    if(from.platforms)lot.platforms=from.platforms;else delete lot.platforms;
    if(from.flights)lot.flights=from.flights;else delete lot.flights;
    if(from.elevations)lot.elevations=from.elevations;else delete lot.elevations;
    lot.walls = from.walls;
    lot.openings = from.openings;
    lot.floors = from.floors;
    lot.objects = from.objects;
    lot.levels = from.levels;
    if (from.ceilings) lot.ceilings = from.ceilings;
    else delete lot.ceilings;
    if (from.basement) lot.basement = from.basement;
    else delete lot.basement;
    if (from.fences) lot.fences = from.fences;
    else delete lot.fences;
    if (from.roofs) lot.roofs = from.roofs;
    else delete lot.roofs;
    if (from.pools) lot.pools = from.pools;
    else delete lot.pools;
  };
  return {
    label,
    apply(ctx) {
      if (s.activeLotId !== id || s.activeHouseholdId !== owner) return fail('Go home before building.');
      const result = propose(s, ctx.content, a.plan, a.at, !!work?.completed);
      if (!result.ok) return result;
      spent = result.cost;
      paid = spent - credit;
      if (paid !== 0 && !transact(s, ctx.events, owner, -paid, paid < 0 ? 'refund' : 'build', label).ok)
        return fail('Not enough household funds.');
      advance(true);
      s.nextId = Math.max(s.nextId, result.nextId + Number(paid !== 0));
      const lot = s.lots[id]!;
      before = { ...lot };
      after = result.lot;
      replace(lot, after);
      emit(ctx, id, 'all');
      return ok;
    },
    revert(ctx) {
      replace(s.lots[id]!, before);
      if (paid !== 0)
        transact(s, ctx.events, owner, paid, paid < 0 ? 'family' : 'refund', label, { allowDebt: true });
      advance(false);
      emit(ctx, id, 'all');
    },
    reapply(ctx) {
      if (s.activeLotId !== id || s.activeHouseholdId !== owner || s.lots[id]?.objects !== before.objects)
        return fail('The lot has changed since.');
      if (paid !== 0 && !transact(s, ctx.events, owner, -paid, paid < 0 ? 'refund' : 'build', label).ok)
        return fail('Not enough household funds.');
      advance(true);
      replace(s.lots[id]!, after);
      emit(ctx, id, 'all');
      return ok;
    },
  };
}
