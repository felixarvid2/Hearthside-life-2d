import type { Person, WorldState } from '../core/types';
import { childrenOf, grandchildrenOf } from '../sim/family';
import { addMemory } from '../sim/relationships';
import { belongings, pack } from './moving';
import { active, fail, member, note, ok, ref, type LifeContext } from './shared';

export interface Keeper {
  personId: string;
  householdId: string;
  name: string;
  home: string;
  at: number;
}
export interface Heirloom {
  objectId: string;
  defId: string;
  name: string;
  story: string;
  history: Keeper[];
}
export type HeirCommand =
  | { kind: 'heirloom'; personId: string; objectId: string; name: string; story: string }
  | { kind: 'bequeath'; objectId: string; recipient: string };
export function validHeirloom(x: Heirloom) {
  return (
    ref(x.objectId) &&
    ref(x.defId) &&
    typeof x.name === 'string' &&
    x.name.trim().length > 0 &&
    x.name.length <= 40 &&
    typeof x.story === 'string' &&
    x.story.length <= 180 &&
    Array.isArray(x.history) &&
    x.history.length > 0 &&
    x.history.length <= 100 &&
    x.history.every(
      (k) =>
        ref(k.personId) &&
        ref(k.householdId) &&
        Number.isFinite(k.at) &&
        typeof k.name === 'string' &&
        typeof k.home === 'string',
    )
  );
}
export function heirs(s: WorldState, id: string) {
  return [...childrenOf(s, id), ...grandchildrenOf(s, id)].filter(
    (p) => p.id !== id && s.households[p.householdId],
  );
}
export function keeper(s: WorldState, p: Person): Keeper {
  return {
    personId: p.id,
    householdId: p.householdId,
    name: p.firstName + ' ' + p.lastName,
    home: s.lots[s.households[p.householdId]!.homeLotId!]?.name ?? '',
    at: s.clock.minutes,
  };
}
export function heirCommand(c: LifeContext, a: HeirCommand) {
  const { s } = c,
    j = s.journal!;
  const obj = belongings(s, c.db).find((x) => x.object.id === a.objectId);
  if (!obj) return fail('Choose an available object from your home or inventory.');
  const old = j.heirlooms.find((x) => x.objectId === a.objectId);
  if (a.kind === 'heirloom') {
    const p = member(s, a.personId);
    if (!p) return fail('Choose a household member.');
    const x: Heirloom = {
      objectId: obj.object.id,
      defId: obj.object.defId,
      name: a.name.trim(),
      story: a.story.trim(),
      history: old?.history ?? [keeper(s, p)],
    };
    if (!validHeirloom(x)) return fail('Give the object a short name and story.');
    if (!old && j.heirlooms.length >= 200) return fail('The family collection is full.');
    j.heirlooms = j.heirlooms.filter((x) => x !== old);
    j.heirlooms.unshift(x);
    return ok;
  }
  const last = old?.history.at(-1),
    owner = last && member(s, last.personId);
  if (!old || !last || old.history.length >= 100) return fail('Name the object first.');
  const recipient = s.people[a.recipient];
  // Orphaned pieces stay in the former household so that a surviving resident may take care of them.
  if (
    !recipient ||
    a.recipient === last.personId ||
    !(owner ? heirs(s, owner.id) : active(s).memberIds.map((id) => s.people[id])).includes(recipient)
  )
    return fail('Choose a child or grandchild.');
  if (recipient.householdId !== s.activeHouseholdId) {
    const transfer = pack(c, [old.objectId]);
    if (!transfer.ok) return transfer;
    transfer.send(s.households[recipient.householdId]!);
  }
  old.history.push(keeper(s, recipient));
  const text = last.name + ' → ' + recipient.firstName + ' · ' + old.name;
  if (owner) addMemory(s, owner, { kind: 'gift', importance: 3, withId: recipient.id, text });
  addMemory(s, recipient, { kind: 'gift', importance: 3, ...(owner ? { withId: owner.id } : {}), text });
  note(c, text, recipient.id);
  return ok;
}
