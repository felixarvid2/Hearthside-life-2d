import type { WorldState, Person } from '../core/types';
import type { ContentDB } from '../content/types';
import { dayIndex } from '../core/clock';
import { isAdult } from '../core/relations';
import { scheduledShift } from '../life/square/addons';
import { shiftOn } from './careers';
import { onLeave } from '../life/coast';
import { SLEEP_WAKE_BEFORE_SHIFT } from './tuning';
import { slots } from '../life/square/work';

export function nightHours(s: WorldState, p: Person) {
  const x = s.journal?.square;
  if (!x?.books[p.householdId]?.n.magic || !isAdult(p)) return;
  const b = x.books[p.id];
  if (
    !b ||
    !['wolf', 'vampire'].includes(b.t.form) ||
    b.n.restHour < 5 ||
    b.n.restHour > 10 ||
    !Number.isInteger(b.n.restHour)
  )
    return;
  return b.n.restHour;
}
// Try each contiguous 7½-hour block close to the chosen time. If the
// commitments leave no such interval, keep the ordinary night plan.
export function daylightRest(s: WorldState, db: ContentDB, p: Person, day: number, hour: number) {
  const journal = s.journal;
  if (!journal) return;
  const fixed: { start: number; end: number }[] = [];
  const pickup = journal.chapters.weeks[p.householdId]?.pickup;
  if (pickup?.helper === p.id && !pickup.done) fixed.push({ start: pickup.at - 45, end: pickup.end + 20 });
  for (const trip of journal.family?.stays || [])
    if (trip.helper === p.id) {
      const shift = trip.weekly
        ? Math.max(0, Math.floor((day * 1440 + 1439 - trip.start) / 10080)) * 10080
        : 0;
      for (const t of [trip.start + shift, trip.end + shift]) fixed.push({ start: t - 35, end: t + 20 });
    }
  const u = journal.square.books[p.id];
  for (const d of [day - 1, day]) {
    if (d < 0) continue;
    const ordinary = shiftOn(db, p, d);
    if (
      ordinary &&
      !onLeave(s, p, ordinary.start) &&
      ordinary.start >= (journal.years?.[p.householdId]?.leave[p.id] || 0)
    )
      fixed.push({ start: ordinary.start - SLEEP_WAKE_BEFORE_SHIFT, end: ordinary.end + 30 });
    const custom = scheduledShift(s, p, d);
    if (custom) fixed.push({ start: custom.start - 60, end: custom.end + 40 });
    for (const [i, [at, ...days]] of slots.entries())
      if (u?.t['job' + i] && days.includes(d % 7)) {
        const start = d * 1440 + at * 60;
        fixed.push({ start: start - 45, end: start + 210 });
      }
    for (const cafe of journal.arc.cafes[p.householdId] || [])
      if (cafe.auto && (cafe.staff.includes(p.id) || cafe.manager === p.id)) {
        const a = cafe.opens ?? 0,
          z = cafe.closes ?? 24;
        fixed.push({ start: d * 1440 + a * 60 - 45, end: d * 1440 + (z + (z <= a ? 24 : 0)) * 60 + 30 });
      }
  }
  for (const gathering of s.homeEvents || [])
    if (gathering.status !== 'cancelled' && gathering.hostId === p.id)
      fixed.push({ start: gathering.startAt - 30, end: gathering.endAt });
  const morning = day * 1440;
  for (let diff = 0; diff <= 11; diff++)
    for (const d of diff ? [-diff, diff] : [0]) {
      const bed = morning + hour * 60 + d * 30,
        wake = bed + 450;
      if (bed < morning + 270 || bed > morning + 660 || fixed.some((a) => a.start < wake && a.end > bed))
        continue;
      const alarm = Math.min(wake + 30, ...fixed.filter((t) => t.start >= wake).map((t) => t.start));
      return { bed, wake, alarm };
    }
}
export function latePlan(s: WorldState, db: ContentDB, p: Person, now: number) {
  const t = nightHours(s, p);
  if (t === undefined) return;
  const day = dayIndex(now) + (now % 1440 >= 1110 ? 1 : 0);
  const r = daylightRest(s, db, p, day, t);
  if (!r) return;
  // A time after the intended wake-up belongs to the next waking period.
  return r.wake <= now || r.bed - now > 300 ? null : r;
}
