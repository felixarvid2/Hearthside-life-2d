// Coordinates are in flight lanes. A recorded command is a turn toward a lane,
// not an instantaneous jump. Replay drives the HUD, results and save recovery.
export const orbits = [
  ['Månhavet', 'Moon Sea', '#d8ccab', '#817e9f'],
  ['Isringen', 'Ice Ring', '#9fe8ff', '#5286bc'],
  ['Kometbrunnen', 'Comet Well', '#fec18a', '#c16c79'],
] as const;
export const instruments = [
  ['Foto', 'Photo', '◉', '#91d8ef'],
  ['Prov', 'Sample', '◆', '#ffc057'],
  ['Signal', 'Signal', '✦', '#baec94'],
] as const;
export type Lane = 0 | 1 | 2;
export type FlightPlan = {
  pad: { x: number; z: number };
  target: Lane;
  seed: number;
  boost: number;
  commands: { at: number; lane: Lane; instrument: Lane }[];
};
type Marker = { at: number; lane: Lane; instrument: Lane; debris?: Lane };
export const isLane = (i: unknown): i is Lane => i === 0 || i === 1 || i === 2;
export const intercepts = (target: Lane) => 8 + target * 2;
export const landing = (target: Lane) => 15 + intercepts(target) * 5;
export const airborne = (t: number, duration: number) => t >= 2 && t < duration - 2;
export const inOrbit = (t: number, duration: number) => t >= 7 && t < duration - 7;
export const altitude = (t: number, duration: number) => {
  const d = Math.min(t, duration - t);
  if (d <= 2) return 0;
  return Math.pow(Math.min(1, (d - 2) / 5), 2) * 215;
};
export function checkPlan(f: FlightPlan, elapsed: number, width: number, depth: number, duration: number) {
  return (
    !!f &&
    isLane(f.target) &&
    landing(f.target) === duration &&
    !!f.pad &&
    Number.isInteger(f.pad.x) &&
    Number.isInteger(f.pad.z) &&
    f.pad.x > 0 &&
    f.pad.x < width - 1 &&
    f.pad.z > 0 &&
    f.pad.z < depth - 1 &&
    Number.isInteger(f.seed) &&
    f.seed >= 0 &&
    f.seed < 0x7fffffff &&
    Number.isInteger(f.boost) &&
    f.boost >= 0 &&
    f.boost <= 6 &&
    Array.isArray(f.commands) &&
    f.commands.length <= 128 &&
    f.commands.every(
      (p, i) =>
        !!p &&
        isLane(p.lane) &&
        isLane(p.instrument) &&
        Number.isFinite(p.at) &&
        p.at >= 0 &&
        p.at <= elapsed + 0.25 &&
        p.at <= duration - 7 &&
        (!i || p.at > f.commands[i - 1].at),
    )
  );
}
export function obstacles(plan: FlightPlan) {
  const markers: Marker[] = [];
  let seed = plan.seed;
  const random = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % n;
  };
  for (let i = 0; i < intercepts(plan.target); i++) {
    const prev = markers[i - 1];
    const lane = (!prev ? (random(2) ? 0 : 2) : (prev.lane + 1 + random(2)) % 3) as Lane;
    const instrument = (i < 3 ? (i + plan.target) % 3 : random(3)) as Lane;
    const debris = (i > 0 && random(4) <= plan.target ? (lane + 1 + random(2)) % 3 : undefined) as
      | Lane
      | undefined;
    markers.push({ at: 11 + 5 * i, lane, instrument, debris });
  }
  return markers;
}
const approach = (x: number, target: Lane, d: number) => x + Math.max(-d, Math.min(d, target - x));
export function trajectory(f: FlightPlan, elapsed: number) {
  const marks = obstacles(f);
  let x = 1,
    lane: Lane = 1,
    instrument: Lane = 0,
    last = 0,
    k = 0;
  let charge = 12 + f.target * 4 + f.boost * 2;
  const motor = 0.65 + f.boost * 0.04;
  const advance = (t: number) => {
    while (k < f.commands.length && f.commands[k].at <= t) {
      const event = f.commands[k++];
      x = approach(x, lane, Math.max(0, event.at - last) * motor);
      const cost = Math.abs(lane - event.lane);
      if (charge >= cost) {
        charge -= cost;
        lane = event.lane;
      }
      instrument = event.instrument;
      last = event.at;
    }
    x = approach(x, lane, Math.max(0, t - last) * motor);
    last = t;
  };
  let hits = 0,
    streak = 0,
    best = 0,
    score = 0;
  let shield = 1 + Math.floor(f.boost / 2);
  const samples = [0, 0, 0],
    passes: { mark: Marker; result: 'full' | 'partial' | 'shield' | 'scrape' | 'miss' }[] = [];
  for (const m of marks) {
    if (elapsed < m.at) break;
    advance(m.at);
    const hit = Math.abs(x - m.lane) <= 0.3 + Math.min(3, f.boost) * 0.045;
    const collision = m.debris !== undefined && Math.abs(x - m.debris) < 0.4;
    if (hit) {
      const perfect = m.instrument === instrument;
      if (perfect) {
        samples[instrument]++;
        charge = Math.min(36, charge + 1);
        best = Math.max(best, ++streak);
      } else streak = 0;
      score += perfect ? 10 + Math.min(streak, 5) : 3;
      hits++;
      passes.push({ mark: m, result: perfect ? 'full' : 'partial' });
    } else if (collision) {
      const safe = shield > 0;
      if (safe) shield--;
      else {
        charge = Math.max(0, charge - 2);
        score = Math.max(0, score - 4);
      }
      streak = 0;
      passes.push({ mark: m, result: safe ? 'shield' : 'scrape' });
    } else {
      streak = 0;
      passes.push({ mark: m, result: 'miss' });
    }
  }
  advance(elapsed);
  const next = marks[passes.length];
  return { x, lane, instrument, charge, score, hits, streak, best, shield, samples, passes, next, marks };
}
export function steer(f: FlightPlan, t: number, lane: Lane, instrument: Lane) {
  if (
    !isLane(lane) ||
    !isLane(instrument) ||
    !Number.isFinite(t) ||
    t < 0 ||
    !obstacles(f).some((m) => m.at > t)
  )
    return false;
  const last = f.commands[f.commands.length - 1];
  if (last && t < last.at) return false;
  const replace = last?.at === t;
  if (!replace && f.commands.length >= 128) return false;
  const trimmed = replace ? { ...f, commands: f.commands.slice(0, -1) } : f;
  const before = trajectory(trimmed, t);
  if (Math.abs(lane - before.lane) > before.charge) return false;
  if (replace) f.commands.pop();
  f.commands.push({ at: t, lane, instrument });
  return true;
}
