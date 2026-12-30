import type { WorldState, ScheduledEvent } from '../../core/types';
import { cityOf } from '../../world/city/blocks';
import { sample } from '../../world/city/itinerary';
import { sub, unit, dist } from '../../world/free/math';

// Sort the next choices by the current heading on the actual pavement.
// A pause at a zebra crossing has the direction of the next walking leg.
export function nearby(s: WorldState, event: ScheduledEvent) {
  const city = cityOf(s),
    from = city.plots.get(String(event.data?.fromLotId)),
    to = city.plots.get(String(event.data?.lotId));
  if (!from || !to) return [];
  const route = s.passages?.[event.occurrence];
  const at = route && sample(route.stops, s.clock.minutes);
  const q = at ?? from.curb;
  const d = at?.direction ?? unit(sub(to.curb, from.curb));
  const sites = [...city.plots.values()].filter(
    (p) => !p.lot.buildSiteFor && p.island === from.island && p.id !== s.journal?.chapters.school,
  );
  const ranked = sites
    .map((p) => {
      const v = sub(p.curb, q),
        distance = dist(p.curb, q);
      return { p, distance, front: v.x * d.x + v.z * d.z, side: v.z * d.x - v.x * d.z };
    })
    .sort((a, b) => a.distance - b.distance || a.p.id.localeCompare(b.p.id));
  const close = ranked.shift();
  const towards = (side: number) => {
    const score = (r: (typeof ranked)[number]) =>
      r.distance - Math.max(0, r.front) * 0.21 + Math.max(0, -r.front) * 0.5;
    return ranked.filter((r) => side * r.side > 0.04).sort((a, b) => score(a) - score(b))[0]?.p.lot;
  };
  return [towards(-1), close?.p.lot, towards(1)];
}
