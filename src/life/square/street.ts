import type { WorldState, ScheduledEvent } from '../../core/types';
export function street(s: WorldState) {
  const j = s.journal!;
  return Object.values(s.lots)
    .filter(
      (l) =>
        !l.buildSiteFor &&
        !j.coast.lots.includes(l.id) &&
        l.id !== j.chapters.island &&
        l.id !== j.chapters.school &&
        l.id !== j.square?.books.town?.t.site2 &&
        l.id !== j.square?.books.town?.t.harbour,
    )
    .sort(
      (a, b) =>
        (a.map?.x || 0) - (b.map?.x || 0) || (a.map?.y || 0) - (b.map?.y || 0) || a.id.localeCompare(b.id),
    );
}
export function position(s: WorldState, e: ScheduledEvent, sub = 0) {
  const d = e.data!,
    road = street(s),
    start = Number(d.start);
  const x =
    typeof d.street === 'number'
      ? d.street
      : Math.max(
          0,
          road.findIndex((l) => l.id === d.fromLotId),
        );
  const end = road.findIndex((l) => l.id === d.lotId);
  const f = Math.max(0, Math.min(1, (s.clock.minutes + sub - start) / Math.max(1, e.at - start)));
  return { x: x + (end - x) * f, road, dir: end >= x ? 1 : -1 };
}
export function nearby(s: WorldState, e: ScheduledEvent) {
  const { road, x } = position(s, e);
  return [road[Math.ceil(x - 0.01) - 1], road[Math.round(x)], road[Math.floor(x + 0.01) + 1]];
}
