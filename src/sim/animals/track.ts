import type { WorldState, Person, Lot } from '../../core/types';
import type { SimCtx } from '../context';
import type { Creature } from './body';
import { cityOf } from '../../world/city/blocks';
import { position } from '../../world/free/pose';
import { dist } from '../../world/free/math';
import { outdoorsAt } from '../weather';
import { cell } from '../cafeTraffic';

export type Cue = 'jump' | 'collect' | 'salute' | 'sprint';
export type Bar = { x: number; z: number; level: 0; cue: Cue; dx: number; dz: number };
export type Ride = {
  host: string;
  home: string;
  address: string;
  began: number;
  state: 'leaving' | 'course' | 'return' | 'unload';
  trial: boolean;
  bars: Bar[];
  i: number;
  gait: number;
  turn: number;
  horse: number;
  skill: number;
  started?: number;
  perfect: number;
  missed: number;
  exhausted: number;
  pause: number;
  fails: number;
  cancelled?: boolean;
  manual?: boolean;
  help?: boolean;
  cue?: Cue;
  good?: boolean;
  action?: Cue;
  last?: number;
  leap?: number;
  pace: number;
  score?: number;
  distance: number;
};
export function riding(s: WorldState, p?: Person) {
  if (p && s.animals) return Object.values(s.animals).find((a) => a.ride?.host === p.id);
}
const cues = ['jump', 'collect', 'salute', 'sprint'];
export function validRide(s: WorldState, a: Creature, r: Ride) {
  const l = s.lots[r?.address];
  return (
    a.species === 'horse' &&
    s.people[r.host]?.householdId === a.house &&
    !!l &&
    s.households[a.house]?.homeLotId === r.home &&
    ['leaving', 'course', 'return', 'unload'].includes(r.state) &&
    [
      r.began,
      r.i,
      r.gait,
      r.turn,
      r.horse,
      r.skill,
      r.perfect,
      r.missed,
      r.exhausted,
      r.pause,
      r.fails,
      r.pace,
      r.distance,
    ].every(Number.isFinite) &&
    Number.isInteger(r.i) &&
    r.i >= 0 &&
    Array.isArray(r.bars) &&
    r.bars.length >= 5 &&
    r.bars.length <= 24 &&
    r.i <= r.bars.length &&
    r.bars.every(
      (q) =>
        q &&
        Number.isInteger(q.x) &&
        Number.isInteger(q.z) &&
        q.x >= 0 &&
        q.z >= 0 &&
        q.level === 0 &&
        q.x < l.width &&
        q.z < l.depth &&
        cues.includes(q.cue) &&
        Number.isFinite(q.dx) &&
        Number.isFinite(q.dz),
    ) &&
    r.gait >= 0 &&
    r.gait <= 2 &&
    Number.isInteger(r.gait) &&
    r.pace > 0 &&
    r.pace < 8 &&
    r.perfect <= r.bars.length &&
    [r.started, r.leap, r.last].every((t) => t === undefined || Number.isFinite(t))
  );
}
// Choose approach, jump, turns and finish by tracing the actual perimeter
// of the park. An edited path may move a fence but may never lead indoors.
export function layout(ctx: SimCtx, lot: Lot, reverse: boolean) {
  const m = Math.min(3, Math.floor(Math.min(lot.width, lot.depth) / 5));
  const right = lot.width - 1 - m,
    bottom = lot.depth - 1 - m;
  if (right - m < 10 || bottom - m < 10 || lot.entry.level) return;
  const x0 = lot.entry.x,
    mid = Math.floor(lot.depth / 2),
    xc = Math.floor(lot.width / 2);
  const targets: [number, number, Cue][] = [
    [Math.min(right - 2, x0 + 4), bottom, 'salute'],
    [right, bottom, 'collect'],
    [right, mid, 'jump'],
    [right, m, 'collect'],
    [xc, m, 'jump'],
    [m, m, 'salute'],
    [m, mid, 'jump'],
    [m, bottom, 'collect'],
    [x0 - 1, bottom, 'sprint'],
  ];
  const steps = reverse ? [...targets].reverse() : targets;
  const bars: Bar[] = [];
  let prev = lot.entry,
    length = 0;
  const clear = (x: number, z: number) =>
    ctx.nav.isWalkable(lot.id, 0, x, z) && outdoorsAt(ctx.state, lot.id, 0, x, z);
  for (const [x, z, cue] of steps) {
    const choices: Bar[] = [];
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++) {
        if (
          Math.hypot(i, j) > 3 ||
          !clear(x + i, z + j) ||
          bars.some((q) => dist(q, { x: x + i, z: z + j }) < 3.25)
        )
          continue;
        const dx = Math.abs(x + i - prev.x) > Math.abs(z + j - prev.z) ? Math.sign(x + i - prev.x) : 0;
        const dz = dx ? 0 : Math.sign(z + j - prev.z);
        if (!dx && !dz) continue;
        if (cue === 'jump' && (!clear(x + i - dx, z + j - dz) || !clear(x + i + dx, z + j + dz))) continue;
        choices.push({ x: x + i, z: z + j, level: 0, cue, dx, dz });
      }
    const cost = (q: Bar) => dist(q, { x, z }) * 0.9 + dist(q, prev) * 0.08;
    for (const to of choices.sort((a, b) => cost(a) - cost(b))) {
      const path = ctx.nav.findPath(lot.id, 0, prev, [to]);
      if (!path?.length || path.some((t) => t.level || !outdoorsAt(ctx.state, lot.id, 0, t.x, t.z))) continue;
      length += path.reduce((sum, q, i) => sum + dist(position(q), position(i ? path[i - 1] : prev)), 0);
      bars.push(to);
      prev = to;
      break;
    }
  }
  if (bars.length < 6 || !ctx.nav.findPath(lot.id, 0, prev, [lot.entry])) return;
  bars[0].cue = 'salute';
  bars.at(-1)!.cue = 'sprint';
  return { bars, distance: Math.round(length * 10) / 10 };
}
export function arena(ctx: SimCtx, home: string, reverse: boolean) {
  const s = ctx.state,
    city = cityOf(s),
    site = city.plots.get(home);
  if (!site) return;
  const venues = [...city.plots.values()].filter(
    (q) =>
      q.id !== home &&
      q.lot.venueType === 'park' &&
      !Object.values(s.animals ?? {}).some((a) => a.ride?.address === q.id),
  );
  const cost = (q: typeof site) => dist(site.entry, q.entry) + (q.island === site.island ? 0 : 500);
  for (const q of venues.sort((a, b) => cost(a) - cost(b))) {
    const result = layout(ctx, q.lot, reverse);
    if (result) return { ...result, address: q.id };
  }
}
export function remaining(a: Creature, r: Ride) {
  const q = r.bars[r.i];
  if (!q || r.state !== 'course') return Infinity;
  let total = 0,
    pos = { x: a.x, z: a.z };
  for (const t of a.route) {
    total += dist(t, pos);
    pos = t;
  }
  return total + dist(pos, position(q));
}
export function onMark(a: Creature, r: Ride) {
  const q = r.bars[r.i];
  return q && cell(a) === cell(q) && dist(a, position(q)) <= 0.16;
}
export function ideal(c: Cue) {
  return c === 'jump' ? 1 : c === 'sprint' ? 2 : 0;
}
export function signal(s: WorldState, p: Person, key: string, value: string) {
  const a = riding(s, p),
    r = a?.ride;
  if (!r || !a) return false;
  if (key === 'dismount' && ['course', 'leaving'].includes(r.state)) {
    r.cancelled = true;
    return true;
  }
  if (key === 'assist') {
    r.help = !r.help;
    return true;
  }
  if (r.state !== 'course' || r.cancelled) return false;
  if (key === 'stride' && /^[012]$/.test(value)) {
    r.manual = true;
    r.gait = +value;
    return true;
  }
  if (key === 'cue' && r.i < r.bars.length && cues.includes(value)) {
    const gap = remaining(a, r);
    if (gap > 6) return false;
    r.cue = value as Cue;
    r.good = gap <= 3.35 + Math.min(0.8, r.skill * 0.08);
    if (r.cue === 'jump' && gap <= 2) r.leap = s.clock.minutes;
    return true;
  }
  return false;
}
