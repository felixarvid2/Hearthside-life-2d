import type { ContentDB } from '../content/types';
import type { Lot } from '../core/types';
import { tileKey } from '../core/ids';
import { buildNavGrid, isFree, reachableMask, edgeOpen } from './navgrid';
import { computeRooms } from './rooms';

// Tests the full footprint against doors, fences, levels and the navigable
// outdoors. Used by both camp equipment and the portable observatory.
export function clearing(lot: Lot, db: ContentDB) {
  const nav = buildNavGrid(lot, db, 0);
  const reached = reachableMask(nav, lot.entry);
  const indoors = new Set(
    computeRooms(lot, 0)
      .filter((r) => !r.outdoor)
      .flatMap((r) => r.tiles.map((t) => t.z * lot.width + t.x)),
  );
  const { width: w, depth: d } = lot;
  const available = (x: number, z: number) => {
    const i = z * w + x;
    if (!isFree(nav, x, z) || !reached[i] || indoors.has(i) || lot.elevations?.[tileKey(0, x, z)])
      return false;
    for (let level = 1; level < lot.levels; level++) if (lot.floors[tileKey(level, x, z)]) return false;
    return true;
  };
  const clear = (x: number, z: number) => {
    if (!Number.isInteger(x) || !Number.isInteger(z) || x < 1 || x >= w - 1 || z < 1 || z >= d - 1)
      return false;
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = z - 1; j <= z + 1; j++) {
        if (
          !available(i, j) ||
          (i > x - 1 && !edgeOpen(nav, { x: i - 1, z: j }, { x: i, z: j })) ||
          (j > z - 1 && !edgeOpen(nav, { x: i, z: j - 1 }, { x: i, z: j }))
        )
          return false;
      }
    return true;
  };
  return clear;
}
