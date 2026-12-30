import type { UndoableCommand, CommandResult } from '../core/commands';
import type { ContentDB } from '../content/types';
import type { WorldState, Person, ActionInstance } from '../core/types';
import type { EventBus } from '../core/events';
import type { Simulation } from '../sim/simulation';
import { offeredInteractionIds } from '../content/capabilities';
import { addFeed } from '../core/state';
import { dayIndex } from '../core/clock';
import type { InteractionOption } from '../sim/types';

export interface LifeContext {
  builder?: string | null;
  build?: (command: UndoableCommand) => CommandResult;
  s: WorldState;
  db: ContentDB;
  events: EventBus;
  sim: Simulation;
}
export const ok = { ok: true } as const;
export const fail = (reason: string) => ({ ok: false as const, reason });
export const active = (s: WorldState) => s.households[s.activeHouseholdId]!;
export const member = (s: WorldState, id: string) =>
  active(s).memberIds.includes(id) ? s.people[id] : undefined;
export const members = (s: WorldState) =>
  active(s)
    .memberIds.map((id) => s.people[id]!)
    .filter(Boolean);
export const minute = (n: unknown): n is number => Number.isInteger(n) && Number(n) >= 0 && Number(n) < 1440;
export const natural = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) >= 0;
export const ref = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-zA-Z0-9._:-]{1,120}$/.test(id) && !(id in Object.prototype);
export function note(c: LifeContext, text: string, personId?: string) {
  addFeed(c.s, c.events, 'family', text, personId);
}
export function nextAt(now: number, at: number, weekdays = false) {
  let day = dayIndex(now);
  if (day * 1440 + at <= now) day++;
  if (weekdays) while (day % 7 > 4) day++;
  return day * 1440 + at;
}
export function atHome(s: WorldState, p: Person) {
  return (
    p.location.kind === 'lot' &&
    p.location.lotId === active(s).homeLotId &&
    p.location.lotId === s.activeLotId
  );
}
/** Resolve against real menus on the current lot. A routine can survive replacing a fridge. */
export function findOption(
  c: LifeContext,
  p: Person,
  interaction: string,
  match?: (o: InteractionOption) => boolean,
): InteractionOption | undefined {
  const pos = p.location;
  if (pos.kind !== 'lot') return;
  const lot = c.s.lots[pos.lotId];
  if (!lot) return;
  const def = c.db.interactions[interaction];
  const targets: ActionInstance['target'][] = [];
  if (def?.kind === 'self') targets.push({ kind: 'self' });
  else if (def?.kind === 'item') {
    for (const i of Object.values(c.s.items))
      if (i.lotId === lot.id) targets.push({ kind: 'item', itemId: i.id });
  } else {
    const distance = (o: { x: number; z: number; level: number }) =>
      Math.abs(pos.x - o.x) + Math.abs(pos.z - o.z) + Math.abs(o.level - pos.level) * 20;
    for (const o of Object.values(lot.objects).sort((a, b) => distance(a) - distance(b))) {
      const obj = c.db.objects[o.defId];
      if (
        obj &&
        (offeredInteractionIds(obj).includes(interaction) ||
          ['cleanObject', 'repairObject'].includes(interaction))
      )
        targets.push({ kind: 'object', objectId: o.id, slotId: null });
    }
  }
  for (const target of targets) {
    const opt = c.sim
      .options(p.id, target)
      .find((o) => o.interactionId === interaction && o.enabled && (!match || match(o)));
    if (opt) return opt;
  }
}
export function enqueue(c: LifeContext, person: Person, o: InteractionOption) {
  return c.sim.queue(person.id, {
    interactionId: o.interactionId,
    target: o.target,
    data: o.data,
    source: person.isNpc?'schedule':'player',
  });
}
