import type { SimCtx } from '../context';
import { transact } from '../../core/state';
import type { WorldState, ScheduledEvent } from '../../core/types';
import { dist, near, point, unit, sub, add, mul, type Point } from '../../world/free/math';
import { BLOCK, cityOf, type City, type Plot } from '../../world/city/blocks';
import { roads, turnCorners } from '../../world/city/pavement';
import {
  pickupBay,
  vehicle,
  CAR,
  VAN,
  type Passage,
  type Stop,
  sample,
  distance,
} from '../../world/city/itinerary';
import { reserve } from './rightOfWay';

export function cabFare(s: WorldState, from: string, to: string, n: number, island = false) {
  const city = cityOf(s),
    a = city.plots.get(from),
    b = city.plots.get(to);
  const base = island ? 18 : 6 + Math.ceil((a && b ? dist(a.curb, b.curb) : 30) / 12);
  return base + 2 * Math.max(0, n - 1);
}

const movingMinutes = (q: Point, p: Point) => Math.max(0.06, dist(q, p) / 17);
function empty(
  s: WorldState,
  id: string,
  code: string,
  from: string,
  to: string,
  points: Point[],
  start: number,
  mode: number,
  dwell = 0,
) {
  const stops: Stop[] = [];
  let at = start;
  for (const q of points) {
    const p = stops.at(-1);
    if (p && near(p, q)) continue;
    if (p) at += movingMinutes(p, q);
    stops.push({ x: q.x, z: q.z, at, by: mode });
  }
  if (stops.length < 2) return;
  if (dwell) stops.push({ ...stops.at(-1)!, at: at + dwell, call: to });
  const r: Passage = {
    id,
    taxi: code,
    mode,
    purpose: 'vehicle',
    from,
    to,
    people: [],
    start,
    stops,
    end: stops.at(-1)!.at,
  };
  const run = reserve(r, Object.values(s.passages || {}));
  (s.passages ??= {})[id] = run;
  return run;
}

// An on-duty driver sets off from a real rank on this side of the water.
// Island plots may be the only property on their road, so a nearby stretch
// of that road can also serve as a rank.
function rank(city: City, stop: Plot, pointAt: Point, inbound: boolean) {
  const map = roads(city, true);
  const plots = [...city.plots.values()].filter(
    (p) => p.island === stop.island && p.id !== stop.id && dist(p.curb, stop.curb) > 8,
  );
  plots.sort((a, b) => dist(a.curb, stop.curb) - dist(b.curb, stop.curb));
  const pool = plots.slice(0, 6).map((p) => ({ id: p.id, q: p.curb }));
  for (const d of [1, -1]) pool.push({ id: stop.id, q: point(stop.curb.x + d * BLOCK * 0.38, stop.curb.z) });
  const routes = pool
    .map(({ id, q }) => {
      const station = map.project(q);
      if (!station) return;
      const path = inbound ? map.path(station.point, pointAt) : map.path(pointAt, station.point);
      if (!path || path.length < 2 || distance(path) < 6) return;
      return { path, id, cost: distance(path) };
    })
    .filter((a) => !!a)
    .sort((a, b) => a.cost - b.cost);
  return routes[0];
}
export function approachCab(s: WorldState, id: string, code: string, lot: string, count: number) {
  const c = cityOf(s),
    place = c.plots.get(lot);
  if (!place) return;
  const lane = roads(c, true).project(place.curb),
    bay = pickupBay(c, place.curb);
  if (!lane || !bay) return;
  const choice = rank(c, place, lane.point, true);
  if (!choice) return;
  const path = turnCorners(choice.path, 1.15);
  const l = path.at(-1)!,
    u = path.at(-2)!;
  const delta = unit(sub(l, u));
  // Ease into the kerb cut, finishing parallel to the street.
  if (dist(l, u) > 5.5) path.splice(path.length - 1, 1, add(l, mul(delta, -5)), add(bay, mul(delta, -1.25)));
  path.push(bay);
  return empty(s, id, code, choice.id, lot, path, s.clock.minutes, count > 4 ? VAN : CAR, 75);
}
export function driveBack(
  s: WorldState,
  id: string,
  code: string,
  lot: string,
  q: Point,
  at: number,
  mode: number,
) {
  const city = cityOf(s),
    place = city.plots.get(lot);
  if (!place) return;
  const choice = rank(city, place, q, false);
  if (!choice) return;
  return empty(s, 'return:' + id, code, lot, choice.id, [q, ...turnCorners(choice.path, 1.15)], at, mode);
}
export function dismissCab(s: WorldState, id: string) {
  const r = s.passages?.[id];
  if (!r?.taxi || r.purpose !== 'vehicle') return;
  delete s.passages![id];
  if (s.clock.minutes < r.start) return;
  const q = sample(r.stops, s.clock.minutes);
  driveBack(s, id, r.taxi, r.to, q, s.clock.minutes, r.mode);
}
export function collectParty(s: WorldState, r: Passage, arrival: string) {
  if (!r.taxi) return;
  const incoming = s.passages?.[arrival];
  const first = r.stops.findIndex((v) => vehicle(v.by));
  if (incoming?.taxi === r.taxi && incoming.purpose === 'vehicle' && first > 0) {
    const at = r.stops[first - 1].at;
    // The empty car gives way to the occupied one at the same kerb on
    // the same simulation quarter. No duplicate driver under the family.
    if (at <= s.clock.minutes) delete s.passages![arrival];
    else {
      const last = { ...incoming.stops.at(-1)!, at };
      incoming.stops = [...incoming.stops.filter((v) => v.at < at), last];
      incoming.end = at;
    }
  }
  const last = r.stops.findLastIndex((v) => vehicle(v.by));
  if (last > 0) {
    const q = r.stops[last];
    driveBack(s, r.id, r.taxi, r.to, q, q.at, q.by);
  }
}

// A single booking covers every seat, including dependent children. Until
// the whole party is ready at a reachable kerb we can still turn back.
export function stopBoarding(s: WorldState, event: ScheduledEvent) {
  const d = event.data;
  if (!d?.pickup || d.boarded || d.taxiRejected) return;
  for (const pid of String(d.personIds).split(',')) {
    const p = s.people[pid];
    if (!p) continue;
    for (const job of p.queue) if (job.data.trip === event.occurrence) job.cancelRequested = true;
    const l = p.location;
    if (
      l.kind === 'offlot' &&
      l.transit &&
      l.lotId === d.lotId &&
      l.boarding &&
      l.boarding.lotId === d.fromLotId
    )
      p.location = { kind: 'lot', ...l.boarding, facing: 0, posture: 'standing' };
  }
  d.taxiRejected = true;
  d.personIds = '';
  event.at = s.clock.minutes;
}
export function readyToBoard(s: WorldState, event: ScheduledEvent, people: string[]) {
  const d = event.data!;
  const ride = s.journal?.taxis[String(d.taxiOwner)];
  if (
    !ride ||
    ride.stage !== 'boarding' ||
    ride.id !== d.pickup ||
    ride.occurrence !== event.occurrence ||
    ride.code !== d.taxi ||
    ride.from !== d.fromLotId ||
    ride.to !== d.lotId ||
    s.clock.minutes > ride.ready + 65 ||
    s.passages?.[ride.id]?.taxi !== ride.code ||
    s.households[ride.owner]?.funds < ride.fare * 100 ||
    people.length !== ride.people.length ||
    !ride.people.every((id) => people.includes(id) && s.people[id]?.householdId === ride.owner)
  )
    return false;
  const trip = s.journal?.coast.trips[ride.owner];
  return (
    !ride.lodging ||
    !!(
      trip &&
      trip.aboard === (ride.lodging === 'home') &&
      trip.lot === (ride.lodging === 'home' ? ride.from : ride.to)
    )
  );
}
export function boardCab(ctx: SimCtx, event: ScheduledEvent, r: Passage) {
  const s = ctx.state,
    d = event.data!,
    j = s.journal!;
  if (d.boarded) return true;
  const ride = j.taxis[String(d.taxiOwner)];
  if (
    !ride ||
    !transact(
      s,
      ctx.events,
      ride.owner,
      -ride.fare * 100,
      'family',
      'Taxi ' + ride.code + ' · ' + s.lots[ride.to].name,
      { occurrence: ride.id },
    ).ok
  )
    return false;
  if (ride.lodging === 'home') delete j.coast.trips[ride.owner];
  else if (ride.lodging) j.coast.trips[ride.owner].aboard = true;
  d.boarded = true;
  delete j.taxis[ride.owner];
  collectParty(s, r, ride.id);
  return true;
}
