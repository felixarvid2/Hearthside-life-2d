import type { ContentDB } from '../../content/types';
import type { Dyes, Lot, WorldState } from '../../core/types';
import type { UndoableCommand } from '../../core/commands';
import { newId, tileKey } from '../../core/ids';
import { transact } from '../../core/state';
import { emit } from '../../building/commands';
import { chargeFor, editAccess } from '../../building/plans';
import { objectTiles } from '../../world/placement';
import { wallSideFinish } from '../../world/walls';
import type { Room } from '../../world/rooms';
import { type LifeContext, active, fail, ok, ref } from '../shared';
import { allRooms, copy, hex } from './model';

export const wallPatterns = ['plain', 'panel', 'stripe', 'brick'] as const;
export const floorPatterns = ['plain', 'wood', 'tile'] as const;
export interface Scheme extends Dyes {
  name: string;
  wall: string;
  floor: string;
  wallPattern: (typeof wallPatterns)[number];
  floorPattern: (typeof floorPatterns)[number];
}
export type Paint = {
  kind: 'paintRoom';
  roomId: number;
  level: number;
  scheme: Scheme;
  walls: boolean;
  floors: boolean;
  objects: string[];
};
export type PaletteAction =
  | Paint
  | { kind: 'savePalette'; scheme: Scheme }
  | { kind: 'removePalette'; id: string };
export type SavedScheme = Scheme & { id: string };

export function schemeValid(s: Scheme) {
  return (
    typeof s?.name === 'string' &&
    s.name.trim().length > 0 &&
    s.name.length <= 36 &&
    [s.body, s.detail, s.wall, s.floor].every(hex) &&
    wallPatterns.includes(s.wallPattern) &&
    floorPatterns.includes(s.floorPattern)
  );
}
export function furnishings(lot: Lot, db: ContentDB, room: Room) {
  const k = (t: { x: number; z: number }) => tileKey(room.level, t.x, t.z);
  const keys = new Set(room.tiles.map(k));
  return Object.values(lot.objects).filter(
    (o) =>
      o.level === room.level &&
      !o.snowman &&
      db.objects[o.defId] &&
      objectTiles(o, db.objects[o.defId]).every((t) => keys.has(k(t))),
  );
}
/** Return changed maps only. Room membership is resolved again for the actual transaction. */
export function tinted(s: WorldState, db: ContentDB, a: Paint) {
  const old = s.lots[s.activeLotId]!;
  if (active(s).homeLotId !== old.id || 'reason' in editAccess(s, old.id, s.activeHouseholdId))
    return fail('Go home before building.');
  if (!schemeValid(a.scheme) || !Array.isArray(a.objects) || a.objects.length > 600)
    return fail('Choose a valid palette.');
  const room = allRooms(old).find((r) => r.id === a.roomId && r.level === a.level);
  if (!room) return fail('Choose a room.');
  const lot = { ...old, walls: { ...old.walls }, floors: { ...old.floors }, objects: { ...old.objects } };
  const p = a.scheme;
  let cost = 0,
    objects = 0,
    walls = 0,
    floors = 0;
  if (a.walls)
    for (const edge of room.sides) {
      const w = lot.walls[edge.wallId]!;
      const current = wallSideFinish(w, edge.side);
      if (current.tint === p.wall && current.pattern === p.wallPattern) continue;
      const finish = { ...current, tint: p.wall, pattern: p.wallPattern };
      lot.walls[w.id] = { ...w, [edge.side === 'a' ? 'sideA' : 'sideB']: finish };
      cost += db.wallDesigns[finish.designId]?.price ?? 0;
      walls++;
    }
  if (a.floors)
    for (const t of room.tiles) {
      const id = tileKey(room.level, t.x, t.z),
        current = old.floors[id];
      if (!current || (current.tint === p.floor && current.pattern === p.floorPattern)) continue;
      lot.floors[id] = { ...current, tint: p.floor, pattern: p.floorPattern };
      cost += db.floorDesigns[current.designId]?.price ?? 0;
      floors++;
    }
  const allowed = new Set(furnishings(old, db, room).map((o) => o.id));
  for (const id of new Set(a.objects)) {
    if (!allowed.has(id)) return fail('Pick furniture in this room.');
    const o = old.objects[id]!;
    if (o.dyes?.body === p.body && o.dyes.detail === p.detail) continue;
    lot.objects[id] = { ...o, dyes: { body: p.body, detail: p.detail } };
    objects++;
  }
  return { ok: true as const, lot, cost: chargeFor(s, cost), walls, floors, objects, room };
}
function repaint(s: WorldState, a: Paint): UndoableCommand {
  const owner = s.activeHouseholdId,
    id = s.activeLotId,
    label = a.scheme.name;
  let before: Lot,
    after: Lot,
    paid = 0;
  const set = (from: Lot) => {
    const lot = s.lots[id]!;
    lot.objects = from.objects;
    lot.walls = from.walls;
    lot.floors = from.floors;
  };
  return {
    label,
    apply(ctx) {
      const plan = tinted(s, ctx.content, a);
      if (!plan.ok) return plan;
      if (!plan.objects && !plan.walls && !plan.floors) return fail('No changes selected.');
      paid = plan.cost;
      if (paid && !transact(s, ctx.events, owner, -paid, 'build', label).ok)
        return fail('Not enough household funds.');
      before = { ...s.lots[id]! };
      after = plan.lot;
      set(after);
      emit(ctx, id, 'all');
      return ok;
    },
    revert(ctx) {
      if (paid) transact(s, ctx.events, owner, paid, 'refund', label);
      set(before);
      emit(ctx, id, 'all');
    },
    reapply(ctx) {
      if (s.activeLotId !== id || s.lots[id]?.objects !== before.objects)
        return fail('The lot has changed since.');
      if (paid && !transact(s, ctx.events, owner, -paid, 'build', label).ok)
        return fail('Not enough household funds.');
      set(after);
      emit(ctx, id, 'all');
      return ok;
    },
  };
}
export function palettes(c: LifeContext, a: PaletteAction) {
  const j = c.s.journal!;
  switch (a.kind) {
    case 'paintRoom':
      return c.build?.(repaint(c.s, a)) ?? fail('Go home before building.');
    case 'savePalette':
      if (!schemeValid(a.scheme)) return fail('Choose a valid palette.');
      if (j.palettes.length >= 36) return fail('Your palette collection is full.');
      j.palettes.unshift({ ...copy(a.scheme), id: newId(c.s, 'plan'), name: a.scheme.name.trim() });
      return ok;
    case 'removePalette':
      if (!ref(a.id) || !j.palettes.some((x) => x.id === a.id)) return fail('Choose a valid palette.');
      j.palettes = j.palettes.filter((x) => x.id !== a.id);
      return ok;
  }
}
