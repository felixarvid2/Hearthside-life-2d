import type { WorldState } from '../core/types';
import { isProcessed, transact } from '../core/state';
import { familyCircle } from './history';
import { active, fail, member, type LifeContext } from './shared';

export const LEGACY_PRIZE = 150000;
export type LegacyCommand = { kind: 'legacyPrize'; personId: string };
export function familyGoals(s: WorldState, personId: string) {
  const family = familyCircle(s, personId);
  const ids = new Set(family.map((x) => x.id));
  const j = s.journal!;
  const three = family.some((k) => k.parents.some((id) => family.find((x) => x.id === id)?.parents.length));
  const homes = new Set(
    j.addresses.filter((x) => ids.has(x.personId) && x.until === undefined).map((x) => x.lotId),
  );
  const moved = j.addresses.some((x) => ids.has(x.personId) && x.until !== undefined);
  const visited = j.visits.some((x) => ids.has(x.personId));
  return {
    ancestry: three,
    album: j.album.some((x) => ids.has(x.personId)),
    club: j.clubs.some((x) => ids.has(x.personId) && x.attended > 0),
    heirloom: j.heirlooms.some((x) => x.history.length > 1 && x.history.some((k) => ids.has(k.personId))),
    homes: homes.size > 1 && moved,
    visit: visited,
  };
}
export function legacyClaimed(s: WorldState) {
  return s.journal?.receivedLegacy === true || isProcessed(s, 'money:legacyPrize');
}
export function legacyPrize(c: LifeContext, a: LegacyCommand) {
  if (
    !member(c.s, a.personId) ||
    legacyClaimed(c.s) ||
    !Object.values(familyGoals(c.s, a.personId)).every(Boolean)
  )
    return fail('Complete the family goals first.');
  const result = transact(c.s, c.events, active(c.s).id, LEGACY_PRIZE, 'reward', '★★★ ' + active(c.s).name, {
    occurrence: 'legacyPrize',
  });
  if (result.ok) c.s.journal!.receivedLegacy = true;
  return result;
}
export interface FamilyVisit {
  personId: string;
  lotId: string;
  at: number;
}
export function familyVisit(c: LifeContext, ids: string[], lotId: string) {
  const { s } = c,
    j = s.journal!;
  if (lotId === active(s).homeLotId) return;
  for (const personId of ids) {
    if (!member(s, personId)) continue;
    const kin = new Set(familyCircle(s, personId).map((k) => k.id));
    if (!j.addresses.some((x) => x.lotId === lotId && kin.has(x.personId))) continue;
    j.visits.unshift({ personId, lotId, at: s.clock.minutes });
  }
  j.visits.length = Math.min(100, j.visits.length);
}
