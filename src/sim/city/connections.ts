import {boardCab, readyToBoard, stopBoarding} from './cabs'
import { sameBuilding } from '../../world/city/blocks';
import { where, timed, exitPath, gather, stairsPassage, type Departure } from './assembly';
export { exitPath } from './assembly';
import type { WorldState, Person, Lot, ScheduledEvent } from '../../core/types';
import type { SimCtx } from '../context';
import { addFeed } from '../../core/state';
import { type Point, point } from '../../world/free/math';
import { BLOCK, cityOf } from '../../world/city/blocks';
import {
  type Passage,
  type Target,
  streetPlan,
  timePlan,
  sample,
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
import { reserve } from './rightOfWay';
import { withTransfers } from './interchange';
import { lineJourney, rideTo } from './boarding';

export const travellers = (e: ScheduledEvent) =>
  typeof e.data?.personIds === 'string' ? e.data.personIds.split(',').filter(Boolean) : [];
// The registry is shared by the camera, simulation and scoped shop
// contexts. Do not scan the entire vehicle fleet for every visible face.
const passengers = new WeakMap<Record<string, Passage>, Map<string, string>>();
export function passageFor(s: WorldState, id: string) {
  const all = s.passages;
  if (!all) return;
  let byPerson = passengers.get(all);
  if (!byPerson) {
    byPerson = new Map();
    for (const r of Object.values(all)) for (const pid of r.people) byPerson.set(pid, r.id);
    passengers.set(all, byPerson);
  }
  const key = byPerson.get(id);
  if (!key) return;
  const trip = all[key];
  if (trip && trip.people.includes(id)) return trip;
  byPerson.delete(id);
}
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
    if (r.approaches) delete r.approaches[id];
    if (r.waitingExit) delete r.waitingExit.marks[id];
    if (!r.people.length) delete moving[key];
  }
}
export function attach(s: WorldState, r: Passage) {
  for (const id of r.people) clearJourney(s, id);
  const list = (s.passages ??= {});
  list[r.id] = r;
  const byPerson = passengers.get(list);
  if (byPerson) for (const id of r.people) byPerson.set(id, r.id);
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
        'animal',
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
      (p.purpose==='animal'&&(!p.people.length||p.people.length>2||
        s.animals?.[p.people.at(-1)!]?.bound!==id))||
      p.people.some((id) => (!s.people[id]&&!(p.purpose==='animal'&&s.animals?.[id]?.bound===p.id)) || seen.has(id)) ||
      (p.helm &&
        (!s.households[p.helm.owner] ||
          p.id !== 'sail:' + p.helm.owner ||
          p.to !== s.journal?.square?.books.town?.t.site2)) ||
      (!p.people.length && p.purpose !== 'vehicle' && p.purpose !== 'sailing')
    )
      continue;
    for (const id of p.people) seen.add(id);
    trips[id] = p;
  }
  s.passages = trips;
}
// Imported designs can have a recessed entry. Use real local navigation up
// to the parcel boundary before joining the road.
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
  starts?: Record<string, Departure>;
  fast?: boolean;
  strict?: boolean;
  publicUntil?: number;
  taxi?:string;
  pickup?:string;
};
function holdDeparture(ctx: SimCtx, o: Create): Passage | undefined {
  if (
    o.origin ||
    o.finish ||
    !o.people.length ||
    !['return', 'neighbour', 'job', 'school', 'pickup','animal'].includes(o.purpose)
  )
    return;
  const s = ctx.state,
    site = cityOf(s).plots.get(o.from);
  if (!site) return;
  const { id, people, from, to, start, mode, purpose } = o;
  const end = start + 2;
  const marks: NonNullable<Passage['waitingExit']>['marks'] = {};
  const approaches: NonNullable<Passage['approaches']> = {};
  for (const [i, pid] of people.entries()) {
    const q = o.starts?.[pid] ?? (i === 0 ? o.exact : undefined) ?? where(s.people[pid], site);
    const level = q?.level ?? site.lot.entry.level;
    const a = (marks[pid] = {
      x: q?.x ?? site.lot.entry.x + 0.5,
      z: q?.z ?? site.lot.entry.z + 0.5,
      level,
      rise: q?.rise || 0,
    });
    const mark = {
      x: site.x + a.x,
      z: site.z + a.z,
      height: (site.lift || 0) + (level === 4 ? -3 : 3 * level) + a.rise,
    };
    approaches[pid] = { leave: timed([mark, mark], start, end) };
  }
  const waitingExit = { marks, checkAt: end, minutes: Math.max(0, (o.end ?? start) - start) };
  return {
    id,
    people,
    from,
    to,
    start,
    end,
    mode,
    purpose,
    waitingExit,
    approaches,
    stops: approaches[people[0]].leave!.map((p) => ({ ...p })),
  };
}
export function planPassage(ctx: SimCtx, o: Create): Passage | undefined {
  const s = ctx.state,
    city = cityOf(s),
    from = city.plots.get(o.from),
    to = city.plots.get(o.to);
  if (!from || !to) return;
  if (!o.origin && !o.finish && sameBuilding(from, to))
    return stairsPassage(ctx, from, to, o) ?? holdDeparture(ctx, o);
  const { lead, tail, join, blocked } = gather(ctx, from, to, o);
  if (blocked) {
    // Commuters returning to a sealed home must not materialise inside.
    // They walk to the kerb, then wait there for a usable entrance.
    if (
      !o.finish &&
      tail &&
      !tail.length &&
      ['return', 'job', 'neighbour', 'school', 'pickup','animal'].includes(o.purpose)
    ) {
      const outside = planPassage(ctx, { ...o, finish: to.curb });
      if (outside) {
        outside.outside = true;
        delete outside.stand;
        outside.end += 2;
        const last = outside.stops.at(-1)!;
        outside.stops.push({ ...last, at: outside.end, by: 0 });
        return outside;
      }
    }
    return holdDeparture(ctx, o);
  }
  if (o.publicUntil && (o.mode === BUS || o.mode === FERRY) && !o.finish) {
    const leg = rideTo(ctx, o, { lead, tail }, o.mode, o.publicUntil);
    if (leg) {
      leg.purpose = o.purpose;
      return join(leg);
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
    taxi: !!o.taxi,
  };
  const path = streetPlan(city, spec);
  if (!path) return holdDeparture(ctx, o);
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
    ...(o.taxi?{taxi:o.taxi}:{}),
    stops: timePlan(path, o.start, end),
    ...(o.target ? { target: o.target } : {}),
    ...(o.finish ? { stand: true } : {}),
  };
  const traffic = Object.values(s.passages ?? {}).filter((p) => p.id!==o.pickup&&(!p.stand || p.end > o.start));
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
      if (next.end === end) return join(next);
      if (next.end < ready.end) ready = next;
    }
  }
  return join(ready);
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
  if(d.taxiRejected)return;
  if(d.pickup&&!d.boarded&&!readyToBoard(s,e,[...walking,...ready].map(p=>p.id))){
    stopBoarding(s,e);
    return;
  }
  if (walking.length) {
    if (e.at < ctx.now + 2) assignEnd(s, e, ctx.now + 2);
    return;
  }
  if (!ready.length || (typeof d.retryPath === 'number' && d.retryPath > ctx.now)) return;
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
  const taxi=typeof d.taxi==='string'&&/^T[0-9]{2}$/.test(d.taxi)?d.taxi:undefined
  const base = {
    id: e.occurrence,
    from,
    to,
    people: ready.map((p) => p.id),
    purpose: 'journey' as const,
    mode:taxi?(ready.length>4?VAN:CAR):mode,
    ...(taxi?{taxi,pickup:String(d.pickup)}:{}),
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
      const party = gather(ctx, a, b, base);
      const ticket =
        !party.blocked &&
        (d.network ? withTransfers : lineJourney)(ctx, base, { board: d.board, line: d.line }, party);
      if (ticket) {
        d.line = ticket.ticket!.line;
        d.depart = ticket.ticket!.start;
        d.arrive = ticket.ticket!.end;
        assignEnd(s, e, ticket.end);
        return attach(s, party.join(ticket));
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
  if (!required) {
    // Somebody built a fence between issuing the order and boarding.
    // Wait with the group at the gate. A schedule timestamp alone never
    // moves a person past the missing street segment.
    if (!d.retryPath)
      addFeed(
        s,
        ctx.events,
        'warning',
        'Waiting outside ' + s.lots[to].name + ' until a path opens.',
        base.people[0],
      );
    d.retryPath = ctx.now + 1;
    assignEnd(s, e, Math.max(e.at, ctx.now + 2));
    return;
  }
  delete d.retryPath;
  // Local pavement stops last as long as their path. There is no
  // neighbourhood travel minimum for a few metres outside the gate.
  if (finish || taxi) {
    if(taxi&&!boardCab(ctx,e,required)){
      stopBoarding(s,e);
      return;
    }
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
