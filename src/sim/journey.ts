import type { WorldState, ScheduledEvent, Lot } from '../core/types';
import { formatClock } from '../core/clock';

// Camera preference belongs to this particular occurrence, never the saved world.
const minimised = new WeakSet<ScheduledEvent>();
export const following = (trip: ScheduledEvent) => !minimised.has(trip);
export function toggleJourney(trip: ScheduledEvent) {
  if (following(trip)) minimised.add(trip);
  else minimised.delete(trip);
}
export function transport(s: WorldState, from: Lot, to: Lot) {
  const j = s.journal,
    h = s.activeHouseholdId;
  if (j?.coast.lots.some((id) => id === from.id || id === to.id)) return 4;
  const city = j?.city;
  if (
    city?.cellars[from.id] === to.id ||
    city?.cellars[to.id] === from.id ||
    city?.apartments[from.id]?.includes(to.id) ||
    city?.apartments[to.id]?.includes(from.id)
  )
    return 5;
  return city?.vehicles[h] || 0;
}
export function journey(s: WorldState) {
  const ch=s.journal?.chapters, h=s.activeHouseholdId
  const special=ch?.camps[h]?.paddle||ch?.weeks[h]?.pickup?.route
  const event = s.schedule?.find((e) => e.kind === 'travelArrive' && e.at > s.clock.minutes) || (special&&special.at>s.clock.minutes?special:undefined);
  if (!event?.data) return;
  const d = event.data,
    from = s.lots[String(d.fromLotId)] || s.lots[s.activeLotId],
    to = s.lots[String(d.lotId)];
  if (!from || !to) return;
  const people = String(d.personIds)
    .split(',')
    .map((id) => s.people[id])
    .filter(
      (p) =>
        p && (event.kind==='custom' ||
        (p.location.kind === 'offlot'
          ? p.location.transit && p.location.lotId === to.id
          : p.queue.some((a) => a.data?.trip === event.occurrence && !a.cancelRequested))),
    );
  if (!people.length) return;
  // Version 15 saves have the departure minute in the occurrence key.
  const at = Number(d.start ?? event.occurrence.split(':').at(-1));
  const start = Number.isFinite(at) && at < event.at ? at : event.at - 20;
  const mode =
    typeof d.mode === 'number' && Number.isInteger(d.mode) && d.mode >= 0 && d.mode <= 5
      ? d.mode
      : transport(s, from, to);
  const duration = event.at - start,
    progress = Math.max(0, Math.min(1, (s.clock.minutes - start) / duration));
  const a = from.map || { x: 0, y: 0 },
    b = to.map || { x: 100, y: 100 };
  return {
    event,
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
];
