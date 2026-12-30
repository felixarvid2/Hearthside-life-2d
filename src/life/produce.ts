import { trade } from './enterprise';
import { newId } from '../core/ids';
import type { CropLot } from './arc';
import type { WorldState } from '../core/types';
import { CROP_BY_ID } from '../world/gardenGrowth';

// The trade balance is authoritative. Old saves and shop purchases have ungraded stock.
export function storeCrop(
  s: WorldState,
  home: string,
  id: string,
  pieces: number,
  quality: number,
  source?: string,
  previous?: CropLot,
) {
  if (!Number.isSafeInteger(pieces) || pieces <= 0 || !Object.hasOwn(CROP_BY_ID, id)) return;
  const journal = s.journal!;
  const stock = trade(s, home);
  const b = (journal.arc.homes[home] ??= { score: {}, choice: {} });
  stock.produce += pieces;
  const seen = (b.harvests ??= []);
  const match = previous && seen.find((x) => x.id === previous.id);
  if (match) match.amount += pieces;
  else
    seen.push({
      id: previous?.id ?? newId(s, 'itm'),
      crop: id,
      source: (previous?.source || source || s.households[home].name).slice(0, 175),
      day: previous?.day ?? Math.floor(s.clock.minutes / 1440),
      quality,
      amount: pieces,
    });
  const key = 'crop.' + id;
  const grade = 'grade.' + id + '.' + quality;
  b.score[grade] = (b.score[grade] || 0) + pieces;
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
      const picked = Math.min(count, left);
      let value = 0,
        needed = picked;
      const graded = [1, 2, 3].map((q) => b.score['grade.' + id + '.' + q] || 0);
      const ungraded = count - graded.reduce((a, x) => a + x, 0);
      if (ungraded > 0) {
        const used = Math.min(ungraded, needed);
        value +=
          (used * ((b.score['quality.' + id] || 0) - graded.reduce((a, x, k) => a + x * (k + 1), 0))) /
          ungraded;
        needed -= used;
      }
      for (const q of [1, 2, 3]) {
        const take = Math.min(needed, graded[q - 1]);
        if (!take) continue;
        value += take * q;
        needed -= take;
        b.score['grade.' + id + '.' + q] -= take;
        // Everyday cooking uses the earliest batch with the selected grade.
        let remaining = take;
        for (const a of b.harvests ?? []) {
          if (!remaining) break;
          if (a.crop !== id || a.quality !== q) continue;
          const size = Math.min(remaining, a.amount);
          a.amount -= size;
          remaining -= size;
        }
      }
      if (!first) first = id;
      quality += value;
      b.score['crop.' + id] -= picked;
      b.score['quality.' + id] -= value;
      left -= picked;
    }
  }
  if (b?.harvests) b.harvests = b.harvests.filter((a) => a.amount > 0);
  return { id: first, quality: Math.max(0, Math.min(3, quality / n)) };
}

// Withdraw named harvests as one transaction. Never silently substitute
// shop stock or a different tree if the chosen fruit has already been sold.
export function harvestList(s: WorldState, home: string) {
  const b = s.journal!.arc.homes[home],
    t = s.journal!.trades[home];
  return (b?.harvests ?? []).filter(
    (a) =>
      a.amount > 0 &&
      Object.hasOwn(CROP_BY_ID, a.crop) &&
      t?.produce >= 1 &&
      b.score['crop.' + a.crop] > 0 &&
      b.score['grade.' + a.crop + '.' + a.quality] > 0,
  );
}
export function weigh(s: WorldState, home: string, orders: string[]) {
  const b = s.journal!.arc.homes[home],
    t = s.journal!.trades[home];
  if (!b || !t || t.produce < orders.length || !orders.length) return;
  const take: CropLot[] = [],
    due = new Map<string, number>(),
    sacks = b.harvests ?? [];
  for (const id of orders) {
    const row = sacks.find((a) => a.id === id);
    if (!row || !Object.hasOwn(CROP_BY_ID, row.crop)) return;
    const keys = ['crop.' + row.crop, 'grade.' + row.crop + '.' + row.quality];
    for (const key of keys) {
      const qty = (due.get(key) || 0) + 1;
      if (!(b.score[key] >= qty)) return;
      due.set(key, qty);
    }
    const units = (due.get(id) || 0) + 1;
    if (row.amount < units) return;
    due.set(id, units);
    take.push(row);
  }
  t.produce -= orders.length;
  for (const a of take) {
    b.score['crop.' + a.crop]--;
    b.score['grade.' + a.crop + '.' + a.quality]--;
    b.score['quality.' + a.crop] -= a.quality;
    a.amount--;
  }
  b.harvests = sacks.filter((a) => a.amount > 0);
  return take.map((a) => ({ ...a, amount: 1 }));
}
