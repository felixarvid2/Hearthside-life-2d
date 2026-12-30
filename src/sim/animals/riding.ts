import type { WorldState, Person } from '../../core/types';
import { type SimCtx, clamp, hashString } from '../context';
import { position } from '../../world/free/pose';
import { dist } from '../../world/free/math';
import { postOf } from '../../world/city/body';
import { transact, addFeed } from '../../core/state';
import { add, log, book } from '../../life/square/model';
import { placeOnLot, takeOffLot } from '../places';
import { beginPost, leavePost } from '../city/duty';
import { type Creature, animalId, begin, occupied } from './body';
import { type Ride, arena, onMark, ideal, remaining } from './track';
import { cell } from '../cafeTraffic';
import { advance, walk, rim } from './path';
import { escort } from './travel';

export function beginRide(ctx: SimCtx, p: Person, trial: boolean) {
  const s = ctx.state,
    home = s.households[p.householdId]?.homeLotId;
  const a = s.animals?.[animalId(p.householdId, 'horse', 0)],
    j = s.journal?.square;
  if (
    !home ||
    !a ||
    !j ||
    a.ride ||
    a.bound ||
    a.rise ||
    a.lotId !== home ||
    a.energy < 38 ||
    a.health < 35 ||
    a.hunger < 28 ||
    p.location.kind !== 'lot' ||
    p.location.lotId !== home ||
    p.location.level !== a.level ||
    dist(a, p.location) > 1.8
  )
    return false;
  const h = book(j, a.house),
    u = book(j, p.id);
  const course = arena(ctx, home, !!h.n.reverse);
  if (!course) return false;
  const trip = escort(ctx, p, a, course.address);
  if (!trip) return false;
  a.ride = {
    host: p.id,
    home,
    ...course,
    began: ctx.now,
    state: 'leaving',
    i: 0,
    turn: 0,
    trial,
    gait: 1,
    pace: 1.55,
    horse: h.n.riding || 0,
    skill: u.n.rider || 0,
    perfect: 0,
    missed: 0,
    exhausted: 0,
    pause: 0,
    fails: 0,
    help: !u.n.reins,
  };
  if (trial) h.n.race = Math.floor(ctx.now / 1440) + 1;
  return true;
}

function saddle(ctx: SimCtx, p: Person, a: Creature, r: Ride) {
  const s = ctx.state;
  const spot = p.location;
  if (spot.kind !== 'lot' || spot.lotId !== r.address) return false;
  takeOffLot(ctx, p, { kind: 'offlot', place: 'errand', lotId: r.address, since: ctx.now, until: null });
  const d = beginPost(ctx, p, s.lots[r.address], 'errand', spot);
  if (!d) return false;
  d.key = 'mount:' + a.id;
  d.activity = 'ride';
  d.reached = ctx.now;
  r.state = 'course';
  r.pause = ctx.now + 1.5;
  begin(a, r.trial ? 'race' : 'ride', ctx.now, 1);
  a.route = [];
  return true;
}
function seat(a: Creature, p: Person) {
  const d = postOf(p);
  if (!d || d.key !== 'mount:' + a.id) return;
  d.x = a.x;
  d.z = a.z;
  d.level = a.level;
  d.facing = a.facing;
  d.posture = 'seated';
  if (a.rise) d.rise = a.rise;
  else delete d.rise;
  return true;
}
function unload(ctx: SimCtx, a: Creature, p: Person, r: Ride) {
  const mask = occupied(ctx, a);
  const spot = rim(ctx, a.lotId, a)
    .filter((t) => !mask.has(cell(t)))
    .sort((q, t) => dist(q, r.bars.at(-1)!) - dist(t, r.bars.at(-1)!))[0];
  if (!spot) return false;
  const u = position(spot);
  leavePost(ctx, p);
  placeOnLot(ctx, p, ctx.state.lots[a.lotId], { ...u, facing: Math.atan2(a.x - u.x, a.z - u.z) });
  r.state = 'unload';
  a.route = [];
  delete a.destination;
  begin(a, 'wait', ctx.now, 1);
  return true;
}
function reward(ctx: SimCtx, a: Creature, p: Person, r: Ride) {
  if (!r.started || r.cancelled || r.i < r.bars.length || r.score !== undefined) return;
  const s = ctx.state,
    x = s.journal!.square,
    h = book(x, a.house),
    u = book(x, p.id);
  const minutes = ctx.now - r.started;
  const raw = Math.round((1000 * (r.distance / Math.max(1, minutes))) / 2.75);
  const points = clamp(Math.round(raw * 0.35 + (650 * r.perfect) / r.bars.length - 12 * r.missed), 1, 1000);
  r.score = points;
  add(h, 'riding', 1 + Number(r.perfect >= r.bars.length - 1));
  add(u, 'rider', 1 + Number(r.perfect >= r.bars.length - 2));
  u.n.rider = Math.min(100, u.n.rider);
  h.n.riding = Math.min(100, h.n.riding);
  p.needs.fun = clamp(p.needs.fun + 18, 0, 100);
  a.mood = clamp(a.mood + 10, 0, 100);
  const time = Math.round(minutes * 60);
  const event = r.trial ? 'race' : 'trail';
  const hour = Math.floor(ctx.now / 1440);
  const tag =
    p.firstName +
    ' & ' +
    a.name +
    ' · ' +
    r.perfect +
    '/' +
    r.bars.length +
    ' · ' +
    Math.floor(time / 60) +
    '′' +
    String(time % 60).padStart(2, '0') +
    '″ · ' +
    points +
    ' p';
  const historic = Object.entries(x.books)
    .filter(([id, b]) => !!s.people[id] && id !== p.id && b.n.raceBest > 0)
    .map(([id, b]) => ({ name: s.people[id].firstName, score: b.n.raceBest }));
  const judges = [...historic, { name: '★', score: 665 }, { name: '★★', score: 815 }].sort(
    (a, b) => b.score - a.score,
  );
  const rank = 1 + judges.filter((q) => q.score > points).length;
  const award = !r.trial ? '' : rank === 1 ? '🥇 ' : rank === 2 ? '🥈 ' : rank === 3 ? '🥉 ' : '🏁 ';
  h.t[event + 'Result'] = award + tag;
  u.t[event + 'Result'] = h.t[event + 'Result'];
  u.n[event + 'Best'] = Math.max(u.n[event + 'Best'] || 0, points);
  u.n[event + 'Time'] = Math.min(u.n[event + 'Time'] || time, time);
  if (r.trial) {
    h.n.rank = rank;
    h.n.medalDay = hour + 1;
    h.t.table = judges
      .slice(0, 6)
      .map((q) => q.name + ' ' + q.score)
      .join(' · ');
    const prize = [0, 125, 65, 30][rank] || 0;
    if (prize)
      transact(s, ctx.events, a.house, prize * 100, 'reward', 'Fair · ' + a.name + ' · ' + rank, {
        occurrence: 'prix.' + a.house + '.' + r.began,
      });
  }
  log(s, a.house, p.firstName, h.t[event + 'Result']);
  if (a.house === s.activeHouseholdId) addFeed(s, ctx.events, 'info', h.t[event + 'Result'], p.id);
}
function fence(ctx: SimCtx, a: Creature, r: Ride) {
  const bar = r.bars[r.i],
    correct = ideal(bar.cue);
  const manual = r.cue !== undefined;
  const pace = r.gait === correct || (bar.cue === 'jump' && r.gait === 2 && r.horse >= 2);
  const assisted =
    hashString(a.id + ':' + r.i + ':' + r.began) % 100 < Math.min(89, 52 + r.skill * 4 + r.horse * 3);
  const good = pace && (manual ? r.good && r.cue === bar.cue : r.help && assisted);
  if (good) r.perfect++;
  else r.missed++;
  r.action = good ? bar.cue : undefined;
  r.last = ctx.now;
  if (bar.cue === 'jump' && (!r.leap || ctx.now - r.leap > 1.3)) r.leap = ctx.now - 0.6;
  r.pause = ctx.now + (good ? (bar.cue === 'salute' ? 1.5 : bar.cue === 'collect' ? 0.5 : 0.25) : 2.5);
  r.turn = ctx.now;
  if (bar.cue === 'collect' && good) a.energy = clamp(a.energy + 2, 0, 100);
  if (good) a.mood = clamp(a.mood + 1.2, 0, 100);
  else a.energy = Math.max(0, a.energy - 0.8);
  r.i++;
  r.fails = 0;
  delete r.good;
  delete r.cue;
  delete r.manual;
}
function stride(ctx: SimCtx, a: Creature, r: Ride) {
  const step = r.bars[r.i];
  if (!step || r.pause > ctx.now) return;
  if (!r.started) r.started = ctx.now;
  if (onMark(a, r)) {
    fence(ctx, a, r);
    return;
  }
  const d = remaining(a, r);
  if (r.help && !r.manual) r.gait = d < 4.8 ? ideal(step.cue) : a.energy > 55 && r.trial ? 2 : 1;
  if (a.energy < 22) {
    r.gait = 0;
    r.exhausted++;
  }
  const power = Math.min(0.32, 0.021 * r.horse + 0.009 * r.skill);
  const weather = ctx.state.weather?.current;
  const friction = weather === 'snow' ? 0.8 : weather === 'rain' ? 0.9 : 1;
  r.pace = ([1.2, 2.1, 3.4][r.gait] + power) * friction;
  if (!a.route.length && !walk(ctx, a, [step], r.trial ? 'race' : 'ride', 1, true)) {
    if (++r.fails > 36) r.cancelled = true;
    return;
  }
  if (step.cue === 'jump' && d <= r.pace * 0.65 && (!r.leap || ctx.now - r.leap > 2)) r.leap = ctx.now;
  const prev = { x: a.x, z: a.z };
  advance(ctx, a);
  const delta = dist(prev, a);
  if (delta < 0.003) {
    if (++r.fails > 48) r.cancelled = true;
  } else {
    r.fails = 0;
    const tax = [0.025, 0.075, 0.22][r.gait] / (1 + power);
    a.energy = Math.max(0, a.energy - tax * delta);
    a.hunger = Math.max(0, a.hunger - 0.05 * delta);
  }
  if (!a.route.length && onMark(a, r)) fence(ctx, a, r);
}
function finish(ctx: SimCtx, a: Creature, r: Ride) {
  const s = ctx.state;
  if ((r.cancelled || r.score === undefined) && a.house === s.activeHouseholdId)
    addFeed(s, ctx.events, 'info', '↩ ' + a.name + ' · ' + r.i + '/' + r.bars.length, r.host);
  delete a.ride;
  a.fatigue = Math.min(96, Math.max(65, a.energy + 22));
  begin(a, 'rest', ctx.now, 6);
  a.route = [];
  delete a.destination;
}
export function runRide(ctx: SimCtx, a: Creature, r: Ride) {
  const s = ctx.state,
    p = s.people[r.host];
  if (a.bound) return;
  if (
    !p ||
    r.state === 'return' ||
    !s.lots[r.address] ||
    a.lotId !== r.address ||
    p.location.lotId !== a.lotId
  ) {
    if (p && postOf(p)?.key === 'mount:' + a.id) unload(ctx, a, p, r);
    finish(ctx, a, r);
    return;
  }
  if (r.state === 'leaving') {
    if (!saddle(ctx, p, a, r)) {
      finish(ctx, a, r);
      return;
    }
  }
  if (ctx.now - r.began > 480 || p.needs.energy < 4 || a.hunger < 6 || a.energy < 5) r.cancelled = true;
  if (r.state === 'course') {
    if (!seat(a, p)) {
      finish(ctx, a, r);
      return;
    }
    if (!r.cancelled && r.i < r.bars.length) {
      stride(ctx, a, r);
      seat(a, p);
      if (r.i === r.bars.length) reward(ctx, a, p, r);
      return;
    }
    if (!r.cancelled && ctx.now <= r.pause + 0.75) return;
    if (!unload(ctx, a, p, r)) return;
  }
  if (r.state === 'unload') {
    const home = s.households[a.house].homeLotId;
    if (home && escort(ctx, p, a, home)) {
      r.state = 'return';
      return;
    }
    // A sealed exit must not trap the player in a mounting animation.
    finish(ctx, a, r);
  }
}
