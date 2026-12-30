import {atVenue} from './venueContext'
import type { GameEvent } from '../core/events';
import { isCaregiverStage } from '../core/lifeStages';
import { lotIsOpen, travelMinutes } from '../world/neighbourhood';
import { activeTrip } from '../sim/lotTravel';
import { active, fail, member, natural, note, ok, ref, type LifeContext } from './shared';

export interface Outing {
  householdId: string;
  lotId: string;
  group: string[];
  depart: number;
  back: number;
  phase: 'planned' | 'outbound' | 'visiting' | 'returning' | 'done' | 'missed';
  reason?: string;
}
export type OutingCommand =
  | { kind: 'outing'; lotId: string; group: string[]; depart: number; back: number }
  | { kind: 'cancelOuting' | 'returnOuting' };
export function outingValid(a: Outing) {
  return (
    ref(a.householdId) &&
    ref(a.lotId) &&
    Array.isArray(a.group) &&
    a.group.length > 0 &&
    a.group.length <= 16 &&
    a.group.every(ref) &&
    new Set(a.group).size === a.group.length &&
    natural(a.depart) &&
    natural(a.back) &&
    a.back > a.depart &&
    a.back <= a.depart + 1440 &&
    ['planned', 'outbound', 'visiting', 'returning', 'done', 'missed'].includes(a.phase) &&
    (a.reason === undefined || typeof a.reason === 'string')
  );
}
export function underway(x: Outing) {
  return x.phase !== 'missed' && x.phase !== 'done';
}
function headHome(c: LifeContext, a: Outing) {
  const home=c.s.households[a.householdId]?.homeLotId
  if(!home)return fail('Choose a home first.')
  const away = a.group.filter((id) => {
    const loc = member(c.s, id)?.location;
    return loc?.kind === 'lot' && loc.lotId !== active(c.s).homeLotId;
  });
  if (!away.length) {
    a.phase = 'done';
    return ok;
  }
  const r = c.sim.excursion(c.s,away,home);
  if (r.ok) a.phase = 'returning';
  return r;
}
export function outingCommand(c: LifeContext, a: OutingCommand) {
  const { s } = c,
    j = s.journal!,
    hh = active(s);
  const old = j.outings.find((x) => x.householdId === hh.id);
  if (a.kind === 'returnOuting')
    return old?.phase === 'visiting' ? headHome(c, old) : fail('Wait for the group to arrive.');
  if (a.kind === 'cancelOuting') {
    if (old && old.phase !== 'planned' && underway(old)) return fail('The group is already travelling.');
    j.outings = j.outings.filter((x) => x !== old);
    return ok;
  }
  if (a.kind !== 'outing' || (old && underway(old))) return fail('Finish your current outing first.');
  const trip: Outing = {
    lotId: a.lotId,
    group: [...new Set(a.group)],
    householdId: hh.id,
    depart: a.depart,
    back: a.back,
    phase: 'planned',
  };
  if (!outingValid(trip) || a.depart <= s.clock.minutes || a.depart > s.clock.minutes + 14 * 1440)
    return fail('Choose a future departure and a later return within 24 hours.');
  const lot = s.lots[a.lotId],
    home = s.lots[hh.homeLotId!];
  if (!home || !lot || lot.id === home.id || trip.group.some((id) => !member(s, id)))
    return fail('Choose a place and at least one traveller.');
  if (
    trip.group.some((id) => ['toddler', 'baby'].includes(s.people[id]!.lifeStage)) &&
    !trip.group.some((id) => isCaregiverStage(s.people[id]!.lifeStage))
  )
    return fail('Bring a caregiver for the little ones.');
  const arrive = a.depart + travelMinutes(home, lot);
  if (!lotIsOpen(lot, arrive % 1440)) return fail('The destination is closed at arrival.');
  if (a.back <= arrive) return fail('Allow time for the journey before heading home.');
  j.outings = j.outings.filter((x) => x !== old);
  j.outings.push(trip);
  return ok;
}
export function outingEvent(c: LifeContext, e: GameEvent) {
  if (e.type !== 'travel' || e.what !== 'arrived') return;
  for (const a of c.s.journal!.outings) {
    if (
      !underway(a) ||
      !c.s.households[a.householdId] ||
      !a.group.some((id) => e.personIds.includes(id))
    )
      continue;
    if (a.phase === 'outbound' && a.lotId === e.lotId &&
       a.group.every(id=>c.s.people[id]?.location.kind==='lot'&&c.s.people[id].location.lotId===a.lotId))
       a.phase = 'visiting';
    if (
      a.phase !== 'planned' &&
      e.lotId === c.s.households[a.householdId].homeLotId &&
      a.group.every((id) => {
        const loc = c.s.people[id]?.location;
        return !loc||loc.kind==='lot'&&loc.lotId===e.lotId;
      })
    )
      a.phase = 'done';
  }
}
export function outingTick(c: LifeContext) {
  const { s } = c,
    m = s.clock.minutes;
  for (const a of s.journal!.outings) {
    if (!underway(a) || a.depart > m) continue;
    let reason: string | undefined;
    const family=s.households[a.householdId]
    if(!family?.homeLotId||!s.lots[a.lotId]){
      a.phase='missed'
      a.reason='Destination unavailable.'
      continue
    }
    const here=atVenue(c,a.householdId,a.phase==='planned'?family.homeLotId:a.lotId)
    const moving=activeTrip(s,a.householdId,a.group)
    if (a.phase === 'planned') {
      const r = c.sim.excursion(here.s,a.group, a.lotId);
      if (r.ok) a.phase = 'outbound';
      else reason = r.reason;
    } else if (a.phase === 'visiting' && m >= a.back && !moving) {
      const r = headHome(here, a);
      if (!r.ok) reason = r.reason;
    } else if ((a.phase === 'returning' || a.phase === 'outbound') && !moving)
      reason = 'Trip interrupted.';
    if (reason) {
      a.phase = 'missed';
      a.reason = reason;
      note(c, s.lots[a.lotId]?.name + ' · ' + reason);
    }
  }
}
