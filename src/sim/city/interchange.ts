// Time-dependent stop graph. A stop on the waterfront can have both a
// bus sign and a ferry jetty. Changing platforms includes the actual walk.
import type { WorldState } from '../../core/types';
import type { SimCtx } from '../context';
import { cityOf, doorId } from '../../world/city/blocks';
import { type Station, lineMap } from '../../world/city/lines';
import { tickets, type StreetPoint, type Passage, streetPlan, WALKING } from '../../world/city/itinerary';
import { point, near } from '../../world/free/math';
import { lineJourney, type Intent, type LineChoice } from './boarding';
import { departures } from './services';

type Ride = { board: string; exit: string; line: string; start: number; end: number };
type Label = { stop: string; platform?: Station; at: number; legs: Ride[] };
function walkTime(s: WorldState, a: Station | undefined, b: Station) {
  if (!a || near(a.wait, b.wait)) return 0;
  const path = streetPlan(cityOf(s), {
    from: a.plot,
    to: b.plot,
    mode: WALKING,
    origin: a.wait,
    finish: b.wait,
  });
  return !path ? Infinity : path.reduce((n, q) => n + q.weight, 0) / 4.2;
}
export function connectionsFrom(s: WorldState, board: string, ready = s.clock.minutes, first?: string) {
  board = doorId(s, board);
  const network = lineMap(cityOf(s)),
    todo: Label[] = [{ stop: board, at: ready, legs: [] }];
  const reached = new Map<string, Label>(),
    platforms = new Map<string, number>();
  while (todo.length) {
    todo.sort((a, b) => a.at - b.at || a.legs.length - b.legs.length);
    const top = todo.shift()!;
    const key = top.stop + '/' + (top.platform?.bay.z ?? '');
    if ((platforms.get(key) ?? Infinity) <= top.at) continue;
    platforms.set(key, top.at);
    if (top.legs.length && !reached.has(top.stop) && top.stop !== board) reached.set(top.stop, top);
    if (top.legs.length >= 7) continue;
    const routes = network.connections.get(top.stop) ?? [];
    for (const line of routes) {
      if ((!top.legs.length && first && first !== line.code) || top.legs.at(-1)?.line === line.code) continue;
      const station = line.stations.find((t) => t.id === top.stop);
      if (!station) continue;
      const next = top.at + (top.platform ? 1.85 + walkTime(s, top.platform, station) : 0);
      if (!Number.isFinite(next)) continue;
      const best = new Map<string, Label>();
      for (const { p, exits } of departures(s, line, top.stop, next, 4)) {
        for (const exit of exits) {
          if (exit.id === board || top.legs.some((t) => t.board === exit.id)) continue;
          const destination = line.stations.find((t) => t.id === exit.id);
          if (!destination || (best.get(exit.id)?.at ?? Infinity) <= exit.open) continue;
          const ride = { board: top.stop, exit: exit.id, line: line.code, start: p.close, end: exit.open };
          best.set(exit.id, {
            stop: exit.id,
            platform: destination,
            at: exit.open,
            legs: [...top.legs, ride],
          });
        }
      }
      todo.push(...best.values());
    }
  }
  return reached;
}
export function withTransfers(
  ctx: SimCtx,
  trip: Intent,
  booking: LineChoice,
  gate: { lead?: StreetPoint[]; tail?: StreetPoint[] },
) {
  const route = connectionsFrom(ctx.state, doorId(ctx.state, booking.board), trip.start, booking.line).get(
    doorId(ctx.state, trip.to),
  );
  if (!route) return;
  const rides: Passage[] = [];
  for (const [i, leg] of route.legs.entries()) {
    const last = rides.at(-1);
    const first = !i,
      final = i === route.legs.length - 1;
    const halt = last?.stops.at(-1);
    const part = lineJourney(
      ctx,
      {
        ...trip,
        from: first ? trip.from : leg.board,
        to: final ? trip.to : leg.exit,
        start: last?.end ?? trip.start,
        origin: halt ? point(halt.x, halt.z) : trip.origin,
      },
      { ...leg, handoff: !final },
      { lead: first ? gate.lead : undefined, tail: final ? gate.tail : undefined },
    );
    if (!part) return;
    rides.push(part);
  }
  if (!rides.length) return;
  const stops = rides.flatMap((r, i) => (i && r.start === rides[i - 1].end ? r.stops.slice(1) : r.stops));
  const changes = rides.slice(1).flatMap(tickets);
  return { ...rides[0], to: trip.to, end: rides.at(-1)!.end, stops, changes };
}
