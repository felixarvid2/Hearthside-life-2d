import type { ContentDB } from '../../content/types';
import type { WorldState } from '../../core/types';
import type { GameEvent } from '../../core/events';
import { transact } from '../../core/state';
import { chargeFor } from '../../building/plans';
import { fail, ok, natural, ref, active, note, type LifeContext } from '../shared';
import { copy, costs, edge, key, validBlueprint, type Blueprint, type XY } from './model';
import { buildProject, moved, propose, type StageFunds } from './build';

export interface Renovation extends StageFunds {
  householdId: string;
  lotId: string;
  plan: Blueprint;
  at: XY;
  percent: number;
  last: number;
  lastPerson?: string;
}
export type RenovationAction =
  | { kind: 'scheduleBuild'; plan: Blueprint; at: XY; percent: number }
  | { kind: 'saveForBuild'; amount: number; withdraw?: boolean }
  | { kind: 'buildRate'; percent: number }
  | { kind: 'nextStage' }
  | { kind: 'cancelBuild' };

export function phases(db: ContentDB, a: Blueprint) {
  const patio = new Set(a.cells.filter((c) => c.patio).map(key));
  const inside = (t: { x: number; z: number; level: number }) => !patio.has(key(t));
  const rest = a.objects.filter((t) => !db.objects[t.defId]!.stair);
  const structure = {
    ...a,
    objects: a.objects.filter((t) => !!db.objects[t.defId]!.stair),
    roofs: [],
    pools: [],
  };
  const shell: Blueprint = {
    ...a,
    cells: a.cells.map(({ x, z, level }) => ({ x, z, level })),
    walls: [],
    openings: [],
    fences: [],
    roofs: [],
    pools: [],
    objects: [],
  };
  const steps = [
    { id: 'structure', a: structure },
    { id: 'furnish', a: { ...shell, objects: rest.filter(inside) } },
    { id: 'roof', a: { ...shell, roofs: a.roofs ?? [] } },
    { id: 'garden', a: { ...shell, pools: a.pools ?? [], objects: rest.filter((t) => !inside(t)) } },
  ] as const;
  return steps
    .map((p) => ({ id: p.id, plan: p.a, cost: costs(db, p.a).total }))
    .filter((p) => p.cost > 0 || p.plan.objects.length > 0);
}
export function renovationValid(s: WorldState, db: ContentDB, x: Renovation) {
  if (
    !ref(x.householdId) ||
    !s.households[x.householdId] ||
    !ref(x.lotId) ||
    !s.lots[x.lotId] ||
    !validBlueprint(db, x.plan)
  )
    return false;
  if (
    ![x.at?.x, x.at?.z, x.completed, x.saved, x.spent, x.percent].every(natural) ||
    !Number.isFinite(x.last) ||
    x.percent > 100 ||
    x.spent > 1e11
  )
    return false;
  const all = phases(db, x.plan);
  return x.completed <= all.length && x.saved <= (all[x.completed]?.cost ?? 0);
}
export const project = (s: WorldState, id = s.activeHouseholdId) =>
  s.journal!.renovations.find((x) => x.householdId === id);
export function stageDue(s: WorldState, db: ContentDB, x: Renovation) {
  const step = phases(db, x.plan)[x.completed];
  return step ? Math.max(0, chargeFor(s, step.cost) - x.saved) : 0;
}
function transfer(c: LifeContext, x: Renovation, n: number) {
  const r = transact(c.s, c.events, x.householdId, -n, 'family', x.plan.name);
  if (r.ok) x.saved += n;
  return r;
}
export function renovation(c: LifeContext, a: RenovationAction) {
  const { s, db } = c,
    hh = active(s),
    j = s.journal!,
    x = project(s);
  const rate = (v: number) => natural(v) && v <= 100;
  if (a.kind === 'scheduleBuild') {
    if (!rate(a.percent) || !validBlueprint(db, a.plan)) return fail('Choose a valid design and a name.');
    if (x && x.completed < phases(db, x.plan).length)
      return fail('Finish or cancel the current renovation first.');
    const preview = propose(s, db, a.plan, a.at);
    if (!preview.ok) return preview;
    if (phases(db, a.plan).length < 2) return fail('This design needs only one stage.');
    j.renovations = j.renovations.filter((r) => r !== x);
    j.renovations.unshift({
      householdId: hh.id,
      lotId: s.activeLotId,
      plan: copy(a.plan),
      at: copy(a.at),
      completed: 0,
      spent: 0,
      saved: 0,
      percent: a.percent,
      last: -1,
    });
    return ok;
  }
  if (!x) return fail('Choose a design on the lot map first.');
  if (a.kind === 'cancelBuild') {
    if (x.saved) transfer(c, x, -x.saved);
    j.renovations = j.renovations.filter((r) => r !== x);
    return ok;
  }
  const next = phases(db, x.plan)[x.completed];
  if (!next) return fail('All stages are complete.');
  if (a.kind === 'buildRate') {
    if (!rate(a.percent)) return fail('Choose a percentage between 0 and 100.');
    x.percent = a.percent;
    return ok;
  }
  if (a.kind === 'saveForBuild') {
    if (!natural(a.amount) || !a.amount || a.amount > (a.withdraw ? x.saved : stageDue(s, db, x)))
      return fail('Choose an amount within the stage budget.');
    return transfer(c, x, a.withdraw ? -a.amount : a.amount);
  }
  if (x.lotId !== s.activeLotId || (hh.homeLotId !== x.lotId && s.lots[x.lotId]?.buildSiteFor!==hh.id)) return fail('Visit the renovation site first.');
  if (x.completed && x.plan.walls.some((w) => !s.lots[x.lotId]!.walls[edge(moved(w, x.at))]))
    return fail('Restore the original walls before continuing.');
  return (
    c.build?.(buildProject(s, { kind: 'construct', plan: next.plan, at: x.at }, x)) ??
    fail('Go home before building.')
  );
}
export function renovationEvent(c: LifeContext, e: GameEvent) {
  if (e.type !== 'career' || e.what !== 'paid' || !e.amount) return;
  const { s, db } = c,
    p = s.people[e.personId];
  if (!p || p.lifeStage === 'teen') return;
  const x = project(s, p.householdId),
    hh = s.households[p.householdId];
  if (!x?.percent || !hh || (x.last === s.clock.minutes && x.lastPerson === p.id)) return;
  const n = Math.min(stageDue(s, db, x), Math.floor((x.percent * e.amount) / 100), hh.funds);
  if (n <= 0) return;
  const r = transfer(c, x, n);
  if (r.ok) {
    x.last = s.clock.minutes;
    x.lastPerson = p.id;
    if (!stageDue(s, db, x) && x.householdId === s.activeHouseholdId) note(c, '★ ' + x.plan.name, p.id);
  }
}
