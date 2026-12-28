import type { ContentDB } from '../../content/types';
import type { FinishRef, PoolLadder, Rot } from '../../core/types';
import { tileKey } from '../../core/ids';
import { exteriorOf } from '../../content/exterior';
import { POOL_MAX_EDGE, POOL_MIN_LONG, POOL_MIN_SHORT, poolContains, poolSideAt } from '../../world/pools';
import { objectTiles } from '../../world/placement';
import { fail, ok } from '../shared';
import { type Blueprint, type XY, key } from './model';
import { baseFloor, emptyPlan, furnish, rect } from './draw';
import type { Scheme } from './palettes';
export type Deck = 'wood' | 'stone' | 'brick' | 'grass';
const surface = (finish: Deck, p?: Scheme): FinishRef | undefined =>
  finish === 'wood'
    ? baseFloor(p)
    : finish === 'grass'
      ? undefined
      : finish === 'stone'
        ? { designId: 'stone-pavers', paletteId: 'york-buff' }
        : { designId: 'brick-paving', paletteId: 'paver-red' };
export function patio(a: Blueprint, p: XY, q: XY, finish: Deck, scheme?: Scheme) {
  const { x, z, w, d } = rect(p, q);
  const old = new Map(a.cells.map((t) => [key(t), t]));
  for (let i = x; i < x + w; i++)
    for (let j = z; j < z + d; j++) {
      const k = tileKey(0, i, j);
      if (a.pools?.some((o) => poolContains(o, i, j))) continue;
      if (old.has(k) && !old.get(k)!.patio) return fail('Choose an outdoor area.');
      old.set(k, { x: i, z: j, level: 0, finish: surface(finish, scheme), patio: true });
    }
  a.cells = [...old.values()];
  return ok;
}
export function pond(
  db: ContentDB,
  a: Blueprint,
  p: XY,
  q: XY,
  styleId: string,
  side: PoolLadder['side'] = 's',
) {
  const { x: x0, z: z0, w, d } = rect(p, q);
  const x1 = x0 + w - 1,
    z1 = z0 + d - 1;
  if (
    Math.min(w, d) < POOL_MIN_SHORT ||
    Math.max(w, d) < POOL_MIN_LONG ||
    Math.max(w, d) > POOL_MAX_EDGE ||
    !exteriorOf(db).poolStyles[styleId]
  )
    return fail('Choose a pool between 2 × 3 and 12 × 12.');
  const tiles = new Map(a.cells.map((t) => [key(t), t]));
  const inPool = (t: XY) => t.x >= x0 && t.x <= x1 && t.z >= z0 && t.z <= z1;
  if (a.objects.some((o) => o.level === 0 && objectTiles(o, db.objects[o.defId]).some(inPool)))
    return fail('Move the furniture out of the water first.');
  for (let x = x0; x <= x1; x++)
    for (let z = z0; z <= z1; z++) {
      const k = tileKey(0, x, z);
      if ((tiles.has(k) && !tiles.get(k)!.patio) || a.pools?.some((o) => poolContains(o, x, z)))
        return fail('Choose an outdoor area.');
      tiles.set(k, { x, z, level: 0, patio: true });
    }
  const x = side === 'w' ? x0 : side === 'e' ? x1 : Math.floor((x0 + x1) / 2);
  const z = side === 'n' ? z0 : side === 's' ? z1 : Math.floor((z0 + z1) / 2);
  a.cells = [...tiles.values()];
  a.pools ??= [];
  a.pools.push({ x0, z0, x1, z1, level: 0, styleId, ladders: [{ x, z, side }] });
  return ok;
}
export function ladder(a: Blueprint, p: XY) {
  const basin = a.pools?.find((o) => poolContains(o, p.x, p.z));
  const side = basin && poolSideAt(basin, p.x, p.z);
  if (!side || !basin) return fail('Tap the edge of a pool.');
  basin.ladders = [{ x: p.x, z: p.z, side }];
  return ok;
}
export function gardenPiece(db: ContentDB, a: Blueprint, p: XY, defId: string, rot: Rot) {
  const def = db.objects[defId];
  if (!def) return fail('Choose a garden item.');
  const cells = objectTiles({ ...p, rot }, def);
  if (
    cells.some(
      (t) =>
        t.x < 0 ||
        t.z < 0 ||
        t.x >= a.width ||
        t.z >= a.depth ||
        a.pools?.some((o) => poolContains(o, t.x, t.z)),
    )
  )
    return fail('Choose an outdoor area.');
  for (const t of cells)
    if (!a.cells.some((c) => key(c) === tileKey(0, t.x, t.z))) a.cells.push({ ...t, level: 0, patio: true });
  return furnish(db, a, p, 0, defId, rot);
}
export function poolGarden(db: ContentDB, name: string) {
  const a = emptyPlan(name, 12);
  patio(a, { x: 1, z: 1 }, { x: 7, z: 5 }, 'stone');
  pond(db, a, { x: 3, z: 2 }, { x: 5, z: 4 }, 'lagoon-tile', 'w');
  gardenPiece(db, a, { x: 1, z: 1 }, 'plant-potted', 0);
  gardenPiece(db, a, { x: 1, z: 5 }, 'lamp-floor-rattan', 0);
  gardenPiece(db, a, { x: 7, z: 1 }, 'lamp-floor-round', 0);
  gardenPiece(db, a, { x: 7, z: 3 }, 'sun-lounger', 0);
  gardenPiece(db, a, { x: 6, z: 5 }, 'plant-potted', 0);
  return a;
}
