import type { WorldState } from '../../core/types';
import { BLOCK, LANE, WALK, doorId, BANK, QUAY, ISLAND, cityOf, type City, type Plot } from './blocks';
import { BUS, FERRY, CAR, VAN, legAt, type Stop, type Passage, type PublicRun } from './itinerary';
import { type Point, point, near, dist, clamp } from '../free/math';
import { roads, turnCorners } from './pavement';

export type Station = { id: string; plot: Plot; bay: Point; sign: Point; wait: Point };
export type Line = {
  code: string;
  mode: number;
  service: PublicRun['service'];
  stations: Station[];
  path: Stop[];
  minutes: number;
  offset: number;
  interval: number;
};
type Lines = { list: Line[]; stops: Map<string, Station>; connections: Map<string, Line[]> };
const routes = new WeakMap<City, Lines>();
const mid = (plot: Plot) =>
  point(Math.max(plot.left + 9, Math.min(plot.east - 9, plot.curb.x - 4.45)), plot.front - WALK);
export function stopFor(plot: Plot): Station {
  const centre = mid(plot);
  return {
    id: plot.id,
    plot,
    bay: point(centre.x, plot.front - LANE),
    sign: point(centre.x - 1.6, plot.front - 4.71),
    wait: point(centre.x, plot.front - 4.22),
  };
}
const docks = (a: Station, b: Station): Station[] =>
  [a, b].map(({ plot }, index) => {
    const x = (plot.col + 0.5) * BLOCK,
      z = index ? ISLAND : QUAY,
      d = index ? -1 : 1;
    return {
      id: plot.id,
      plot,
      bay: point(x, z + (BANK + 5.23) * d),
      sign: point(x + 2.7, z + 4.75 * d),
      wait: point(x, z + (BANK + 1) * d),
    };
  });
function slim(points: Point[]) {
  const out: Point[] = [];
  for (const p of points) {
    const l = out.at(-2),
      r = out.at(-1);
    if (
      l &&
      r &&
      ((l.x === r.x && p.x === l.x) || (l.z === r.z && l.z === p.z)) &&
      (p.x - r.x) * (r.x - l.x) + (p.z - r.z) * (r.z - l.z) >= 0
    )
      out.pop();
    out.push(p);
  }
  return out;
}
function makeLine(
  city: City,
  code: string,
  service: PublicRun['service'],
  stations: Station[],
  offset: number,
  interval: number,
) {
  const stops: Stop[] = [];
  const first = stations[0],
    last = stations.at(-1);
  if (!first || !last) return;
  const sea = service === 'ferry',
    mail = service === 'post' || service === 'lorries',
    bus = service === 'bus';
  const mode = sea ? FERRY : bus ? BUS : mail ? VAN : CAR;
  const speed = sea ? 13 : bus ? 24 : mail ? 23 : 27;
  const direction = code.includes('<') ? 1 : -1;
  const start = point(
    (direction < 0 ? city.east + 0.92 : city.west - 0.92) * BLOCK,
    sea ? QUAY + 0.57 * BLOCK : first.plot.front + direction * LANE,
  );
  const finish = point(
    (direction < 0 ? city.west - 0.92 : city.east + 0.92) * BLOCK,
    sea ? QUAY + 0.4 * BLOCK : last.plot.front + direction * LANE,
  );
  const move = (q: Point, call?: string) => {
    const prev = stops.at(-1);
    if (prev && near(q, prev)) return;
    const at = prev ? prev.at + dist(prev, q) / speed : 0;
    stops.push({ ...point(q.x, q.z), by: mode, at, ...(call ? { call } : {}) });
  };
  move(start);
  const drive = (to: Point) => {
    const path = roads(city, true).path(stops.at(-1)!, to);
    if (!path) return false;
    for (const p of turnCorners(slim(path), 1.12)) move(p);
    return true;
  };
  // Board on the kerb side of a westbound vehicle. A second circuit
  // means that every stop on a line can reach every other one.
  const itinerary =
    service === 'traffic' ? [] : bus || sea ? [...stations, ...stations.slice(0, -1)] : stations;
  for (const station of itinerary) {
    const dest = station.bay;
    if (sea) {
      const north = dest.z < (QUAY + ISLAND) / 2;
      move(point(dest.x + 4, north ? QUAY + 16 : ISLAND - 16));
      move(dest);
    } else if (!drive(dest)) return;
    const at = stops.at(-1)!.at + (sea ? 3 : mail ? 2 : 1.75);
    stops.push({ x: dest.x, z: dest.z, at, by: mode, call: station.id });
    if (sea) move(point(dest.x - 4, dest.z + Math.sign(QUAY + BLOCK / 2 - dest.z) * 4));
  }
  if (sea) move(finish);
  else if (!drive(finish)) return;
  const minutes = Math.ceil(stops.at(-1)!.at * 4) / 4;
  stops.at(-1)!.at = minutes;
  return { code, mode, service, stations, path: stops, minutes, interval, offset };
}
function build(city: City): Lines {
  const connections = new Map<string, Line[]>(),
    stops = new Map<string, Station>();
  const list: Line[] = [];
  const add = (line?: Line) => {
    if (!line) return;
    list.push(line);
    if (line.mode === BUS || line.mode === FERRY) {
      for (const q of line.stations) {
        const existing = connections.get(q.id) ?? [];
        existing.push(line);
        connections.set(q.id, existing);
      }
    }
  };
  const groups = new Map<number, Station[]>();
  for (const p of city.plots.values()) {
    if (p.root || p.lot.buildSiteFor) continue;
    const stop = stopFor(p),
      group = p.front;
    stops.set(p.id, stop);
    const candidates = groups.get(group) ?? [];
    candidates.push(stop);
    groups.set(group, candidates);
  }
  const byRow = [...groups].sort(([a], [b]) => a - b);
  let index = 0;

  const band = (row: Station[], group: number) => {
    if (row.length < 2) return;
    const band = ++index;
    const ordinal = row[0].plot.front / BLOCK;
    const code =
      'B' + (ordinal > 0 ? ordinal : 'N' + (1 - ordinal)) + (group ? String.fromCharCode(65 + group) : '');
    add(makeLine(city, code, 'bus', row, band * 7, 30));
  };
  for (const [z, sites] of byRow) {
    sites.sort((a, b) => b.bay.x - a.bay.x);
    add(makeLine(city, 'P' + z, 'post', sites, 17 + (Math.abs(z / BLOCK) % 8) * 11, 360));
    if (sites.length === 1) continue;
    const n = Math.ceil(sites.length / 7),
      size = Math.ceil(sites.length / n);
    for (let i = 0; i < sites.length; i += size) {
      const part = sites.slice(i, i + size);
      if (i) part.unshift(sites[i - 1]);
      band(part, i / size);
    }
    const mid = sites[Math.floor(sites.length * 0.5)];
    if (z <= QUAY) {
      add(makeLine(city, 'C' + z, 'traffic', [mid], index * 5, 18));
      add(makeLine(city, 'C<' + z, 'traffic', [mid], index * 9 + 3, 18));
    }
  }
  for (const island of [false, true]) {
    const taken = new Set<string>();
    const rows = byRow.filter(([z]) => z > QUAY === island);
    const centres: Station[] = [];
    for (const [, sites] of rows) {
      const hub = sites.find((p) => p.plot.lot.venueType === 'market') ?? sites[Math.floor(sites.length / 2)];
      if (!taken.has(hub.id)) centres.push(hub);
      taken.add(hub.id);
    }
    if (centres.length >= 2) {
      const line = makeLine(city, island ? 'B0S' : 'B0', 'bus', centres, 11, 45);
      if (line) add(line);
    }
  }
  const land = [...stops.values()]
    .filter((s) => !s.plot.island)
    .sort((a, b) => b.plot.front - a.plot.front || Math.abs(a.plot.col - 2) - Math.abs(b.plot.col - 2));
  const islands = [...stops.values()].filter((s) => s.plot.island).sort((a, b) => a.plot.back - b.plot.back);
  if (land.length && islands.length) {
    // A pier is a departure point in its own right. The dry transfer
    // at either end still follows the public paths to the door.
    for (let i = 0; i < Math.min(3, islands.length); i++) {
      const home = land.find((p) => p.plot.front === QUAY && p.plot.col === islands[i].plot.col) ?? land[0];
      add(makeLine(city, 'F' + (i + 1), 'ferry', docks(home, islands[i]), 9 + i * 11, 35));
    }
  }
  for (const p of city.plots.values())
    if (p.root) {
      const l = connections.get(p.root),
        q = stops.get(p.root);
      if (l) connections.set(p.id, l);
      if (q) stops.set(p.id, q);
    }
  return { list, stops, connections };
}
export function lineMap(city: City) {
  let result = routes.get(city);
  if (!result) {
    result = build(city);
    routes.set(city, result);
  }
  return result;
}
export function calls(run: Passage) {
  const result: { id: string; open: number; close: number; index: number }[] = [];
  for (let i = 1; i < run.stops.length; i++) {
    const end = run.stops[i];
    if (!end.call || end.call === run.stops[i - 1].call || !near(end, run.stops[i - 1])) continue;
    result.push({ id: end.call, open: run.stops[i - 1].at, close: end.at, index: i });
  }
  return result;
}
export function nextRuns(s: WorldState, stop: string, mode = BUS) {
  stop = doorId(s, stop);
  const list = Object.values(s.passages ?? {}).filter(
    (r) => !!r.publicRun && r.mode === mode && r.end > s.clock.minutes,
  );
  return list
    .flatMap((run) => {
      const points = calls(run);
      const picked = new Set<string>();
      return points.flatMap((p, i) => {
        if (p.close <= s.clock.minutes || p.id !== stop) return [];
        return points.slice(i + 1).flatMap((q) => {
          if (picked.has(q.id) || q.id === stop || !s.lots[q.id]) return [];
          picked.add(q.id);
          return [{ run, p, q }];
        });
      });
    })
    .sort((a, b) => a.p.close - b.p.close || a.q.open - b.q.open);
}
export function sharedLine(s: WorldState, start: string, end: string, code: string) {
  start = doorId(s, start);
  end = doorId(s, end);
  const lines = lineMap(cityOf(s)).connections.get(start);
  const line = lines?.find((l) => l.code === code && l.stations.some((p) => p.id === end));
  if (!line || start === end) return;
  const origin = line.stations.find((a) => a.id === start)!,
    dest = line.stations.find((a) => a.id === end)!;
  return { line, origin, dest };
}
