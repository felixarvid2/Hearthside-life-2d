import type { ContentDB } from '../content/types';
import type { WorldState } from '../core/types';
import {slots} from './square/work'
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
  const camp=s.journal?.square?.books[home.id]
  if(camp&&(camp.n.trip||camp.n.campBack)&&s.lots[camp.t.site]){
    const offset=day-camp.n.nextCamp
    if(camp.n.trip&&offset>=0&&offset%7===0)list.push({kind:'outing',label:'⛺ '+s.lots[camp.t.site].name,start:day*1440+600,people:home.memberIds})
    if(day===camp.n.campBack||camp.n.trip&&offset>=0&&offset%7===(camp.n.duration||2)-1)list.push({kind:'return',start:day*1440+960,people:home.memberIds})
  }
  const trip=s.journal?.coast?.trips[home.id]
  if(trip&&trip.start<(day+1)*1440&&trip.back>day*1440)list.push({kind:'outing',label:'Lindö · '+s.lots[trip.lot].name,start:Math.max(day*1440,trip.start),end:Math.min((day+1)*1440,trip.back),people:trip.people})
  for(const x of s.journal?.family?.stays||[]){
    if(home.id!==x.host&&!home.memberIds.includes(x.child))continue
    const skip=x.weekly?Math.max(0,Math.floor((day*1440-x.start)/10080)):0
    for(const k of x.weekly?[skip,skip+1]:[0]){
      const start=x.start+10080*k,end=x.end+10080*k
      if(start<(day+1)*1440&&end>day*1440)list.push({kind:'outing',start:Math.max(day*1440,start),end:Math.min((day+1)*1440,end),label:(x.daycare?'☀ ':'☾ ')+s.people[x.child]?.firstName+' · '+s.households[x.host]?.name,people:[x.child,x.helper]})
    }
  }
  for(const d of s.journal?.family?.dates||[])if(Math.floor(d.at/1440)===day&&[d.adult,d.child,d.friend].some(id=>home.memberIds.includes(id)))list.push({kind:'outing',label:'★ '+s.people[d.child]?.firstName+' + '+s.people[d.friend]?.firstName,start:d.at,people:[d.adult,d.child,d.friend]})

  for (const p of members(s)) {
    const people = [p.id];
    const record=s.journal?.square?.books[p.id]
    for(const [j,[hour,...days]] of slots.entries()){
      const job=db.careers[record?.t['job'+j]||'']
      if(!job||!days.includes(day%7))continue
      const start=day*1440+hour*60
      list.push({kind:'shift',start,end:start+180,people,label:job.name})
    }
    const exam=s.journal?.arc?.people[p.id]?.score.examAt
    if(exam&&Math.floor(exam/1440)===day)list.push({kind:'invite',label:'Tentamen / Exam',people,start:exam,end:exam+60})
    const work = shiftOn(db, p, day);
    if (work&&!(trip?.people.includes(p.id)&&work.start>=Math.floor(trip.start/1440)*1440&&work.start<trip.back)) list.push({ kind: 'shift', start: work.start, end: work.end, people, label: work.career.name });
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
