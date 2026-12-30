import type { Alarm, Escape } from './records';
import { type SimCtx, lotLoc, setAnim } from '../context';
import type { Person, TilePos } from '../../core/types';
import { levelY } from '../../world/levels';
import { bodyOf } from '../../world/city/body';
import { dist, mix, sub, unit, left, mul, add, type Point } from '../../world/free/math';
import { position } from '../../world/free/pose';
import { boundaries } from '../../world/free/edges';
import { cell, occupiedTiles } from '../cafeTraffic';
import { clearTarget, follow, plan } from './routes';
import { planFrom } from '../movement';
import { isDependentStage } from '../../core/lifeStages';

const tile = (p: Point, level: number): TilePos => ({ x: Math.floor(p.x), z: Math.floor(p.z), level });
// Find both sides of the same real panel, giving priority to windows.
// A ladder can meet an upper window from a lower landing. A rescuer
// still has to get there and put it up before anyone crosses the gap.
export function rig(ctx: SimCtx, a: Alarm, firefighter: Person, victim: Person) {
  const l = bodyOf(victim),
    team = lotLoc(firefighter),
    v = a.people[victim.id],
    u = a.people[firefighter.id];
  if (!l || !team || !v || !u) return false;
  const lot = ctx.state.lots[a.lot];
  const walls = boundaries(lot, l.level, ctx.content);
  const offer = new Map<string, { near: TilePos; far: TilePos; rank: number; delay: number }>();
  const occupied = occupiedTiles(ctx.state, lot.id, firefighter.id);
  const little = isDependentStage(victim.lifeStage);
  for (const w of walls) {
    if (dist(w.a, w.b) < 0.08) continue;
    const middle = mix(w.a, w.b, 0.5),
      normal = left(unit(sub(w.b, w.a)));
    for (const dir of [1, -1]) {
      const near = tile(add(middle, mul(normal, 0.51 * dir)), l.level);
      if (!ctx.nav.isWalkable(lot.id, l.level, near.x, near.z)) continue;
      if (little && dist(l, position(near)) > 1.55) continue;
      for (let level = l.level; level >= 0; level--) {
        const far = tile(add(middle, mul(normal, -(0.57 + Math.min(2, l.level - level)) * dir)), level);
        if (
          !ctx.nav.isWalkable(lot.id, level, far.x, far.z) ||
          cell(near) === cell(far) ||
          (occupied.has(cell(far)) && cell(far) !== cell(team))
        )
          continue;
        const delay = (w.opening ? 1.5 : 4) + (l.level - level) * 0.5;
        const rank = dist(l, position(near)) + dist(team, position(far)) * 0.18 + delay * 2;
        const key = cell(near) + '/' + cell(far);
        if (!offer.has(key) || offer.get(key)!.rank > rank) offer.set(key, { near, far, rank, delay });
      }
    }
  }
  const reachable = new Map<string, boolean>();
  const route = (p: Person, t: TilePos) => {
    const key = p.id + '.' + cell(t);
    if (!reachable.has(key)) reachable.set(key, !!planFrom(ctx, p, bodyOf(p)!, [t]));
    return reachable.get(key)!;
  };
  for (const { near, far, delay } of [...offer.values()].sort((b, c) => b.rank - c.rank)) {
    if ((little || route(victim, near)) && route(firefighter, far)) {
      const adj = a.cones.some((t) => cell(t) === cell(far)) ? far : a.cones[0];
      if (adj && !ctx.nav.findPath(lot.id, far.level, far, a.cones)) continue;
      if (!plan(ctx, a, firefighter, u, [far]) || (!little && !plan(ctx, a, victim, v, [near]))) continue;
      u.mode = 'attend';
      u.help = victim.id;
      v.mode = 'descend';
      v.guard = firefighter.id;
      v.ladder = {
        from: { ...position(near), level: near.level },
        to: { ...position(far), level: far.level },
        began: -delay,
        arrival: 0,
      };
      delete v.since;
      return true;
    }
  }
  return false;
}
export function descend(ctx: SimCtx, a: Alarm, victim: Person, v: Escape) {
  const d = v.ladder,
    who = ctx.state.people[v.guard ?? ''],
    u = who && a.people[who.id],
    l = bodyOf(victim),
    team = bodyOf(who);
  const release = () => {
    v.mode = 'leave';
    delete v.ladder;
    delete v.guard;
    clearTarget(v);
    if (u) {
      delete u.help;
      u.mode = 'attend';
      clearTarget(u);
    }
  };
  if (!who || !l || !team || !d || !u || team.lotId !== l.lotId) {
    release();
    return;
  }
  if (d.began < 0) {
    const ready = follow(ctx, who, u);
    const at = isDependentStage(victim.lifeStage) ? 'arrived' : follow(ctx, victim, v, true);
    if (ready === 'blocked' || at === 'blocked') {
      release();
      return;
    }
    if (ready !== 'arrived' || at !== 'arrived') return;
    team.facing = Math.atan2(d.from.x - team.x, d.from.z - team.z);
    setAnim(who, 'kneelFix', ctx.now);
    v.since ??= ctx.now;
    if (ctx.now - v.since < -d.began) return;
    d.from = { x: l.x, z: l.z, level: l.level };
    d.began = ctx.now;
    d.arrival = ctx.now + 1.5 + Math.abs(d.from.level - d.to.level) * 2;
  }
  const k = Math.min(1, (ctx.now - d.began) / (d.arrival - d.began));
  const between = mix(d.from, d.to, k);
  const h = d.from.level * (1 - k) + d.to.level * k;
  l.level = Math.floor(h);
  l.rise = levelY(h - l.level);
  l.facing = team.facing;
  l.posture = 'walking';
  l.x = between.x;
  l.z = between.z;
  setAnim(who, 'carry', ctx.now);
  setAnim(victim, 'walk', ctx.now);
  if (k < 1) return;
  delete l.rise;
  release();
  a.rescued++;
  if (isDependentStage(victim.lifeStage)) {
    u.mode = 'escort';
    u.lifted = victim.id;
    v.mode = 'escort';
    v.guard = who.id;
    victim.carriedBy = who.id;
  } else {
    // Leave the landing to the rescued person, then accompany them out.
    u.mode = 'leave';
    const near = a.cones.find((t) => cell(t) !== cell(v.goal ?? team));
    if (near) plan(ctx, a, who, u, [near]);
  }
}
