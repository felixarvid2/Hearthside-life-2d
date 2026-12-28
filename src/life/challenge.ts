import type { GameEvent } from '../core/events';
import type { Person } from '../core/types';
import { transact } from '../core/state';
import { WEEK } from './careers';
import { active, fail, members, natural, note, ok, ref, type LifeContext } from './shared';

export const SOCIAL_TARGET = 5;
export const WELL_TARGET = 18 * 60;
export const WEEK_PRIZE = 30000;
export interface Challenge {
  householdId: string;
  start: number;
  paid: boolean;
  social: number;
  well: number;
  outcome: 'running' | 'won' | 'lost';
}
export type ChallengeCommand = { kind: 'challenge' };
export function challengeValid(x: Challenge) {
  return (
    ref(x.householdId) &&
    natural(x.start) &&
    typeof x.paid === 'boolean' &&
    natural(x.social) &&
    natural(x.well) &&
    ['running', 'won', 'lost'].includes(x.outcome)
  );
}
export function feelingGood(p: Person) {
  const values = Object.values(p.needs);
  return (
    values.length > 0 &&
    Math.min(...values) >= 20 &&
    values.reduce((sum, n) => sum + n, 0) >= 50 * values.length
  );
}
export function challengeCommand(c: LifeContext) {
  const { s } = c,
    j = s.journal!,
    hh = active(s);
  if (j.challenges.some((x) => x.householdId === hh.id && x.outcome === 'running'))
    return fail('A challenge is already running.');
  j.challenges.unshift({
    householdId: hh.id,
    start: Math.floor(s.clock.minutes),
    paid: false,
    social: 0,
    well: 0,
    outcome: 'running',
  });
  if (j.challenges.length > 60)
    j.challenges = j.challenges.filter((x, i) => i < 60 || x.outcome === 'running');
  return ok;
}
export function challengeEvent(c: LifeContext, e: GameEvent) {
  if (e.type !== 'social' && !(e.type === 'tick' && Number.isInteger(e.minutes))) return;
  const { s } = c;
  for (const x of s.journal!.challenges) {
    if (x.outcome !== 'running') continue;
    const hh = s.households[x.householdId];
    if (!hh) {
      x.outcome = 'lost';
      continue;
    }
    if (e.type === 'social') {
      if (!e.accepted || (!hh.memberIds.includes(e.actorId) && !hh.memberIds.includes(e.targetId))) continue;
      const so = c.db.socials[e.socialId];
      if (
        so &&
        so.category !== 'mean' &&
        ((so.success.actor.friendship ?? 0) > 0 ||
          (so.success.target.friendship ?? 0) > 0 ||
          (so.success.actor.trust ?? 0) > 0)
      )
        x.social++;
    } else {
      const elapsed = s.clock.minutes - x.start;
      if (!x.paid)
        x.paid = (s.bills ?? []).some(
          (a) => a.householdId === hh.id && a.status === 'paid' && (a.paidAt ?? -1) >= x.start,
        );
      if (hh.id === s.activeHouseholdId && elapsed <= WEEK && members(s).every(feelingGood)) x.well++;
      if (elapsed < WEEK) continue;
      const clear = !(s.bills ?? []).some(
        (a) => a.householdId === hh.id && a.status !== 'paid' && a.dueAt <= s.clock.minutes,
      );
      x.outcome = x.paid && clear && x.social >= SOCIAL_TARGET && x.well >= WELL_TARGET ? 'won' : 'lost';
      if (x.outcome === 'won')
        transact(s, c.events, hh.id, WEEK_PRIZE, 'reward', hh.name + ' ★★★', {
          occurrence: 'week:' + hh.id + ':' + x.start,
        });
      if (hh.id === s.activeHouseholdId) note(c, hh.name + ' · ' + (x.outcome === 'won' ? '★★★' : '☆☆☆'));
    }
  }
}
