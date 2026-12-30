// Movement happens on the same metre grid as the lots. A route is stored as
// a few timed vertices, not frames. The simulator, camera, rerouting and load
// recovery all sample this single source of truth.
import { type Point, point, unit, sub, add, mix, mul, left, dist, clamp, near } from '../free/math';
import { BLOCK, LANE, WALK, QUAY, ISLAND, BANK, type City, type Plot } from './blocks';
import { side, roads, turnCorners, curbAt } from './pavement';

export const WALKING = 0,
  BUS = 1,
  CYCLE = 2,
  CAR = 3,
  FERRY = 4,
  STEPS = 5,
  CANOE = 6,
  VAN = 7;
// The broad family boat uses paired seats, and a longer keel for large parties.
// Share measurements with both the renderer and the swept collision envelope.
export function hull(count: number) {
  const tandem = count > 3,
    rows = tandem ? Math.ceil(count / 2) : count;
  const length = Math.max(2.45, 0.64 + rows * 0.57),
    width = tandem ? 0.95 : 0.54;
  return { length, width, tandem, rows };
}
export type StreetPoint = Point & { height?: number };
export type Stop = StreetPoint & { by: number; at: number; call?: string };
export type PublicRun = {
  line: string;
  service: 'bus' | 'ferry' | 'post' | 'lorries' | 'traffic';
  departure: number;
};
export type Ticket = { run: string; line: string; start: number; end: number; board: string; exit: string };
export type Target = {
  x: number;
  z: number;
  level: number;
  at?: Point;
  objectId?: string;
  itemId?: string;
  actor?: string;
  data?: import('../../sim/types').ActionData;
  interactionId?: string;
  personId?: string;
};
export type Passage = {
  id: string;
  from: string;
  to: string;
  people: string[];
  mode: number;
  start: number;
  end: number;
  stops: Stop[];
  purpose:
    | 'journey'
    | 'animal'
    | 'school'
    | 'paddle'
    | 'sailing'
    | 'pickup'
    | 'neighbour'
    | 'vehicle'
    | 'job'
    | 'visit'
    | 'return'
    | 'event'
    | 'cafe'
    | 'retail'
    | 'tour';
  target?: Target;
  // Per-person segments meet the party on the pavement and fan out on arrival.
  approaches?: Record<string, { leave?: Stop[]; arrive?: Stop[] }>;
  helm?: { owner: string; goal: Point; returning: boolean; crewed: boolean; run: number };
  publicRun?: PublicRun;
  taxi?:string;
  ticket?: Ticket;
  changes?: Ticket[];
  stand?: boolean;
  // Last leg interrupted by a build change. Remain outside until the
  // gate opens again or the player steers to another address.
  outside?: boolean;
  // If a resident is shut inside, retain all standing places (and thus
  // their floor) while the exit is closed. No clock-only arrival.
  waitingExit?: {
    marks: Record<string, Point & { level: number; rise: number }>;
    minutes: number;
    checkAt: number;
  };
  arrival?: 'home' | 'visiting' | 'work' | 'school';
  appointment?: string;
};
type Waypoint = StreetPoint & { by: number; weight: number; pause: boolean };
const secs = [1, 0.23, 0.44, 0.187, 0.295, 0.88, 0.72, 0.24];
export const vehicle = (by: number) => [BUS, CAR, VAN].includes(by);
export const waterborne = (by: number) => by === FERRY || by === CANOE;
export const publicMode = (by: number) => (Number.isInteger(by) && by >= 0 && by <= 5 ? by : WALKING);
export const waypoint = (q: StreetPoint, by: number, weight = 0, pause = false) => ({
  x: q.x,
  z: q.z,
  ...(q.height ? { height: q.height } : {}),
  by,
  weight,
  pause,
});
export function distance(points: Point[]) {
  let d = 0;
  for (let i = 1; i < points.length; i++) d += dist(points[i - 1], points[i]);
  return d;
}
export function approach(q: Point, c: City) {
  const hit = curbAt(c, q, 11);
  if (!hit) return;
  const on = roads(c).project(hit);
  // Waiting space is past the kerb, never the middle of a crossing.
  if (!on || !on.edge.cross) return hit;
  const corner = on.fraction > 0.5 ? on.edge.b : on.edge.a;
  return point(corner.x, corner.z);
}
function wharf(q: Point, facing: number) {
  const road = side(q) ? ISLAND : QUAY,
    sign = side(q) ? -1 : 1;
  return {
    gate: point(facing, road + WALK * sign),
    pier: point(facing, road + (BANK + 1.6) * sign),
    float: point(facing, road + (BANK + 3.1) * sign),
    lane: point(facing, road + (BANK + 7.8) * sign),
  };
}
export const quayX = (x: number) => BLOCK * (Math.round(x / BLOCK - 0.5) + 0.5);
export type RouteSpec = {
  from: Plot;
  to: Plot;
  mode: number;
  origin?: Point;
  finish?: Point;
  canoe?: boolean;
  circuit?: 'shelter' | 'headland' | 'tour';
  returnTo?: StreetPoint;
  // Optional paths to a recessed gate and from it back to the in-lot entry.
  lead?: Point[];
  tail?: Point[];
  // A boat expedition or bus depot can start at the gate itself.
  dock?: boolean;
  taxi?:boolean;
  wharves?: { origin: number; destination: number };
};
// The kerbside bay is clear of the through lane. The empty cab and
// the passenger route use this same point at the handover.
export function pickupBay(c:City,q:Point){
 const lane=roads(c,true).project(q)
 return lane?mix(q,lane.point,.2):undefined
}
export function streetPlan(city: City, spec: RouteSpec) {
  const { mode, from, to } = spec,
    start = spec.origin ?? spec.lead?.[0] ?? from.entry,
    finish = spec.finish ?? spec.tail?.at(-1) ?? to.entry;
  const path: Waypoint[] = [waypoint(start, WALKING)];
  const here = () => path.at(-1)!;
  const go = (q: StreetPoint, by = WALKING) => {
    const d = Math.hypot(dist(q, here()), ((q.height ?? 0) - (here().height ?? 0)) * 1.6);
    if (d > 0.00001) path.push(waypoint(q, by, d * secs[by]));
  };
  const pause = (by: number, weight: number) => path.push(waypoint(here(), by, weight, true));
  const stretch = (points: Point[], by: number) => {
    for (const q of points) go(q, by);
  };
  const street = (a: Point, b: Point, by: number) => {
    const auto = vehicle(by) || by === CYCLE;
    const steps = roads(city, auto).path(a, b);
    if (!steps) return false;
    const rounded = turnCorners(steps, auto ? 1.18 : 0.21);
    stretch(rounded, by);
    return true;
  };
  const between = (a: Point, b: Point, by: number, ferryEnd?:'in'|'out') => {
    if (!vehicle(by) && by !== CYCLE) return street(a, b, by === STEPS ? STEPS : WALKING);
    const v = roads(city, true).project(a),
      w = roads(city, true).project(b);
    if (!v || !w) return false;
    const kerb = mix(a, v.point, spec.taxi?.2:.36),
      exit = mix(b, w.point, spec.taxi?.2:.36);
    go(kerb, ferryEnd==="out"?by:WALKING);
    pause(by, by === CYCLE ? 0.66 : 1.55);
    go(v.point, by);
    if (!street(v.point, w.point, by)) return false;
    go(exit, by);
    pause(by, by === CYCLE ? 0.52 : 1.1);
    go(b,ferryEnd==='in'?by:WALKING);
    return true;
  };
  const a = spec.origin ? curbAt(city, start, 10) : from.curb,
    b = spec.finish ? curbAt(city, finish, 10) : to.curb;
  if (!a || !b) return;
  if (spec.lead) stretch(spec.lead, WALKING);
  go(a);
  if (side(a) !== side(b) || mode === FERRY || spec.canoe) {
    const sail = spec.canoe ? CANOE : FERRY;
    const one = wharf(a, spec.wharves?.origin ?? quayX(a.x)),
      two = wharf(b, spec.wharves?.destination ?? quayX(b.x));
    if(spec.taxi){
      if(!between(a,one.gate,mode,'in'))return
    }else if (!street(a, one.gate, WALKING)) return;
    go(one.pier,spec.taxi?mode:WALKING);
    pause(sail, 2.4);
    go(one.float, sail);
    go(one.lane, sail);
    if (side(a) === side(b) && Math.abs(one.lane.x - two.lane.x) < 2) {
      const sign = side(a) ? -1 : 1;
      if (spec.circuit) {
        const run =
          spec.circuit === 'shelter'
            ? [
                [-6, -1],
                [-13, -2.5],
                [-18, -0.5],
                [-19.5, 2],
                [-16, 4.2],
                [-8, 4.6],
                [2, 2.4],
                [4, 0.3],
              ]
            : spec.circuit === 'tour'
              ? [
                  [-4, -2],
                  [-14, -3],
                  [-25, 0.6],
                  [-34, 5],
                  [-30, 8],
                  [-15, 9],
                  [-6, 7],
                  [6, 9],
                  [14, 7],
                  [18, 2],
                  [13, -1],
                  [6, -2],
                ]
              : [
                  [-5, 1.3],
                  [-8, 7.5],
                  [-4, 11],
                  [4, 12.5],
                  [14, 11],
                  [23, 7],
                  [25, 3],
                  [21, 1],
                  [9, 2],
                  [4, -1],
                ];
        const dir = one.lane.x + 27 > city.east * BLOCK ? -1 : 1;
        const buoys = run.map(([x, z]) => add(one.lane, point(dir * x, sign * z)));
        const course = turnCorners([one.lane, ...buoys, one.lane], 2.65);
        for (const [i, p] of course.entries()) {
          go(p, sail);
          if (i === Math.floor(course.length * 0.53)) pause(sail, 8);
        }
      } else {
        go(add(one.lane, point(6, 5 * sign)), sail);
        go(add(one.lane, point(1, 7 * sign)), sail);
        go(add(one.lane, point(-5, 4 * sign)), sail);
      }
    }
    go(two.lane, sail);
    go(two.float, sail);
    go(two.pier, sail);
    pause(sail, 1.4);
    go(two.gate,spec.taxi?mode:WALKING);
    if(spec.taxi){
      if(!between(two.gate,b,mode,'out'))return
    }else if (!street(two.gate, b, WALKING)) return;
  } else if (!between(a, b, mode)) return;
  go(b);
  if (spec.tail) stretch(spec.tail, WALKING);
  go(spec.returnTo ?? finish);
  if (path.length === 1) pause(WALKING, 0.1);
  return path;
}
export function timePlan(path: Waypoint[], start: number, end: number): Stop[] {
  const weight = path.reduce((v, p) => v + p.weight, 0) || 1;
  let value = 0;
  const span = Math.max(0.25, end - start);
  return path.map((p, i) => {
    value += p.weight;
    return {
      x: p.x,
      z: p.z,
      ...(p.height ? { height: p.height } : {}),
      by: p.by,
      at: !i ? start : i === path.length - 1 ? end : start + (span * value) / weight,
    };
  });
}
export function legAt(stops: Stop[], t: number) {
  let l = 1,
    r = stops.length - 1;
  while (l < r) {
    const m = (l + r) >> 1;
    if (stops[m].at < t) l = m + 1;
    else r = m;
  }
  return l;
}
export function sample(stops: Stop[], t: number) {
  const leg = legAt(stops, t),
    v = stops[leg],
    u = stops[leg - 1];
  const fraction = clamp((t - u.at) / (v.at - u.at || 1)),
    q = mix(u, v, fraction);
  const moving = !near(u, v) && t >= stops[0].at && t <= stops.at(-1)!.at;
  let direction = unit(sub(v, u));
  if (!direction.x && !direction.z) {
    let j = leg + 1;
    while (j < stops.length && near(stops[j], v)) j++;
    if (j < stops.length) direction = unit(sub(stops[j], v));
    else {
      j = leg - 2;
      while (j >= 0 && near(stops[j], v)) j--;
      direction = j >= 0 ? unit(sub(v, stops[j])) : point(1, 0);
    }
  }
  const height = (u.height ?? 0) * (1 - fraction) + (v.height ?? 0) * fraction;
  return { ...q, height, by: v.by, direction, moving, leg, fraction };
}
// People walking in company form a staggered pair of files, facing the
// next step on their own path. Riders share the same actual vehicle.
export function passenger(route: Passage, now: number, i: number) {
  const personal = route.approaches?.[route.people[i]];
  if (personal?.leave && now <= personal.leave.at(-1)!.at) return sample(personal.leave, now);
  if (personal?.arrive && now >= personal.arrive[0].at) return sample(personal.arrive, now);
  return formation(route, now, i);
}
export function formation(route: Passage, now: number, i: number) {
  const a = sample(route.stops, now);
  if (vehicle(a.by) || waterborne(a.by) || route.people.length < 2) return a;
  const t = (now - route.start) / (route.end - route.start || 1);
  const spread = route.approaches ? 1 : clamp(Math.min(t, route.stand ? 1 : 1 - t) * 16);
  const pair = a.by !== CYCLE;
  const trail = (pair ? Math.floor(i / 2) * 0.75 : i * 1.95) * spread;
  let foot = point(a.x, a.z),
    leg = a.leg - 1,
    d = trail;
  while (leg >= 0 && d > 0) {
    const p = route.stops[leg--],
      span = dist(foot, p);
    if (span > 0) foot = mix(foot, p, clamp(d / span));
    d -= span;
  }
  if (pair) foot = add(foot, mul(left(a.direction), (i % 2 ? 0.34 : -0.34) * spread));
  return { ...a, x: foot.x, z: foot.z };
}
export function tickets(r: Passage): Ticket[] {
  return r.ticket ? [r.ticket, ...(r.changes ?? [])] : [];
}
export function boardingAt(r: Passage, t: number) {
  if (!r.ticket) return;
  if (t <= r.ticket.end) return r.ticket;
  return r.changes?.find((q) => q.end >= t);
}
export function aboard(r: Passage, t: number) {
  const part = boardingAt(r, t);
  return part && t > part.start ? part : undefined;
}
function validTicket(t: Ticket, lo: number, hi: number) {
  return (
    !!t &&
    [t.run, t.line, t.board, t.exit].every((x) => typeof x === 'string' && x.length < 192) &&
    Number.isFinite(t.start) &&
    Number.isFinite(t.end) &&
    t.end > t.start &&
    t.start >= lo &&
    t.end <= hi
  );
}
function validWalk(r: Passage, a: Stop[]) {
  return (
    Array.isArray(a) &&
    a.length >= 2 &&
    a.length <= 4096 &&
    a.every(
      (t, i) =>
        t &&
        t.by === WALKING &&
        Number.isFinite(t.x) &&
        Number.isFinite(t.z) &&
        Number.isFinite(t.at) &&
        Math.max(Math.abs(t.x), Math.abs(t.z)) < 6500 &&
        t.at >= r.start &&
        t.at <= r.end &&
        (t.height === undefined || (Number.isFinite(t.height) && Math.abs(t.height) < 128)) &&
        (!i || a[i - 1].at <= t.at),
    )
  );
}
export function validPassage(r: Passage) {
  return (
    !!r &&
    Array.isArray(r.people) &&
    r.people.length <= 80 &&
    r.people.every((id) => typeof id === 'string') &&
    typeof r.id === 'string' &&
    typeof r.from === 'string' &&
    typeof r.to === 'string' &&
    Number.isFinite(r.start) &&
    Number.isFinite(r.end) &&
    r.end > r.start &&
    (r.taxi===undefined||typeof r.taxi==='string'&&/^T[0-9]{2}$/.test(r.taxi))&&
    Number.isInteger(r.mode) &&
    r.mode >= 0 &&
    r.mode <= 7 &&
    (!r.waitingExit ||
      (Number.isFinite(r.waitingExit.minutes) &&
        r.waitingExit.minutes >= 0 &&
        r.waitingExit.minutes <= 720 &&
        Number.isFinite(r.waitingExit.checkAt) &&
        !!r.waitingExit.marks &&
        r.people.every((id) => {
          const q = r.waitingExit!.marks[id];
          return (
            q &&
            Number.isFinite(q.x) &&
            Number.isFinite(q.z) &&
            Math.min(q.x, q.z) >= 0 &&
            Math.max(q.x, q.z) < 200 &&
            Number.isInteger(q.level) &&
            q.level >= 0 &&
            q.level <= 4 &&
            Number.isFinite(q.rise) &&
            Math.abs(q.rise) < 8
          );
        }))) &&
    (r.outside === undefined || typeof r.outside === 'boolean') &&
    (!r.approaches ||
      (typeof r.approaches === 'object' &&
        Object.entries(r.approaches).every(
          ([id, a]) =>
            r.people.includes(id) &&
            a &&
            (!a.leave || (validWalk(r, a.leave) && a.leave[0].at === r.start)) &&
            (!a.arrive || (validWalk(r, a.arrive) && a.arrive.at(-1)!.at === r.end)) &&
            (!a.leave || !a.arrive || a.leave.at(-1)!.at <= a.arrive[0].at),
        ))) &&
    (r.purpose === 'sailing'
      ? !!r.helm &&
        typeof r.helm.owner === 'string' &&
        r.helm.owner.length <= 100 &&
        !!r.helm.goal &&
        Number.isFinite(r.helm.goal.x) &&
        Number.isFinite(r.helm.goal.z) &&
        Number.isInteger(r.helm.run) &&
        typeof r.helm.returning === 'boolean' &&
        typeof r.helm.crewed === 'boolean' &&
        r.helm.crewed === !!r.people.length
      : !r.helm) &&
    (!r.publicRun ||
      (r.purpose === 'vehicle' &&
        typeof r.publicRun.line === 'string' &&
        r.publicRun.line.length < 48 &&
        Number.isFinite(r.publicRun.departure) &&
        ['bus', 'ferry', 'traffic', 'post', 'lorries'].includes(r.publicRun.service))) &&
    (!r.ticket || validTicket(r.ticket, r.start, r.end)) &&
    (!r.changes ||
      (r.ticket &&
        Array.isArray(r.changes) &&
        r.changes.length < 8 &&
        r.changes.every((t, i, legs) => validTicket(t, i ? legs[i - 1].end : r.ticket!.end, r.end)))) &&
    Array.isArray(r.stops) &&
    r.stops.length >= 2 &&
    r.stops.length <= 4096 &&
    r.stops.every(
      (v, i) =>
        v &&
        Number.isInteger(v.by) &&
        v.by >= 0 &&
        v.by <= 7 &&
        Number.isFinite(v.at) &&
        (v.call === undefined || (typeof v.call === 'string' && v.call.length <= 128)) &&
        (v.height === undefined || (Number.isFinite(v.height) && Math.abs(v.height) < 128)) &&
        Number.isFinite(v.x) &&
        Number.isFinite(v.z) &&
        Math.max(Math.abs(v.x), Math.abs(v.z)) < 6500 &&
        (!i ? v.at === r.start : v.at >= r.stops[i - 1].at),
    ) &&
    r.stops.at(-1)!.at === r.end
  );
}
