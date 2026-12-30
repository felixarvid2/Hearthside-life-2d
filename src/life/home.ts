import {familyTable} from './square/deeds'
import { atVenue } from './venueContext';
import type { ContentDB } from '../content/types';
import type { GameEvent } from '../core/events';
import type { Person, WorldState } from '../core/types';
import { isCaregiverStage } from '../core/lifeStages';
import { recipeCost, mealPortions, knowsRecipe } from '../sim/cooking';
import {
  active,
  atHome,
  enqueue,
  fail,
  findOption,
  member,
  members,
  minute,
  natural,
  note,
  ok,
  ref,
  type LifeContext,
} from './shared';

export const jobs = ['washDishes', 'mopFloor', 'cleanObject', 'repairObject'] as const;
export type ChoreId = (typeof jobs)[number];
export interface Chore {
  householdId: string;
  job: ChoreId;
  personId: string;
  at: number;
  last: number;
  action?: string;
  status: 'waiting' | 'clear' | 'away' | 'started' | 'done' | 'missed';
}
type Diner = { personId: string; action?: string; status: 'waiting' | 'eating' | 'done' | 'missed' };
export interface Dinner {
  shared?: boolean;
  householdId: string;
  cook: string;
  recipeId: string;
  action: string;
  start: number;
  diners: Diner[];
  item?: string;
  finished?: number;
}
export type HomeCommand =
  | { kind: 'assignChore'; personId: string; job: ChoreId; at: number }
  | { kind: 'startChore' | 'cancelChore'; job: ChoreId }
  | { kind: 'dinner'; personId: string; recipeId: string };

export function choreValid(a: Chore) {
  return (
    ref(a.householdId) &&
    jobs.includes(a.job) &&
    ref(a.personId) &&
    minute(a.at) &&
    (a.last === -1 || natural(a.last)) &&
    (!a.action || ref(a.action)) &&
    ['waiting', 'clear', 'away', 'started', 'done', 'missed'].includes(a.status)
  );
}
export function dinnerValid(a: Dinner) {
  return (
    [a.householdId, a.cook, a.recipeId, a.action].every(ref) &&
    Number.isFinite(a.start) &&
    (a.finished === undefined || Number.isFinite(a.finished)) &&
    (!a.item || ref(a.item)) &&
    Array.isArray(a.diners) &&
    a.diners.length <= 16 &&
    a.diners.every(
      (d) =>
        ref(d.personId) &&
        (!d.action || ref(d.action)) &&
        ['waiting', 'eating', 'done', 'missed'].includes(d.status),
    )
  );
}
export function recipes(db: ContentDB, p: Person, s?: WorldState) {
  return Object.values(db.recipes).filter(
    (r) =>
      r.status === 'ready' &&
      !r.ingredient &&
      !r.skill &&
      knowsRecipe(s, p, r),
  );
}
function doChore(c: LifeContext, a: Chore) {
  const p = member(c.s, a.personId);
  if (a.action && p?.queue.some((x) => x.id === a.action)) return fail('Already in the queue.');
  a.last = Math.floor(c.s.clock.minutes);
  if (!p || !atHome(c.s, p)) {
    a.status = 'away';
    return fail('Come home first.');
  }
  const o = findOption(c, p, a.job);
  if (!o) {
    a.status = 'clear';
    return ok;
  }
  const r = enqueue(c, p, o);
  a.status = r.ok ? 'started' : 'missed';
  if (r.ok) a.action = r.actionId;
  return r;
}
export function startDinner(c: LifeContext, personId: string, recipeId: string, guestIds: string[] = []) {
  const { s } = c,
    j = s.journal!,
    hh = active(s);
  const p = member(s, personId);
  if (!p || !isCaregiverStage(p.lifeStage) || !atHome(s, p))
    return fail('Choose a cook aged teen or older at home.');
  if (j.dinners.some((x) => x.householdId === hh.id && x.finished === undefined))
    return fail('A family meal is already in progress.');
  const recipe = recipes(c.db, p, c.s).find((r) => r.id === recipeId);
  if (!recipe) return fail('Choose a known recipe.');
  const guests = guestIds
    .map((id) => s.people[id]!)
    .filter((x) => x?.isNpc && x.lifeStage !== 'baby' && atHome(s, x))
    .slice(0, 5);
  if ((!j.arc?.homes[hh.id]?.score.fresh || recipe.ingredient==="fish") && hh.funds < recipeCost(p, recipe, mealPortions({ state: s }, p) + guests.length))
    return fail('Not enough money for groceries.');
  const o = findOption(c, p, 'cookMeal');
  if (!o) return fail('Check the fridge, stove and access to the kitchen.');
  const r = enqueue(c, p, { ...o, data: { recipeId, extraPlates: guests.length } });
  if (!r.ok) return r;
  const diners = [...members(s), ...guests]
    .filter((d) => atHome(s, d) && d.lifeStage !== 'baby')
    .map((d) => ({ personId: d.id, status: 'waiting' as const }));
  j.dinners = j.dinners.filter((x) => x.householdId !== hh.id);
  j.dinners.push({
    householdId: hh.id,
    cook: p.id,
    recipeId,
    action: r.actionId,
    start: s.clock.minutes,
    diners,
  });
  return ok;
}
export function homeCommand(c: LifeContext, a: HomeCommand) {
  if (a.kind === 'dinner') return startDinner(c, a.personId, a.recipeId);
  const j = c.s.journal!,
    householdId = c.s.activeHouseholdId;
  const old = j.chores.find((x) => x.householdId === householdId && x.job === a.job);
  if (a.kind === 'startChore') return old ? doChore(c, old) : fail('Assign this chore first.');
  if (a.kind === 'assignChore') {
    const p = member(c.s, a.personId);
    if (
      !p ||
      !jobs.includes(a.job) ||
      !minute(a.at) ||
      ['baby', 'toddler'].includes(p.lifeStage) ||
      (!isCaregiverStage(p.lifeStage) && !['washDishes', 'mopFloor'].includes(a.job))
    )
      return fail('Choose an older helper.');
    j.chores.push({ householdId, personId: p.id, job: a.job, at: a.at, last: -1, status: 'waiting' });
  }
  j.chores = j.chores.filter((x) => x !== old);
  return ok;
}
function finish(c: LifeContext, d: Dinner) {
  d.finished = c.s.clock.minutes;
  familyTable(c.s,d)
  for (const person of d.diners) if (person.status !== 'done') person.status = 'missed';
  note(
    c,
    (c.db.recipes[d.recipeId]?.name ?? 'Dinner') +
      ' · ' +
      d.diners.filter((x) => x.status === 'done').length +
      '/' +
      d.diners.length,
    d.cook,
  );
}
/** The cook automatically takes a plate in the base simulation. Everyone else queues for that same item. */
function serve(c: LifeContext, d: Dinner) {
  if (!d.item) return;
  const home=c.s.households[d.householdId]?.homeLotId;
  if(!home||!c.s.lots[home])return;
  c=atVenue(c,d.householdId,home);
  // A plate has one approach tile. Let the previous diner pick up their portion first.
  if (
    d.diners.some(
      (x) =>
        x.status === 'eating' &&
        c.s.people[x.personId]?.queue.some((a) => a.id === x.action && !a.data.itemTaken),
    )
  )
    return;
  for (const guest of d.diners) {
    if (guest.status !== 'waiting') continue;
    const p = c.s.people[guest.personId];
    if (p && d.shared && c.s.items[d.item] && !atHome(c.s,p)) continue;
    if (!p || !atHome(c.s, p) || !c.s.items[d.item]) {
      guest.status = 'missed';
      continue;
    }
    const r = c.sim.queue(p.id, {
      target: { kind: 'item', itemId: d.item },
      interactionId: 'eatMeal',
      source: p.isNpc ? 'schedule' : 'player',
    });
    if (r.ok) {
      guest.action = r.actionId;
      guest.status = 'eating';
      break;
    }
  }
}
export function homeEvent(c: LifeContext, e: GameEvent) {
  if (e.type !== 'action.finished') return;
  const j = c.s.journal!;
  for (const ch of j.chores)
    if (ch.action === e.actionId) {
      ch.status = e.result === 'done' ? 'done' : 'missed';
      delete ch.action;
    }
  for (const d of j.dinners) {
    if (d.finished !== undefined) continue;
    if (e.actionId === d.action) {
      const cook = d.diners.find((x) => x.personId === e.personId);
      const meal = c.s.people[e.personId]?.queue.find(
        (q) =>
          q.interactionId === 'eatMeal' &&
          q.source === 'chain' &&
          q.target.kind === 'item' &&
          c.s.items[q.target.itemId]?.recipeId === d.recipeId,
      );
      if (e.result !== 'done' || !cook || meal?.target.kind !== 'item') {
        finish(c, d);
        continue;
      }
      d.item = meal.target.itemId;
      cook.action = meal.id;
      cook.status = 'eating';
      serve(c, d);
    }
    const diner = d.diners.find((x) => x.action === e.actionId);
    if (diner) diner.status = e.result === 'done' ? 'done' : 'missed';
    if (d.diners.every((x) => x.status === 'done' || x.status === 'missed')) finish(c, d);
  }
}
export function homeTick(c: LifeContext) {
  const { s } = c,
    m = s.clock.minutes,
    j = s.journal!;
  for (const a of j.chores)
    if (m % 1440 === a.at && m > a.last){
       const id=s.households[a.householdId]?.homeLotId;
       if(id&&s.lots[id])doChore(atVenue(c,a.householdId,id),a);
    }
  for (const d of j.dinners)
    if (d.finished === undefined) {
      if (m > d.start + 240) finish(c, d);
      else if (m % 3 === 0) serve(c, d);
    }
}
