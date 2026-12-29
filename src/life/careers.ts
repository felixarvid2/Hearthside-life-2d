import type { GameEvent } from '../core/events';
import type { Person } from '../core/types';
import { transact } from '../core/state';
import { careerLevelDef } from '../sim/careers';
import { fail, member, members, natural, note, ok, ref, type LifeContext } from './shared';

export const WEEK = 7 * 1440;
export const WEEK_BONUS = 7500;
export type CareerGoal = 'shifts' | 'earn' | 'balance';
export interface WorkWeek {
  personId: string;
  job: string;
  goal: CareerGoal;
  start: number;
  target: number;
  pay: number;
  shifts: number;
  minutes: number;
  leisure: number;
  together: number;
  claimed: boolean;
}
export type WorkCommand =
  | { kind: 'workGoal'; personId: string; goal: CareerGoal }
  | { kind: 'workReward'; personId: string };
export function validWork(a: WorkWeek) {
  return (
    ref(a.personId) &&
    ref(a.job) &&
    ['shifts', 'earn', 'balance'].includes(a.goal) &&
    typeof a.claimed === 'boolean' &&
    a.target > 0 &&
    [a.start, a.target, a.pay, a.shifts, a.minutes, a.leisure, a.together].every(natural)
  );
}
export function achieved(x: WorkWeek) {
  return x.goal === 'earn'
    ? x.pay >= x.target
    : x.goal === 'balance'
      ? x.shifts > 0 && x.leisure >= x.target
      : x.shifts >= x.target;
}
export function workCommand(c: LifeContext, a: WorkCommand) {
  const { s } = c,
    j = s.journal!,
    p = member(s, a.personId);
  if (!p) return fail('Choose a household member.');
  const old = j.work.find((x) => x.personId === p.id);
  if (a.kind === 'workReward') {
    if (!old || old.claimed || !achieved(old)) return fail('No bonus available.');
    const r = transact(
      s,
      c.events,
      p.householdId,
      WEEK_BONUS,
      'reward',
      p.firstName + ' · ' + c.db.careers[old.job]!.name,
      { occurrence: 'workweek:' + p.id + ':' + old.start },
    );
    if (r.ok) old.claimed = true;
    return r;
  }
  if (old && s.clock.minutes < old.start + WEEK) return fail('Your work week is still running.');
  const job = p.career;
  const level = job && careerLevelDef(c.db, job.careerId, job.level);
  if (!job || !level) return fail('Find a job first.');
  if (old && !old.claimed && achieved(old)) return fail('Collect your bonus first.');
  const free = c.db.careers[job.careerId]?.freelance;
  const hours = free ? 2 : ((level.end - level.start + 1440) % 1440) / 60;
  const target =
    a.goal === 'earn'
      ? Math.max(1, Math.round(level.hourlyWage * hours * 1.5))
      : a.goal === 'balance'
        ? 180
        : free
          ? 3
          : Math.min(3, level.days.length);
  const x: WorkWeek = {
    personId: p.id,
    job: job.careerId,
    goal: a.goal,
    target,
    start: Math.floor(s.clock.minutes),
    pay: 0,
    shifts: 0,
    minutes: 0,
    leisure: 0,
    together: 0,
    claimed: false,
  };
  if (!validWork(x)) return fail('Choose a weekly goal.');
  j.work = j.work.filter((w) => w.personId !== p.id);
  j.work.push(x);
  return ok;
}
const leisureIds = new Set([
  'readBook',
  'watchTv',
  'swimInPool',
  'relaxInPool',
  'playVideoGames',
  'playChess',
  'playGuitar',
  'playPiano',
  'paint',
  'jogInPlace',
  'goFishing',
  'stargaze',
  'playWithToys',
  'eatMeal',
]);
function free(p: Person) {
  return (
    p.location.kind === 'lot' &&
    !['sleep', 'nap', 'goToWork', 'goToSchool', 'doHomework', 'travelTo'].includes(
      p.queue[0]?.interactionId ?? '',
    )
  );
}
export function workEvent(c: LifeContext, e: GameEvent) {
  const { s } = c;
  if (e.type !== 'career' && !(e.type === 'tick' && Number.isInteger(e.minutes))) return;
  for (const w of s.journal!.work) {
    if (s.clock.minutes >= w.start + WEEK) continue;
    const p = member(s, w.personId);
    if (!p) continue;
    const was = achieved(w);
    if (e.type === 'career') {
      if (e.personId !== p.id || p.career?.careerId !== w.job || e.what !== 'paid' || !e.amount) continue;
      w.shifts++;
      w.pay += e.amount;
    } else {
      const loc = p.location;
      if (loc.kind === 'offlot' && loc.place === 'work') w.minutes++;
      if (p.queue[0]?.interactionId === 'freelanceWork' && p.queue[0].phase === 'perform') {
        w.minutes++;
        continue;
      }
      if (loc.kind === 'lot' && free(p)) {
        const together = members(s).some(
          (x) =>
            x !== p &&
            free(x) &&
            x.location.kind === 'lot' &&
            x.location.lotId === loc.lotId &&
            x.location.level === loc.level &&
            Math.hypot(loc.x - x.location.x, loc.z - x.location.z) <= 4,
        );
        const a = p.queue[0];
        if (together) w.together++;
        if (
          together ||
          s.lots[loc.lotId]?.kind === 'venue' ||
          (a && (a.data.social === true || leisureIds.has(a.interactionId)))
        )
          w.leisure++;
      }
    }
    if (!was && achieved(w)) note(c, p.firstName + ' · ' + c.db.careers[w.job]!.name + ' ★', p.id);
  }
}
