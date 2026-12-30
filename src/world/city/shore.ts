import type { WorldState } from '../../core/types';
import { type Point, point, clamp } from '../free/math';
import { BLOCK, BANK, QUAY, ISLAND, cityOf, type Plot, type City } from './blocks';
import { type Passage } from './itinerary';

export const sailKey = (id: string) => 'sail:' + id;
export const voyage = (s: WorldState, h = s.activeHouseholdId) => s.passages?.[sailKey(h)];
export function sailClub(s: WorldState, city = cityOf(s)) {
  return city.plots.get(s.journal?.square?.books.town?.t.site2 || '');
}
// Old charts identify landmarks. They no longer clip the playable water,
// and the survey buoy and weather stations use the very same coordinates.
export const chart = (plot: Plot, x: number, z: number) => point(plot.left + 7.5 + x * 4.5, 179 + z * 5);
export const indexOnChart = (plot: Plot, q: Point) => point((q.x - plot.left - 7.5) / 4.5, (q.z - 179) / 5);
export function safeWater(city: City, q: Point) {
  const margin = 4.2;
  return point(
    clamp(q.x, city.west * BLOCK + margin, city.east * BLOCK - margin),
    clamp(q.z, QUAY + BANK + margin, ISLAND - BANK - margin),
  );
}
export function dockingAt(r: Passage) {
  for (let i = r.stops.length - 1; i >= 0; i--) if (r.stops[i].by === 6) return r.stops[i].at;
  return r.end;
}
