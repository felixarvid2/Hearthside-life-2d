import type { WorldState, PointXZ } from '../core/types';
import type { LifeContext } from '../life/shared';
import { fail } from '../life/shared';
import { exteriorCommand } from './exteriorCommands';
import type { RoofSpec, ExteriorRequest } from './exteriorPlans';
import { roofBox } from '../world/free/canopy';
import { validLevel } from '../world/levels';
import { joined } from '../world/free/surfaces';
import { selectRoom } from './roomTransform';

export type CoverRoom = {
  kind: 'coverRoom';
  level: number;
  spec: RoofSpec;
  bearing: number;
  eaves: number;
  remove?: string;
  edit?: string;
} & ({ at: PointXZ } | { outline: PointXZ[] });

export function coverRequest(s: WorldState, a: CoverRoom): ExteriorRequest | undefined {
  const lot = s.lots[s.activeLotId];
  if (!lot || !validLevel(a.level)) return;
  if (a.remove && lot.roofs?.[a.remove]?.level === a.level)
    return { kind: 'eraseRoof', level: a.level, roofId: a.remove };
  const p = 'at' in a ? selectRoom(lot, a.level, a.at)?.room.rings : [a.outline];
  if (
    !p ||
    p[0].length < 3 ||
    p[0].length > 8192 ||
    p.flat().some((q) => !Number.isFinite(q.x) || !Number.isFinite(q.z))
  )
    return;
  const shapes = joined([p]);
  if (shapes.length !== 1) return;
  return {
    kind: 'roof',
    level: a.level,
    spec: a.spec,
    edit: a.edit,
    rect: { ...roofBox(shapes[0]), bearing: a.bearing, eaves: a.eaves },
  };
}

export function coverRoom(c: LifeContext, a: CoverRoom) {
  const s = c.s,
    owner = s.activeHouseholdId,
    lot = s.lots[s.activeLotId];
  if (
    !c.build ||
    !lot ||
    !(
      lot.id === s.households[owner].homeLotId ||
      lot.buildSiteFor === owner ||
      s.journal?.arc.cafes[owner]?.some((q) => q.lot === lot.id)
    )
  )
    return fail('Choose your home or building site.');
  const req = coverRequest(s, a);
  if (!req) return fail('Choose a roof outline.');
  return c.build(exteriorCommand(lot.id, owner, req));
}
