import type { GameEvent } from '../core/events';
import { transact } from '../core/state';
import { fail, member, natural, note, ok, ref, type LifeContext } from './shared';

export interface Account {
  personId: string;
  goal: string;
  target: number;
  percent: number;
  saved: number;
  earned: number;
  last: number;
  lastDeposit: number;
}
export type BudgetCommand =
  | { kind: 'budget'; personId: string; goal: string; target: number; percent: number }
  | { kind: 'withdraw'; personId: string; amount: number };
export function validAccount(x: Account) {
  return (
    ref(x.personId) &&
    typeof x.goal === 'string' &&
    x.goal.trim().length > 0 &&
    x.goal.length <= 36 &&
    x.percent <= 100 &&
    [x.saved, x.target, x.percent, x.earned, x.lastDeposit].every(natural) &&
    x.target >= 100 &&
    x.target <= 100000000 &&
    x.saved <= 100000000 &&
    x.saved <= x.earned &&
    Number.isFinite(x.last)
  );
}
export function budgetCommand(c: LifeContext, a: BudgetCommand) {
  const { s } = c,
    p = member(s, a.personId),
    j = s.journal!;
  if (!p) return fail('Choose a household member.');
  const old = j.accounts.find((x) => x.personId === p.id);
  if (a.kind === 'withdraw') {
    if (!old || !natural(a.amount) || !a.amount || a.amount > old.saved)
      return fail('Choose an amount within your savings.');
    const r = transact(s, c.events, p.householdId, a.amount, 'family', p.firstName + ' · ' + old.goal);
    if (r.ok) old.saved -= a.amount;
    return r;
  }
  if (p.lifeStage !== 'teen') return fail('Choose a teenager.');
  const x: Account = {
    personId: p.id,
    goal: a.goal.trim(),
    target: a.target,
    percent: a.percent,
    saved: old?.saved ?? 0,
    earned: old?.earned ?? 0,
    last: old?.last ?? -1,
    lastDeposit: old?.lastDeposit ?? 0,
  };
  if (!validAccount(x)) return fail('Name the goal, set a target and choose 0 to 100 percent.');
  j.accounts = j.accounts.filter((x) => x !== old);
  j.accounts.push(x);
  return ok;
}
export function budgetEvent(c: LifeContext, e: GameEvent) {
  const { s } = c;
  if (e.type === 'family' && e.what === 'passedAway') {
    for (const id of e.personIds) {
      const x = s.journal!.accounts.find((a) => a.personId === id);
      if (x?.saved && e.householdId && s.households[e.householdId])
        transact(s, c.events, e.householdId, x.saved, 'family', x.goal, { occurrence: 'inherit:' + id });
      s.journal!.accounts = s.journal!.accounts.filter((a) => a.personId !== id);
    }
    return;
  }
  if (e.type !== 'career' || e.what !== 'paid' || !e.amount) return;
  const p = s.people[e.personId];
  const x = s.journal!.accounts.find((a) => a.personId === e.personId);
  if (!x || !p || p.lifeStage !== 'teen' || s.clock.minutes <= x.last) return;
  const hh = s.households[p.householdId]!;
  // Wages already reached the household ledger. Moving money aside is a matching debit, never a new award.
  const part = Math.max(0, Math.min(x.target - x.saved, Math.floor((e.amount * x.percent) / 100), hh.funds));
  x.last = s.clock.minutes;
  x.earned += e.amount;
  x.lastDeposit = 0;
  if (!part) return;
  const r = transact(s, c.events, hh.id, -part, 'family', p.firstName + ' · ' + x.goal, {
    occurrence: 'pocket:' + p.id + ':' + x.last,
  });
  if (!r.ok) return;
  x.saved += part;
  x.lastDeposit = part;
  if (x.saved >= x.target) note(c, p.firstName + ' ★ ' + x.goal, p.id);
}
