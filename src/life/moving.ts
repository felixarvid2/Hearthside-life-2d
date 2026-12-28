import type { ContentDB } from '../content/types';
import type { GameEvent } from '../core/events';
import type { UndoableCommand } from '../core/commands';
import type { Household, Person, WorldState } from '../core/types';
import { isGrownStage } from '../core/lifeStages';
import { storeObject } from '../building/commands';
import { planStore } from '../building/plans';
import { active, fail, member, ok, ref, type LifeContext } from './shared';

export interface Address {
  personId: string;
  householdId: string;
  lotId: string;
  name: string;
  home: string;
  from: number;
  until?: number;
}
export interface MoveCommand {
  kind: 'moveOut';
  people: string[];
  destination: string;
  objects: string[];
}
export function validAddress(x: Address) {
  return (
    [x.personId, x.householdId, x.lotId].every(ref) &&
    typeof x.name === 'string' &&
    typeof x.home === 'string' &&
    Number.isFinite(x.from) &&
    (x.until === undefined || Number.isFinite(x.until))
  );
}
export function recordAddress(s: WorldState, p: Person, initial = false) {
  const h = s.households[p.householdId],
    lot = h?.homeLotId && s.lots[h.homeLotId];
  if (!lot) return;
  const list = s.journal!.addresses;
  const last = list.find((x) => x.personId === p.id && x.until === undefined);
  if (last?.householdId === h.id && last.lotId === lot.id) return;
  if (last) last.until = s.clock.minutes;
  list.unshift({
    personId: p.id,
    householdId: h.id,
    lotId: lot.id,
    name: p.firstName + ' ' + p.lastName,
    home: lot.name,
    from: initial ? p.createdAt : s.clock.minutes,
  });
  if (list.length > 1000) {
    const i = list.findLastIndex((x) => x.until !== undefined);
    if (i >= 0) list.splice(i, 1);
  }
}
export function addressEvent(c: LifeContext, e: GameEvent) {
  const s = c.s;
  if (e.type === 'person.removed') {
    const last = s.journal!.addresses.find((x) => x.personId === e.personId && x.until === undefined);
    if (last) last.until = s.clock.minutes;
  }
  const ids =
    e.type === 'family'
      ? e.personIds
      : e.type === 'person.added'
        ? [e.personId]
        : e.type === 'household.moved'
          ? s.households[e.householdId]?.memberIds
          : undefined;
  if (ids)
    for (const id of ids) {
      const p = s.people[id];
      if (p) recordAddress(s, p);
    }
}
export function belongings(s: WorldState, db: ContentDB) {
  const hh = active(s);
  const lot = hh.homeLotId && s.lots[hh.homeLotId];
  const items = hh.inventory.map((x) => ({ object: x.object, stored: true }));
  if (lot && s.activeLotId === lot.id)
    for (const obj of Object.values(lot.objects)) {
      if (planStore(s, db, lot.id, hh.id, obj.id).ok) items.push({ object: obj, stored: false });
    }
  return items;
}
/** Prepare the move with reversible store commands. If any object is unavailable no household loses anything. */
export function pack(c: LifeContext, ids: string[]) {
  const hh = active(c.s);
  const commands: UndoableCommand[] = [];
  const ctx = { state: c.s, content: c.db, events: c.events };
  function undo() {
    for (const item of commands.reverse()) item.revert(ctx);
  }
  if (new Set(ids).size !== ids.length || ids.some((id) => !ref(id))) return fail('Choose each object once.');
  for (const id of ids) {
    if (hh.inventory.some((x) => x.object.id === id)) continue;
    const cmd = storeObject(hh.homeLotId!, hh.id, id);
    const r = cmd.apply(ctx);
    if (!r.ok) {
      undo();
      return r;
    }
    commands.push(cmd);
  }
  function send(dest: Household) {
    for (const id of ids) {
      const i = hh.inventory.findIndex((x) => x.object.id === id);
      const entry = hh.inventory.splice(i, 1)[0]!;
      entry.object.ownerHouseholdId = dest.id;
      dest.inventory.push(entry);
    }
  }
  return { ok: true as const, undo, send };
}
export function moveCommand(c: LifeContext, a: MoveCommand) {
  const { s } = c;
  if (
    !a.people.some((id) => {
      const p = member(s, id);
      return p && isGrownStage(p.lifeStage);
    })
  )
    return fail('An adult needs to move with the group.');
  if (active(s).homeLotId !== s.activeLotId) return fail('Come home first.');
  if (!ref(a.destination) || !s.lots[a.destination]) return fail('Choose a vacant home.');
  const target = { kind: 'lot' as const, lotId: a.destination };
  const preview = c.sim.splitPreview(a.people, target);
  if (!preview.ok) return fail(preview.reason ?? 'Choose a vacant home.');
  const transfer = pack(c, a.objects);
  if (!transfer.ok) return transfer;
  const result = c.sim.splitHousehold(a.people, target);
  if (!result.ok) {
    transfer.undo();
    return result;
  }
  transfer.send(s.households[result.householdId]!);
  const j = s.journal!;
  j.chores = j.chores.filter((x) => !a.people.includes(x.personId));
  j.care = j.care.filter((x) => s.people[x.childId]?.householdId === s.people[x.personId]?.householdId);
  for (const x of j.traditions) if (a.people.includes(x.host)) x.householdId = result.householdId;
  return ok;
}
