import type { ContentDB } from '../content/types';
import type { Lot, Platform, Steps, Flight, WorldState, FinishRef } from '../core/types';
import type { CommandContext } from '../core/commands';
import { newId } from '../core/ids';
import { transact } from '../core/state';
import { fail, ok, type LifeContext } from '../life/shared';
import { chargeFor, editAccess, saleValue } from './plans';
import { emit } from './commands';
import { allowedFinish, conflict } from './freeBuild';
import {
  point,
  contains,
  corners,
  dist,
  intersect,
  near,
  sub,
  unit,
  add,
  mul,
  mix,
  inside,
  overlaps,
  cuts,
  EPS,
  type Point,
} from '../world/free/math';
import {
  splitHeight,
  stepCount,
  staircase,
  runFor,
  snapSteps,
  edgesOfTier,
  crossesTier,
  slopeObstacles,
} from '../world/free/steps';
import { floorShapes, joined, measured, without, intersection } from '../world/free/surfaces';
import { boundaries } from '../world/free/edges';
import { shapes, position, exact } from '../world/free/pose';
import { validLevel, syncLevels, LEVEL_HEIGHT, stairHoles, stairLinks } from '../world/levels';
import { buildNavGrid, findPathGrid } from '../world/navgrid';
import { poolsOf, poolTiles } from '../world/pools';

type Landing = Pick<Steps, 'width' | 'style' | 'rail'>;
export type StepEdit = { kind: 'steps'; level: number; id?: string } & (
  | ({
      op: 'platform';
      height: number;
      rings: Point[][];
      finish: FinishRef;
      landing: Point;
      run?: number;
      extra?: Point[];
    } & Landing)
  | ({ op: 'flight'; from: Point; to: Point } & Landing)
  | { op: 'erase'; id: string }
);
export type BarePlatform = Pick<Platform, 'level' | 'rings' | 'stairs' | 'height' | 'finish'>;
export type BareFlight = Steps & { level: number };
export function priceSteps(s: Steps, rise: number) {
  return Math.round(
    100 *
      (24 + stepCount(rise) * 12.5 * s.width + dist(s.from, s.to) * (s.rail ? 13 : 5)) *
      (s.style === 'stone' ? 1.25 : 1),
  );
}
export function priceTier(a: BarePlatform, db: ContentDB) {
  return (
    Math.round(
      measured([a.rings]) * (900 + Math.abs(a.height) * 850 + db.floorDesigns[a.finish.designId].price),
    ) + a.stairs.reduce((n, x) => n + priceSteps(x, a.height), 0)
  );
}
function inBounds(lot: Pick<Lot, 'width' | 'depth'>, p: Point) {
  return (
    !!p &&
    Number.isFinite(p.x) &&
    Number.isFinite(p.z) &&
    p.x >= 0 &&
    p.x <= lot.width &&
    p.z >= 0 &&
    p.z <= lot.depth
  );
}
function slopeOK(lot: Pick<Lot, 'width' | 'depth'>, s: Steps, rise: number) {
  if (
    !s ||
    !inBounds(lot, s.from) ||
    !inBounds(lot, s.to) ||
    !['stone', 'oak', 'ramp'].includes(s.style) ||
    typeof s.rail !== 'boolean' ||
    !Number.isFinite(s.width) ||
    s.width < 0.7 ||
    s.width > 4
  )
    return false;
  const g = staircase(s);
  return (
    g.length >= runFor(rise, s.style) - 0.0001 && [g.foot, g.head, ...g.shape].every((q) => inBounds(lot, q))
  );
}
export function gradeValid(
  lot: Pick<Lot, 'width' | 'depth'> & { platforms?: BarePlatform[]; flights?: BareFlight[] },
  db: ContentDB,
) {
  if (
    lot.flights !== undefined &&
    (!Array.isArray(lot.flights) ||
      lot.flights.length > 100 ||
      lot.flights.some(
        (s) => !s || !validLevel(s.level) || !validLevel(s.level + 1) || !slopeOK(lot, s, LEVEL_HEIGHT),
      ))
  )
    return false;
  if (lot.platforms === undefined) return true;
  return (
    Array.isArray(lot.platforms) &&
    lot.platforms.length <= 100 &&
    lot.platforms.every(
      (p) =>
        !!p &&
        validLevel(p.level) &&
        Number.isFinite(p.height) &&
        Math.abs(p.height) >= 0.1 &&
        Math.abs(p.height) <= 1.6 &&
        allowedFinish(db, p.finish, 'floor') &&
        Array.isArray(p.rings) &&
        p.rings.length > 0 &&
        p.rings.length <= 32 &&
        p.rings.every(
          (r) => Array.isArray(r) && r.length >= 3 && r.length <= 8192 && r.every((q) => inBounds(lot, q)),
        ) &&
        measured([p.rings]) > 0.35 &&
        Array.isArray(p.stairs) &&
        p.stairs.length > 0 &&
        p.stairs.length <= 16 &&
        p.stairs.every((s) => slopeOK(lot, s, p.height)),
    )
  );
}
export function stepProblem(lot: Lot, db: ContentDB, thorough = true) {
  const gr = new Map<number, ReturnType<typeof buildNavGrid>>();
  function grid(level: number) {
    let g = gr.get(level);
    if (!g) {
      g = buildNavGrid(lot, db, level);
      gr.set(level, g);
    }
    return g;
  }
  const stairs: { s: Steps; level: number; upper: number; id: string }[] = [];
  const pads = lot.platforms ?? [];
  for (const [i, p] of pads.entries()) {
    if (
      pads.some(
        (q, j) => i < j && p.level === q.level && measured(intersection([p.rings], [q.rings])) > 0.000001,
      )
    )
      return 'The platforms overlap.';
    if (
      p.level &&
      measured(without([p.rings], floorShapes(lot, p.level, stairHoles(lot, db, p.level)))) > 1e-5
    )
      return 'It needs floor under it.';
    if (
      !p.level &&
      poolsOf(lot).some((pool) =>
        poolTiles(pool).some((t) => measured(intersection([p.rings], [[corners(t.x, t.z, 1, 1)]])) > 0.00001),
      )
    )
      return 'Keep the pool level.';
    if (
      p.height > 0 &&
      lot.levels > p.level + 1 &&
      p.height > 1.05 &&
      measured(intersection([p.rings], floorShapes(lot, p.level + 1))) > 0.00001
    )
      return 'There is not enough headroom.';
    for (const s of p.stairs) {
      const g = staircase(s);
      if (contains(p.rings, g.foot) !== p.height < 0 || contains(p.rings, g.head) !== p.height > 0)
        return 'Allow room for a landing.';
      const overlap = measured(intersection([p.rings], [[g.shape]]));
      if (Math.abs(overlap - (p.height < 0 ? g.length * s.width : 0)) > 0.0001)
        return 'Keep the whole staircase on one side of the platform.';
      stairs.push({ s, level: p.level, upper: p.level, id: p.id });
    }
  }
  for (const s of lot.flights ?? []) {
    if ((s.level >= 3 && lot.basement) || s.level >= 4) return 'The fifth layer is in use.';
    const g = staircase(s);
    if (splitHeight(lot, s.level, g.foot) || splitHeight(lot, s.level + 1, g.head))
      return 'Add a landing between these heights.';
    stairs.push({ s, level: s.level, upper: s.level + 1, id: s.id });
  }
  for (const [i, { s, level, upper, id }] of stairs.entries()) {
    const { foot, head, shape } = staircase(s);
    if (
      stairs.some(
        (q, j) => i < j && q.level <= upper && q.upper >= level && overlaps(staircase(q.s).shape, shape),
      )
    )
      return 'The stairs overlap.';
    for (const lv of new Set([level, upper])) {
      if (boundaries(lot, lv, db).some((e) => !e.door && cuts(shape, e.a, e.b)))
        return 'A wall runs through the stairs.';
      if (
        !lv &&
        poolsOf(lot).some((pool) => poolTiles(pool).some((t) => overlaps(corners(t.x, t.z, 1, 1), shape)))
      )
        return 'Keep the pool level.';
      if (!lv && inside(position(lot.entry), shape)) return 'Keep the lot entry clear.';
    }
    if (!thorough) continue;
    const a = grid(level),
      b = grid(upper);
    if (!a.space?.clear(foot) || !b.space?.clear(head))
      return 'Leave a clear floor tile at each end of the stairs.';
    if (level === upper && !a.space.clear(foot, head)) return 'Keep the stairs clear.';
  }
  for (const o of Object.values(lot.objects)) {
    const d = db.objects[o.defId];
    if (!d || !['floor', 'rug'].includes(d.layer)) continue;
    for (const poly of shapes(o, d))
      if (crossesTier(lot, o.level, poly) || slopeObstacles(lot, o.level).some((a) => overlaps(a, poly)))
        return 'Move the ' + d.name + ' away from the steps.';
  }
}
type Quote =
  | { ok: true; next: Lot; cost: number; id: string; counter: number; candidate?: Platform | Flight }
  | { ok: false; reason: string };
export function planSteps(s: WorldState, db: ContentDB, a: StepEdit, thorough = false): Quote {
  const lot = s.lots[s.activeLotId],
    owner = s.activeHouseholdId,
    lv = a.level;
  if (!lot || !validLevel(lv)) return fail('Invalid level.');
  const access = editAccess(s, lot.id, owner);
  if ('reason' in access) return fail(access.reason);
  const next: Lot = { ...lot, platforms: [...(lot.platforms ?? [])], flights: [...(lot.flights ?? [])] };
  const old = [...next.platforms!, ...next.flights!].find((t) => t.id === a.id && t.level === lv);
  if (a.id && !old) return fail('Choose a staircase or a platform.');
  if (old) {
    next.platforms = next.platforms!.filter((q) => q.id !== a.id);
    next.flights = next.flights!.filter((q) => q.id !== a.id);
  }
  const counter = { nextId: s.nextId },
    id = a.id ?? newId(counter, a.op === 'flight' ? 'flight' : 'tier');
  const common = { id, level: lv, purchasePrice: 0, boughtAt: old?.boughtAt ?? s.clock.minutes };
  let candidate: Platform | Flight | undefined,
    estimate = 0;
  if (a.op === 'flight') {
    if (!inBounds(lot, a.from) || !inBounds(lot, a.to) || !validLevel(lv + 1))
      return fail('Choose a lower floor.');
    if (dist(a.from, a.to) + 0.0001 < runFor(LEVEL_HEIGHT, a.style)) return fail('Draw a longer staircase.');
    candidate = { ...common, from: a.from, to: a.to, width: a.width, rail: a.rail, style: a.style };
    next.flights!.push(candidate);
    estimate = priceSteps(candidate, LEVEL_HEIGHT);
  } else if (a.op === 'platform') {
    if (
      !Array.isArray(a.rings) ||
      !a.rings.length ||
      a.rings.length > 32 ||
      a.rings.some(
        (r) => !Array.isArray(r) || r.length < 3 || r.length > 8192 || r.some((q) => !inBounds(lot, q)),
      ) ||
      !inBounds(lot, a.landing) ||
      !Number.isFinite(a.height) ||
      Math.abs(a.height) < 0.1 ||
      Math.abs(a.height) > 1.6 ||
      !Number.isFinite(a.run ?? 0) ||
      !allowedFinish(db, a.finish, 'floor')
    )
      return fail('Choose a valid platform.');
    const region = joined([a.rings]);
    if (region.length !== 1) return fail('The outline crosses itself.');
    const rings = region[0];
    const stairs: Steps[] = [];
    for (const point of [a.landing, ...(a.extra ?? [])]) {
      if (!inBounds(lot, point)) return fail('Choose a landing.');
      const run = snapSteps(rings, a.height, point, a.width, a.style, a.rail, a.run)[0];
      if (!run) return fail('Choose a wider platform edge.');
      stairs.push(run);
    }
    candidate = { ...common, height: a.height, rings, stairs, finish: { ...a.finish } };
    next.platforms!.push(candidate);
    estimate = priceTier(candidate, db);
  } else if (a.op !== 'erase' || !old) return fail('Choose a staircase or a platform.');
  if (!gradeValid(next, db)) return fail('Allow room for a landing.');
  if (
    candidate &&
    'stairs' in candidate &&
    a.op === 'platform' &&
    a.id &&
    old &&
    'stairs' in old &&
    old.level !== a.level
  )
    return fail('Choose a staircase or a platform.');
  const problem = stepProblem(next, db, thorough);
  if (problem) return fail(problem);
  syncLevels(next);
  if (thorough) {
    for (const level of new Set([lv, ...(a.op === 'flight' || (old && 'from' in old) ? [lv + 1] : [])])) {
      const reason = conflict(s, db, lot, next, level, [], true);
      if (reason) return fail(reason);
      for (const p of Object.values(s.people)) {
        const l = p.location;
        if (l.kind !== 'lot' || l.lotId !== lot.id || l.level !== level) continue;
        if (l.rise || slopeObstacles(next, level).some((shape) => inside(l, shape)))
          return fail(p.firstName + ' is standing there.');
      }
    }
    if (
      old &&
      'from' in old &&
      !next.flights?.some((q) => q.level === lv) &&
      !stairLinks(next, db).some((q) => q.level === lv) &&
      Object.values(s.people).some(
        (p) =>
          p.location.kind === 'lot' &&
          p.location.lotId === lot.id &&
          p.location.level > lv &&
          p.location.level !== 4,
      )
    )
      return fail('Keep a way downstairs.');
  }
  const prior = old ? ('stairs' in old ? priceTier(old, db) : priceSteps(old, LEVEL_HEIGHT)) : 0;
  const diff = estimate - prior;
  const delta =
    diff >= 0 ? chargeFor(s, diff) : -Math.round(((old?.purchasePrice ?? 0) * -diff) / Math.max(prior, 1));
  const cost = delta < 0 ? -saleValue(s, { purchasePrice: -delta, boughtAt: common.boughtAt }) : delta;
  if (!Number.isSafeInteger(cost) || (cost > 0 && s.households[owner].funds < cost))
    return fail('Not enough household funds.');
  if (candidate) candidate.purchasePrice = (old?.purchasePrice ?? 0) + delta;
  return { ok: true, next, cost, id, counter: counter.nextId, candidate };
}
export function changeSteps(c: LifeContext, a: StepEdit) {
  const s = c.s,
    lot = s.lots[s.activeLotId],
    owner = s.activeHouseholdId;
  if (
    !c.build ||
    !lot ||
    !(
      s.households[owner].homeLotId === lot.id ||
      lot.buildSiteFor === owner ||
      s.journal?.arc.cafes[owner]?.some((q) => q.lot === lot.id)
    )
  )
    return fail('Choose a home lot.');
  const plan = planSteps(s, c.db, a, true);
  if (!plan.ok) return plan;
  const before = { platforms: lot.platforms, flights: lot.flights };
  const put = (ctx: CommandContext, r: Pick<Lot, 'platforms' | 'flights'>) => {
    if (r.platforms?.length) lot.platforms = r.platforms;
    else delete lot.platforms;
    if (r.flights?.length) lot.flights = r.flights;
    else delete lot.flights;
    syncLevels(lot);
    emit(ctx, lot.id, 'all');
  };
  let charged = 0;
  const apply = (ctx: CommandContext) => {
    const money = s.households[owner].funds;
    if (
      plan.cost &&
      !transact(s, ctx.events, owner, -plan.cost, plan.cost < 0 ? 'sale' : 'build', 'Steps').ok
    )
      return fail('Not enough household funds.');
    charged = money - s.households[owner].funds;
    s.nextId = Math.max(s.nextId, plan.counter);
    put(ctx, plan.next);
    return ok;
  };
  return c.build({
    label: 'Steps',
    apply,
    reapply: apply,
    revert(ctx) {
      put(ctx, before);
      if (charged)
        transact(s, ctx.events, owner, charged, charged > 0 ? 'refund' : 'sale', 'Undo steps', {
          allowDebt: true,
        });
    },
  });
}
