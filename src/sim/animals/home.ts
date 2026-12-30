import {evacuateAnimal} from '../emergency/routes'
import { runRide } from './riding';
import type { WorldState, Person, Lot } from '../../core/types';
import type { Job } from '../../life/chapter';
import type { SimCtx } from '../context';
import { dist } from '../../world/free/math';
import { position } from '../../world/free/pose';
import { clamp } from '../context';
import { bodyOf } from '../../world/city/body';
import { standing } from '../city/gates';
import { cell } from '../cafeTraffic';
import { type Creature, type Drive, begin, family, petAt, randomFor, restoreAnimals } from './body';
import { reach, rim, walk, advance, explore } from './path';
import { boarding, matchAnimal } from './tasks';
import { assigned } from '../../world/pasture';
import { transfer } from './travel';

type Session = { job: Job; task: Drive; variation?: string };
function book(s: WorldState, a: Creature) {
  return s.journal?.square?.books[a.house];
}
function bedGoal(ctx: SimCtx, a: Creature, lot: Lot) {
  const b = book(ctx.state, a),
    id = b?.t['pet' + a.index + 'bed'];
  const o = id && lot.objects[id];
  if (!o) return;
  const def = ctx.content.objects[o.defId];
  if (!def) return;
  const w = o.rot % 2 ? def.footprint.d : def.footprint.w;
  const d = o.rot % 2 ? def.footprint.w : def.footprint.d;
  const x = Math.floor(o.pose?.x ?? o.x + w * 0.5),
    z = Math.floor(o.pose?.z ?? o.z + d * 0.5);
  return ctx.nav.isWalkable(lot.id, o.level, x, z)
    ? [{ x, z, level: o.level }]
    : ctx.nav.standTilesNear(lot.id, o.id);
}
function interested(ctx: SimCtx, a: Creature, session: Session) {
  const { job, task, variation } = session,
    p = ctx.state.people[job.who[0]],
    l = bodyOf(p);
  if (!l || l.lotId !== job.lot) return;
  if (a.lotId !== l.lotId) {
    if (ctx.now >= a.change || a.task !== task) {
      begin(a, task, ctx.now, 1);
      transfer(ctx, a, l.lotId);
    }
    return;
  }
  const id = job.pending[0];
  if (a.term !== id || a.task !== task) {
    a.route = [];
    a.term = id;
    if (variation !== undefined) a.goal = variation;
    else delete a.goal;
    begin(a, task, ctx.now, 0);
  }
  // Meet the handler inside the enclosure. Following her approach in
  // real time would lure the whole herd back out through its own gate.
  const pen = task === 'care' && assigned(book(ctx.state, a), ctx.state.lots[a.lotId], a.species);
  if (task === 'care') {
    const t = p.queue.find((q) => q.id === id)?.target;
    if (!t || t.kind !== 'tile' || (pen && (!pen.contains(t) || t.level !== 0))) return;
    const meet = { ...position(t), level: t.level };
    const here = a.level === t.level && (!pen || pen.contains(a));
    const coming = p.queue[0]?.id === id ? p.queue[0].route : [];
    const path = new Set(coming.map((q) => cell(q, l.level)));
    const threshold = (q: Parameters<typeof cell>[0]) =>
      !!(pen && pen.area > 2 && pen.gates.some((g) => cell(g.inside) === cell(q)));
    if (
      here &&
      !threshold(a) &&
      !path.has(cell(a)) &&
      cell(a) !== cell(t) &&
      reach(ctx, a.lotId, a, meet, 1.76)
    ) {
      a.route = [];
      a.facing = Math.atan2(meet.x - a.x, meet.z - a.z);
      a.posture = 'standing';
      return;
    }
    if (!a.route.length && ctx.now >= a.change) {
      const spots = rim(ctx, a.lotId, meet).filter((q) => !pen || pen.contains(q));
      const interior = spots.filter((q) => !path.has(cell(q)) && !threshold(q));
      if (!(interior.length && walk(ctx, a, interior, task, 0.75)) && !walk(ctx, a, spots, task, 0.75, true))
        a.change = ctx.now + 1;
      if (pen && here && a.route.some((q) => q.level || !pen.contains(q))) {
        a.route = [];
        a.change = ctx.now + 1;
      }
    }
    return;
  }
  const station = a.course?.target;
  if (
    station &&
    task === 'agility' &&
    (station.level !== a.level || Math.hypot(a.x - station.x - 0.5, a.z - station.z - 0.5) > 0.14)
  ) {
    if (!a.route.length && ctx.now >= a.change) {
      if (!walk(ctx, a, [station], task, 0.75, true)) a.change = ctx.now + 1;
    }
    return;
  }
  if (station && task === 'agility') {
    a.route = [];
    a.posture = 'standing';
    a.facing = Math.atan2(l.x - a.x, l.z - a.z);
    return;
  }
  if (reach(ctx, a.lotId, a, l, 1.77) && cell(a) !== cell(l)) {
    a.route = [];
    a.facing = Math.atan2(l.x - a.x, l.z - a.z);
    a.posture = 'standing';
    if (!a.touch || a.touch < a.since) a.touch = ctx.now;
    return;
  }
  if (
    (ctx.now < a.change && !a.route.length) ||
    (a.route.length &&
      a.destination &&
      dist(position(a.destination), l) < 1.76 &&
      (a.destination.level ?? a.level) === l.level)
  )
    return;
  const target = standing(p);
  const goal = target ? { ...target, level: target.level ?? l.level } : l;
  if (!walk(ctx, a, rim(ctx, l.lotId, goal), task, 0.75, true)) a.change = ctx.now + 1;
}
function nap(ctx: SimCtx, a: Creature, lot: Lot) {
  const bed = bedGoal(ctx, a, lot);
  if (bed?.length && !bed.some((t) => cell(t, a.level) === cell(a))) {
    if (walk(ctx, a, bed, 'sleep', 10)) return;
  }
  begin(a, 'sleep', ctx.now, 8 + (randomFor(a, 'nap') % 10));
  a.posture = 'lying';
}
function respond(ctx: SimCtx, a: Creature, lot: Lot, owner: Person | undefined) {
  const pet = petAt(ctx.state, a);
  const l = bodyOf(owner);
  const nearby = l && l.lotId === lot.id && !l.rise ? l : undefined;
  const current = ctx.now % 1440;
  const roll = randomFor(a, 'idle');
  const night = current < 365 || current > 1330;
  const weather = ctx.state.weather?.current;
  const wet = weather === 'snow' || weather === 'rain';
  const lively = pet?.trait === 'playful';
  const active = pet && pet.playing && pet.playing > ctx.now;
  const b = book(ctx.state, a);
  if (a.energy < 22 || (night && a.energy < 99) || (wet && a.energy < 45)) {
    nap(ctx, a, lot);
    return;
  }
  if (a.hunger < 40) {
    const food = Object.values(lot.objects).filter((o) => /pet-bowl|fridge|sink/.test(o.defId));
    const spots = food.flatMap((o) => ctx.nav.standTilesNear(lot.id, o.id));
    if (spots.some((t) => cell(a) === cell(t, a.level)) || !spots.length) {
      begin(a, 'eat', ctx.now, 8);
      return;
    }
    if (walk(ctx, a, spots, 'eat', 10)) return;
  }
  if (nearby && (active || a.mood < 25 || roll % (lively ? 4 : 6) < 2)) {
    const target = owner && standing(owner);
    const goal = target ? { ...target, level: target.level ?? nearby.level } : nearby;
    if (reach(ctx, a.lotId, goal, a, 1.75)) {
      a.facing = Math.atan2(nearby.x - a.x, nearby.z - a.z);
      begin(a, active ? 'play' : 'rest', ctx.now, 3 + (roll % 5));
      return;
    }
    if (walk(ctx, a, rim(ctx, lot.id, goal), 'follow', 3)) return;
  }
  if (roll % 5 === 0 || night) {
    if (b?.t['pet' + a.index + 'bed'] && a.energy < 80) {
      nap(ctx, a, lot);
      return;
    }
    begin(a, roll % 10 ? 'rest' : 'wash', ctx.now, 4 + (roll % 5));
    return;
  }
  const v = explore(ctx, a, a, lively ? 5 : 3);
  if (!walk(ctx, a, v, 'wander', 3 + (roll % 6))) begin(a, 'rest', ctx.now, 2);
}
function pulse(a: Creature, now: number) {
  const nap = a.task === 'sleep' && !a.route.length;
  const meal = a.task === 'eat' && !a.route.length && !a.term;
  const calm = ['sleep', 'wait', 'wash', 'rest', 'graze'].includes(a.task) && !a.route.length;
  const strain = a.task === 'race' || a.task === 'ride';
  a.energy = clamp(a.energy + (nap ? 0.42 : calm ? 0.06 : strain ? -0.27 : -0.115), 0, 100);
  a.hunger = clamp(
    a.hunger + (meal ? 10 : a.task === 'graze' ? (a.hunger < 50 ? 0.65 : 0.18) : nap ? -0.018 : -0.071),
    0,
    100,
  );
  a.mood = clamp(
    a.mood +
      (a.term || a.task === 'play' || a.task === 'walk' ? 0.62 : a.hunger < 20 ? -0.25 : nap ? 0.02 : -0.038),
    0,
    100,
  );
}
function reception(ctx: SimCtx, a: Creature, lot: Lot) {
  if (a.change > ctx.now && a.task === 'wait') return;
  a.route = [];
  const benches = Object.values(lot.objects).filter((o) => /bench|mat-|sofa|rug|pet-bed/.test(o.defId));
  const spots = benches.flatMap((o) => ctx.nav.standTilesNear(lot.id, o.id));
  if (a.task !== 'wait' && spots.length && walk(ctx, a, spots, 'wait', 15)) return;
  begin(a, 'wait', ctx.now, 8);
}
function roam(ctx: SimCtx, a: Creature, lot: Lot) {
  const seed = randomFor(a, 'graze');
  const field = assigned(book(ctx.state, a), lot, a.species);
  const hour = ctx.now % 1440;
  if (!field || (!a.level && field.contains(a))) {
    if (a.fatigue && a.energy >= a.fatigue) delete a.fatigue;
    if (a.energy < Math.max(22, a.fatigue ?? 0) || ((hour < 325 || hour >= 1290) && a.energy < 99)) {
      begin(a, 'sleep', ctx.now, 15 + (seed % 14));
      a.posture = 'lying';
      return;
    }
    if (a.hunger < 46) {
      begin(a, 'graze', ctx.now, 12 + (seed % 8));
      return;
    }
  }
  if (field) {
    const inside = !a.level && field.contains(a);
    const open = field.tiles.filter((t) => ctx.nav.isWalkable(lot.id, 0, t.x, t.z) && cell(a) !== cell(t));
    if (open.length && (!inside || seed % 4 !== 0)) {
      const offset = seed % open.length;
      const choices = open.slice(offset).concat(open.slice(0, offset));
      const goal = inside ? choices.slice(0, 1) : choices;
      if (walk(ctx, a, goal, 'wander', 2 + (seed % 5))) {
        if (!inside || a.route.every((t) => !t.level && field.contains(t))) return;
        a.route = [];
      }
    }
    begin(a, inside ? 'graze' : 'wait', ctx.now, inside ? 3 + (seed % 7) : 1);
    return;
  }
  if (seed % 4 === 0) {
    begin(a, 'graze', ctx.now, 4 + (seed % 9));
    return;
  }
  const around = explore(
    ctx,
    a,
    a,
    a.species === 'hen' ? 2.4 : 3.5,
    (t) => t.level === 0 && t.z > lot.depth - 6,
  );
  if (!walk(ctx, a, around, 'wander', 6 + (seed % 11))) begin(a, 'graze', ctx.now, 5);
}
export function animalTick(ctx: SimCtx) {
  const { state: s, now } = ctx;
  if (!s.journal) return;
  if (now % 5 === 0) restoreAnimals(ctx);
  if (!s.animals) return;
  const assignments = new Map<string, Session>();
  for (const job of s.journal.chapters.jobs) {
    const m = matchAnimal(s, job);
    if (m?.a) assignments.set(m.a.id, { job, task: m.task, variation: m.variation });
  }
  for (const a of Object.values(s.animals)) {
    if (Number.isInteger(now)) pulse(a, now);
    if (a.bound) continue;
    if (a.ride) {
      runRide(ctx, a, a.ride);
      continue;
    }
    const lot = s.lots[a.lotId],
      patient = boarding(s, a),
      at = patient?.site ?? s.households[a.house]?.homeLotId;
    if (!lot || !at) continue;
    const pet = petAt(s, a);
    const emergency=s.journal.square?.alarms?.[a.lotId]
    if(pet&&emergency){evacuateAnimal(ctx,emergency,a);continue}
    const job = assignments.get(a.id);
    if (a.rise && a.route.length) {
      advance(ctx, a);
      continue;
    }
    if (a.course && !job) {
      a.route = [];
      delete a.term;
      delete a.goal;
      a.posture = 'standing';
      if (a.task !== 'wait') begin(a, 'wait', now, 1);
      continue;
    }
    if (job) interested(ctx, a, job);
    else {
      if (a.term) {
        delete a.term;
        delete a.goal;
        a.change = now + 0.25;
        a.route = [];
        begin(a, 'rest', now, 1.5);
      }
      if (a.lotId !== at) {
        if (now >= a.change || a.task !== 'wait') {
          a.route = [];
          begin(a, 'wait', now, 3);
          a.change = now + 3;
          transfer(ctx, a, at);
        }
        continue;
      }
      if (patient) {
        if (a.task !== 'wait' || !a.route.length) reception(ctx, a, lot);
        if (Number.isInteger(now) && !a.route.length) {
          a.hunger = Math.min(100, a.hunger + 0.18);
          a.energy = Math.min(100, a.energy + 0.11);
        }
      } else if (a.change <= now && !a.route.length) {
        a.posture = 'standing';
        if (pet) respond(ctx, a, lot, family(s, a));
        else roam(ctx, a, lot);
      }
    }
    if (a.route.length) advance(ctx, a);
    else {
      a.posture = a.task === 'sleep' ? 'lying' : 'standing';
      if (job && a.term !== job.job.pending[0]) a.touch = undefined;
    }
  }
}
