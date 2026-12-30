import { type Creature, type Drive, begin, occupied, family, randomFor } from './body';
import { assigned } from '../../world/pasture';
import type { SimCtx } from '../context';
import type { Tile } from '../../core/nav';
import type { Lot } from '../../core/types';
import { dist } from '../../world/free/math';
import { exact, position } from '../../world/free/pose';
import { cell, claimBody, stairRun, floorNode } from '../cafeTraffic';
import { arriveHeight, isStairStep, progressHeight, STAIR_SLOWDOWN } from '../stairs';
import { routeFromPath, planFrom } from '../movement';
import { TICK_MINUTES } from '../../core/clock';

export type Neighbour = { x: number; z: number; level: number };
export function reach(ctx: SimCtx, id: string, from: Neighbour, to: Neighbour, far = 1.6) {
  if (from.level !== to.level || dist(from, to) > far) return false;
  const clear = ctx.nav.isClear?.(id, from.level, from, to);
  if (clear !== undefined) return clear;
  const a = floorNode(from),
    b = floorNode(to);
  return cell(a) === cell(b) || ctx.nav.canStep(id, a.level!, a, b);
}
export function rim(ctx: SimCtx, id: string, center: Neighbour) {
  const at = floorNode(center),
    level = center.level;
  const choices: Tile[] = [];
  for (const [x, z] of [
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ]) {
    const q = { x: x + at.x, z: z + at.z, level };
    if (ctx.nav.isWalkable(id, level, q.x, q.z) && reach(ctx, id, { ...position(q), level }, center, 1.76))
      choices.push(q);
  }
  return choices;
}
export function walk(ctx: SimCtx, a: Creature, goals: Tile[], task: Drive, minutes: number, soft = false) {
  if (a.rise || !goals.length) return false;
  const who = family(ctx.state, a);
  if (!who) return false;
  const mask = occupied(ctx, a);
  const available = goals.filter((t) => !mask.has(cell(t, a.level)));
  const path =
    (available.length ? planFrom(ctx, who, a, available, mask) : null) ??
    (soft ? planFrom(ctx, who, a, goals) : null);
  if (!path) return false;
  a.route = routeFromPath(a, floorNode(a), path);
  a.destination = path.at(-1) ?? exact(a);
  a.waiting = 0;
  delete a.blocked;
  begin(a, task, ctx.now, minutes);
  return true;
}
// Only clear a corridor for a genuine crossing. A pet in a consultation
// or a horse performing a manoeuvre keeps its place.
export function makeRoom(
  ctx: SimCtx,
  visitor: { lotId: string; level: number; x: number; z: number },
  route: Tile[],
) {
  const s = ctx.state;
  if (!s.animals || !route.length) return;
  const front = cell(route[0], visitor.level);
  const a = Object.values(s.animals).find((a) => !a.bound && a.lotId === visitor.lotId && cell(a) === front);
  if (
    !a ||
    a.rise ||
    a.course ||
    a.term ||
    a.task === 'ride' ||
    a.task === 'race' ||
    (a.route.length && cell(a.route[0], a.level) !== cell(visitor) && !a.waiting)
  )
    return;
  const field = assigned(s.journal?.square.books[a.house], s.lots[a.lotId], a.species);
  const avoid = new Set(route.slice(0, 4).map((t) => cell(t, visitor.level)));
  avoid.add(cell(visitor));
  const spots = rim(ctx, a.lotId, a).filter(
    (q) => !avoid.has(cell(q)) && (!field || !field.contains(a) || field.contains(q)),
  );
  if (spots.length) walk(ctx, a, spots, 'wander', 2);
}
export function advance(ctx: SimCtx, a: Creature) {
  const b = occupied(ctx, a);
  const little = a.species === 'hen';
  const pace =
    a.ride?.state === 'course'
      ? a.ride.pace
      : a.task === 'race'
        ? 3.45
        : a.task === 'agility'
          ? 2.65
          : a.task === 'ride'
            ? 2.25
            : little
              ? 0.72
              : ['care', 'follow', 'walk', 'come', 'play', 'train', 'exam'].includes(a.task)
                ? 2.05
                : a.species === 'horse'
                  ? 1.5
                  : 1.04;
  let budget = TICK_MINUTES * pace;
  while (a.route.length && budget > 0.00001) {
    const q = a.route[0],
      stairs = isStairStep(a, q),
      level = q.level ?? a.level;
    const clear = ctx.nav.isClear?.(a.lotId, level, a, q);
    const from = floorNode(a),
      to = floorNode(q, a.level);
    const walkable =
      stairs ||
      (clear ??
        (ctx.nav.isWalkable(a.lotId, level, to.x, to.z) &&
          (cell(from) === cell(to) || ctx.nav.canStep(a.lotId, level, from, to))));
    if (!walkable || !claimBody(ctx.state, a.id, a, q, b, a.rise ? [] : stairRun(a.route))) {
      a.posture = 'standing';
      if ((++a.waiting >= 4 || !walkable) && !a.rise) {
        const target = a.destination;
        if (a.waiting >= 24 || !target || !walk(ctx, a, [target], a.task, Math.max(1, a.change - ctx.now))) {
          if (a.waiting >= 12 || !walkable) {
            a.blocked = true;
            a.route = [];
            a.change = ctx.now + 0.5;
          }
        }
      }
      return;
    }
    a.posture = 'walking';
    a.waiting = 0;
    const d = dist(a, q);
    if (d > 0.00001) a.facing = Math.atan2(q.x - a.x, q.z - a.z);
    const cost = d * (stairs ? STAIR_SLOWDOWN : 1);
    if (cost > budget) {
      const f = budget / cost;
      a.x += (q.x - a.x) * f;
      a.z += (q.z - a.z) * f;
      progressHeight(a, q, f);
      return;
    }
    a.x = q.x;
    a.z = q.z;
    arriveHeight(a, q);
    budget -= cost;
    a.route.shift();
  }
  if (!a.route.length) {
    a.posture = 'standing';
    a.touch = ctx.now;
  }
}
export function clampToFloor(ctx: SimCtx, a: Creature, lot: Lot) {
  if (a.rise && a.route.length) return;
  if (
    ctx.nav.isClear?.(a.lotId, a.level, a) ??
    ctx.nav.isWalkable(a.lotId, a.level, Math.floor(a.x), Math.floor(a.z))
  )
    return;
  const first = floorNode(a);
  for (const level of [a.level, lot.entry.level]) {
    for (let n = 0; n < Math.max(lot.width, lot.depth); n++) {
      for (let dx = -n; dx <= n; dx++)
        for (let dz = -n; dz <= n; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== n) continue;
          const x = first.x + dx,
            z = first.z + dz;
          if (!ctx.nav.isWalkable(a.lotId, level, x, z)) continue;
          a.x = x + 0.5;
          a.z = z + 0.5;
          a.level = level;
          delete a.rise;
          a.route = [];
          a.change = ctx.now;
          return;
        }
    }
  }
}
export function explore(
  ctx: SimCtx,
  a: Creature,
  center: Neighbour,
  radius: number,
  accept: (q: Tile) => boolean = () => true,
) {
  const seed = randomFor(a, 'wander'),
    choices: Tile[] = [];
  for (let i = 0; i < 20; i++) {
    const k = (seed % 311) + i * 2.399963,
      r = radius * (0.54 + ((seed + 7 * i) % 23) / 50);
    const t = {
      x: Math.floor(center.x + r * Math.cos(k)),
      z: Math.floor(center.z + r * Math.sin(k)),
      level: center.level,
    };
    if (ctx.nav.isWalkable(a.lotId, t.level, t.x, t.z) && cell(a) !== cell(t) && accept(t)) choices.push(t);
  }
  return choices;
}
