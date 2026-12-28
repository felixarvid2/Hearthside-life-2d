import type { Person, WorldState } from '../core/types';
import type { ContentDB } from '../content/types';
import { shiftOn } from '../sim/careers';
import { schoolDayOn } from '../sim/school';
import { QUEUE_MAX } from '../sim/tuning';
import {
  atHome,
  enqueue,
  fail,
  findOption,
  member,
  minute,
  natural,
  nextAt,
  note,
  ok,
  ref,
  type LifeContext,
} from './shared';

export const ROUTINE_STEPS = [
  'useToilet',
  'washHands',
  'takeShower',
  'takeBath',
  'grabSnack',
  'makeToast',
  'makeCoffee',
  'readBook',
  'jogInPlace',
  'watchTv',
  'practiceSpeech',
] as const;
export type Step = (typeof ROUTINE_STEPS)[number];
export interface Routine {
  personId: string;
  at: number;
  steps: Step[];
  enabled: boolean;
  last: number;
  queued: number;
}
export type RoutineCommand =
  | { kind: 'routine'; personId: string; at: number; steps: Step[]; enabled: boolean }
  | { kind: 'routineNow' | 'removeRoutine'; personId: string };

export function routineValid(r: Routine) {
  return (
    r &&
    ref(r.personId) &&
    minute(r.at) &&
    typeof r.enabled === 'boolean' &&
    Array.isArray(r.steps) &&
    r.steps.length > 0 &&
    r.steps.length <= 6 &&
    r.steps.every((x) => ROUTINE_STEPS.includes(x))
  );
}
export function departure(db: ContentDB, p: Person, day: number) {
  const starts = [schoolDayOn(db, p, day)?.start, shiftOn(db, p, day)?.start].filter(
    (n): n is number => n !== undefined,
  );
  return starts.length ? Math.min(...starts) : null;
}
export function routineNext(s: WorldState, r: Routine) {
  return nextAt(Math.max(s.clock.minutes, r.last), r.at, true);
}
function run(c: LifeContext, r: Routine) {
  const p = member(c.s, r.personId);
  if (!p || !atHome(c.s, p)) return fail('Everyone in this routine needs to be at home.');
  if (p.queue.length + r.steps.length > QUEUE_MAX) return fail('Make space in the queue first.');
  let count = 0;
  for (const id of r.steps) {
    const opt = findOption(c, p, id);
    if (opt && enqueue(c, p, opt).ok) count++;
  }
  r.queued = count;
  if (!count) return fail('None of the steps are available here.');
  note(c, p.firstName + ' · Morning routine · ' + count + '/' + r.steps.length, p.id);
  return ok;
}
export function routineCommand(c: LifeContext, a: RoutineCommand) {
  const j = c.s.journal!;
  if (!member(c.s, a.personId)) return fail('Choose a household member.');
  const saved = j.routines.find((r) => r.personId === a.personId);
  if (a.kind === 'routineNow') return saved ? run(c, saved) : fail('Save a routine first.');
  if (a.kind === 'routine') {
    const r: Routine = {
      personId: a.personId,
      steps: [...a.steps],
      at: a.at,
      enabled: a.enabled,
      last: -1,
      queued: 0,
    };
    if (!routineValid(r)) return fail('Choose one to six activities and a start time.');
    j.routines = j.routines.filter((x) => x.personId !== a.personId);
    j.routines.push(r);
  } else j.routines = j.routines.filter((x) => x.personId !== a.personId);
  return ok;
}
export function routineTick(c: LifeContext) {
  const m = c.s.clock.minutes;
  if (Math.floor(m / 1440) % 7 >= 5) return;
  for (const r of c.s.journal!.routines) {
    if (!r.enabled || m % 1440 !== r.at || m <= r.last || !member(c.s, r.personId)) continue;
    r.last = m;
    r.queued = 0;
    const result = run(c, r);
    if (!result.ok) note(c, c.s.people[r.personId]!.firstName + ' · ' + result.reason, r.personId);
  }
}
