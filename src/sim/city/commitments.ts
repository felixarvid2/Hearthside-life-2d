import {campParty} from '../../world/campRoute'
import type { WorldState, Person } from '../../core/types';

export function togetherNow(s: WorldState, p: Person) {
  return (
    !!s.journal &&
    Object.values(s.journal.years).some(
      (y) => y.couple && (p.id === y.couple.who || p.id === y.couple.partner),
    )
  );
}

// Leaving for a booking takes precedence over a neighbour's casual outing.
// A guest stay lasts until its own return time, even while the host is away.
export function booked(s: WorldState, p: Person, lead = 0) {
  const j = s.journal;
  if (!j) return false;
  if((j.square?.books[p.householdId]?.n.studyUntil||0)>s.clock.minutes)return true
  if((j.square?.books[p.id]?.n.portUntil||0)>s.clock.minutes)return true
  if(j.square?.books[p.id]?.t.dispatch||j.square?.books[p.id]?.t.shiftReturn)return true
  if (j.square?.crowd?.[p.id]||(j.square?.books[p.id]?.n.forestUntil||0)>s.clock.minutes)return true;
  if (j.square?.cards&&Object.values(j.square.cards).some(q=>!q.done&&(q.id===p.id||q.other===p.id)))return true;
  const ride=j.taxis?.[p.householdId]
  if(ride?.people.includes(p.id)&&(ride.stage!=='reserved'||ride.ready-s.clock.minutes<=lead+15))return true
  if (
    j.square?.responders?.[p.id] ||
    (p.location.lotId && j.square?.alarms?.[p.location.lotId]?.people[p.id])
  )
    return true;
  if (s.animals && Object.values(s.animals).some((a) => a.ride?.host === p.id || a.course?.host === p.id))
    return true;
  if (togetherNow(s, p)) return true;
  const now = s.clock.minutes;
  if (j.square.books[p.id]?.t.callHost || j.square.entries?.[p.householdId]?.who === p.id) return true;
  if (Object.values(j.square.books).some((b) => b.t.worker === p.id && b.n.staffUntil > now)) return true;
  if (
    Object.values(j.chapters.weeks).some(
      ({ pickup: b }) => b?.helper === p.id && !b.done && now >= b.at - 30 - lead && now < b.end,
    )
  )
    return true;
  const book = j.square.books[p.householdId];
  if (
    book && s.households[p.householdId] && (book.n.campBack ||book.n.trip) &&campParty(s.households[p.householdId],book).includes(p.id)&&
    (book.n.campBack || (now >= book.n.nextCamp * 1440 + 600 - lead && now < book.n.nextCamp * 1440 + 660))
  )
    return true;
  const trip = j.coast.trips[p.householdId];
  if (trip?.people.includes(p.id) && (trip.aboard || now >= trip.start - lead)) return true;
  if (j.chapters.camps[p.householdId]?.trip?.people.includes(p.id)) return true;
  if (
    Object.values(j.chapters.camps).some((v) => v.guests.some((g) => g.people.includes(p.id) && now < g.end))
  )
    return true;
  if (
    j.outings.some(
      (a) =>
        a.group.includes(p.id) &&
        !['missed', 'done'].includes(a.phase) &&
        (a.phase !== 'planned' || a.depart <= now + lead),
    )
  )
    return true;
  return j.family.stays.some((g) => g.child === p.id && (g.here || g.start - now <= lead) && now < g.end);
}
