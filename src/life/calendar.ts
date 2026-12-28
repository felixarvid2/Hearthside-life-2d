import type { ContentDB } from '../content/types';
import type { WorldState } from '../core/types';
import { holidayOn } from './traditions';
import { schoolClub, CLUB_MINUTES } from './clubs';
import { dayIndex } from '../core/clock';
import { daysToBirthday } from '../core/lifeStages';
import { shiftOn } from '../sim/careers';
import { schoolDayOn } from '../sim/school';
import { active, members } from './shared';

export interface Appointment {
  kind:
    | 'school'
    | 'shift'
    | 'birthday'
    | 'invite'
    | 'visit'
    | 'bill'
    | 'routine'
    | 'chore'
    | 'outing'
    | 'return'
    | 'club'
    | 'tradition';
  start: number;
  end?: number;
  people: string[];
  label?: string;
  amount?: number;
}
/** Recalculate instead of storing copies. A change of career, lifespan or guest list is immediately visible. */
export function agenda(s: WorldState, db: ContentDB, day: number) {
  const list: Appointment[] = [];
  const home = active(s);
  for (const p of members(s)) {
    const people = [p.id];
    const work = shiftOn(db, p, day);
    if (work) list.push({ kind: 'shift', start: work.start, end: work.end, people, label: work.career.name });
    const school = schoolDayOn(db, p, day);
    if (school)
      list.push({ kind: 'school', start: school.start, end: school.end, people, label: school.school.name });
    const club = school && schoolClub(s, db, p, school);
    if (school && club)
      list.push({
        kind: 'club',
        start: school.end,
        end: school.end + CLUB_MINUTES,
        people,
        label: club.club,
      });
    const left = daysToBirthday(s.settings, p.lifeStage, p.stageDays);
    if (left !== null && p.lifeStage !== 'elder' && day === dayIndex(s.clock.minutes) + left)
      list.push({ kind: 'birthday', start: day * 1440, people });
    const r = s.journal?.routines.find((x) => x.personId === p.id);
    if (r?.enabled && day % 7 < 5) list.push({ kind: 'routine', start: day * 1440 + r.at, people });
  }
  for (const x of s.journal?.outings ?? [])
    if (x.householdId === home.id && x.phase !== 'missed') {
      if (dayIndex(x.depart) === day)
        list.push({ kind: 'outing', start: x.depart, label: s.lots[x.lotId]?.name, people: x.group });
      if (dayIndex(x.back) === day) list.push({ kind: 'return', start: x.back, people: x.group });
    }
  for (const x of s.journal?.traditions ?? [])
    if (x.householdId === home.id && holidayOn(s, x, day))
      list.push({
        kind: 'tradition',
        start: day * 1440 + x.at,
        people: [x.host, ...x.guests],
        label: x.title,
      });
  for (const ch of s.journal?.chores ?? [])
    if (ch.householdId === home.id)
      list.push({ kind: 'chore', label: ch.job, start: day * 1440 + ch.at, people: [ch.personId] });
  for (const ev of s.homeEvents ?? []) {
    if (ev.status === 'cancelled' || dayIndex(ev.startAt) !== day) continue;
    const people = [ev.hostId, ...ev.guestIds];
    if (people.some((id) => home.memberIds.includes(id)))
      list.push({ kind: 'invite', start: ev.startAt, end: ev.endAt, people, label: ev.title });
  }
  for (const ev of s.schedule) {
    if (ev.kind !== 'visitArrive' || !ev.personId || dayIndex(ev.at) !== day || ev.data?.eventId) continue;
    const host = ev.data?.invitedBy;
    if (typeof host === 'string' && !home.memberIds.includes(host)) continue;
    if (ev.householdId && ev.householdId !== home.id) continue;
    list.push({
      kind: 'visit',
      start: ev.at,
      people: [ev.personId, ...(typeof host === 'string' ? [host] : [])],
    });
  }
  for (const bill of s.bills ?? [])
    if (bill.householdId === home.id && bill.status !== 'paid' && dayIndex(bill.dueAt) === day)
      list.push({ kind: 'bill', start: bill.dueAt, amount: bill.amount, people: [] });
  return list.sort((a, b) => a.start - b.start);
}
