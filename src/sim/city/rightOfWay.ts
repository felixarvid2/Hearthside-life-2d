// Reserve space *and time*. Comparing the two swept segments avoids missing
// cars that cross each other between simulation ticks at high game speeds.
import { type Passage, type Stop, vehicle, waterborne, CYCLE } from '../../world/city/itinerary';
import { type Point, dist, sub, dot, mix, clamp, near } from '../../world/free/math';

const radius = (p: Passage, by: number) =>
  vehicle(by)
    ? by === 1
      ? 1.83
      : 1.55
    : waterborne(by)
      ? 1.9
      : by === CYCLE
        ? 0.66
        : p.people.length > 1
          ? 0.54
          : 0.255;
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
      let gap = radius(a, v.by) + radius(b, t.by);
      if (vehicle(v.by) && vehicle(t.by)) {
        const ux = v.x - u.x,
          uz = v.z - u.z,
          sx = t.x - s.x,
          sz = t.z - s.z;
        // Oncoming lanes have room side by side. Passing distance is
        // governed by vehicle width instead of its length.
        if (ux * sx + uz * sz < 0 && Math.abs(ux * sz - uz * sx) < 0.001) gap = 1.86;
      }
      if (
        Math.max(u.x, v.x) + gap > Math.min(s.x, t.x) &&
        Math.max(s.x, t.x) + gap > Math.min(u.x, v.x) &&
        Math.max(u.z, v.z) + gap > Math.min(s.z, t.z) &&
        Math.max(s.z, t.z) + gap > Math.min(u.z, v.z) &&
        sweep(at(u, v, start), at(u, v, end), at(s, t, start), at(s, t, end)) < gap * gap - 0.00001
      )
        return { i, j, until: t.at, at: start, gap };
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
  // Deadlock at a shared gate. Wait at the point of origin for a clear slot.
  return delayed(plan, Math.max(...other.map((r) => r.end)) - plan.start + 0.26);
}
