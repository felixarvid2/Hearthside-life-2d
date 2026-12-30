import type { WorldState } from '../../core/types';
import { cityOf, type Plot } from './blocks';
import { type Stop, type StreetPoint, streetPlan, timePlan, sample } from './itinerary';
export type Manifestation = {
  id: string;
  owner: string;
  pilot?: string;
  lot: string;
  to: string;
  level: number;
  run: number;
  steps: Stop[];
  elapsed: number;
  charge: number;
  spell: number;
  kind: 'rest' | 'ward' | 'guide' | 'spark' | 'garden' | 'memory';
  spontaneous?: boolean;
};
export type Spirits = { echoes?: Record<string, Manifestation> };
const validStop = (p: Stop) =>
  p &&
  Number.isFinite(p.x) &&
  Number.isFinite(p.z) &&
  Math.max(Math.abs(p.x), Math.abs(p.z)) < 1e5 &&
  Number.isInteger(p.by) &&
  p.by >= 0 &&
  p.by <= 7 &&
  (p.height === undefined || (Number.isFinite(p.height) && Math.abs(p.height) < 100)) &&
  Number.isFinite(p.at) &&
  p.at >= 0 &&
  p.at <= 1440;
export function recoverEchoes(s: WorldState, x: Spirits, data?: Spirits) {
  const all = (x.echoes = {} as Record<string, Manifestation>);
  const active = new Set<string>();
  for (const owner of Object.keys(s.households)) {
    const a = data?.echoes?.[owner];
    if (
      !a ||
      a.owner !== owner ||
      !/^per_[0-9a-z]+$/.test(a.id) ||
      s.people[a.id] ||
      active.has(a.id) ||
      !Object.hasOwn(s.lots, a.lot) ||
      !Object.hasOwn(s.lots, a.to) ||
      !Number.isInteger(a.level) ||
      a.level < 0 ||
      a.level > 4 ||
      !Number.isSafeInteger(a.run) ||
      !Number.isFinite(a.elapsed) ||
      a.elapsed < 0 ||
      a.elapsed > 1440 ||
      !Number.isFinite(a.spell) ||
      a.spell < 0 ||
      a.spell > 60 ||
      !Number.isFinite(a.charge) ||
      a.charge < 0 ||
      a.charge > 100 ||
      !['rest', 'ward', 'guide', 'spark', 'garden', 'memory'].includes(a.kind) ||
      !Array.isArray(a.steps) ||
      a.steps.length < 2 ||
      a.steps.length > 4096 ||
      !a.steps.every((o, i) => validStop(o) && (i === 0 ? o.at === 0 : o.at >= a.steps[i - 1].at))
    )
      continue;
    if (a.pilot && !s.households[owner].memberIds.includes(a.pilot)) delete a.pilot;
    all[owner] = a;
    active.add(a.id);
  }
}
export function echoOf(s: WorldState, owner = s.activeHouseholdId) {
  const x = s.journal?.square;
  if (!x?.books[owner]?.n.magic) return;
  return x.echoes?.[owner];
}
export const travelling = (a: Manifestation) => a.elapsed < a.steps[a.steps.length - 1].at;
export function positionOfEcho(a: Manifestation, delta = 0) {
  const q = sample(a.steps, a.elapsed + delta);
  const home = travelling(a) ? undefined : a.to;
  return {
    ...q,
    trip: 'spirit.' + a.id,
    lotId: home,
    level: home ? a.level : undefined,
    height: q.height + 0.12,
  };
}
export function controlled(s: WorldState, id: string, delta = 0) {
  const a = echoOf(s);
  if (a && a.pilot === id) return { run: a.run, ...positionOfEcho(a, delta) };
}
const h = (level: number) => (level === 4 ? -1 : level) * 3;
const spot = (at: Plot, x: number, z: number, level: number) => ({
  x: at.x + x,
  z: at.z + z,
  height: (at.lift || 0) + h(level),
});
function local(st: StreetPoint, end: StreetPoint): Stop[] {
  return [
    { ...st, by: 0, at: 0 },
    {
      ...end,
      by: 0,
      at: Math.max(
        0.5,
        Math.ceil(Math.hypot(st.x - end.x, st.z - end.z, (st.height || 0) - (end.height || 0)) * 2) / 4,
      ),
    },
  ];
}
export function appear(
  s: WorldState,
  id: string,
  owner: string,
  where: string,
  x: number,
  z: number,
  level: number,
  spontaneous = false,
) {
  const plot = cityOf(s).plots.get(where);
  if (!plot) return;
  const x0 = spot(plot, x, z, level);
  const ghost: Manifestation = {
    id,
    owner,
    lot: where,
    to: where,
    level,
    run: 1,
    steps: local(x0, x0),
    elapsed: 0.5,
    spell: 0,
    kind: 'rest',
    charge: 100,
    spontaneous,
  };
  (s.journal!.square.echoes ??= {})[owner] = ghost;
  return ghost;
}
export function directEcho(
  s: WorldState,
  a: Manifestation,
  where: string,
  x: number,
  z: number,
  level: number,
) {
  const city = cityOf(s),
    from = city.plots.get(a.lot),
    to = city.plots.get(where);
  if (
    !to ||
    !from ||
    !Number.isInteger(level) ||
    level < 0 ||
    level > 4 ||
    (level !== 4 && level >= to.lot.levels) ||
    !Number.isFinite(x) ||
    !Number.isFinite(z) ||
    x < 0 ||
    z < 0 ||
    x >= to.lot.width ||
    z >= to.lot.depth
  )
    return false;
  const q = sample(a.steps, a.elapsed);
  const start = { x: q.x, z: q.z, height: q.height },
    end = spot(to, x, z, level);
  if (travelling(a) && a.to !== a.lot) return false;
  if (where === a.lot) a.steps = local(start, end);
  else {
    const path = streetPlan(city, { from, to, mode: 0, lead: [start, from.entry], tail: [to.entry, end] });
    if (!path) return false;
    const meters = path.reduce(
      (n, r, i) => (i ? n + Math.hypot(r.x - path[i - 1].x, r.z - path[i - 1].z) : 0),
      0,
    );
    a.steps = timePlan(path, 0, Math.min(1440, Math.max(3, Math.ceil(meters * 0.32))));
  }
  a.run++;
  a.to = where;
  a.level = level;
  a.elapsed = 0;
  return true;
}
