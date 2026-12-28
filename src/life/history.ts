import type { GameEvent } from '../core/events';
import type { LifeStage, Person, WorldState } from '../core/types';
import { STAGE_ORDER } from '../core/lifeStages';
import { parentIdsOf, treeMembersOf } from '../sim/family';
import { ref, type LifeContext } from './shared';
import type { Photo } from './album';

export interface Kin {
  id: string;
  name: string;
  parents: string[];
  stage: LifeStage;
  died?: number;
  memories: { text: string; at: number }[];
}
export function kinValid(x: Kin) {
  return (
    ref(x.id) &&
    typeof x.name === 'string' &&
    x.name.length <= 160 &&
    Array.isArray(x.parents) &&
    x.parents.length <= 8 &&
    x.parents.every(ref) &&
    STAGE_ORDER.includes(x.stage) &&
    (x.died === undefined || Number.isFinite(x.died)) &&
    Array.isArray(x.memories) &&
    x.memories.length <= 64 &&
    x.memories.every((m) => typeof m.text === 'string' && m.text.length <= 600 && Number.isFinite(m.at))
  );
}
export function remember(s: WorldState, p: Person, archive = false) {
  const j = s.journal!,
    old = j.kin.find((x) => x.id === p.id);
  const x: Kin = {
    id: p.id,
    name: p.firstName + ' ' + p.lastName,
    parents: [...new Set([...(old?.parents ?? []), ...parentIdsOf(s, p.id)])],
    stage: p.lifeStage,
    memories: [],
  };
  if (archive) {
    x.died = s.clock.minutes;
    x.memories = p.memories
      .filter((m) => m.importance === 3)
      .slice(-64)
      .map((m) => ({ text: m.text.slice(0, 600), at: m.at }));
  }
  if (old) Object.assign(old, x);
  else j.kin.push(x);
}
export function historyEvent(c: LifeContext, e: GameEvent) {
  const { s } = c;
  if (e.type === 'person.removed') {
    const old = s.journal!.kin.find((x) => x.id === e.personId);
    if (old) old.died = s.clock.minutes;
  }
  if (e.type === 'person.added' || e.type === 'birthday') {
    const p = s.people[e.personId];
    if (p) remember(s, p);
  }
  if (e.type === 'family') for (const id of e.personIds) if (s.people[id]) remember(s, s.people[id]!);
}
/** Keep dead relatives on the family tree even though the simulation removes their live records. */
export function familyCircle(s: WorldState, id: string) {
  const all = s.journal!.kin;
  const ids = new Set(s.people[id] ? treeMembersOf(s, id) : [id]);
  const queue = [...ids];
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i]!;
    for (const k of all) {
      if (k.id === current)
        for (const parent of k.parents)
          if (!ids.has(parent)) {
            ids.add(parent);
            queue.push(parent);
          }
      if (k.parents.includes(current) && !ids.has(k.id)) {
        ids.add(k.id);
        queue.push(k.id);
      }
    }
  }
  return all.filter((k) => ids.has(k.id));
}
export type TimelineKind = 'photo' | 'address' | 'memory' | 'heirloom' | 'life';
export interface Moment {
  personId: string;
  at: number;
  kind: TimelineKind;
  text: string;
  photo?: Photo;
  lotId?: string;
  end?: number;
}
export function timeline(s: WorldState, ids: string[]) {
  const j = s.journal!,
    out: Moment[] = [],
    include = new Set(ids);
  for (const a of j.addresses)
    if (include.has(a.personId))
      out.push({
        kind: 'address',
        personId: a.personId,
        text: a.home,
        at: a.from,
        end: a.until,
        lotId: a.lotId,
      });
  for (const x of j.album)
    if (include.has(x.personId))
      out.push({ kind: 'photo', personId: x.personId, text: x.caption || x.memory, photo: x, at: x.when });
  for (const x of j.heirlooms)
    for (const k of x.history)
      if (include.has(k.personId))
        out.push({ kind: 'heirloom', personId: k.personId, text: x.name, at: k.at });
  for (const k of j.kin) {
    if (!include.has(k.id)) continue;
    const p = s.people[k.id];
    const memories = p ? p.memories.filter((m) => m.importance >= 2) : k.memories;
    for (const m of memories) out.push({ kind: 'memory', personId: k.id, text: m.text, at: m.at });
    if (k.died !== undefined) out.push({ kind: 'life', personId: k.id, text: k.name, at: k.died });
  }
  return out.sort((a, b) => b.at - a.at);
}
