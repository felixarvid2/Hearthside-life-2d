import { type LifeContext, fail, ok } from '../life/shared';
import { tileKey } from '../core/ids';
import { transact } from '../core/state';
import { conflict } from './freeBuild';
import { floorAt } from '../world/free/surfaces';
import { levelReach } from '../world/structure';
import { levelsInUse, syncLevels } from '../world/levels';
import { isFree } from '../world/navgrid';
import { emit } from './commands';
import type { CommandContext } from '../core/commands';
import type { Lot } from '../core/types';

export type Landscape = {
  kind: 'landscape';
  tool: 'dig' | 'hatch' | 'raise' | 'lower' | 'flatten';
  ends: number[];
  level: number;
};
export function landscape(c: LifeContext, a: Landscape) {
  const { s } = c,
    lot = s.lots[s.activeLotId],
    hh = s.households[s.activeHouseholdId];
  if (!c.build || !lot || !(lot.buildSiteFor === hh.id || lot.id === hh.homeLotId || s.journal?.arc.cafes[hh.id]?.some(v=>v.lot===lot.id)))
    return fail('Choose a home lot.');
  if (
    !Array.isArray(a.ends) ||
    a.ends.length !== 4 ||
    !a.ends.every(Number.isInteger) ||
    !Number.isInteger(a.level) ||
    a.level < 0 ||
    a.level >= lot.levels
  )
    return fail('Choose two corners.');
  const [x, z, u, v] = a.ends,
    x0 = Math.min(x, u),
    z0 = Math.min(z, v),
    x1 = Math.max(x, u),
    z1 = Math.max(z, v);
  const area = (x1 - x0) * (z1 - z0);
  if (!area || x0 < 0 || z0 < 0 || x1 > lot.width || z1 > lot.depth)
    return fail('Select a rectangle inside the plot.');
  const before = { floors: lot.floors, basement: lot.basement, elevations: lot.elevations };
  const next: Lot = { ...lot, floors: { ...lot.floors }, elevations: { ...lot.elevations } };
  let cost = 0;
  if (a.tool === 'dig' || a.tool === 'hatch') {
    if (a.level !== 0 || (!lot.basement && levelsInUse(lot) >= 5)) return fail('The fifth layer is in use.');
    const reach = levelReach(lot, c.db);
    if (a.tool === 'dig') {
      if (area < 4) return fail('Choose at least four squares.');
      for (let i = x0; i < x1; i++)
        for (let j = z0; j < z1; j++) {
          const key = tileKey(4, i, j);
          if (!next.floors[key]) {
            next.floors[key] = { designId: 'oak-planks', paletteId: 'natural-oak' };
            cost += 1250;
          }
        }
      if (!lot.basement) cost += 25000;
    }
    if (!lot.basement || a.tool === 'hatch') {
      let found = false;
      entrance: for (let i = x0; i < x1; i++)
        for (let j = z0; j < z1; j++) {
          if (
            !floorAt(lot,0,{x:i+.5,z:j+.5}) ||
            !reach.masks[0][j * lot.width + i] ||
            !isFree(reach.grids[0], i, j)
          )
            continue;
          for (const [dx, dz] of [
            [0, 1],
            [1, 0],
            [0, -1],
            [-1, 0],
          ]) {
            if (next.floors[tileKey(4, i + dx, j + dz)] && next.floors[tileKey(4, i, j)]) {
              next.basement = { x: i, z: j, dx, dz };
              found = true;
              break entrance;
            }
          }
        }
      if (!found) return fail('Select an accessible floor with a cellar beneath it.');
    }
    syncLevels(next);
    const after = levelReach(next, c.db);
    if (!after.grids[4]) return fail('Dig a cellar first.');
    for (let i = 0; i < lot.width; i++)
      for (let j = 0; j < lot.depth; j++)
        if (isFree(after.grids[4], i, j) && !after.masks[4][j * lot.width + i])
          return fail('Connect every part of the cellar to the stairs.');
  } else {
    if (!['raise', 'lower', 'flatten'].includes(a.tool)) return fail('Unknown tool.');
    for (let i = x0; i < x1; i++)
      for (let j = z0; j < z1; j++) {
        if (
          !a.level &&
          Object.values(lot.pools || {}).some((p) => i >= p.x0 && i <= p.x1 && j >= p.z0 && j <= p.z1)
        )
          return fail('Keep the pool level.');
        const key = tileKey(a.level, i, j),
          old = lot.elevations?.[key] || 0;
        const height =
          a.tool === 'flatten' ? 0 : Math.min(4, Math.max(-4, old + (a.tool === 'raise' ? 1 : -1)));
        if (old !== height) cost += 100;
        if (height) next.elevations![key] = height;
        else delete next.elevations![key];
      }
    for (const [key, h] of Object.entries(next.elevations!)) {
      const [lv, i, j] = key.split(':').map(Number);
      if (lv !== a.level) continue;
      for (const [dx, dz] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ]) {
        if (Math.abs(h - (next.elevations![tileKey(lv, i + dx, j + dz)] || 0)) > 4)
          return fail('Add a landing between these heights.');
      }
    }
  }
  if(a.tool==='lower'||a.tool==='raise'||a.tool==='flatten'){
    const reason=conflict(s,c.db,lot,next,a.level,[],true);
    if(reason)return fail(reason);
  }
  if (s.settings.unlimitedFunds) cost = 0;
  const set = (ctx: CommandContext, data: typeof before) => {
    Object.assign(lot, data);
    syncLevels(lot);
    emit(ctx, lot.id, 'all');
  };
  const apply = (ctx: CommandContext) => {
    if (cost && !transact(ctx.state, ctx.events, hh.id, -cost, 'build', 'Landscape').ok)
      return fail('Not enough household funds.');
    set(ctx, { floors: next.floors, basement: next.basement, elevations: next.elevations });
    return ok;
  };
  return c.build({
    label: 'Landscape',
    apply,
    reapply: apply,
    revert(ctx) {
      set(ctx, before);
      if (cost) transact(ctx.state, ctx.events, hh.id, cost, 'refund', 'Landscape');
    },
  });
}
