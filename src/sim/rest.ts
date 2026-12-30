import {latePlan} from './nocturne'
import { atDayMinute, dayIndex, hourOfDay } from '../core/clock';
import type { Person } from '../core/types';
import { nextShift } from './careers';
import { hashString, type SimCtx } from './context';
import { nextSchoolDay } from './school';
import { SLEEP_WAKE_BEFORE_SHIFT, SLEEP_WAKE_MINUTE, SLEEP_WAKE_SPREAD, NIGHT_MINUTES } from './tuning';

/** Plan backwards from school or work, including early starts on the next calendar day. */
export function nightPlan(ctx: SimCtx, p: Person) {
  const hour = hourOfDay(ctx.now);
  const nocturne=latePlan(ctx.state,ctx.content,p,ctx.now)
  if (nocturne===undefined&&hour >= 6 && hour < 18) return null;
  // A full night that started unusually early must not trigger a second bedtime before dawn.
  if (typeof p.restedAt==='number' && ctx.now-p.restedAt<8*60) return null;
  if(nocturne!==undefined)return nocturne
  const day = dayIndex(ctx.now) + (hour >= 18 ? 1 : 0);
  const normal = atDayMinute(day, SLEEP_WAKE_MINUTE + (hashString(p.id) % (SLEEP_WAKE_SPREAD / 15 + 1)) * 15);
  const work = p.career ? nextShift(ctx.state, ctx.content, p, ctx.now) : null;
  const school = p.school ? nextSchoolDay(ctx.state, ctx.content, p, ctx.now) : null;
  const alarm = Math.min(work?.start ?? Infinity, school?.start ?? Infinity) - SLEEP_WAKE_BEFORE_SHIFT;
  const wake = Math.min(normal, alarm);
  if (wake <= ctx.now) return null;
  return { bed: wake - NIGHT_MINUTES, wake, alarm };
}

/** A late finish can move the morning later on a free day. Never sleep through the commute. */
export function nightWake(ctx: SimCtx, p: Person) {
  const plan = nightPlan(ctx, p);
  if (!plan) return null;
  return Math.min(plan.alarm, ctx.now + 480, Math.max(plan.wake, ctx.now + 450));
}
