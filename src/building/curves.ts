import {fits as fitShapes} from '../world/free/fit';
import {poseOf} from '../world/free/pose';
import {paintSurface} from '../world/free/surfaces';
import {roomAddress} from '../world/rooms';
import {emit as notifyBuild} from './commands';
import { validatePlacement } from '../world/placement';
import { emit } from './commands';
import { computeRooms } from '../world/rooms';
import type { Lot, WorldState } from '../core/types';
import { edgeKey } from '../core/ids';
import { buildCommand } from './buildCommands';
import { planBuild, type EdgeRef, type BuildRequest } from './buildPlans';
import type { ContentDB } from '../content/types';
import type { UndoableCommand } from '../core/commands';
import type { LifeContext } from '../life/shared';
import { fail, ok } from '../life/shared';
import { exteriorOf } from '../content/exterior';
import { newLevelProblems } from '../world/levels';
export type RoofEdit = { kind: 'roofEdit'; id: string; pitch: number; eaves: number };
export type Fold = { kind: 'fold'; id: string };
export type RoomUse = { kind: 'roomUse'; level: number; room: number; ceiling?: string; specialty?: string };
export type WallShape = { kind: 'curve'; level: number; ends: number[]; bend: number };
export type Adjust = {
  kind: 'adjust';
  id: string;
  dx: number;
  dz: number;
  lift: number;
  size: number;
  flip: boolean;
  angle?: number;
  pixels?: string;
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
  // The paths between adjacent tile centres form the dual of the wall grid.
  // Intersect the actual quadratic with each line of centres. Tangencies do
  // not change sides. A tiny fixed offset resolves a simultaneous crossing
  // in the same direction even when the user draws the wall backwards.
  const cuts: { axis: number; t: number; delta: number }[] = [];
  const mid = curve(0.5);
  for (const axis of [0, 1]) {
    const from = [x, z][axis],
      to = [u, v][axis];
    const b = 4 * (mid[axis] - from) - (to - from),
      q = to - from - b;
    for (let i = 0; i < (axis ? lot.depth : lot.width); i++) {
      const c = from - i - 0.5 - (axis ? 2e-8 : 1e-8);
      const disc = b * b - 4 * q * c;
      if (disc <= 0) continue;
      const roots =
        Math.abs(q) < 1e-10 ? [-c / b] : [(-b - Math.sqrt(disc)) / (2 * q), (-b + Math.sqrt(disc)) / (2 * q)];
      for (const t of roots) if (t > 0 && t < 1) cuts.push({ axis, t, delta: Math.sign(b + 2 * q * t) });
    }
    const turn = -b / (2 * q);
    if (turn > 0 && turn < 1 && (curve(turn)[axis] < 0 || curve(turn)[axis] > (axis ? lot.depth : lot.width)))
      return null;
  }
  cuts.sort((a, b) => a.t - b.t);
  if (!cuts.length) return null;
  const edges: EdgeRef[] = [],
    keys = new Set<string>(),
    path: number[][] = [];
  let px = x,
    pz = z;
  for (const [i, cut] of cuts.entries()) {
    const xx = px + (cut.axis ? 0 : cut.delta),
      zz = pz + (cut.axis ? cut.delta : 0);
    const edge = { dir: (cut.axis ? 'v' : 'h') as 'h' | 'v', x: Math.min(px, xx), z: Math.min(pz, zz) };
    const key = edgeKey(level, edge.dir, edge.x, edge.z);
    if (keys.has(key) || lot.walls[key]) return null;
    const start = i ? (cut.t + cuts[i - 1].t) / 2 : 0;
    const end = i === cuts.length - 1 ? 1 : (cut.t + cuts[i + 1].t) / 2;
    keys.add(key);
    edges.push(edge);
    path.push([...curve(start), ...curve(end)]);
    px = xx;
    pz = zz;
  }
  if (px !== u || pz !== v) return null;
  const req: BuildRequest = {
    kind: 'walls',
    shape: 'run',
    edges,
    level,
    segments: Object.fromEntries([...keys].map((k, i) => [k, path[i]])),
  };
  const plan = planBuild(s, db, lot.id, s.activeHouseholdId, req);
  return { plan, req, path, keys: [...keys] };
}
export function executeDesign(c: LifeContext, a: WallShape | Adjust | RoomUse | Fold | RoofEdit) {
  const s = c.s,
    lot = s.lots[s.activeLotId];
  if (
    !c.build ||
    !(
      s.households[s.activeHouseholdId].homeLotId === lot.id ||
      lot.buildSiteFor === s.activeHouseholdId ||
      s.journal?.arc.cafes[s.activeHouseholdId]?.some((v) => v.lot === lot.id)
    )
  )
    return fail('Choose your home or building site.');
  if (a.kind === 'roofEdit') {
    const old = lot.roofs?.[a.id];
    const style = old && exteriorOf(c.db).roofStyles[old.styleId];
    if (
      !old ||
      !style ||
      !Number.isInteger(a.pitch) ||
      a.pitch < style.pitchMin ||
      a.pitch > style.pitchMax ||
      !Number.isInteger(a.eaves) ||
      a.eaves < 0 ||
      a.eaves > 80
    )
      return fail('Invalid roof dimensions.');
    const next = { ...old, pitch: a.pitch, eaves: a.eaves };
    const issue =
      old.attic && newLevelProblems(lot, { ...lot, roofs: { ...lot.roofs, [old.id]: next } }, c.db)[0];
    if (issue) return fail(issue.text);
    const apply: UndoableCommand['apply'] = (ctx) => {
      lot.roofs![old.id] = next;
      emit(ctx, lot.id, 'roofs');
      return ok;
    };
    return c.build({
      label: 'Edit roof',
      apply,
      reapply: apply,
      revert(ctx) {
        lot.roofs![old.id] = old;
        emit(ctx, lot.id, 'roofs');
      },
    });
  }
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
    if (a.specialty !== undefined) {
      if (!['', 'compact', 'kitchen', 'studio', 'workshop', 'gym'].includes(a.specialty))
        return fail('Choose a lot type.');
      const before = lot.specialty;
      const put = (specialty?: Lot['specialty']) => {
        if (specialty) lot.specialty = specialty;
        else delete lot.specialty;
        return ok;
      };
      const apply = () => put(a.specialty as Lot['specialty']);
      return c.build({
        label: 'Lot type',
        apply,
        reapply: apply,
        revert() {
          put(before);
        },
      });
    }
    const r = computeRooms(lot, a.level).find((r) => r.id === a.room && !r.outdoor);
    if (!r) return fail('Select a room.');
    if (a.ceiling !== undefined) {
      const color = a.ceiling;
      if (color !== '' && !/^#[a-f0-9]{6}$/i.test(color)) return fail('Choose a ceiling colour.');
      if(r.rings){
        const before=lot.patches,after=paintSurface(lot,a.level,[r.rings],'ceiling',color,r).patches;
        const apply=(ctx:import('../core/commands').CommandContext)=>{
          lot.patches=after;notifyBuild(ctx,lot.id,'floors');return ok;
        };
        return c.build({label:'Ceiling',apply,reapply:apply,revert(ctx){if(before)lot.patches=before;else delete lot.patches;notifyBuild(ctx,lot.id,'floors')}});
      }
      const before = lot.ceilings;
      const after = { ...before };
      for (const t of r.tiles) {
        const id = [a.level, t.x, t.z].join(':');
        if (color) after[id] = color;
        else delete after[id];
      }
      const put = (data?: Record<string, string>) => {
        if (data && Object.keys(data).length) lot.ceilings = data;
        else delete lot.ceilings;
        return ok;
      };
      const apply = () => put(after);
      return c.build({
        label: 'Ceiling',
        apply,
        reapply: apply,
        revert() {
          put(before);
        },
      });
    }

    const designs = s.journal!.arc.designs;
    const target = (designs[lot.id] ??= { score: {}, choice: {} });
    const old = target.choice.study;
    const key = roomAddress(r);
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
  const chair = def.slots.some((slot) => slot.posture === 'seated') && /chair|sofa|bench|stool/.test(o.defId);
  if (!chair && !decorative(o.defId, def.category)) return fail('Choose a seat or a decoration.');
  if (chair && (a.flip || a.lift || a.size < 75 || a.size > 125)) return fail('Keep seats on the floor.');
  if (!Number.isInteger(a.angle ?? 0) || Math.abs(a.angle ?? 0) > 45)
    return fail('Choose an angle within 45 degrees.');
  if (a.pixels !== undefined && (!/rug|^picture-/.test(o.defId) || !/^([a-f0-9]{6}){144}$/i.test(a.pixels)))
    return fail('Choose a rug or a picture.');
  if (a.pattern !== undefined && (!/^[01]{36}$/.test(a.pattern) || !/^#[0-9a-f]{6}$/i.test(a.ink || '')))
    return fail('Invalid pattern.');
  const before = o.trim,prior=o.pose;
  // Apply a relative adjustment to a manually posed object once. Subsequent
  // edits replace the previous adjustment instead of accumulating offsets.
  const scale=a.size/(before?.size??100);
  const target=prior?{...prior,x:prior.x+(a.dx-(before?.dx??0))/100,z:prior.z+(a.dz-(before?.dz??0))/100,
      angle:prior.angle+(a.angle??0)-(before?.angle??0),sx:prior.sx*scale,sz:prior.sz*scale,sy:prior.sy*scale,
      flip:prior.flip!==((!!before?.flip)!==!!a.flip),lift:prior.lift+(a.lift-(before?.lift??0))/100}:undefined;
  const trim={
      dx: a.dx,
      dz: a.dz,
      lift: a.lift,
      size: a.size,
      flip: !!a.flip,
      angle: a.angle,
      pixels: a.pixels,
      pattern: a.pattern,
      ink: a.ink,
    };
  const pose=target??poseOf({...o,trim},def.footprint);
  const check=fitShapes(s,c.db,lot,{...o,pose,ignoreObjectId:o.id});
  if(!check.ok)return fail(check.reasons[0]);
  const apply=(ctx:import('../core/commands').CommandContext)=>{
    lot.objects[a.id].trim=trim;
    if(target)lot.objects[a.id].pose=target;
    notifyBuild(ctx,lot.id,'all');return ok;
  };
  return c.build({
    label: 'Decoration',
    apply,
    reapply: apply,
    revert(ctx) {
      if (before) lot.objects[a.id].trim = before;
      else delete lot.objects[a.id].trim;
      if(prior)lot.objects[a.id].pose=prior;
      notifyBuild(ctx,lot.id,'all');
    },
  });
}
export const decorative = (id: string, cat: string) =>
  /rug|decor|artwork|vase|potted|poster|picture|statue|sculpture|flower|lamp|clutter|painting-/.test(
    id + ' ' + cat,
  );
