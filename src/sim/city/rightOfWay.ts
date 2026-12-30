// Reserve space *and time*. Comparing the two swept segments avoids missing
// cars that cross each other between simulation ticks at high game speeds.
import {
  type Passage,
  type Stop,
  vehicle,
  waterborne,
  CYCLE,
  BUS,
  VAN,
  CANOE,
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
        ? 2.62
        : 4.29
      : by === CYCLE
        ? 0.9
        : foot(p);
const share = (a: Passage, b: Passage, t: number) =>
  a.ticket &&
  (b.id === a.ticket.run || (b.ticket?.run === a.ticket.run && t >= b.ticket.start && t <= b.ticket.end)) &&
  t >= a.ticket.start - 0.65 &&
  t <= a.ticket.end + 0.65;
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
            ? [2.48, 0.58]
            : waterborne(by)
              ? [3.93, 1.58]
              : [1.93, 0.91];
  return { d, wide, long, point: false };
}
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
  const extent = (p: typeof A, x: number, z: number) =>
    p.point ? p.wide : Math.abs(p.d.x * x + p.d.z * z) * p.long + Math.abs(p.d.x * z - p.d.z * x) * p.wide;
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
    if (end > start) {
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
function afterHold(plan: Passage, i: number, delay: number): Passage {
  const stops = plan.stops.slice(0, i + 1);
  stops.push({ ...plan.stops[i], at: plan.stops[i].at + delay });
  for (let j = i + 1; j < plan.stops.length; j++)
    stops.push({ ...plan.stops[j], at: plan.stops[j].at + delay });
  return { ...plan, stops, end: stops.at(-1)!.at };
}
function yieldBefore(plan: Passage, step: number, gap: number, delay: number) {
  const stops = plan.stops;
  const a = stops[step - 1],
    b = stops[step];
  const body = radius(plan, b.by);
  // Hold on the approach to a crossing instead of stopping on the zebra.
  if (dist(a, b) > 2 * gap + body + 1 && !near(a, b)) {
    const fraction = Math.min(0.25, (body + 0.25) / dist(a, b));
    const q = { ...mix(a, b, fraction), at: a.at + (b.at - a.at) * fraction, by: b.by };
    const out = stops.slice();
    out.splice(step, 0, q);
    return afterHold({ ...plan, stops: out }, step, delay);
  }
  let index = step - 1;
  while (index > 0 && dist(stops[index], b) < gap + body + 0.8) index--;
  if (index === 0) return;
  return afterHold(plan, index, delay);
}
export function delayed(p: Passage, delta: number): Passage {
  return {
    ...p,
    start: p.start + delta,
    end: p.end + delta,
    stops: p.stops.map((v) => ({ ...v, at: v.at + delta })),
  };
}
/** A moving participant can wait and give way. A scheduled background
 * departure can be delayed before it leaves its parking place. */
export function reserve(plan: Passage, traffic: Passage[]) {
  const other = traffic.filter(
    (p) => p.id !== plan.id && p.end > plan.start && !p.people.some((id) => plan.people.includes(id)),
  );
  if (!other.length) return plan;
  let candidate = plan;
  for (let tries = 0; tries < 16; tries++) {
    let first: ReturnType<typeof conflict>;
    for (const r of other) {
      const meet = conflict(candidate, r);
      if (meet && (!first || meet.i < first.i)) first = meet;
    }
    if (!first) return candidate;
    const delay = Math.ceil(Math.max(0.25, Math.min(1.75, first.until - first.at + 0.28)) * 4) / 4;
    const waited = yieldBefore(candidate, first.i, first.gap, delay);
    if (waited && tries < 5) candidate = waited;
    else candidate = delayed(plan, Math.ceil((candidate.end - plan.end + delay) * 4) / 4);
  }
  // A blocked gate can require a longer wait. Only wait for a participant
  // actually blocking this slot. A distant future booking is irrelevant.
  // Each jump clears at least one route for good, so the loop is bounded.
  for (let k = 0; k < other.length; k++) {
    let until = candidate.start;
    for (const r of other) if (conflict(candidate, r)) until = Math.max(until, r.end);
    if (until <= candidate.start) break;
    candidate = delayed(plan, Math.ceil((until - plan.start + 0.001) * 4) / 4);
  }
  return candidate;
}
