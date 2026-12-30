import type { Alarm, Escape } from './records';
import { type Person, type Lot } from '../../core/types';
import { isDependentStage } from '../../core/lifeStages';
import { isAdult } from '../../core/relations';
import { bodyOf, postOf } from '../../world/city/body';
import { dist } from '../../world/free/math';
import { boundaries } from '../../world/free/edges';
import { position } from '../../world/free/pose';
import { type SimCtx, lotLoc, setAnim } from '../context';
import { cell, registerBody } from '../cafeTraffic';
import { pauseForAlarm } from '../actions';
import { rim } from '../animals/path';
import { leaveDesk } from '../city/duty';
import { burning, douse, centre, transmission } from './heat';
import { muster, clearTarget, follow, assembly, plan } from './routes';
import { rig, descend } from './ladder';

function enrol(ctx: SimCtx, a: Alarm, p: Person, l: Lot) {
  if (a.people[p.id]?.enrolled) return;
  const b = bodyOf(p);
  if (!b || b.lotId !== l.id) return;
  const e = (a.people[p.id] ??= { mode: p.id === a.team ? 'attend' : 'leave' });
  e.enrolled = true;
  if (lotLoc(p)) pauseForAlarm(ctx, p);
  const d = postOf(p);
  if (d) {
    leaveDesk(ctx, p);
    d.route = [];
    d.key = 'alarm';
    d.gesture = 'wave';
    d.change = ctx.now;
  }
  if (p.carriedBy) delete p.carriedBy;
  registerBody(ctx.state, p);
}
export function outdoors(a: Alarm, id: string) {
  const v = a.people[id];
  return v && v.mode === 'wait';
}
function waitHere(ctx: SimCtx, p: Person, v: Escape) {
  const l = bodyOf(p);
  if (!l) return;
  v.mode = 'wait';
  v.arrived ??= ctx.now;
  l.posture = 'standing';
  l.facing = Math.PI;
  setAnim(p, 'idle', ctx.now);
}
function carry(ctx: SimCtx, a: Alarm, p: Person, child: Person) {
  const l = bodyOf(p),
    q = bodyOf(child),
    u = a.people[p.id],
    v = a.people[child.id];
  if (!l || !q || !u || !v) return;
  v.mode = 'escort';
  v.guard = p.id;
  child.carriedBy = p.id;
  q.level = l.level;
  q.x = l.x;
  q.z = l.z;
  q.facing = l.facing;
  q.rise = l.rise;
  q.posture = 'standing';
  setAnim(child, 'idle', ctx.now);
  if (l.posture !== 'walking') setAnim(p, 'carry', ctx.now);
}
function putDown(ctx: SimCtx, a: Alarm, p: Person, v: Escape) {
  const child = ctx.state.people[v.lifted!],
    at = bodyOf(p),
    other = bodyOf(child);
  if (!child || !at || !other) return;
  const d = a.people[child.id];
  const free = assembly(ctx, a, child.id);
  const q =
    rim(ctx, a.lot, at)
      .sort((a, b) => a.z - b.z)
      .find((t) => free.some((k) => cell(k) === cell(t, at.level))) ??
    rim(ctx, a.lot, at).find(
      (t) =>
        !Object.keys(a.people).some((k) => {
          const x = bodyOf(ctx.state.people[k]);
          return x && cell(x) === cell(t, at.level);
        }),
    );
  if (!q) return;
  Object.assign(other, position(q), { level: at.level });
  delete other.rise;
  delete child.carriedBy;
  delete d.guard;
  delete v.lifted;
  d.goal = { ...q, level: at.level };
  waitHere(ctx, child, d);
  registerBody(ctx.state, child);
  if (child.lifeStage === 'baby') {
    other.posture = 'lying';
    setAnim(child, 'sleep', ctx.now);
  }
  a.rescued++;
}
function stepOut(ctx: SimCtx, a: Alarm, p: Person, v: Escape) {
  const l = bodyOf(p);
  if (!l || v.mode === 'wait') return;
  if (v.mode === 'shelter') {
    if (!Number.isInteger(ctx.now)) return;
    if (isDependentStage(p.lifeStage)) return;
  }
  const result =
    v.goal || plan(ctx, a, p, v, assembly(ctx, a, p.id)) ? follow(ctx, p, v, !!v.lifted) : 'blocked';
  if (result === 'blocked') {
    v.mode = 'shelter';
    v.stuck ??= ctx.now;
    if (!l.rise) {
      l.posture = 'standing';
      setAnim(p, 'wave', ctx.now);
    }
    return;
  }
  delete v.stuck;
  v.mode = v.lifted ? 'escort' : 'leave';
  if (v.lifted) {
    const t = ctx.state.people[v.lifted];
    if (t) carry(ctx, a, p, t);
    else delete v.lifted;
  }
  if (result !== 'arrived') return;
  if (v.lifted) putDown(ctx, a, p, v);
  if (!v.lifted) {
    waitHere(ctx, p, v);
    if (p.id === a.team) {
      v.mode = 'attend';
      clearTarget(v);
    }
  }
}
function escort(ctx: SimCtx, a: Alarm, p: Person, v: Escape) {
  const child = ctx.state.people[v.help!],
    l = bodyOf(p),
    b = bodyOf(child),
    d = a.people[v.help!];
  const free = () => {
    if (d) delete d.guard;
    delete v.help;
    clearTarget(v);
    v.mode = p.id === a.team ? 'attend' : 'leave';
  };
  if (!l || !b || !d || d.mode === 'wait' || b.lotId !== a.lot) {
    free();
    return;
  }
  if (d.mode === 'descend') return;
  if (l.level === b.level && dist(l, b) < 1.65) {
    const walls = boundaries(ctx.state.lots[a.lot], l.level, ctx.content);
    if (transmission(l, b, walls) > 0) {
      l.facing = Math.atan2(b.x - l.x, b.z - l.z);
      v.since ??= ctx.now;
      setAnim(p, 'pickUp', ctx.now);
      if (ctx.now - v.since < 0.75) return;
      clearTarget(v);
      delete v.help;
      v.lifted = child.id;
      v.mode = 'escort';
      carry(ctx, a, p, child);
      return;
    }
  }
  const res = follow(ctx, p, v);
  if (res === 'blocked' || (res === 'arrived' && dist(l, b) > 1.65)) free();
}
function family(ctx: SimCtx, a: Alarm, child: Person, candidates: Person[]) {
  const d = a.people[child.id],
    t = bodyOf(child);
  if (!d || !t || d.guard || outdoors(a, child.id)) return;
  const near = (p: Person) => {
    const l = bodyOf(p)!;
    return dist(t, l) + Math.abs(t.level - l.level) * 10 + (child.householdId === p.householdId ? 0 : 8);
  };
  const possible = candidates
    .filter((p) => {
      const v = a.people[p.id];
      return (
        (isAdult(p) || p.lifeStage === 'teen') &&
        v &&
        !v.lifted &&
        !v.help &&
        v.mode !== 'descend' &&
        !v.guard &&
        v.mode !== 'fight'
      );
    })
    .sort((a, b) => near(a) - near(b));
  const places = rim(ctx, a.lot, t);
  const walls = boundaries(ctx.state.lots[a.lot], t.level, ctx.content);
  const goals = places.filter((q) => dist(t, position(q)) <= 1.62 && transmission(t, position(q), walls) > 0);
  for (const q of possible) {
    const u = a.people[q.id];
    if (!plan(ctx, a, q, u, goals)) continue;
    u.mode = 'escort';
    u.help = child.id;
    delete u.arrived;
    d.mode = 'shelter';
    d.guard = q.id;
    return;
  }
  d.stuck ??= ctx.now;
  d.mode = 'shelter';
}
function extinguish(ctx: SimCtx, a: Alarm, p: Person, v: Escape) {
  const l = bodyOf(p)!,
    s = ctx.state,
    lot = s.lots[a.lot],
    official = a.team === p.id;
  const stop = () => {
    clearTarget(v);
    delete v.source;
    v.mode = official ? 'attend' : 'leave';
  };
  if (v.source && !a.fires[v.source]?.lit) stop();
  if (!v.source) {
    const choices = burning(a)
      .map((id) => lot.objects[id])
      .filter(Boolean);
    const distance = (o: (typeof choices)[number]) =>
      dist(l, centre(ctx.content, o)) + Math.abs(o.level - l.level) * 8;
    for (const o of choices.sort((a, b) => distance(a) - distance(b))) {
      const where = centre(ctx.content, o);
      const area = boundaries(lot, o.level, ctx.content);
      const close = ctx.nav.standTilesNear(lot.id, o.id).map((t) => ({ ...t, level: o.level }));
      const candidates = [...close];
      const radius = official ? 5 : 2;
      for (let i = -radius; i <= radius; i++)
        for (let j = -radius; j <= radius; j++) {
          const q = { x: Math.floor(where.x) + i, z: Math.floor(where.z) + j, level: o.level };
          if (dist(where, position(q)) <= radius + 0.15 && ctx.nav.isWalkable(lot.id, o.level, q.x, q.z))
            candidates.push(q);
        }
      if (
        plan(
          ctx,
          a,
          p,
          v,
          candidates.filter((t) => transmission(where, position(t), area) > 0),
        )
      ) {
        v.source = o.id;
        v.mode = 'fight';
        break;
      }
    }
  }
  const o = v.source && lot.objects[v.source];
  if (!o) {
    stop();
    return;
  }
  const res = follow(ctx, p, v);
  if (res === 'blocked') {
    stop();
    return;
  }
  if (res !== 'arrived') return;
  const where = centre(ctx.content, o);
  const walls = boundaries(lot, l.level, ctx.content);
  if (l.level !== o.level || dist(l, where) > (official ? 6 : 3) || !transmission(l, where, walls)) {
    stop();
    return;
  }
  v.since ??= ctx.now;
  l.facing = Math.atan2(where.x - l.x, where.z - l.z);
  setAnim(p, 'water', ctx.now);
  if (ctx.now - v.since < 0.75) return;
  douse(ctx, a, o.id, official ? 8.2 : 3.4 + Math.min(1.7, (p.skills.handiness?.level || 0) * 0.17));
  if (official)
    for (const id of burning(a)) {
      if (id === o.id) continue;
      const other = lot.objects[id];
      if (!other || other.level !== l.level) continue;
      const at = centre(ctx.content, other);
      if (dist(at, where) < 2.6 && transmission(where, at, walls) === 1) douse(ctx, a, id, 3.8);
    }
  if (!a.fires[o.id].lit) {
    stop();
    if (!official && burning(a).length) v.mode = 'fight';
  }
}
export function evacuate(ctx: SimCtx, a: Alarm) {
  const { state: s } = ctx,
    lot = s.lots[a.lot];
  if (!a.cones.length || ctx.now % 5 === 0) a.cones = muster(ctx, lot);
  const list = Object.values(s.people).filter((p) => bodyOf(p)?.lotId === a.lot);
  for (const p of list) enrol(ctx, a, p, lot);
  for (const id of Object.keys(a.people)) {
    const v = a.people[id];
    if (bodyOf(s.people[id])?.lotId !== lot.id) {
      delete a.people[id];
      continue;
    }
    if (v.guard && bodyOf(s.people[v.guard])?.lotId !== lot.id) {
      delete v.guard;
      delete v.ladder;
      delete s.people[id].carriedBy;
      v.mode = 'leave';
    }
  }
  for (const baby of list.filter((o) => isDependentStage(o.lifeStage))) family(ctx, a, baby, list);
  const team = a.team && s.people[a.team];
  if (team && bodyOf(team)?.lotId === a.lot) {
    const f = a.people[team.id];
    if (!f.help && !f.lifted && Number.isInteger(ctx.now)) {
      const needs = list.find(
        (o) =>
          o !== team &&
          a.people[o.id].mode === 'shelter' &&
          !a.people[o.id].guard &&
          !a.people[o.id].help &&
          !a.people[o.id].lifted &&
          ctx.now - (a.people[o.id].stuck ?? ctx.now) >= 1,
      );
      if (needs) rig(ctx, a, team, needs);
    }
  }
  for (const q of list) {
    const v = a.people[q.id];
    if (v.mode === 'descend') {
      descend(ctx, a, q, v);
      continue;
    }
    if (v.guard || v.mode === 'wait') continue;
    if (isDependentStage(q.lifeStage)) continue;
    if (v.help) {
      escort(ctx, a, q, v);
      continue;
    }
    if (!v.lifted && (v.mode === 'fight' || (q.id === a.team && v.mode !== 'leave'))) {
      extinguish(ctx, a, q, v);
      continue;
    }
    stepOut(ctx, a, q, v);
  }
}
