import {internalFloors} from '../world/city/blocks'
import type { WorldState, ScheduledEvent, Lot } from '../core/types';
import {sample} from '../world/city/itinerary'
import type {Passage} from '../world/city/itinerary';
import { formatClock } from '../core/clock';

// Camera preference belongs to this particular occurrence, never the saved world.
const minimised = new WeakSet<ScheduledEvent>();
export function followEvent(trip:ScheduledEvent,show:boolean){
  if(show)minimised.delete(trip);
  else minimised.add(trip);
}
export const following = (trip: ScheduledEvent) => !minimised.has(trip);
const selected = new WeakMap<WorldState, ScheduledEvent>();
// Local camera state is separate from movement orders. Picking a resident
// with a different destination should leave every travel party intact.
export function focusJourney(s: WorldState, id?: string) {
  const view = journey(s);
  if (!view) return;
  const choice = id && view.events.find(e => String(e.data?.personIds ?? e.personId).split(',').includes(id));
  for (const e of view.events) followEvent(e, e === choice);
  if (choice) selected.set(s, choice);
  else selected.delete(s);
}
export function toggleJourney(trip: ScheduledEvent, s?: WorldState) {
  if (s) {
    const route = journey(s);
    if (route && route.events.length > 1) {
      const next = following(trip) ? route.events[route.events.indexOf(trip) + 1] : route.events[0];
      if (next) {
        for(const e of route.events) followEvent(e, e===next);
        selected.set(s, next);
        minimised.delete(next);
        return;
      }
    }
  }
  if (following(trip)) minimised.add(trip);
  else minimised.delete(trip);
}
export function transport(s: WorldState, from: Lot, to: Lot) {
  const j = s.journal,
    h = s.activeHouseholdId;
  const port = j?.square?.books.town?.t.harbour;
  if (port === from.id || port === to.id || [from.id,to.id].includes(j?.square?.books.town?.t.site2||'')) return 4;
  if (j?.coast.lots.some((id) => id === from.id || id === to.id)) return 4;
  const city = j?.city;
  if(internalFloors(s,from.id,to.id))return 5;
  return city?.vehicles[h] || 0;
}
// The normal journey UI follows people going to work too. A stable identity
// keeps the selected trip and the minimised state across rendered frames.
const commutes=new WeakMap<Passage,ScheduledEvent>();
function forPassage(s:WorldState,r:Passage){
  const current=commutes.get(r);
  if(current)return current;
  const event:ScheduledEvent={
    kind:'custom',occurrence:r.id,at:r.end,personId:r.people[0],householdId:s.activeHouseholdId,
    data:{personIds:r.people.join(','),fromLotId:r.from,lotId:r.to,mode:r.mode,start:r.start}
  };
  commutes.set(r,event);
  return event;
}
export function journey(s: WorldState) {
  const ch = s.journal?.chapters,
    h = s.activeHouseholdId;
  const events = (s.schedule || []).filter((e) => e.kind === 'travelArrive' && e.at > s.clock.minutes &&
    String(e.data?.personIds).split(',').some(id => s.people[id]?.householdId===h));
  const rides = ch?.rides.filter((r) => r.householdId === h && r.at > s.clock.minutes) || [];
  const together = (a: ScheduledEvent, b: ScheduledEvent) =>
    a.data?.leg === b.data?.leg &&
    a.at === b.at &&
    a.data?.mode === b.data?.mode &&
    a.data?.fromLotId === b.data?.fromLotId &&
    a.data?.lotId === b.data?.lotId;
  for (const trip of [ch?.camps[h]?.paddle, ...rides, ch?.weeks[h]?.pickup?.route]) {
    if (trip && trip.at > s.clock.minutes && (!trip.data?.leg || !events.some((e) => together(trip, e))))
      events.push(trip);
  }
  for(const r of Object.values(s.passages??{})){
    if(r.end<=s.clock.minutes||!['job','return','paddle'].includes(r.purpose)
      ||!r.people.some(id=>s.people[id]?.householdId===h)||events.some(e=>e.occurrence===r.id))continue;
    events.push(forPassage(s,r));
  }
  const event = events.find((e) => e === selected.get(s)) ||
    events.find(e=>!e.data?.background) || events[0];
  if (!event?.data) return;
  const d = event.data,
    from = s.lots[String(d.fromLotId)] || s.lots[s.activeLotId],
    to = s.lots[String(d.lotId)];
  if (!from || !to) return;
  const passengers = d.leg ? rides.filter((r) => together(r, event)) : [event];
  const people = passengers
    .flatMap((r) => String(r.data?.personIds).split(','))
    .map((id) => s.people[id])
    .filter(
      (p) =>
        p &&
        (event.kind === 'custom' ||
          (p.location.kind === 'offlot'
            ? p.location.transit && p.location.lotId === to.id
            : p.queue.some((a) => a.data?.trip === event.occurrence && !a.cancelRequested))),
    );
  if (!people.length) return;
  // Version 15 saves have the departure minute in the occurrence key.
  const at = Number(d.start ?? event.occurrence.split(':').at(-1));
  const start = Number.isFinite(at) && at < event.at ? at : event.at - 20;
  const cab=d.taxi&&s.passages?.[event.occurrence]
  const mode = cab&&typeof cab==='object'?sample(cab.stops,s.clock.minutes).by:
    typeof d.mode === 'number' && Number.isInteger(d.mode) && d.mode >= 0 && d.mode <= 7
      ? d.mode
      : transport(s, from, to);
  const duration = event.at - start,
    progress = Math.max(0, Math.min(1, (s.clock.minutes - start) / duration));
  const a = from.map || { x: 0, y: 0 },
    b = to.map || { x: 100, y: 100 };
  return {
    event,
    events,
    from,
    to,
    people,
    mode,
    start,
    duration,
    progress,
    bikes: !!d.bikes,
    arrival: formatClock(event.at),
    x: a.x + (b.x - a.x) * progress,
    y: a.y + (b.y - a.y) * progress,
  };
}
export const routeModes = [
  'Till fots|Walk',
  'Buss|Bus',
  'Cykel|Bike',
  'Bil|Car',
  'Färja|Ferry',
  'Trappa|Stairs',
  'Kanot|Canoe',
  'Skåpbil|Van',
];
