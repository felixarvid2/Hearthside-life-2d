import type { Person, Lot } from '../../core/types';
import type { SimCtx } from '../context';
import type { Tile } from '../../core/nav';
import { planFrom } from '../movement';

// Use the same door permissions, leased areas and body size on the way out
// as for an ordinary interaction. The last half step crosses the parcel line.
export type From = { x: number; z: number; level?: number; rise?: number };
export function frontage(ctx: SimCtx, lot: Lot, start?: From, p?: Person) {
  const l = lot.entry.level,
    z = lot.depth - 1,
    col = lot.entry.x;
  const source = start ?? { x: col + 0.5, z: lot.entry.z + 0.5, level: l };
  const level = source.level ?? l;
  const begin = { x: Math.floor(source.x), z: Math.floor(source.z), at: source };
  const path = (goals: Tile[]) =>
    p
      ? planFrom(
          ctx,
          p,
          { kind: 'lot', lotId: lot.id, posture: 'standing', facing: 0, ...source, level },
          goals,
        )
      : ctx.nav.findPath(lot.id, level, begin, goals);
  const open = (x: number) => ctx.nav.streetEdge?.(lot.id, l, x) ?? ctx.nav.isWalkable(lot.id, l, x, z);
  if (open(col)) {
    const gate = { x: col, z, level: l };
    if (source.x === col + 0.5 && source.z === z + 0.5 && level === l) return { gate, steps: [] as Tile[] };
    const steps = path([gate]);
    if (steps) return { gate, steps };
  }
  // A porch may be fenced or the entry may be recessed behind a planter.
  // Find a genuinely reachable gap instead of moving through the barrier.
  const options: Tile[] = [];
  for (let x = 0; x < lot.width; x++) if (x !== col && open(x)) options.push({ x, z, level: l });
  if (!options.length) return;
  const steps = path(options);
  if (!steps) return;
  const x = steps.at(-1)?.x ?? begin.x;
  if (options.some((t) => t.x === x)) return { gate: { x, z, level: l }, steps };
}
export function standing(p: Person): From | undefined {
  const loc = p.location;
  if (loc.kind !== 'lot') return;
  const a = p.queue[0]?.data;
  if (typeof a?.backX === 'number' && typeof a?.backZ === 'number')
    return { x: a.backX, z: a.backZ, level: loc.level };
  return loc;
}
export function clearToLeave(ctx: SimCtx, p: Person) {
  const loc = p.location;
  if (loc.kind !== 'lot') return true;
  const lot = ctx.state.lots[loc.lotId];
  return !!lot && !!frontage(ctx, lot, standing(p), p);
}
