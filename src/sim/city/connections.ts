import type { WorldState, Person, Lot, ScheduledEvent } from '../../core/types';
import type { SimCtx } from '../context';
import { addFeed } from '../../core/state';
import { type Point, point, dist, near, mix, clamp } from '../../world/free/math';
import { BLOCK, cityOf, keepAddresses, worldPoint, type Plot, type City } from '../../world/city/blocks';
import {
  type Passage,
  type Target,
  streetPlan,
  timePlan,
  sample,
  distance,
  validPassage,
  publicMode,
  quayX,
  VAN,
  WALKING,
  BUS,
  CYCLE,
  CAR,
  FERRY,
  CANOE,
  approach,
} from '../../world/city/itinerary';
import type { StreetPoint } from '../../world/city/itinerary';
import { reserve } from './rightOfWay';
import { withTransfers } from './interchange';
import { lineJourney, rideTo } from './boarding';

export const travellers = (e: ScheduledEvent) =>
  typeof e.data?.personIds === 'string' ? e.data.personIds.split(',').filter(Boolean) : [];
export const passageFor = (s: WorldState, id: string) =>
  Object.values(s.passages ?? {}).find((r) => r.people.includes(id));
export const travelFor = (s: WorldState, id: string) =>
  s.schedule.find((e) => e.kind === 'travelArrive' && travellers(e).includes(id));
export const onStreet = (s: WorldState, id: string) => {
  const trip = passageFor(s, id);
  return trip?.stand && trip.end <= s.clock.minutes ? trip : undefined;
};
export function clearJourney(s: WorldState, id: string) {
  const moving = s.passages;
  if (!moving) return;
  for (const [key, r] of Object.entries(moving)) {
    if (!r.people.includes(id)) continue;
    r.people = r.people.filter((p) => p !== id);
    if (!r.people.length) delete moving[key];
  }
}
export function attach(s: WorldState, r: Passage) {
  for (const id of r.people) clearJourney(s, id);
  (s.passages ??= {})[r.id] = r;
  return r;
}
export function cleanJourneys(s: WorldState) {
  const seen = new Set<string>();
  const trips: Record<string, Passage> = {};
  for (const [id, p] of Object.entries(s.passages ?? {})) {
    if (
      !validPassage(p) ||
      id !== p.id ||
      id.length > 192 ||
      !s.lots[p.from] ||
      !s.lots[p.to] ||
      ![
        'journey',
        'school',
        'paddle',
        'sailing',
        'pickup',
        'neighbour',
        'vehicle',
        'job',
        'visit',
        'return',
        'event',
        'cafe',
        'tour',
        'retail',
      ].includes(p.purpose) ||
      p.people.some((id) => !s.people[id] || seen.has(id)) ||
      (p.helm&&(!s.households[p.helm.owner]||p.id!=='sail:'+p.helm.owner||p.to!==s.journal?.square?.books.town?.t.site2)) ||
      (!p.people.length && p.purpose !== 'vehicle' && p.purpose!=='sailing')
    )
      continue;
    for (const id of p.people) seen.add(id);
    trips[id] = p;
  }
  s.passages = trips;
}
// Imported designs can have a recessed entry. Use real local navigation up
// to the parcel boundary before joining the road.
type Departure = Point & { level?: number; rise?: number };
export function exitPath(ctx: SimCtx, site: Plot, exact?: Departure) {
  const { lot } = site,
    a = lot.entry;
  const src = exact ? { x: Math.floor(exact.x), z: Math.floor(exact.z), at: exact } : a;
  const first = exact?.level ?? a.level;
  const height = (l: number, r = 0) => (l === 4 ? -3 : l * 3) + r;
  const at: StreetPoint = exact
    ? { ...worldPoint(site, exact), height: height(first, exact.rise) }
    : site.entry;
  if (!exact && a.z === lot.depth - 1) return [at];
  const goal = { x: a.x, z: lot.depth - 1, level: a.level };
  const steps = ctx.nav.findPath(lot.id, first, src, [goal]);
  if (!steps) return [at, site.entry];
  const out = [at];
  for (const p of steps)
    out.push({
      ...worldPoint(site, p.at ?? point(p.x + 0.5, p.z + 0.5)),
      height: height(p.level ?? first, p.rise),
    });
  return out;
}
type Create = {
  id: string;
  people: string[];
  from: string;
  to: string;
  mode: number;
  purpose: Passage['purpose'];
  start: number;
  end?: number;
  origin?: Point;
  finish?: Point;
  target?: Target;
  exact?: Departure;
  fast?: boolean;
  strict?: boolean;
  publicUntil?: number;
};
export function planPassage(ctx: SimCtx, o: Create) {
  const s = ctx.state,
    city = cityOf(s),
    from = city.plots.get(o.from),
    to = city.plots.get(o.to);
  if (!from || !to) return;
  const lead = o.origin ? undefined : exitPath(ctx, from, o.exact);
  const tail = o.finish ? undefined : exitPath(ctx, to).reverse();
  if (o.publicUntil && (o.mode === BUS || o.mode === FERRY) && !o.finish) {
    const leg = rideTo(ctx, o, { lead, tail }, o.mode, o.publicUntil);
    if (leg) {
      leg.purpose = o.purpose;
      return leg;
    }
  }
  // A local shuttle is used for a booking without a public connection.
  // Reserve the smaller body instead of inventing a second city bus.
  const mode =
    o.mode === BUS && !['journey', 'school', 'pickup'].includes(o.purpose)
      ? o.people.length > 1
        ? VAN
        : o.purpose === 'visit'
          ? CYCLE
          : CAR
      : o.mode;
  const spec = {
    from,
    to,
    lead,
    tail,
    mode,
    origin: o.origin,
    finish: o.finish,
    canoe: o.mode === CANOE,
  };
  const path = streetPlan(city, spec);
  if (!path) return;
  const length = path.reduce((n, v) => n + v.weight, 0);
  const estimate = Math.ceil(Math.max(2, Math.min(49, length / (o.fast ? 10 : 5.7) + 0.75)) * 4) / 4;
  const end = Math.max(o.start + 0.25, o.end ?? o.start + estimate);
  const r: Passage = {
    id: o.id,
    people: o.people,
    from: from.id,
    to: to.id,
    start: o.start,
    end,
    mode,
    purpose: o.purpose,
    stops: timePlan(path, o.start, end),
    ...(o.target ? { target: o.target } : {}),
    ...(o.finish ? { stand: true } : {}),
  };
  const traffic = Object.values(s.passages ?? {}).filter((p) => !p.stand || p.end > o.start);
  let ready = reserve(r, traffic);
  if (ready.end > end + 1.5 && mode === FERRY && !o.origin && !o.finish && from.island !== to.island) {
    // When a scheduled ship is moored, walk to the adjacent pier or use
    // the next landing. The walk and crossing still share one timetable.
    const a = quayX(from.curb.x),
      b = quayX(to.curb.x);
    const step = (Math.sign(b - a) || 1) * BLOCK;
    for (const [origin, destination] of [
      [a + step, b],
      [a, b - step],
      [a + step, b - step],
      [a - step, b],
      [a, b + step],
    ]) {
      if (
        Math.min(origin, destination) < city.west * BLOCK ||
        Math.max(origin, destination) > (city.east + 1) * BLOCK
      )
        continue;
      const alternate = streetPlan(city, { ...spec, wharves: { origin, destination } });
      if (!alternate) continue;
      const cost = alternate.reduce((n, q) => n + q.weight, 0);
      if (cost > length * 1.6) continue;
      const due = o.strict
        ? end
        : Math.max(end, o.start + Math.ceil(4 * (cost / (o.fast ? 10 : 5.7) + 0.75)) / 4);
      if (due >= ready.end) continue;
      const other = reserve({ ...r, end: due, stops: timePlan(alternate, o.start, due) }, traffic);
      if (other.end < ready.end) ready = other;
      if (ready.end === end) break;
    }
  }
  if (ready.end !== r.end && o.strict) {
    // A ferry or school bell is a fixed appointment. Seek a departure
    // slot on the same road, retaining the agreed arrival minute.
    for (let j = 1; j <= 6; j++) {
      const stops = timePlan(path, o.start + ((end - o.start) * j) / 14, end);
      const next = reserve({ ...r, start: stops[0].at, stops }, traffic);
      if (next.end === end) return next;
      if (next.end < ready.end) ready = next;
    }
  }
  return ready;
}
function assignEnd(s: WorldState, e: ScheduledEvent, at: number) {
  if (e.at === at) return;
  e.at = at;
  for (const id of travellers(e)) {
    const p = s.people[id];
    if (!p) continue;
    const loc = p.location;
    if (loc.kind === 'offlot' && loc.transit) loc.until = at;
    const a = p.queue.find((a) => a.data.trip === e.occurrence);
    if (a) a.data.arriveAt = at;
  }
}
// The scheduled event survives a save while the family is still inside.
// Preserve only the primitive action parameters understood by the queue.
function actionParameters(d: Record<string, unknown>, strip = '') {
  return Object.fromEntries(
    Object.entries(d)
      .filter(
        ([name, v]) =>
          name.startsWith(strip) &&
          /^[a-zA-Z][a-zA-Z0-9_]{0,40}$/.test(name.slice(strip.length)) &&
          (v === null ||
            typeof v === 'boolean' ||
            (typeof v === 'string' && v.length < 1024) ||
            Number.isFinite(v)),
      )
      .slice(0, 32)
      .map(([name, v]) => [name.slice(strip.length), v]),
  ) as import('../types').ActionData;
}
export function eventGoal(e: ScheduledEvent): Target | undefined {
  const d = e.data;
  if (!d || typeof d.goalX !== 'number' || typeof d.goalZ !== 'number') return;
  const x = d.goalX,
    z = d.goalZ;
  return {
    x: Math.floor(x),
    z: Math.floor(z),
    level: Number(d.goalLevel ?? 0),
    at: point(x, z),
    ...(typeof d.goalObject === 'string' ? { objectId: d.goalObject } : {}),
    ...(typeof d.goalActor === 'string' ? { actor: d.goalActor } : {}),
    ...(typeof d.goalItem === 'string' ? { itemId: d.goalItem } : {}),
    data: actionParameters(d, 'arg_'),
    ...(typeof d.goalPerson === 'string' ? { personId: d.goalPerson } : {}),
    ...(typeof d.goalAction === 'string' ? { interactionId: d.goalAction } : {}),
  };
}
export function setEventGoal(e: ScheduledEvent, t?: Target, finish?: Point) {
  const d = e.data!;
  for (const field of [
    'goalX',
    'goalZ',
    'goalLevel',
    'goalObject',
    'goalPerson',
    'goalActor',
    'goalItem',
    ...Object.keys(d).filter((k) => k.startsWith('arg_')),
    'goalAction',
    'stopX',
    'stopZ',
  ])
    delete d[field];
  if (finish) {
    d.stopX = finish.x;
    d.stopZ = finish.z;
  }
  if (!t) return;
  d.goalX = t.at?.x ?? t.x + 0.5;
  d.goalZ = t.at?.z ?? t.z + 0.5;
  d.goalLevel = t.level;
  if (t.actor) d.goalActor = t.actor;
  if (t.itemId) d.goalItem = t.itemId;
  if (t.data)
    for (const [name, value] of Object.entries(actionParameters(t.data)))
      if (value !== null) d['arg_' + name] = value;
  if (t.objectId) d.goalObject = t.objectId;
  if (t.personId) d.goalPerson = t.personId;
  if (t.interactionId) d.goalAction = t.interactionId;
}
/** Reserve an uninterrupted trajectory only once the party has actually
 * made it out of the building. A missed lift can delay the ETA. */
export function syncDeparture(ctx: SimCtx, e: ScheduledEvent) {
  const s = ctx.state,
    d = e.data;
  if (!d || !s.lots[String(d.lotId)]) return;
  const participants = travellers(e)
    .map((id) => s.people[id])
    .filter(Boolean);
  const ready = participants.filter(
    (p) => p.location.kind === 'offlot' && p.location.transit && p.location.lotId === d.lotId,
  );
  const walking = participants.filter(
    (p) =>
      p.location.kind === 'lot' && p.queue.some((a) => a.data.trip === e.occurrence && !a.cancelRequested),
  );
  const planned = s.passages?.[e.occurrence];
  if (planned && planned.to === d.lotId && planned.people.length === ready.length) return planned;
  if (walking.length) {
    if (e.at < ctx.now + 2) assignEnd(s, e, ctx.now + 2);
    return;
  }
  if (!ready.length) return;
  const now = ctx.now,
    origin = planned
      ? sample(planned.stops, now)
      : typeof d.originX === 'number' && typeof d.originZ === 'number'
        ? point(d.originX, d.originZ)
        : undefined;
  const finish =
    typeof d.stopX === 'number' && typeof d.stopZ === 'number' ? point(d.stopX, d.stopZ) : undefined;
  const from = String(d.fromLotId ?? s.activeLotId),
    to = String(d.lotId);
  const mode = publicMode(Number(d.mode)),
    oldest = Number(d.start ?? now);
  const left = planned
    ? now
    : Math.min(
        now,
        Math.max(oldest, ...ready.map((p) => (p.location.kind === 'offlot' ? p.location.since : now))),
      );
  const base = {
    id: e.occurrence,
    from,
    to,
    people: ready.map((p) => p.id),
    purpose: 'journey' as const,
    mode,
    start: left,
    origin,
    finish,
    target: eventGoal(e),
  };
  if (typeof d.board === 'string' && typeof d.line === 'string') {
    const city = cityOf(s),
      a = city.plots.get(from),
      b = city.plots.get(to);
    if (a && b) {
      const ticket = (d.network ? withTransfers : lineJourney)(
        ctx,
        base,
        { board: d.board, line: d.line },
        {
          lead: origin ? undefined : exitPath(ctx, a),
          tail: exitPath(ctx, b).reverse(),
        },
      );
      if (ticket) {
        d.line = ticket.ticket!.line;
        d.depart = ticket.ticket!.start;
        d.arrive = ticket.ticket!.end;
        assignEnd(s, e, ticket.end);
        return attach(s, ticket);
      }
    }
    // A demolished halt or a disconnected line must not leave the family
    // stranded. Continue along the regular route and update the trip chip.
    delete d.line;
    delete d.board;
    delete d.network;
    addFeed(s, ctx.events, 'info', 'That line has changed. Taking a direct route.', base.people[0]);
  }
  const required = planPassage(ctx, base);
  if (!required) return;
  // Local pavement stops last as long as their path. There is no
  // neighbourhood travel minimum for a few metres outside the gate.
  if (finish) {
    assignEnd(s, e, required.end);
    return attach(s, required);
  }
  const at = Math.max(e.at, left + Math.min(14, (required.end - left) * 0.62));
  const route = planPassage(ctx, { ...base, end: at });
  if (!route) return;
  assignEnd(s, e, route.end);
  return attach(s, route);
}

export function physicalDepartures(ctx: SimCtx) {
  const s = ctx.state;
  for (const e of s.schedule) if (e.kind === 'travelArrive') syncDeparture(ctx, e);
}
