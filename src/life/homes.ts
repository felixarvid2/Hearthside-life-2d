import type { GameEvent } from '../core/events';
import type { Household, WorldState } from '../core/types';
import { relativesOf } from '../sim/family';
import { members, natural, ref, type LifeContext } from './shared';

export interface Recap {
  householdId: string;
  start: number;
  end?: number;
  balance: number;
  change: number;
  wages: number;
  bills: number;
  groceries?: number;
  people: { id: string; name: string; shifts: number; school: number; classes: number; birthdays: number }[];
}
export function recapValid(x: Recap) {
  return (
    ref(x.householdId) &&
    Number.isFinite(x.start) &&
    (x.end === undefined || Number.isFinite(x.end)) &&
    Number.isSafeInteger(x.balance) &&
    Number.isSafeInteger(x.change) &&
    natural(x.wages) &&
    natural(x.bills) && (x.groceries===undefined||natural(x.groceries)) &&
    Array.isArray(x.people) &&
    x.people.length <= 8 &&
    x.people.every(
      (p) =>
        ref(p.id) &&
        typeof p.name === 'string' &&
        [p.shifts, p.school, p.classes, p.birthdays].every(natural),
    )
  );
}
export function relatedHomes(s: WorldState) {
  const households = new Set<string>();
  for (const p of members(s))
    for (const r of relativesOf(s, p.id))
      if (r.person.householdId !== p.householdId) households.add(r.person.householdId);
  return households;
}
function away(s: WorldState, h: Household) {
  const j = s.journal!;
  j.recaps = j.recaps.filter((x) => x.householdId !== h.id);
  j.recaps.unshift({
    householdId: h.id,
    start: s.clock.minutes,
    balance: h.funds,
    change: 0,
    wages: 0,
    bills: 0,
    groceries: 0,
    people: h.memberIds.map((id) => ({
      id,
      name: s.people[id]!.firstName,
      shifts: 0,
      school: s.people[id]?.school?.attended ?? 0,
      classes: 0,
      birthdays: 0,
    })),
  });
}
export function updateRecap(s: WorldState, x: Recap) {
  const h = s.households[x.householdId];
  if (x.end !== undefined || !h) return x;
  return {
    ...x,
    change: h.funds - x.balance,
    people: x.people.map((p) => ({
      ...p,
      classes: Math.max(p.classes, (s.people[p.id]?.school?.attended ?? 0) - p.school),
    })),
  };
}
export function recapEvent(c: LifeContext, e: GameEvent) {
  const { s } = c,
    j = s.journal!;
  if (e.type === 'family' && e.what === 'split' && e.householdId && s.households[e.householdId])
    away(s, s.households[e.householdId]!);
  if (e.type === 'household.switched') {
    const prev = s.households[e.fromId];
    if (prev) away(s, prev);
    const x = j.recaps.find((x) => x.householdId === e.toId);
    if (x) Object.assign(x, updateRecap(s, x), { end: s.clock.minutes });
  }
  if (e.type === 'money') {
    const x = j.recaps.find((x) => x.householdId === e.householdId && x.end === undefined);
    if (!x) return;
    const item = s.households[x.householdId]?.ledger.at(-1);
    if(item?.kind==='groceries')x.groceries=(x.groceries??0)+Math.max(0,-e.amount);
    if (item?.kind === 'bill') x.bills += Math.max(0, -e.amount);
    if (item?.kind === 'wage') x.wages += Math.max(0, e.amount);
  }
  if (e.type === 'career' || e.type === 'birthday') {
    const x = j.recaps.find(
      (x) => x.householdId === s.people[e.personId]?.householdId && x.end === undefined,
    );
    const p = x?.people.find((x) => x.id === e.personId);
    if (!p) return;
    if (e.type === 'career' && e.what === 'paid') p.shifts++;
    if (e.type === 'birthday') p.birthdays++;
  }
}
