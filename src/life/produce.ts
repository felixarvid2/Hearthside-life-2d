import type { WorldState } from '../core/types';
import { CROP_BY_ID } from '../world/gardenGrowth';

// The trade balance is authoritative. Old saves and shop purchases have ungraded stock.
export function storeCrop(s: WorldState, home: string, id: string, pieces: number, quality: number) {
  const journal = s.journal!;
  const stock = journal.trades[home];
  const b = (journal.arc.homes[home] ??= { score: {}, choice: {} });
  stock.produce += pieces;
  const key = 'crop.' + id;
  b.score[key] = (b.score[key] || 0) + pieces;
  b.score['quality.' + id] = (b.score['quality.' + id] || 0) + quality * pieces;
}
export function ingredients(s: WorldState, home: string, n: number) {
  const stock = s.journal!.trades[home],
    b = s.journal!.arc.homes[home];
  if (!stock || !Number.isSafeInteger(n) || n <= 0 || stock.produce < n) return;
  stock.produce -= n;
  let quality = 0,
    left = n,
    first = '';
  if (b) {
    const selected = b.choice.ingredient;
    const ids = Object.keys(CROP_BY_ID).sort((a, d) => Number(d === selected) - Number(a === selected));
    for (const id of ids) {
      const count = b.score['crop.' + id] || 0;
      if (count <= 0 || !left) continue;
      const picked = Math.min(count, left),
        value = ((b.score['quality.' + id] || 0) / count) * picked;
      if (!first) first = id;
      quality += value;
      b.score['crop.' + id] -= picked;
      b.score['quality.' + id] -= value;
      left -= picked;
    }
  }
  return { id: first, quality: Math.max(0, Math.min(3, quality / n)) };
}
