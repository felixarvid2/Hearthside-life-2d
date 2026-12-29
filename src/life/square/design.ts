import type { WorldState } from '../../core/types';
import type { ContentDB } from '../../content/types';
import { cafeRooms, roomCode } from '../cafe';
import { type LifeContext, fail, ok } from '../shared';
import { book, log } from './model';
import { planBuy } from '../../building/plans';
import { buyObject } from '../../building/commands';
import { isAdult } from '../../core/relations';
import { buildNavGrid, isFree } from '../../world/navgrid';
import { stairLinks } from '../../world/levels';
import { findPathAll, usableLinks } from '../../world/levelNav';
import { makePlacedObject } from '../../world/objects';
import { cell } from '../../sim/cafeTraffic';
export type DesignOrder = {
  kind: 'commission';
  room: string;
  x: number;
  z: number;
  rot: 0 | 1 | 2 | 3;
  item: string;
};
export function client(s: WorldState, db: ContentDB) {
  const lot = s.lots[s.activeLotId],
    owner =
      s.households[lot.ownerHouseholdId || ''] ||
      Object.values(s.households).find((a) => a.homeLotId === lot.id);
  if (!owner || owner.id === s.activeHouseholdId || lot.kind !== 'residential' || !owner.memberIds.length)
    return;
  const brief = s.journal!.square.books[lot.id],
    day = Math.floor(s.clock.minutes / 1440) + 1;
  if (brief?.n.revealed === day) return;
  const rooms = cafeRooms(lot).filter((a) => !a.outdoor);
  const child = owner.memberIds.some((id) => !isAdult(s.people[id]));
  const budget = Math.min(owner.funds, 30000 - (brief?.n.day === day ? brief.n.spend || 0 : 0));
  const room = brief?.n.day === day ? brief.t.room : '';
  const items = Object.values(db.objects).filter(
    (d) =>
      d.layer === 'floor' &&
      !d.stair &&
      d.price > 0 &&
      d.price <= budget &&
      d.footprint.w <= 2 &&
      d.footprint.d <= 2 &&
      /chair|table|plant|toy|lamp|book|kids|rug|bed/.test(d.id),
  );
  return { owner, rooms, child, budget, lot, items, day, room };
}
export function commission(c: LifeContext, a: DesignOrder) {
  const { s, db } = c,
    data = client(s, db);
  if (!data || ![a.x, a.z, a.rot].every(Number.isInteger) || a.rot < 0 || a.rot > 3)
    return fail('Visit a client first.');
  const { owner, rooms, lot, day, child, items, room } = data;
  const selected = rooms.find((r) => roomCode(r) === a.room),
    def = items.find((d) => d.id === a.item);
  if (!selected || !def || (room && room !== a.room)) return fail('Select the agreed room.');
  if (def.price + 100 * (selected.tiles.length * 3 + 30) > data.budget)
    return fail('Leave enough in the budget for floor finishes.');
  const req = { defId: def.id, x: a.x, z: a.z, level: selected.level, rot: a.rot };
  const plan = planBuy(s, db, lot.id, owner.id, req);
  if (!plan.ok) return fail(plan.reasons[0]);
  if (!plan.tiles.every((t) => selected.tiles.some((q) => t.x === q.x && t.z === q.z)))
    return fail('Choose a tile inside the room.');
  const obj = makePlacedObject({ ...s }, def, req, { ownerHouseholdId: owner.id });
  const preview = { ...lot, objects: { ...lot.objects, [obj.id]: obj } };
  const grids = Array.from({ length: lot.levels }, (_, l) => buildNavGrid(preview, db, l));
  const graph = { grids, links: usableLinks(grids, stairLinks(preview, db)) };
  const free = (l: number) => (x: number, z: number) => isFree(grids[l], x, z);
  const goals = selected.tiles
    .filter((q) => Math.abs(q.x - a.x) + Math.abs(q.z - a.z) === 1)
    .map((q) => ({ ...q, level: selected.level }));
  if (!findPathAll(graph, lot.entry, goals, free)) return fail('No clear path.');
  const result = buyObject(lot.id, owner.id, req).apply({ state: s, content: db, events: c.events });
  if (!result.ok) return result;
  const brief = book(s.journal!.square, lot.id);
  if (brief.n.day !== day) {
    brief.n.spend = 0;
    brief.n.match = 0;
  }
  brief.n.day = day;
  brief.t.room = a.room;
  brief.n.spend += def.price;
  if (child ? /kids|toy|bed/.test(a.item) : /plant|chair|book/.test(a.item)) brief.n.match = 1;
  log(s, s.activeHouseholdId, owner.name, def.name + ' · ' + a.room);
  return ok;
}
