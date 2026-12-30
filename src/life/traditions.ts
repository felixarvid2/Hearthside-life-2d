import {localOrGuest} from '../sim/city/residents';
import type { GameEvent } from '../core/events';
import type { WorldState } from '../core/types';
import { isGrownStage } from '../core/lifeStages';
import { newId } from '../core/ids';
import { seasonDays } from '../core/season';
import { addMemory } from '../sim/relationships';
import { scheduleVisit, isVisitPending } from '../sim/visitors';
import { recipes, startDinner } from './home';
import {
  active,
  atHome,
  fail,
  member,
  members,
  minute,
  natural,
  note,
  ok,
  ref,
  type LifeContext,
} from './shared';

export const customs = ['danceSolo', 'tellJoke', 'shareNews', 'chat', 'highFive'] as const;
export type Custom = (typeof customs)[number];
export interface Tradition {
  id: string;
  householdId: string;
  host: string;
  title: string;
  season: number;
  day: number;
  at: number;
  guests: string[];
  recipe: string;
  activities: Custom[];
  last: number;
  count: number;
  attended: string[];
  meal: 'waiting' | 'cooking' | 'served' | 'missed';
  queued: string[];
  done: number;
}
export type HolidayCommand =
  | {
      kind: 'tradition';
      id?: string;
      host: string;
      title: string;
      season: number;
      day: number;
      at: number;
      guests: string[];
      recipe: string;
      activities: Custom[];
    }
  | { kind: 'removeTradition'; id: string };
export function validHoliday(x: Tradition) {
  return (
    [x.id, x.host, x.householdId, x.recipe].every(ref) &&
    typeof x.title === 'string' &&
    x.title.trim().length > 0 &&
    x.title.length <= 36 &&
    natural(x.season) &&
    x.season <= 3 &&
    natural(x.day) &&
    x.day < 14 &&
    minute(x.at) &&
    natural(x.count) &&
    natural(x.done) &&
    (x.last === -1 || natural(x.last)) &&
    [x.guests, x.attended, x.queued].every(
      (arr) => Array.isArray(arr) && arr.length <= 5 && arr.every(ref),
    ) &&
    Array.isArray(x.activities) &&
    x.activities.length > 0 &&
    x.activities.length <= 3 &&
    x.activities.every((x) => customs.includes(x)) &&
    ['waiting', 'cooking', 'served', 'missed'].includes(x.meal)
  );
}
export function annualDay(s: WorldState, x: Tradition) {
  const n = seasonDays(s.settings);
  return n * x.season + Math.min(n - 1, x.day);
}
export function holidayOn(s: WorldState, x: Tradition, day: number) {
  return annualDay(s, x) === day % (seasonDays(s.settings) * 4);
}
export function nextHoliday(s: WorldState, x: Tradition) {
  const span = seasonDays(s.settings) * 4 * 1440;
  const start = Math.floor(s.clock.minutes / span) * span + annualDay(s, x) * 1440 + x.at;
  return start > s.clock.minutes ? start : start + span;
}
export function holidayCommand(c: LifeContext, a: HolidayCommand) {
  const { s } = c,
    j = s.journal!;
  const old = j.traditions.find((x) => x.id === a.id && x.householdId === s.activeHouseholdId);
  if (a.kind === 'removeTradition') {
    if (!old) return fail('Choose a tradition.');
    j.traditions = j.traditions.filter((x) => x !== old);
    return ok;
  }
  const host = member(s, a.host);
  if (!host || !isGrownStage(host.lifeStage) || !recipes(c.db, host, c.s).some((r) => r.id === a.recipe))
    return fail('Choose an adult host who knows the recipe.');
  if (
    a.guests.some(
      (id) => !ref(id) || !s.people[id]?.isNpc || ['baby', 'toddler'].includes(s.people[id]!.lifeStage),
    )
  )
    return fail('Choose guests from other homes.');
  if (!old && j.traditions.filter((x) => x.householdId === host.householdId).length >= 8)
    return fail('You can keep eight annual traditions.');
  const x: Tradition = {
    id: old?.id ?? 'draft',
    householdId: host.householdId,
    host: host.id,
    title: a.title.trim(),
    season: a.season,
    day: a.day,
    at: a.at,
    guests: [...new Set(a.guests)],
    recipe: a.recipe,
    activities: [...new Set(a.activities)],
    last: old?.last ?? -1,
    count: old?.count ?? 0,
    attended: [],
    queued: [],
    done: 0,
    meal: 'waiting',
  };
  if (!validHoliday(x) || x.day >= seasonDays(s.settings))
    return fail('Choose a name, a date, up to five guests and one to three activities.');
  if (
    j.traditions.some(
      (y) => y !== old && y.householdId === x.householdId && annualDay(s, y) === annualDay(s, x),
    )
  )
    return fail('Choose a different day for this holiday.');
  if (!old) x.id = newId(s, 'evt');
  j.traditions = j.traditions.filter((y) => y !== old);
  j.traditions.push(x);
  return ok;
}
function begin(c: LifeContext, x: Tradition) {
  const { s } = c,
    h = active(s);
  x.last = s.clock.minutes;
  x.queued = [];
  x.attended = [];
  x.done = 0;
  x.meal = 'waiting';
  const p = member(s, x.host);
  if (!p || !atHome(s, p)) {
    x.meal = 'missed';
    note(c, x.title + ' · ' + (s.people[x.host]?.firstName ?? '–') + ' ×');
    return;
  }
  x.count++;
  for (const id of x.guests) {
    const guest = s.people[id];
    if (
      !guest?.isNpc ||
      !localOrGuest(s,guest) || guest.location.lotId===h.homeLotId ||
      isVisitPending(s, id)
    )
      continue;
    scheduleVisit(s, id, x.last + 1, 'holiday:' + x.id + ':' + x.last + ':' + id, {
      invitedBy: p.id,
      lotId: h.homeLotId,
      until: x.last + 45,
    });
  }
  for (const person of members(s))
    if (atHome(s, person)) addMemory(s, person, { kind: 'party', text: x.title, importance: 3 });
  note(c, x.title + ' ★ ' + x.count, p.id);
}
function celebrate(c: LifeContext, x: Tradition, id: Custom) {
  const { s } = c;
  const p = member(s, x.host);
  if (!p || !atHome(s, p)) return;
  const friend = [...x.attended.map((id) => s.people[id]), ...members(s)].find(
    (g) => g && g !== p && atHome(s, g) && !['baby', 'toddler'].includes(g.lifeStage),
  );
  if (!friend && id !== 'danceSolo') return;
  const r = c.sim.queue(p.id, {
    interactionId: id,
    target: id === 'danceSolo' ? { kind: 'self' } : { kind: 'person', personId: friend!.id },
    source: 'player',
  });
  if (r.ok) x.queued.push(r.actionId);
}
export function holidayEvent(c: LifeContext, e: GameEvent) {
  const { s } = c;
  if (e.type === 'action.finished') {
    for (const x of s.journal!.traditions) if (x.queued.includes(e.actionId) && e.result === 'done') x.done++;
    return;
  }
  if (e.type !== 'tick' || !Number.isInteger(e.minutes)) return;
  for (const x of s.journal!.traditions) {
    if (x.householdId !== s.activeHouseholdId) continue;
    const m = e.minutes;
    if (m % 1440 === x.at && x.last < m && holidayOn(s, x, Math.floor(m / 1440))) begin(c, x);
    const age = m - x.last;
    if (x.last < 0 || age < 1 || age > 240 || x.count === 0) continue;
    for (const id of x.guests)
      if (!x.attended.includes(id) && s.people[id] && atHome(s, s.people[id]!)) x.attended.push(id);
    const arriving=age<36&&x.guests.some(id=>!x.attended.includes(id)&&s.schedule.some(q=>
       q.kind==='visitArrive'&&q.personId===id&&q.data?.invitedBy===x.host&&q.at<=x.last+36));
    if (age >=4 && !arriving && x.meal === 'waiting') {
      const r = startDinner(c, x.host, x.recipe, x.attended);
      x.meal = r.ok ? 'cooking' : 'missed';
      if (!r.ok) note(c, x.title + ' · ' + r.reason, x.host);
    }
    const meal = s.journal!.dinners.find((d) => d.start >= x.last + 4 && d.start<=x.last+36 && d.cook === x.host);
    if (x.meal === 'cooking' && meal?.item) x.meal = 'served';
    if (x.meal === 'cooking' && (meal?.finished || age === 240)) x.meal = 'missed';
    if (age >= 80 && (age - 80) % 30 === 0) {
      const id = x.activities[(age - 80) / 30];
      if (id) celebrate(c, x, id);
    }
  }
}
