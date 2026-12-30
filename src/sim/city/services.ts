import type { WorldState } from '../../core/types';
import type { SimCtx } from '../context';
import { type Line, lineMap, calls } from '../../world/city/lines';
import { cityOf, doorId, type City } from '../../world/city/blocks';
import { vehicle, waterborne, type Passage } from '../../world/city/itinerary';
import { reserve } from './rightOfWay';

const calendar = new WeakMap<WorldState, { now: number; city: City; crowd: number }>();
export const runId = (line: Line, departure: number) => 'run:' + line.code + ':' + departure;

export function schedule(line: Line, lo: number, hi: number, crowd = 1) {
  const interval = line.interval;
  const first = Math.max(
    line.offset,
    Math.ceil(
      (lo - line.offset - (line.service === 'traffic' && crowd === 2 ? interval / 2 : 0)) / interval,
    ) *
      interval +
      line.offset,
  );
  const result: number[] = [];
  const car = line.service === 'traffic';
  if (!crowd && car) return result;
  for (let at = first; at <= hi; at += interval) {
    const t = at % 1440;
    if (car && (t < 320 || t >= 1380) && (at - line.offset) % (interval * 3)) continue;
    if (line.service === 'post' && (t < 365 || t > 1130)) continue;
    if (
      (line.service === 'bus' || line.service === 'ferry') &&
      (t < 300 || t >= 1390) &&
      (at - line.offset) % (interval * 3)
    )
      continue;
    if (at >= lo) result.push(at);
    if (
      crowd === 2 &&
      car &&
      ((t > 400 && t < 600) || (t > 930 && t < 1140)) &&
      at + interval / 2 >= lo &&
      at + interval / 2 <= hi
    )
      result.push(at + interval / 2);
  }
  return result;
}
export function geometry(line: Line, departure: number): Passage {
  const stops = line.path.map((q) => ({ ...q, at: departure + q.at }));
  return {
    id: runId(line, departure),
    purpose: 'vehicle',
    people: [],
    from: line.stations[0].id,
    to: line.stations.at(-1)!.id,
    mode: line.mode,
    start: departure,
    end: departure + line.minutes,
    stops,
    publicRun: { service: line.service, line: line.code, departure },
  };
}
// Service vertices and dwell periods live alongside personal journeys. A
// traveller boards an already allocated run, so boarding cannot move the bus.
export function dispatch(s: WorldState, line: Line, at: number, booked = false) {
  const runs = (s.passages ??= {});
  const prev = runs[runId(line, at)];
  if (prev?.publicRun) return prev;
  const trip = geometry(line, at);
  const traffic = Object.values(runs).filter((p) => p.end > at);
  const ready = reserve(trip, traffic);
  if (!booked && ready.start - at > Math.min(line.interval * 0.79, 13)) return;
  if (ready.end <= s.clock.minutes) return;
  runs[ready.id] = ready;
  return ready;
}
export function operate(s: WorldState) {
  const now = s.clock.minutes,
    prev = calendar.get(s);
  if (prev && now >= prev.now && now - prev.now < 1 && !Number.isInteger(now)) return;
  const city = cityOf(s),
    crowd = s.journal?.village.crowd ?? 1;
  if (prev && prev.city === city && prev.now === now && prev.crowd === crowd) return;
  calendar.set(s, { now, city, crowd });
  // Restore a running town on a new save or a large jump in the clock.
  // Loading a save with recorded runs preserves their exact junction delays.
  const resume = !prev && Object.values(s.passages ?? {}).some((p) => p.publicRun);
  const boot = !resume && (!prev || now < prev.now || now - prev.now > 12);
  const pending: { line: Line; at: number }[] = [];
  for (const line of lineMap(city).list) {
    if (resume) continue;
    const low = boot ? now - line.minutes + 0.01 : prev!.now + 0.01;
    for (const at of schedule(line, low, now, crowd)) pending.push({ line, at });
  }
  pending.sort((a, b) => a.at - b.at || a.line.code.localeCompare(b.line.code));
  for (const { line, at } of pending) dispatch(s, line, at);
}
// Upcoming services include the already delayed run and the next scheduled
// one. The final gate choice is re-checked when a person reaches the street.
export function departures(s: WorldState, line: Line, station: string, ready = s.clock.minutes, count = 3) {
  station = doorId(s, station);
  const id = runId;
  const runs = s.passages ?? {};
  const result = Object.values(runs).filter((r) => r.publicRun?.line === line.code && r.end > ready);
  const hi = ready + Math.max(3, count + 1) * line.interval * 3;
  for (const at of schedule(line, s.clock.minutes + 0.01, hi)) {
    if (runs[id(line, at)]) continue;
    result.push(geometry(line, at));
  }
  return result
    .flatMap((run) => {
      const stops = calls(run);
      return stops.flatMap((p, i) => {
        if (p.id !== station || p.close < ready) return [];
        const set = new Set([p.id]);
        const exits = stops.slice(i + 1).filter((d) => {
          if (set.has(d.id) || !s.lots[d.id]) return false;
          set.add(d.id);
          return true;
        });
        return exits.length ? [{ run, p, exits }] : [];
      });
    })
    .sort((a, b) => a.p.close - b.p.close)
    .slice(0, count);
}
