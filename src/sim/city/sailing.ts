import type { Person, WorldState } from '../../core/types';
import { addFeed } from '../../core/state';
import { isAdult } from '../../core/relations';
import type { SimCtx } from '../context';
import { takeOffLot } from '../places';
import { currentWeather } from '../weather';
import { type Point, point, dist, mix, clamp } from '../../world/free/math';
import { WALK, BANK, ISLAND, cityOf, keepAddresses } from '../../world/city/blocks';
import {
  type Passage,
  type Stop,
  type StreetPoint,
  sample,
  CANOE,
  WALKING,
  quayX,
} from '../../world/city/itinerary';
import { roads, turnCorners } from '../../world/city/pavement';
import { chart, indexOnChart, voyage, sailClub, sailKey, safeWater } from '../../world/city/shore';
import { exitPath, attach, passageFor } from './connections';
import { reserve, conflict } from './rightOfWay';

export type HelmInput = 'board' | 'dock' | 'course' | 'north' | 'south' | 'east' | 'west';
const danger = (s: WorldState) =>
  Math.floor(s.clock.minutes / 1440) % 3 === 1 && ['rain', 'snow'].includes(currentWeather(s));
// Close-hauled sailing is slower, but the boat is fitted with a small
// auxiliary motor for docking and for a recall in stormy weather.
function speed(s: WorldState, a: Point, b: Point) {
  const wind = Math.floor(s.clock.minutes / 240) + s.seed;
  const from = Math.cos(wind) * (b.x - a.x) + Math.sin(wind) * (b.z - a.z);
  return danger(s) ? 3.9 : 3.85 + (0.93 * from) / (dist(a, b) || 1);
}
export function steer(ctx: SimCtx, p: Person, input: HelmInput, q?: Point) {
  const s = ctx.state,
    owner = p.householdId,
    books = s.journal?.square.books,
    b = books?.[owner];
  if (!b || !s.households[owner]) return false;
  keepAddresses(s);
  const city = cityOf(s),
    plot = sailClub(s, city);
  if (!plot) return false;
  const old = voyage(s, owner),
    home = input === 'dock',
    board = input === 'board';
  if ((!home && danger(s)) || (home && !old) || (board && old) || old?.helm?.returning) return false;
  if (input === 'course' && (!q || !Number.isFinite(q.x) || !Number.isFinite(q.z))) return false;
  const pilot = old?.people[0] && s.people[old.people[0]];
  if (pilot && p !== pilot && !isAdult(p)) return false;
  const origin = p.location;
  if (
    board &&
    ((!isAdult(p) && p.lifeStage !== 'teen') ||
      origin.kind !== 'lot' ||
      origin.lotId !== plot.id ||
      p.queue.length ||
      passageFor(s, p.id) ||
      s.journal?.chapters?.jobs.some((j) => j.who.includes(p.id)))
  )
    return false;
  const start = ctx.now,
    crew = old ? old.people : board ? [p.id] : [],
    id = sailKey(owner);
  const base = old?.helm?.goal || chart(plot, b.n.boatX || 0, b.n.boatY || 0);
  const goal = safeWater(
    city,
    input === 'course'
      ? q!
      : point(
          base.x + (input === 'west' ? -4.5 : input === 'east' ? 4.5 : 0),
          base.z + (input === 'north' ? -5 : input === 'south' ? 5 : 0),
        ),
  );
  const port = quayX(plot.curb.x),
    gate = point(port, ISLAND - WALK),
    pier = point(port, ISLAND - BANK - 1.6),
    launch = point(port, ISLAND - BANK - 4.3);
  const stairs = crew.length ? roads(city).path(plot.curb, gate) : [];
  if (!stairs) return false;
  const access = turnCorners(stairs, 0.18);
  const current = old && sample(old.stops, start);
  const underway = current?.by === CANOE;
  if (old && current && !underway && old.stops.slice(0, current.leg).some((t) => t.by === CANOE))
    return false;
  const walkOut=board && origin.kind==='lot'?exitPath(ctx,plot,origin):undefined;
  const walkIn=exitPath(ctx,plot).reverse();
  if(walkOut?.length===0 || !walkIn.length)return false;
  const first = current || walkOut?.[0] || pier;
  const traffic = Object.values(s.passages || {}).filter((r) => r !== old);
  // A turn across an approaching ferry might be unsafe now. Keep the
  // collision-free portion of the old course until a turn is possible.
  const fit = (coast: number) => {
    const stops: Stop[] = [
      {
        x: first.x,
        z: first.z,
        height: (first as StreetPoint).height ?? 0,
        at: start,
        by: current?.by ?? (crew.length ? WALKING : CANOE),
      },
    ];
    const last = () => stops.at(-1)!;
    const go = (a: StreetPoint, by = 0, delay = 0) => {
      const u = last();
      const d = Math.hypot(dist(u, a), ((a.height || 0) - (u.height || 0)) * 1.6);
      if (d < 0.00001 && !delay) return;
      const span = d / (by === CANOE ? speed(s, u, a) : 8.3) + delay;
      stops.push({ x: a.x, z: a.z, by, at: u.at + span, ...(a.height ? { height: a.height } : {}) });
    };
    const walk = (path: StreetPoint[]) => {
      for (const t of path) go(t);
    };
    if (old && current && coast) {
      const until = start + coast;
      if (until >= old.end || sample(old.stops, until).by !== CANOE) return;
      for (const t of old.stops.slice(current.leg)) {
        if (t.at >= until) break;
        if (t.at > last().at) stops.push({ ...t });
      }
      const q = sample(old.stops, until);
      stops.push({ x: q.x, z: q.z, at: until, by: CANOE });
    }
    if (crew.length && !underway) {
      if (old && current) {
        // Keep all remaining stairs, the zebra crossing and the end of the pier
        // when a heading changes before boarding.
        for (const d of old.stops.slice(current.leg)) {
          if (d.by === CANOE) break;
          go(d);
        }
      } else if (origin.kind === 'lot') {
        walk(walkOut!);
        go(plot.curb);
        walk(access);
        go(pier);
      }
      go(pier, CANOE, 0.61);
    }
    // Clear the pier before turning. Away from the quays the navigable
    // corridor is convex, so any chart position can be reached directly.
    if (last().z > launch.z + 0.01) go(launch, CANOE);
    if (!home) {
      go(goal, CANOE);
      go(goal, CANOE, crew.length ? 14 : 3.5);
    }
    go(launch, CANOE);
    go(pier, CANOE, 0.46);
    if (crew.length) {
      go(gate);
      walk([...access].reverse());
      go(plot.curb);
      walk(walkIn);
    }
    if (stops.length < 2) return;
    last().at = Math.max(start + 0.25, Math.ceil(last().at * 4) / 4);
    const trial: Passage = {
      id,
      start,
      end: last().at,
      from: plot.id,
      to: plot.id,
      people: crew,
      mode: CANOE,
      stops,
      purpose: 'sailing',
      helm: { owner, goal, returning: home, crewed: !!crew.length, run: (b.n.course || 0) + 1 },
    };
    const r = reserve(trial, traffic);
    if (r.start > start && old && old.start <= start) {
      // Changing heading must never move the boat out of the way by magic.
      r.start = start;
      r.stops.unshift({ ...trial.stops[0] });
      if (traffic.some((a) => conflict(r, a))) return;
    }
    return r;
  };
  let r = fit(0);
  if (!r && underway) {
    for (const d of [0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5, 7, 9, 12]) {
      r = fit(d);
      if (r) break;
    }
  }
  if (!r) return false;
  if (board)
    takeOffLot(ctx, p, { kind: 'offlot', place: 'errand', lotId: plot.id, since: start, until: r.end });
  for (const id of crew) {
    const l = s.people[id]?.location;
    if (l?.kind === 'offlot') l.until = r.end;
  }
  const cursor = indexOnChart(plot, goal);
  b.n.boatX = Math.round(cursor.x);
  b.n.boatY = Math.round(cursor.z);
  b.n.course = r.helm!.run;
  attach(s, r);
  return true;
}
function segmentDistance(p: Point, a: Point, b: Point) {
  const t = ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / (dist(a, b) ** 2 || 1);
  return dist(p, mix(a, b, clamp(t)));
}
export function sailTick(ctx: SimCtx) {
  const { state: s, now } = ctx,
    books = s.journal?.square.books;
  if (!books?.town?.t.site2) return;
  const plot = sailClub(s);
  if (!plot) return;
  for (const r of Object.values(s.passages || {})) {
    if (!r.helm || now < r.start) continue;
    const e = r.helm,
      b = books[e.owner];
    if (!b) continue;
    const q = sample(r.stops, now);
    const pilot = s.people[r.people[0] || s.households[e.owner]?.memberIds[0]];
    if (!e.returning && danger(s) && pilot && steer(ctx, pilot, 'dock')) continue;
    if (q.by !== CANOE) continue;
    const u = sample(r.stops, now - 0.25);
    const found = (x: number, z: number) => segmentDistance(chart(plot, x, z), u, q) < 1.12;
    if (!b.n.temple && found(5, 2)) {
      b.n.temple = 1;
      if (e.owner === s.activeHouseholdId) addFeed(s, ctx.events, 'info', 'Solvik · ☼ ☽ ✦', pilot?.id);
    }
    const today = Math.floor(now / 1440) + 1;
    for (const [x, z, key, need] of [
      [2, 3, 'turtle', 20],
      [3, 1, 'dolphin', 40],
      [1, 1, 'heron', 60],
      [5, 4, 'seal', 80],
    ] as const) {
      if ((b.n.island || 0) < need || b.n[key] === today || !found(x, z)) continue;
      b.n[key] = today;
      b.n.sightings = (b.n.sightings || 0) + 1;
      if (r.people.length && pilot) {
        pilot.needs.fun = Math.min(100, pilot.needs.fun + 9);
        if (e.owner === s.activeHouseholdId)
          addFeed(
            s,
            ctx.events,
            'info',
            'Solvik · ' + { turtle: '🐢', dolphin: '🐬', heron: '🪶', seal: '🦭' }[key],
            pilot.id,
          );
      }
    }
  }
}
