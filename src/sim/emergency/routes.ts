import type { Alarm, Escape } from './records';
import { type ActionInstance, type Person, type Lot, type TilePos } from '../../core/types';
import { type Tile } from '../../core/nav';
import { dist } from '../../world/free/math';
import { bodyOf } from '../../world/city/body';
import { type SimCtx, lotLoc, tileOfLoc } from '../context';
import { cell, occupiedTiles } from '../cafeTraffic';
import { planFrom, routeTick, routeFromPath } from '../movement';
import { begin, type Creature } from '../animals/body';
import { walk, advance } from '../animals/path';
import { burning, centre } from './heat';

export function muster(ctx: SimCtx, lot: Lot) {
  const z = lot.depth - 1,
    x = lot.entry.x,
    level = lot.entry.level,
    points: TilePos[] = [];
  const open = (x: number) =>
    ctx.nav.streetEdge?.(lot.id, level, x) ?? ctx.nav.isWalkable(lot.id, level, x, z);
  const columns = Array.from({ length: lot.width }, (_, i) => i).sort(
    (a, b) => Math.abs(a - x) - Math.abs(b - x),
  );
  // Keep the gate and its approach clear. Multiple assembly points avoid
  // sending every member of the household to the same tile.
  for (let d = 0; d < 3; d++)
    for (const k of columns) {
      if (Math.abs(k - x) < 2 || !open(k)) continue;
      let ok = true;
      for (let n = 0; n < d; n++)
        if (!ctx.nav.canStep(lot.id, level, { x: k, z: z - n }, { x: k, z: z - n - 1 })) ok = false;
      if (ok && ctx.nav.isWalkable(lot.id, level, k, z - d)) points.push({ x: k, z: z - d, level });
    }
  // A fenced property may have only one gate. Use the clear strip behind it.
  if (points.length < 5) {
    const responders = ctx.state.journal?.square?.responders;
    const brigade = Object.values(responders ?? {}).find(
      (o) => o.lot === lot.id && !o.returning && o.gate,
    )?.gate;
    const gate = columns.find(open) ?? brigade?.x;
    if (gate !== undefined) {
      const q = brigade ?? { x: gate, z, level };
      for (let dx = 1; dx < Math.min(9, lot.width); dx++)
        for (const k of [gate - dx, gate + dx]) {
          if (k < 0 || k >= lot.width || !ctx.nav.isWalkable(lot.id, level, k, q.z)) continue;
          const t = { x: k, z: q.z, level };
          const path = ctx.nav.findPath(lot.id, level, q, [t]);
          if (path && path.length <= dx + 2 && !points.some((e) => e.x === k && e.z === z)) points.push(t);
        }
      points.push(q);
    }
  }
  return points;
}
export function assembly(ctx: SimCtx, a: Alarm, id: string) {
  const other = new Set<string>();
  for (const [k, v] of Object.entries(a.people)) {
    if (k === id || !v.goal || !['leave', 'wait', 'escort'].includes(v.mode)) continue;
    other.add(cell(v.goal));
  }
  const busy = occupiedTiles(ctx.state, a.lot, id);
  return a.cones.filter((t) => !other.has(cell(t)) && !busy.has(cell(t)));
}
function hazard(ctx: SimCtx, a: Alarm, p: Person) {
  const block = new Set<string>();
  if (p.id === a.team || a.drill) return block;
  const lot = ctx.state.lots[a.lot];
  for (const id of burning(a)) {
    const o = lot.objects[id];
    if (!o || a.fires[id].heat < 60) continue;
    const at = centre(ctx.content, o);
    // Keep the nearest clear side of a burning surface out of the main
    // path. In a dead end the caller tries the unmasked exit as a last resort.
    for (let x = Math.floor(at.x) - 1; x <= at.x + 1; x++)
      for (let z = Math.floor(at.z) - 1; z <= at.z + 1; z++)
        if (dist(at, { x: x + 0.5, z: z + 0.5 }) < 1.08) block.add(cell({ x, z, level: o.level }));
  }
  return block;
}
export function clearTarget(v: Escape) {
  delete v.goal;
  delete v.route;
  delete v.last;
  delete v.since;
  strides.delete(v);
}
const strides = new WeakMap<Escape, ActionInstance>();
function stride(p: Person, v: Escape, now: number) {
  const old = strides.get(v);
  if (old) return old;
  const cmd: ActionInstance = {
    id: 'rescue.' + p.id,
    actorId: p.id,
    target: { kind: 'self' },
    phaseSince: now,
    phase: 'route',
    interactionId: 'goHere',
    data: {},
    source: 'schedule',
    queuedAt: now,
    elapsed: 0,
    duration: null,
    replans: 0,
    failureReason: null,
    cancelRequested: false,
    route: v.route ?? [],
  };
  strides.set(v, cmd);
  return cmd;
}
export function plan(ctx: SimCtx, a: Alarm, p: Person, v: Escape, goals: Tile[]) {
  const l = bodyOf(p);
  if (!l || !goals.length) return false;
  const avoid = hazard(ctx, a, p),
    traffic = occupiedTiles(ctx.state, l.lotId, p.id);
  const free = goals.filter((t) => !traffic.has(cell(t, l.level)));
  const path =
    (free.length ? planFrom(ctx, p, l, free, new Set([...avoid, ...traffic])) : null) ??
    planFrom(ctx, p, l, goals, avoid) ??
    (avoid.size ? planFrom(ctx, p, l, goals) : null);
  if (!path) return false;
  const last = path.at(-1) ?? goals.find((t) => cell(t, l.level) === cell(l));
  if (!last) return false;
  clearTarget(v);
  v.goal = { ...last, level: last.level ?? l.level };
  v.route = routeFromPath(l, tileOfLoc(l), path);
  return true;
}
export function follow(ctx: SimCtx, p: Person, v: Escape, careful = false) {
  const l = bodyOf(p);
  if (!l || !v.goal) return 'blocked';
  const cmd = stride(p, v, ctx.now);
  cmd.data.pace = p.lifeStage === 'elder' ? 0.85 : careful ? 1 : 1.55;
  cmd.data.moveAnim = careful ? 'walk' : 'jog';
  const agent = lotLoc(p) ? p : { ...p, location: l };
  const result = routeTick(ctx, agent, cmd, { kind: 'tile', tile: v.goal, label: 'Safety' });
  v.route = cmd.route;
  if (agent !== p) p.anim = agent.anim;
  if (typeof result === 'object') {
    clearTarget(v);
    return 'blocked';
  }
  return result;
}
export function evacuateAnimal(ctx: SimCtx, a: Alarm, pet: Creature) {
  if (pet.bound || pet.ride) return;
  if (a.pets[pet.id] === undefined) {
    pet.route = [];
    a.pets[pet.id] = false;
    begin(pet, 'wait', ctx.now, 1);
  }
  if (pet.route.length) {
    advance(ctx, pet);
    return;
  }
  if (a.cones.some((t) => cell(t) === cell(pet))) {
    a.pets[pet.id] = true;
    begin(pet, 'wait', ctx.now, 3);
    return;
  }
  if (!Number.isInteger(ctx.now)) return;
  const goals = assembly(ctx, a, pet.id);
  if (!walk(ctx, pet, goals, 'walk', 1, true)) begin(pet, 'wait', ctx.now, 1);
}
