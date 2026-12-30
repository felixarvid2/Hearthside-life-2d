import { landings } from '../../world/city/landing';
import { sameBuilding } from '../../world/city/blocks';
// Joining a party does not move anyone to the leader. Each walker takes
// their own navigable path from the place they were standing or sitting.
import { frontage, standing } from './gates';
import type { Person } from '../../core/types';
import type { SimCtx } from '../context';
import { entrySpots } from '../places';
import { type Point, point, clamp, dist, mix } from '../../world/free/math';
import { worldPoint, type Plot } from '../../world/city/blocks';
import {
  type Stop,
  type StreetPoint,
  type Passage,
  formation,
  distance,
  WALKING,
  sample,
} from '../../world/city/itinerary';
import { bodyOf, postOf } from '../../world/city/body';
import { cell } from '../cafeTraffic';

export type Departure = Point & {
  level?: number;
  rise?: number;
  standFrom?: Point & { level: number; rise?: number };
};
export function exitPath(ctx: SimCtx, site: Plot, exact?: Departure, actor?: Person, street = true) {
  const { lot } = site,
    a = lot.entry;
  const first = exact?.level ?? a.level;
  const height = (l: number, r = 0) => (l === 4 ? -3 : l * 3) + r + (site.lift || 0);
  const at: StreetPoint = exact
    ? { ...worldPoint(site, exact), height: height(first, exact.rise) }
    : { ...site.entry, height: site.lift || 0 };
  const egress = frontage(ctx, lot, exact, actor);
  if (!egress) return [];
  const { gate, steps } = egress;
  const stand = exact?.standFrom;
  const out = stand ? [{ ...worldPoint(site, stand), height: height(stand.level, stand.rise) }, at] : [at];
  for (const p of steps)
    out.push({
      ...worldPoint(site, p.at ?? point(p.x + 0.5, p.z + 0.5)),
      height: height(p.level ?? first, p.rise),
    });
  // The footpath across the frontage is outside the fence.
  if (gate.x !== a.x) out.push({ x: site.x + gate.x + 0.5, z: site.bottom + 0.36, height: site.lift || 0 });
  if (site.steps) {
    if (out.at(-1)?.x !== site.steps.x)
      out.push({ x: out.at(-1)!.x, z: site.steps.z, height: site.lift || 0 });
    out.push({ ...site.steps, height: site.lift || 0 });
    if (street && site.lift) out.push(...landings(site, site.lift, 0).slice(1));
  }
  return out;
}

// Preserve each traveller's location until they walk through the gate. The
// active household commonly reaches the gate at different times. A pupil
// starts at a desk while the adult already waits outside the classroom.
export function waiting(p: Person | undefined, site: Plot): Departure | undefined {
  const l = p?.location;
  const q = l?.kind === 'offlot' && l.transit && l.boarding;
  if (
    !q ||
    q.lotId !== site.id ||
    !Number.isFinite(q.x) ||
    !Number.isFinite(q.z) ||
    q.x < 0 ||
    q.z < 0 ||
    q.x > site.lot.width ||
    q.z > site.lot.depth ||
    !Number.isInteger(q.level) ||
    q.level < 0 ||
    q.level > 4
  )
    return;
  return q;
}
export const where = (p: Person | undefined, site: Plot): Departure | undefined => {
  const loc = bodyOf(p);
  if (!loc || loc.lotId !== site.id) return waiting(p, site);
  const exit = p && standing(p);
  const seat = postOf(p)?.back ?? (exit && exit !== loc ? exit : undefined);
  return seat ? { ...seat, level: seat.level ?? loc.level, standFrom: loc } : loc;
};
export function approachSpots(ctx: SimCtx, site: Plot, count: number, except: string[] = []) {
  const used = new Set(
    Object.values(ctx.state.people).flatMap((p) => {
      if (except.includes(p.id)) return [];
      const loc = bodyOf(p);
      if (loc?.lotId === site.id) return [cell(loc)];
      const entry = waiting(p, site);
      return entry ? [cell(entry)] : [];
    }),
  );
  // Positions for a party must stay fixed as its own members approach the gate.
  // We have already excluded everyone else and parked passengers in used.
  const tiles = entrySpots({ nav: ctx.nav }, site.lot, count + used.size + 8);
  const free = tiles.filter((t) => !used.has(cell(t, site.lot.entry.level)));
  // Families first step onto the pavement in pairs. Use the same order at
  // the gate so nobody has to walk through their travelling companion.
  if (count > 1 && site.lot.entry.z === site.lot.depth - 1) {
    const col = site.lot.entry.x + 0.5,
      z = site.lot.depth - 0.5;
    const rank = (q: Point) => Math.abs(q.z - z) * 4 + Math.abs(q.x - col - 0.49);
    free.sort((a, b) => rank(a) - rank(b));
  }
  return free.length >= count ? free : tiles;
}
export function timed(walk: StreetPoint[], t0: number, t1: number, delay = 0) {
  const out: Stop[] = [];
  const parts = [0];
  for (let i = 1; i < walk.length; i++) {
    parts.push(
      parts[i - 1] +
        Math.hypot(dist(walk[i - 1], walk[i]), 1.75 * ((walk[i].height ?? 0) - (walk[i - 1].height ?? 0))),
    );
  }
  const span = parts.at(-1)!;
  const go = (p: StreetPoint, at: number) =>
    out.push({ x: p.x, z: p.z, ...(p.height ? { height: p.height } : {}), at, by: WALKING });
  go(walk[0], t0);
  if (delay > 0) go(walk[0], t0 + delay);
  for (let i = 1; i < walk.length - 1; i++) {
    const k = parts[i] / (span || 1);
    const at = t0 + delay + (t1 - t0 - delay) * k;
    if (at > out.at(-1)!.at + 1e-6 && at < t1 - 1e-6) go(walk[i], at);
  }
  go(walk.at(-1)!, t1);
  return out;
}
export function rendezvous(r: Passage, site: Plot, out: boolean) {
  let at: number | undefined,
    best = 1.9001;
  const walk = r.stops;
  for (let i = 0; i < walk.length - 1; i++) {
    const n = out ? i : walk.length - i - 1;
    const a = walk[n],
      b = walk[n + (out ? 1 : -1)];
    if ((out ? b : a).by !== WALKING) break;
    // Compression keeps bends and holds but can remove the point on
    // the kerb. Recover it as a fraction of that same walking segment.
    const k = clamp(
      ((site.curb.x - a.x) * (b.x - a.x) + (site.curb.z - a.z) * (b.z - a.z)) / (dist(a, b) ** 2 || 1),
    );
    const gap = dist(mix(a, b, k), site.curb);
    if (gap < best) {
      best = gap;
      at = a.at + (b.at - a.at) * k;
      if (gap < 0.001) return at;
    } else if (gap > 4 && at !== undefined) break;
  }
  return at !== undefined && at > r.start && at < r.end ? at : undefined;
}
export type Party = {
  people: string[];
  starts?: Record<string, Departure>;
  exact?: Departure;
  origin?: Point;
  finish?: Point;
};
export function gather(ctx: SimCtx, from: Plot, to: Plot, party: Party) {
  const ids = party.people,
    group = ids.length > 1,
    people = ids.map((id) => ctx.state.people[id]);
  const paths = party.origin
    ? []
    : people.map((p, i) => {
        const start = party.starts?.[ids[i]] ?? where(p, from);
        const exact = start?.standFrom ? start : (i === 0 && party.exact) || start;
        const approach = exitPath(ctx, from, exact, p);
        // Walkers that reached the same frontage earlier can join directly
        // without first turning back onto the entry tile.
        if (
          group &&
          approach.length === 1 &&
          exact &&
          Math.abs(exact.z - from.lot.depth + 0.5) < 0.01 &&
          Math.abs(exact.x - from.lot.entry.x - 0.5) < 2.1
        )
          return [approach[0]];
        return approach;
      });
  const first = paths.slice().sort((a, b) => distance(b) - distance(a))[0];
  const arrivals = group && !party.finish && approachSpots(ctx, to, ids.length, ids);
  const ends =
    group && from === to && !party.finish
      ? paths.map((path) => [...path].reverse())
      : arrivals &&
        arrivals
          .slice(0, ids.length)
          .map((q) => exitPath(ctx, to, { ...q, level: to.lot.entry.level }).reverse());
  const tail = party.finish ? undefined : exitPath(ctx, to).reverse();
  function join(r: Passage) {
    if (!group) return r;
    const start = first && rendezvous(r, from, true),
      finish = ends && rendezvous(r, to, false);
    if (start && finish && start > finish) return r;
    const longest = Math.max(1, ...paths.map(distance));
    r.approaches = {};
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i],
        branch: { leave?: Stop[]; arrive?: Stop[] } = {};
      if (start && start > r.start && paths[i]) {
        const q = formation(r, start, i);
        const length = distance(paths[i]);
        const delay = (start - r.start) * Math.min(0.6, Math.max(0, 1 - (length + 1) / (longest + 1)));
        branch.leave = timed([...paths[i], q], r.start, start, delay);
      }
      if (finish && finish < r.end && ends && ends[i]) {
        const q = formation(r, finish, i);
        const walk = ends[i],
          end = walk.at(-1)!;
        // The kerb is outside the plot. A clear front tile can be
        // approached straight from the public footpath.
        const open = !to.steps && Math.abs(end.z - to.bottom + 0.5) < 0.01 && Math.abs(q.x - end.x) < 2.6;
        branch.arrive = timed(open ? [q, end] : [q, ...walk], finish, r.end);
      }
      if (branch.leave || branch.arrive) (r.approaches ??= {})[id] = branch;
    }
    return r;
  }
  const blocked =
    paths.some((path) => !path.length) || tail?.length === 0 || !!(ends && ends.some((path) => !path.length));
  return { lead: first, tail, join, blocked };
}

// For a cancelled circuit follow each individual approach home, including
// the case where the command was issued before reaching the street.
export function retrace(plot: Plot, outward: Passage, back: Passage) {
  if (!outward.approaches) return;
  const finish = rendezvous(back, plot, false);
  back.approaches = {};
  for (const [i, id] of back.people.entries()) {
    const leave = outward.approaches[id]?.leave;
    if (!leave) continue;
    const here = back.start < leave.at(-1)!.at;
    const a = here ? back.start : finish;
    if (a === undefined || a >= back.end) continue;
    const q = here ? sample(leave, back.start) : formation(back, a, i);
    const points = leave
      .slice(0, -1)
      .filter((t) => t.at < back.start)
      .reverse();
    if (!points.length) points.push(leave[0]);
    back.approaches[id] = { arrive: timed([q, ...points], a, back.end) };
  }
}

// Trips between two dwellings on the same stair never board transport or
// visit the street. Every resident walks from their own position, with a
// separate entry at the far end. The stairs are narrow, so use single file.
export function stairsPassage(
  ctx: SimCtx,
  from: Plot,
  to: Plot,
  party: Party & Pick<Passage, 'id' | 'start' | 'target' | 'purpose'> & { end?: number },
): Passage | undefined {
  const { start, people, id, purpose, target } = party;
  if (!sameBuilding(from, to) || !people.length) return;
  const slots = approachSpots(ctx, to, people.length, people);
  const routes = people.map((pid, i) => {
    const p = ctx.state.people[pid],
      a = party.starts?.[pid] ?? where(p, from);
    const enter = exitPath(ctx, from, a?.standFrom ? a : (i === 0 && party.exact) || a, p, false);
    const slot = slots[i];
    const depart = exitPath(
      ctx,
      to,
      slot ? { ...slot, level: to.lot.entry.level } : undefined,
      p,
      false,
    ).reverse();
    return { enter, depart };
  });
  if (routes.some(({ enter, depart }) => !enter.length || !depart.length)) return;
  const middle = landings(from, from.lift ?? 0, to.lift ?? 0);
  if (!middle.length) return;
  const travel = (points: StreetPoint[]) => Math.max(0.18, distance(points) / 5.5);
  const leave = Math.max(...routes.map((r) => travel(r.enter))),
    arrive = Math.max(...routes.map((r) => travel(r.depart)));
  const interval = 0.24,
    span = travel(middle) + Math.abs((from.lift ?? 0) - (to.lift ?? 0)) * 0.13;
  let first = start + leave;
  for (const other of Object.values(ctx.state.passages ?? {})) {
    if (other.id === id || other.end <= first) continue;
    if (
      other.from !== from.id &&
      other.to !== to.id &&
      other.from !== to.id &&
      other.to !== from.id &&
      !other.stops.some((t) => t.x === from.steps!.x && t.z === from.steps!.z)
    )
      continue;
    for (const t of other.stops)
      if (t.x === from.steps!.x && t.z === from.steps!.z && t.at > first - 0.35) first = t.at + 0.35;
  }
  const end = Math.max(
    party.end ?? 0,
    Math.ceil(4 * (first + span + (people.length - 1) * interval + arrive)) / 4,
  );
  const rise = end - first - (people.length - 1) * interval - arrive;
  const walks = routes.map(({ enter, depart }, i) => {
    const gate = first + i * interval,
      door = gate + rise;
    return [
      ...timed(enter, start, gate, Math.max(0, gate - start - travel(enter))),
      ...timed(middle, gate, door).slice(1),
      ...timed(depart, door, end).slice(1),
    ];
  });
  return {
    id,
    people,
    from: from.id,
    to: to.id,
    start,
    end,
    mode: 5,
    purpose,
    stops: walks[0],
    ...(target ? { target } : {}),
    ...(people.length > 1
      ? { approaches: Object.fromEntries(walks.map((leave, i) => [people[i], { leave }])) }
      : {}),
  };
}
