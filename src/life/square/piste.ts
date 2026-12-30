import type { WorldState, Person } from '../../core/types';
import { winterGear, control, freshRun, boardZ, runX, skiMinutes } from '../../world/downhill';
import { isLane } from '../../world/flightPlan';
import { type LifeContext, fail, ok } from '../shared';
import { type Job, task, point, free } from '../chapter';
import { type View, view, type Entry, add, book, clamp, log } from './model';
import { atVenue } from '../venueContext';
import { travelFor } from '../../sim/city/connections';
import { addMemory } from '../../sim/relationships';
import { currentWeather } from '../../sim/weather';
import { climate } from '../../sim/air/records';
import { prepareSite } from './district';

export function skiJob(s: WorldState, id: string) {
  return s.journal?.chapters.jobs.find((j) => j.descent && j.who[0] === id);
}
const inUse = (s: WorldState, grade: number) =>
  s.journal?.chapters.jobs.some((j) => j.descent?.grade === grade);
export function skiSignal(s: WorldState, p: Person, input: string) {
  const j = skiJob(s, p.id);
  if (!j?.descent || j.started === undefined || !control(j.descent, input))
    return fail('Choose a move on the slope.');
  const u = book(s.journal!.square, p.id);
  if (input === 'assist') u.n.skiGuide = +j.descent.auto;
  return ok;
}
function blocked(v: View) {
  const { s, p, u } = v;
  const sky = climate(s)[1];
  if (sky === '⛈' || sky === '❄❄') return 'Väderpaus|Weather break';
  if (['baby', 'toddler'].includes(p.lifeStage)) return 'Från skolålder|School age and up';
  if (p.needs.energy < 18 && (u.n.trailUntil || 0) <= s.clock.minutes) return '⚡ 18';
  if (skiJob(s, p.id)) return 'Pågår|Under way';
  return '';
}
export function liftPass(v: View) {
  const { h, s, p, u, lot, show, act, actions, town } = v;
  const why = blocked(v);
  const site = town.t.site1;
  const wait = u.n.passUntil > v.now && u.t.passSki;
  if (wait) {
    show('⛷ ' + p.firstName + ' · ' + u.t.passSki);
    act('noLift', 'Avboka åket|Cancel run', () => cancel(u));
  }
  for (const [i, names] of winterGear.entries()) {
    const k = 'snow' + i,
      a = actions.find((q) => q.key === k);
    if (!a) continue;
    a.minutes = [40, 42, 37][i];
    a.why = wait ? '🎫' : why;
    if (site !== lot.id) {
      a.title = '→ Lindvallen · ' + names[0] + '|→ Lindvallen · ' + names[1];
    }
    const best = u.n['best.' + k];
    if (best) show(names[0] + ' ★ ' + best + ' · ' + u.n[k] + '|' + names[1] + ' ★ ' + best + ' · ' + u.n[k]);
  }
  if (h.t.slopeRecord) show(h.t.slopeRecord);
}
function cancel(u: Entry) {
  delete u.n.passUntil;
  delete u.t.passSki;
}
function ready(s: WorldState, grade: number, lot: string) {
  return s.journal!.square.books.town?.t.site1 === lot && !inUse(s, grade);
}
export function takeLift(c: LifeContext, v: View, key: string, level: string) {
  const { p, s, u, lot, home } = v;
  const sport = Number(key.slice(4)),
    grade = Number(level);
  if (
    !isLane(sport) ||
    (grade !== 1 && grade !== 2 && grade !== 3) ||
    grade > 1 + Math.floor((u.n[key] || 0) / 2) ||
    blocked(v) ||
    !free(s, p)
  )
    return fail('Check equipment and energy.');
  const site = prepareSite(c, 1);
  if (site !== lot.id) {
    const r = c.sim.travel([p.id], site);
    if (!r.ok) return r;
    u.t.passSki = key + ':' + grade;
    u.n.passUntil = Math.ceil(s.clock.minutes) + 300;
    return ok;
  }
  if (!ready(s, grade, lot.id)) return fail('Another skier is on that slope.');
  const goal = point(runX(grade), boardZ);
  if (!c.sim.nav.isWalkable(lot.id, 0, goal.x, goal.z)) return fail('This lift is closed.');
  const w = currentWeather(s);
  const weather = w === 'rain' ? -1 : w === 'snow' ? 1 : 0;
  const seed = Math.floor(v.now) + (u.n[key] || 0) * 31;
  const descent = freshRun(sport, grade, seed, weather, !!u.n.skiGuide);
  const r = task(c, [p], 'square.' + key, 63, Math.ceil(skiMinutes(descent)), goal, level, 39, 'snow');
  if (r.ok) {
    const j = s.journal!.chapters.jobs.find(
      (j) => j.house === home.id && j.key === 'square.' + key && j.who[0] === p.id,
    )!;
    j.descent = descent;
    const a = p.queue.find((a) => a.id === j.pending[0]);
    if (a) {
      a.data.descent = true;
      a.data.minutes = Math.ceil(skiMinutes(descent));
    }
    cancel(u);
  }
  return r;
}
export function liftQueue(c: LifeContext) {
  const { s } = c,
    x = s.journal?.square,
    lot = x?.books.town?.t.site1;
  if (!x || !lot) return;
  for (const p of Object.values(s.people)) {
    const u = x.books[p.id];
    if (!u?.t.passSki) continue;
    if (!/^snow[012]:[123]$/.test(u.t.passSki) || !(u.n.passUntil > s.clock.minutes)) {
      cancel(u);
      continue;
    }
    if (travelFor(s, p.id)) continue;
    const here = atVenue(c, p.householdId, lot);
    if (p.location.lotId !== lot) {
      cancel(u);
      continue;
    }
    if (!free(here.s, p)) continue;
    const [key, level] = u.t.passSki.split(':');
    if (inUse(s, +level)) continue;
    const v = view(here.s, c.db, p, 39);
    const r = takeLift(here, v, key, level);
    if (!r.ok) {
      log(s, p.householdId, p.firstName, r.reason);
      cancel(u);
    }
  }
}
export function scoreRun(c: LifeContext, j: Job) {
  const s = c.s,
    r = j.descent,
    p = s.people[j.who[0]];
  if (!r || !p || r.phase !== 'end') return;
  const x = s.journal!.square,
    h = book(x, j.house),
    u = book(x, p.id),
    g = book(x, j.lot);
  const k = 'snow' + r.sport;
  const skill = add(u, k, r.grade);
  const record = 'best.' + k;
  const stars = r.clears === r.gates.length;
  u.n[record] = Math.max(r.score, u.n[record] || 0);
  u.n.lastSlalom = r.score;
  u.n.goodGates = r.clears;
  u.n.gates = r.gates.length;
  u.n.raceSeconds = Math.round(60 * r.time);
  u.t.slope = k;
  add(u, 'winterTrips');
  const label =
    '❄ ' +
    p.firstName +
    ' · ' +
    winterGear[r.sport][0] +
    ' · ' +
    r.clears +
    '/' +
    r.gates.length +
    ' · ★ ' +
    r.score;
  if (!r.assisted && r.score > (g.n[k] || 0)) {
    g.n[k] = r.score;
    g.t[record] = p.id;
    h.t.slopeRecord = label;
    add(h, 'prestige');
  }
  h.n.chapter39 = 1;
  u.n.snowResultAt = Math.floor(s.clock.minutes);
  p.needs.energy = clamp(
    p.needs.energy - ((u.n.trailUntil || 0) > s.clock.minutes ? 3 : r.grade * 4 + r.lost),
  );
  p.needs.fun = clamp(p.needs.fun + 12 + r.clears);
  c.sim.practice(p, p.lifeStage === 'child' ? 'creativity' : 'fitness', 10 + 4 * r.clears);
  if (skill === 1 || stars) addMemory(s, p, { kind: 'other', importance: stars ? 3 : 2, text: label });
  log(s, j.house, p.firstName, label);
}
