import type { Lot, Fence } from '../core/types';
import { edgeKey } from '../core/ids';
import { isGateDef } from './fences';
import type { Entry } from '../life/square/model';
import type { Stock } from '../sim/animals/body';
import type { Tile } from '../core/nav';

export interface Pasture {
  id: string;
  area: number;
  tiles: { x: number; z: number; level: number }[];
  contains: (q: { x: number; z: number }) => boolean;
  gates: { f: Fence; inside: Tile; outside: Tile }[];
}
const cache = new WeakMap<Lot, { signature: string; fields: Pasture[] }>();
export const sizeFor = (kind: Stock, count = 1) =>
  (kind === 'hen' ? 1 : kind === 'horse' ? 6 : kind === 'cow' ? 4 : kind === 'llama' ? 3 : 2) * count + 1;
// Derive the enclosure from the actual rails. A user can join L-shaped
// runs, split an existing paddock or move a gate without making a second
// invisible fence. A gate is an edge of the enclosure but remains walkable.
export function pastures(lot: Lot) {
  if (!lot.fences) return [];
  const signature = [
    lot.width,
    lot.depth,
    ...Object.values(lot.fences)
      .filter((f) => !f.level)
      .map((f) => f.id + f.defId),
  ].join('|');
  const existing = cache.get(lot);
  if (existing?.signature === signature) return existing.fields;
  const fields: Pasture[] = [],
    w = lot.width,
    d = lot.depth;
  const index = (x: number, z: number) => Math.floor(z) * w + Math.floor(x);
  const inLot = (x: number, z: number) => x >= 0 && z >= 0 && x < w && z < d;
  const seen = new Set<number>();
  for (let z = 0; z < d; z++)
    for (let x = 0; x < w; x++) {
      if (seen.has(index(x, z))) continue;
      const region = new Set<number>(),
        tiles = [{ x, z, level: 0 }],
        gates: Pasture['gates'] = [];
      seen.add(index(x, z));
      let open = false;
      for (let i = 0; i < tiles.length; i++) {
        const here = tiles[i];
        region.add(index(here.x, here.z));
        for (const [dx, dz] of [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
        ]) {
          const nx = here.x + dx,
            nz = here.z + dz;
          const f = lot.fences[edgeKey(0, dx ? 'v' : 'h', Math.max(nx, here.x), Math.max(nz, here.z))];
          if (f) {
            if (isGateDef(f.defId) && inLot(nx, nz))
              gates.push({ f, inside: here, outside: { x: nx, z: nz, level: 0 } });
            continue;
          }
          if (!inLot(nx, nz)) {
            open = true;
            continue;
          }
          const id = index(nx, nz);
          if (!seen.has(id)) {
            seen.add(id);
            tiles.push({ x: nx, z: nz, level: 0 });
          }
        }
      }
      if (open || !gates.length || region.has(index(lot.entry.x, lot.entry.z))) continue;
      const doors = gates.filter((g) => !region.has(index(g.outside.x, g.outside.z)));
      if (!doors.length) continue;
      const id = x + '.' + z;
      fields.push({
        id,
        gates: doors,
        tiles,
        area: tiles.length,
        contains: (q) => inLot(q.x, q.z) && region.has(index(q.x, q.z)),
      });
    }
  cache.set(lot, { signature, fields });
  return fields;
}
export function assigned(b: Entry | undefined, lot: Lot, species: string) {
  if (!b || b.t['pen' + species] !== lot.id) return;
  const x = b.n['fieldX' + species],
    z = b.n['fieldZ' + species];
  return pastures(lot).find((f) => f.contains({ x, z }));
}
export function assign(b: Entry, lot: Lot, species: string, f?: Pasture) {
  if (!f) {
    delete b.n['fieldX' + species];
    delete b.n['fieldZ' + species];
    delete b.t['pen' + species];
    return;
  }
  b.t['pen' + species] = lot.id;
  b.n['fieldX' + species] = f.gates[0].inside.x;
  b.n['fieldZ' + species] = f.gates[0].inside.z;
}
