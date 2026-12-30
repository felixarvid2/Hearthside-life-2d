import type { WorldState } from '../../core/types';
import type { SimCtx } from '../context';
import { sharedLine, calls, type Station } from '../../world/city/lines';
import { cityOf, type Plot } from '../../world/city/blocks';
import { type Point, point, near } from '../../world/free/math';
import {
  WALKING,
  BUS,
  FERRY,
  type Stop,
  type Passage,
  type Target,
  streetPlan,
  timePlan,
  type StreetPoint,
} from '../../world/city/itinerary';
import { dispatch, departures } from './services';
import { conflict, reserve } from './rightOfWay';

export type LineChoice = { board: string; line: string };
export type Intent = {
  id: string;
  people: string[];
  from: string;
  to: string;
  start: number;
  origin?: Point;
  target?: Target;
};
type Gate = { lead?: StreetPoint[]; tail?: StreetPoint[] };
const quarter = (t: number) => Math.ceil(t * 4) / 4;
const waiting = (q: Station, index: number) =>
  point(q.wait.x + (index % 2 ? -1 : 1) * Math.ceil(index * 0.5) * 0.8, q.wait.z);
function walk(
  s: WorldState,
  trip: Intent,
  from: Plot,
  to: Plot,
  start: number,
  origin: Point | undefined,
  finish: Point | undefined,
  gate: Gate,
  except?: string,
) {
  const plan = streetPlan(cityOf(s), { from, to, mode: WALKING, origin, finish, ...gate });
  if (!plan) return;
  const duration = plan.reduce((sum, w) => sum + w.weight, 0) / 4.2;
  const end = quarter(start + Math.max(0.25, duration));
  const route: Passage = {
    id: trip.id,
    people: trip.people,
    from: from.id,
    to: to.id,
    start,
    end,
    mode: WALKING,
    purpose: 'journey',
    stops: timePlan(plan, start, end),
  };
  const traffic = Object.values(s.passages ?? {}).filter((r) => r.id !== except && r.id !== trip.id);
  return reserve(route, traffic);
}
export function lineJourney(ctx: SimCtx, trip: Intent, booking: LineChoice, gate: Gate) {
  const s = ctx.state,
    city = cityOf(s);
  const connection = sharedLine(s, booking.board, trip.to, booking.line);
  const from = city.plots.get(trip.from);
  if (!connection || !from) return;
  const { line, origin: station, dest } = connection;
  if (station.plot.island !== from.island) return;
  const first = walk(s, trip, from, station.plot, trip.start, trip.origin, waiting(station, 0), {
    lead: gate.lead,
  });
  if (!first) return;
  const earliest = first.end + 1;
  const known = new Set<string>();
  for (const offer of departures(s, line, station.id, earliest, 9)) {
    if (!offer.exits.some((q) => q.id === dest.id)) continue;
    const run = dispatch(s, line, offer.run.publicRun!.departure, true);
    if (!run || known.has(run.id)) continue;
    known.add(run.id);
    const visits = calls(run);
    const leave = visits.find((v) => v.id === station.id && v.close >= earliest);
    const arrive = leave && visits.find((v) => v.id === dest.id && v.open > leave.close);
    if (!leave || !arrive) continue;
    const booked = Object.values(s.passages ?? {}).filter(
      (p) => p.ticket?.run === run.id && p.ticket.start < arrive.open && p.ticket.end > leave.close,
    );
    const occupied = booked.reduce((n, p) => p.people.length + n, 0);
    if (occupied + trip.people.length > (line.mode === BUS ? 10 : 14)) continue;
    const wait = waiting(station, Math.max(0, booked.filter((p) => p.ticket?.board === station.id).length));
    const boarding = near(wait, station.wait)
      ? first
      : walk(s, trip, from, station.plot, trip.start, trip.origin, wait, { lead: gate.lead }, run.id);
    if (!boarding || boarding.end + 0.82 > leave.close) continue;
    const access = dest.wait;
    const finish = walk(
      s,
      trip,
      dest.plot,
      dest.plot,
      arrive.open + 0.68,
      access,
      undefined,
      { tail: gate.tail },
      run.id,
    );
    if (!finish) continue;
    // The bus stops for 1.75 minutes. Walking right up to its door takes
    // place while the vehicle is stationary. Store exactly the same vertices
    // and times as the host vehicle for the whole occupied section.
    const start = leave.close - 0.14,
      end = arrive.open + 0.09;
    const door = run.stops[leave.index],
      exit = run.stops[arrive.index];
    const stops: Stop[] = [
      ...boarding.stops,
      { ...wait, by: WALKING, at: leave.close - 0.72 },
      { x: door.x, z: door.z, by: WALKING, at: start },
      ...run.stops.slice(leave.index, arrive.index).map((q) => ({ x: q.x, z: q.z, at: q.at, by: q.by })),
      { x: exit.x, z: exit.z, by: line.mode, at: end },
      { ...access, by: WALKING, at: arrive.open + 0.68 },
    ];
    // A crossing can delay alighting. Remain on the pavement until
    // the path through the front gate becomes free.
    if (finish.start > stops.at(-1)!.at) stops.push(...finish.stops);
    else stops.push(...finish.stops.slice(1));
    const rider: Passage = {
      id: trip.id,
      from: trip.from,
      to: dest.id,
      people: trip.people,
      purpose: 'journey',
      start: boarding.start,
      end: finish.end,
      mode: line.mode,
      stops,
      ticket: { line: line.code, run: run.id, start, end, board: station.id, exit: dest.id },
      ...(trip.target ? { target: trip.target } : {}),
    };
    if (
      Object.values(s.passages ?? {}).some(
        (r) =>
          r.id !== rider.id &&
          r.id !== run.id &&
          r.ticket?.run !== run.id &&
          !r.people.some((id) => trip.people.includes(id)) &&
          conflict(rider, r),
      )
    )
      continue;
    return rider;
  }
}
