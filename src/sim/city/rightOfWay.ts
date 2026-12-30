// Reserve space *and time*. Comparing the two swept segments avoids missing
// cars that cross each other between simulation ticks at high game speeds.
import {
  type Passage,
  boardingAt,
  type Stop,
  vehicle,
  waterborne,
  CYCLE,
  BUS,
  VAN,
  CANOE,
  hull,
  sample,
} from '../../world/city/itinerary';
import { type Point, dist, sub, dot, mix, clamp, near } from '../../world/free/math';

const foot = (p: Passage) => (p.people.length > 1 ? 0.54 : 0.255);
const machine = (by: number) => vehicle(by) || waterborne(by) || by === CYCLE;
const radius = (p: Passage, by: number) =>
  vehicle(by)
    ? by === BUS
      ? 3.67
      : by === VAN
        ? 2.45
        : 2.2
    : waterborne(by)
      ? by === CANOE
        ? Math.hypot(hull(p.people.length).length, hull(p.people.length).width) + 0.1
        : 4.29
      : by === CYCLE
        ? 0.9
        : foot(p);
function share(a: Passage, b: Passage, t: number) {
  if (!a.ticket) return false;
  const ride = boardingAt(a, t - 0.65);
  if (!ride || t < ride.start - 0.65 || t > ride.end + 0.65) return false;
  if (b.id === ride.run) return true;
  const other = boardingAt(b, t - 0.65);
  return other && other.run === ride.run && t >= other.start - 0.65 && t <= other.end + 0.65;
}
// Each axle follows an oriented rectangle matching its sprite. Project the
// relative motion onto both pairs of axes. A separating interval on any
// axis rules out a collision throughout the whole step, even at 15x speed.
function shape(p: Passage, i: number) {
  const u = p.stops[i - 1],
    v = p.stops[i],
    by = v.by;
  if (!machine(by)) return { d: { x: 1, z: 0 }, wide: foot(p), long: foot(p), point: true };
  const l = dist(u, v);
  const d =
    l > 0.00001 ? { x: (v.x - u.x) / l, z: (v.z - u.z) / l } : sample(p.stops, (u.at + v.at) * 0.5).direction;
  const [long, wide] =
    by === BUS
      ? [3.5, 1.1]
      : by === VAN
        ? [2.21, 1]
        : by === CYCLE
          ? [0.81, 0.37]
          : by === CANOE
            ? [hull(p.people.length).length + 0.03, hull(p.people.length).width + 0.04]
            : waterborne(by)
              ? [3.93, 1.58]
              : [1.93, 0.91];
  return { d, wide, long, point: false };
}
type Bounds = ReturnType<typeof shape>;
const extent = (p: Bounds, x: number, z: number) =>
  p.point ? p.wide : Math.abs(p.d.x * x + p.d.z * z) * p.long + Math.abs(p.d.x * z - p.d.z * x) * p.wide;
function collision(
  a: Passage,
  i: number,
  b: Passage,
  j: number,
  start: number,
  end: number,
  from: Point,
  to: Point,
  other: Point,
  there: Point,
) {
  const A = shape(a, i),
    B = shape(b, j);
  const q = sub(from, other),
    v = sub(sub(to, from), sub(there, other));
  let lo = 0,
    hi = 1;
  const axis = (x: number, z: number) => {
    const w = extent(A, x, z) + extent(B, x, z),
      r = q.x * x + q.z * z,
      m = v.x * x + v.z * z;
    if (Math.abs(m) < 1e-8) return Math.abs(r) < w - 1e-6;
    const enter = (-w - r) / m,
      exit = (w - r) / m;
    lo = Math.max(lo, Math.min(enter, exit));
    hi = Math.min(hi, Math.max(enter, exit));
    return lo < hi - 1e-8;
  };
  if (
    (!A.point && (!axis(A.d.x, A.d.z) || !axis(A.d.z, -A.d.x))) ||
    (!B.point && (!axis(B.d.x, B.d.z) || !axis(B.d.z, -B.d.x)))
  )
    return;
  return { at: start + lo * (end - start), until: start + hi * (end - start) };
}
const at = (u: Stop, v: Stop, t: number) => mix(u, v, clamp((t - u.at) / (v.at - u.at || 1)));
function sweep(a: Point, b: Point, c: Point, d: Point) {
  const r = sub(a, c),
    v = sub(sub(b, a), sub(d, c)),
    den = dot(v, v);
  const f = den ? clamp(-dot(r, v) / den) : 0;
  const x = r.x + v.x * f,
    z = r.z + v.z * f;
  return x * x + z * z;
}
const separateStoreys = (a: Stop, b: Stop, c: Stop, d: Stop) =>
  Math.max(a.height ?? 0, b.height ?? 0) + 1.85 < Math.min(c.height ?? 0, d.height ?? 0) ||
  Math.max(c.height ?? 0, d.height ?? 0) + 1.85 < Math.min(a.height ?? 0, b.height ?? 0);
// A late bus on the other side of town never constrains this road.
// Cache conservative spatial bounds, then use continuous collision tests
// on every pair that could actually touch.
type Envelope = {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  first: Stop;
  last: Stop;
  n: number;
  people: number;
};
const boxes = new WeakMap<Stop[], Envelope>();
function envelope(r: Passage) {
  const a = r.stops,
    count = r.people.length,
    prev = boxes.get(a);
  if (
    prev &&
    prev.people === count &&
    prev.n === a.length &&
    prev.first === a[0] &&
    prev.last === a[a.length - 1]
  )
    return prev;
  let x0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    z1 = -Infinity,
    rad = 0,
    last = -1;
  for (const q of a) {
    if (q.by !== last) {
      last = q.by;
      rad = Math.max(rad, radius(r, q.by));
    }
    x0 = Math.min(x0, q.x);
    x1 = Math.max(x1, q.x);
    z0 = Math.min(z0, q.z);
    z1 = Math.max(z1, q.z);
  }
  rad += 0.02;
  const box = {
    x0: x0 - rad,
    x1: x1 + rad,
    z0: z0 - rad,
    z1: z1 + rad,
    first: a[0],
    last: a[a.length - 1],
    n: a.length,
    people: count,
  };
  boxes.set(a, box);
  return box;
}
const overlaps = (a: Envelope, b: Envelope) => a.x0 <= b.x1 && a.z0 <= b.z1 && a.x1 >= b.x0 && a.z1 >= b.z0;
export function conflict(a: Passage, b: Passage) {
  if (a.end <= b.start || b.end <= a.start) return;
  const aa = a.stops,
    bb = b.stops;
  let i = 1,
    j = 1;
  while (i < aa.length && j < bb.length) {
    const u = aa[i - 1],
      v = aa[i],
      s = bb[j - 1],
      t = bb[j];
    const start = Math.max(u.at, s.at),
      end = Math.min(v.at, t.at);
    if (end > start && !separateStoreys(u, v, s, t)) {
      const gap = radius(a, v.by) + radius(b, t.by);
      if (
        Math.max(u.x, v.x) + gap > Math.min(s.x, t.x) &&
        Math.max(s.x, t.x) + gap > Math.min(u.x, v.x) &&
        Math.max(u.z, v.z) + gap > Math.min(s.z, t.z) &&
        Math.max(s.z, t.z) + gap > Math.min(u.z, v.z) &&
        !share(a, b, start) &&
        !share(b, a, start)
      ) {
        const A = at(u, v, start),
          B = at(u, v, end),
          C = at(s, t, start),
          D = at(s, t, end);
        if (sweep(A, B, C, D) < gap * gap - 0.00001) {
          if (!machine(v.by) && !machine(t.by)) return { i, j, until: t.at, at: start, gap };
          const impact = collision(a, i, b, j, start, end, A, B, C, D);
          if (impact) return { i, j, ...impact, gap };
        }
      }
    }
    if (v.at <= t.at) i++;
    if (t.at <= v.at) j++;
  }
}
export function delayed(p: Passage, delta: number): Passage {
  return {
    ...p,
    start: p.start + delta,
    end: p.end + delta,
    stops: p.stops.map((v) => ({ ...v, at: v.at + delta })),
  };
}
// For each pair of edges, u and v are distances along those edges as
// fractions. Clip the unit square by the two oriented vehicle bodies.
// The remaining polygon projects to an interval of forbidden departure
// delays. This detects a moving contact *between* quarter-minute ticks.
type Pair = { u: number; v: number };
function forbidden(
  a: Stop,
  b: Stop,
  A: Bounds,
  c: Stop,
  d: Stop,
  B: Bounds,
  margin: number,
  unavailable: Uint8Array,
  waiting = false,
) {
  if (separateStoreys(a, b, c, d)) return;
  let square: Pair[] = [
    { u: 0, v: 0 },
    { u: 1, v: 0 },
    { u: 1, v: 1 },
    { u: 0, v: 1 },
  ];
  const clip = (x: number, z: number) => {
    const limit = extent(A, x, z) + extent(B, x, z) + margin;
    const k = x * (a.x - c.x) + z * (a.z - c.z) - limit;
    const e = x * (b.x - a.x) + z * (b.z - a.z),
      f = x * (c.x - d.x) + z * (c.z - d.z);
    const next: Pair[] = [];
    let h = square.at(-1)!;
    let last = k + h.u * e + h.v * f;
    for (const p of square) {
      const dist = k + p.u * e + p.v * f;
      if (last <= 0 !== dist <= 0) {
        const t = last / (last - dist);
        next.push({ u: h.u + (p.u - h.u) * t, v: h.v + (p.v - h.v) * t });
      }
      if (dist <= 0) next.push(p);
      last = dist;
      h = p;
    }
    square = next;
    return square.length > 0;
  };
  const axis = (x: number, z: number) => clip(x, z) && clip(-x, -z) && clip(z, -x) && clip(-z, x);
  if (!A.point && !axis(A.d.x, A.d.z)) return;
  if (!B.point && !axis(B.d.x, B.d.z)) return;
  if (A.point && B.point && !axis(1, 0)) return;
  let lo = Infinity,
    hi = -Infinity;
  for (const p of square) {
    const t = c.at - a.at + (d.at - c.at) * p.v - (b.at - a.at) * p.u;
    lo = Math.min(lo, t);
    hi = Math.max(hi, t);
  }
  const i = Math.max(0, Math.ceil(lo * 4 - 0.002) - (waiting ? 1 : 0));
  const j = Math.min(unavailable.length, Math.floor(hi * 4 + 0.002) + 1);
  if (i < j) unavailable.fill(1, i, j);
}

function approaches(p: Passage) {
  const stops: Stop[] = [p.stops[0]];
  for (let i = 1; i < p.stops.length; i++) {
    const a = stops.at(-1)!,
      b = p.stops[i];
    const l = dist(a, b),
      body = radius(p, b.by);
    if (l > 2 * body + 5) {
      const portion = Math.min(0.25, (body + 1.25) / l);
      for (const f of [portion, 1 - portion])
        stops.push({
          ...mix(a, b, f),
          at: a.at + (b.at - a.at) * f,
          by: b.by,
          ...(a.height || b.height ? { height: (a.height ?? 0) * (1 - f) + (b.height ?? 0) * f } : {}),
        });
    }
    stops.push(b);
  }
  return { ...p, stops };
}
function slot(plan: Passage, traffic: Passage[], maximum: number) {
  // At each corner remember every reachable delay, including those that
  // need an earlier wait because another car is about to occupy this corner.
  const path = approaches(plan),
    stops = path.stops;
  const size = maximum * 4 + 1,
    units = new Int32Array(size),
    cost = new Int32Array(size);
  const allow = new Uint8Array(size),
    wait = new Uint8Array(size);
  const links = new Int16Array(size * stops.length);
  const NO = 1000000000;
  for (let k = 0; k < size; k++) cost[k] = k * 5; // a departure may wait at its origin
  const nearby = traffic.filter((p) => p.start < plan.end + maximum);
  const slices = nearby.map((r) => ({ r, bounds: envelope(r), from: 1 }));
  const margin = 0.012;
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1],
      b = stops[i],
      A = shape(path, i);
    const radiusA = radius(path, b.by) + margin;
    allow.fill(0);
    wait.fill(0);
    const x0 = Math.min(a.x, b.x) - radiusA,
      x1 = Math.max(a.x, b.x) + radiusA;
    const z0 = Math.min(a.z, b.z) - radiusA,
      z1 = Math.max(a.z, b.z) + radiusA;
    for (const index of slices) {
      const { r, bounds } = index;
      if (
        r.end <= a.at ||
        r.start >= b.at + maximum ||
        x0 > bounds.x1 ||
        x1 < bounds.x0 ||
        z0 > bounds.z1 ||
        z1 < bounds.z0
      )
        continue;
      // The window moves only forwards along a path. Never revisit an
      // earlier segment after its latest possible time has passed.
      while (index.from < r.stops.length && r.stops[index.from].at < a.at) index.from++;
      for (let j = index.from; j < r.stops.length; j++) {
        const c = r.stops[j - 1],
          d = r.stops[j];
        if (c.at > b.at + maximum) break;
        if (d.at < a.at) continue;
        const gap = radiusA + radius(r, d.by);
        if (
          Math.max(a.x, b.x) + gap < Math.min(c.x, d.x) ||
          Math.max(c.x, d.x) + gap < Math.min(a.x, b.x) ||
          Math.max(a.z, b.z) + gap < Math.min(c.z, d.z) ||
          Math.max(c.z, d.z) + gap < Math.min(a.z, b.z)
        )
          continue;
        const B = shape(r, j);
        forbidden(a, b, A, c, d, B, margin, allow);
        if (i > 1 && c.at <= a.at + maximum) forbidden(a, a, A, c, d, B, margin, wait, true);
      }
    }
    const turn =
      i > 1 &&
      b.by === a.by &&
      machine(b.by) &&
      dot(sub(a, stops[i - 2]), sub(b, a)) < 0.96 * dist(a, stops[i - 2]) * dist(a, b);
    const inconvenient = turn || a.by !== b.by || !!a.call || near(a, b);
    let at = NO,
      link = -1,
      best = NO;
    for (let k = 0; k < size; k++) {
      if (k === 0 || wait[k - 1] || i === 1 || a.call) {
        at = NO;
        link = -1;
      } else if (at !== NO) at += (inconvenient ? 9 : 1) + (link === k - 1 ? 3 : 0);
      if (cost[k] < at) {
        at = cost[k];
        link = k;
      }
      units[k] = allow[k] ? NO : at;
      links[size * i + k] = link;
      best = Math.min(best, units[k]);
    }
    if (best === NO) return;
    cost.set(units);
  }
  let k = cost.findIndex((n) => n < NO);
  if (k < 0) return;
  const result: Stop[] = [];
  for (let i = stops.length - 1; i > 0; i--) {
    result.push({ ...stops[i], at: stops[i].at + k * 0.25 });
    const before = links[size * i + k];
    if (k !== before) result.push({ ...stops[i - 1], by: stops[i].by, at: stops[i - 1].at + k * 0.25 });
    k = before;
  }
  result.push({ ...stops[0], at: stops[0].at + k * 0.25 });
  result.reverse();
  // Collapse redundant split points after planning. Hold points remain
  // exactly where they were tested, including their facing on departure.
  const compact: Stop[] = [result[0]];
  for (let i = 1; i + 1 < result.length; i++) {
    const p = result[i],
      last = compact.at(-1)!,
      next = result[i + 1];
    if (
      !p.call &&
      last.by === p.by &&
      p.by === next.by &&
      !near(last, p) &&
      !near(p, next) &&
      next.at > last.at &&
      !p.height &&
      !last.height &&
      !next.height &&
      dist(mix(last, next, (p.at - last.at) / (next.at - last.at)), p) < 0.00001
    )
      continue;
    compact.push(p);
  }
  compact.push(result.at(-1)!);
  const safe = { ...plan, stops: compact, start: compact[0].at, end: compact.at(-1)!.at };
  if (!nearby.some((r) => conflict(safe, r))) return safe;
}
/** Only recalculate when two swept shapes really meet. The common case
 * has no extra allocation and keeps the original timing exactly. */
export function reserve(plan: Passage, traffic: Passage[]) {
  const box = envelope(plan);
  const other = traffic.filter(
    (p) =>
      p.id !== plan.id &&
      p.end > plan.start &&
      overlaps(box, envelope(p)) &&
      (!plan.people.length || !p.people.some((id) => plan.people.includes(id))),
  );
  if (!other.some((r) => conflict(plan, r))) return plan;
  const result = slot(plan, other, 7) ?? slot(plan, other, 32);
  if (result) return result;
  // A fully blocked entrance. Advance beyond the conflicting participant,
  // never beyond an unrelated booking in another neighbourhood.
  let candidate = plan;
  for (let k = 0; k < other.length; k++) {
    let until = candidate.start;
    for (const r of other) if (conflict(candidate, r)) until = Math.max(until, r.end);
    if (until <= candidate.start) break;
    candidate = delayed(plan, Math.ceil((until - plan.start + 0.001) * 4) / 4);
  }
  return candidate;
}
