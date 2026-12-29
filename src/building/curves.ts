import { validatePlacement } from '../world/placement';
import { emit } from './commands';
import { computeRooms } from '../world/rooms';
import type { WorldState } from '../core/types';
import { edgeKey } from '../core/ids';
import { buildCommand } from './buildCommands';
import { planBuild, type EdgeRef, type BuildRequest } from './buildPlans';
import type { ContentDB } from '../content/types';
import type { UndoableCommand } from '../core/commands';
import type { LifeContext } from '../life/shared';
import { fail, ok } from '../life/shared';
export type Fold = { kind: 'fold'; id: string };
export type RoomUse = { kind: 'roomUse'; level: number; room: number };
export type WallShape = { kind: 'curve'; level: number; ends: number[]; bend: number };
export type Adjust = {
  kind: 'adjust';
  id: string;
  dx: number;
  dz: number;
  lift: number;
  size: number;
  flip: boolean;
  pattern?: string;
  ink?: string;
};
export function linePlan(s: WorldState, db: ContentDB, a: WallShape) {
  const lot = s.lots[s.activeLotId],
    level = a.level,
    [x, z, u, v] = a.ends;
  if (
    ![x, u, z, v, a.bend, level].every(Number.isInteger) ||
    level < 0 ||
    level >= lot.levels ||
    Math.abs(a.bend) > 6 ||
    Math.min(x, z, u, v) < 0 ||
    Math.max(x, u) > lot.width ||
    Math.max(z, v) > lot.depth
  )
    return null;
  const len = Math.hypot(u - x, v - z);
  if (len < 1) return null;
  const curve = (t: number) => [
    x + (u - x) * t - (4 * t * (1 - t) * a.bend * (v - z)) / len,
    z + (v - z) * t + (4 * t * (1 - t) * a.bend * (u - x)) / len,
  ];
  // Keep the navigation mesh and room flood fill on the same closed chain of tile edges.
  const edges: EdgeRef[] = [],
    keys = new Set<string>();
  let px = x,
    pz = z;
  const N = Math.ceil((len + 4 * Math.abs(a.bend)) * 12);
  const push = (dir: 'h' | 'v', xx: number, zz: number) => {
    const key = edgeKey(level, dir, xx, zz);
    if (keys.has(key) || lot.walls[key]) return false;
    keys.add(key);
    edges.push({ dir, x: xx, z: zz });
    return true;
  };
  for (let i = 1; i <= N; i++) {
    const [xx, zz] = curve(i / N).map(Math.round);
    if (px !== xx && !push('h', Math.min(px, xx), pz)) return null;
    if (pz !== zz && !push('v', xx, Math.min(pz, zz))) return null;
    px = xx;
    pz = zz;
  }
  const req: BuildRequest = { kind: 'walls', shape: 'run', edges, level };
  const plan = planBuild(s, db, lot.id, s.activeHouseholdId, req);
  const path = edges.map((_, i) => [...curve(i / edges.length), ...curve((i + 1) / edges.length)]);
  return { plan, req, path, keys: [...keys] };
}
export function executeDesign(c: LifeContext, a: WallShape | Adjust | RoomUse | Fold) {
  const s = c.s,
    lot = s.lots[s.activeLotId];
  if (
    !c.build ||
    !(s.households[s.activeHouseholdId].homeLotId === lot.id || lot.buildSiteFor === s.activeHouseholdId)
  )
    return fail('Choose your home or building site.');
  if (a.kind === 'fold') {
    const o = lot.objects[a.id];
    if (!o || !(o.defId === 'bed-single-pine' || (o.foldedBed && o.defId === 'cupboard-bedside')))
      return fail('Choose a single bed.');
    if (
      Object.values(lot.objects).some((t) => t.supportId === o.id) ||
      Object.values(s.people).some((u) =>
        u.queue.some((t) => t.target.kind === 'object' && t.target.objectId === o.id),
      )
    )
      return fail('Clear the bed and its surface first.');
    const before = { ...o },
      next = { ...o, foldedBed: !o.foldedBed, defId: o.foldedBed ? 'bed-single-pine' : 'cupboard-bedside' };
    const plan = validatePlacement(s, c.db, lot.id, { ...next, ignoreObjectId: o.id });
    if (!plan.ok) return fail(plan.reasons[0]);
    const apply: UndoableCommand['apply'] = (ctx) => {
      lot.objects[o.id] = next;
      emit(ctx, lot.id, 'objects');
      return ok;
    };
    return c.build({
      label: 'Fold bed',
      apply,
      reapply: apply,
      revert(ctx) {
        lot.objects[o.id] = before;
        emit(ctx, lot.id, 'objects');
      },
    });
  }
  if (a.kind === 'roomUse') {
    if (!Number.isInteger(a.level) || a.level < 0 || a.level >= lot.levels) return fail('Invalid level.');
    const r = computeRooms(lot, a.level).find((r) => r.id === a.room && !r.outdoor);
    if (!r) return fail('Select a room.');
    const designs = s.journal!.arc.designs;
    const target = (designs[lot.id] ??= { score: {}, choice: {} });
    const old = target.choice.study;
    const key = [a.level, r.tiles[0].x, r.tiles[0].z, r.tiles.length].join('.');
    const apply = () => {
      target.choice.study = old === key ? '' : key;
      return ok;
    };
    return c.build({
      label: 'Study',
      apply,
      reapply: apply,
      revert() {
        target.choice.study = old || '';
      },
    });
  }
  if (a.kind === 'curve') {
    const shape = linePlan(s, c.db, a);
    if (!shape?.plan.ok) return fail(shape?.plan.reasons[0] || 'Choose an unused wall path.');
    const cmd = buildCommand(lot.id, s.activeHouseholdId, shape.req);
    const mark = () => {
      shape.keys.forEach((key, i) => {
        const w = lot.walls[key];
        if (w) w.path = shape.path[i];
      });
    };
    return c.build({
      label: 'Curved wall',
      apply(ctx) {
        const r = cmd.apply(ctx);
        if (r.ok) mark();
        return r;
      },
      revert(ctx) {
        cmd.revert(ctx);
      },
      reapply(ctx) {
        const r = cmd.reapply(ctx);
        if (r.ok) mark();
        return r;
      },
    });
  }
  const o = lot.objects[a.id];
  if (
    !o ||
    ![a.dx, a.dz, a.lift, a.size].every(Number.isInteger) ||
    Math.max(Math.abs(a.dx), Math.abs(a.dz)) > 45 ||
    a.size < 60 ||
    a.size > 140 ||
    a.lift < 0 ||
    a.lift > 120
  )
    return fail('Invalid adjustment.');
  const def = c.db.objects[o.defId];
  if (!decorative(o.defId, def.category)) return fail('Choose a decoration.');
  if (a.pattern !== undefined && (!/^[01]{36}$/.test(a.pattern) || !/^#[0-9a-f]{6}$/i.test(a.ink || '')))
    return fail('Invalid pattern.');
  const before = o.trim;
  const apply = () => {
    lot.objects[a.id].trim = {
      dx: a.dx,
      dz: a.dz,
      lift: a.lift,
      size: a.size,
      flip: !!a.flip,
      pattern: a.pattern,
      ink: a.ink,
    };
    return ok;
  };
  return c.build({
    label: 'Decoration',
    apply,
    reapply: apply,
    revert() {
      if (before) lot.objects[a.id].trim = before;
      else delete lot.objects[a.id].trim;
    },
  });
}
export const decorative = (id: string, cat: string) =>
  /rug|decor|artwork|vase|potted|poster|picture|statue|sculpture|flower|lamp|clutter|painting-/.test(
    id + ' ' + cat,
  );
