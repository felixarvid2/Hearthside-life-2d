import type { WorldState } from '../../core/types';
import { CROP_BY_ID } from '../../world/gardenGrowth';
import type { CropLot } from '../arc';
import type { Square } from './model';
import { ref } from '../shared';

export type Bottle = {
  id: string;
  day: number;
  name: string;
  source: string;
  quality: number;
  fruit: string[];
  stored?: number;
  oak?: number;
};
export type Perishable =
  | { kind: 'harvest'; batch: CropLot }
  | { kind: 'bottle'; bottle: Bottle }
  | { kind: 'stock'; i: number; quality: number; source: string };
export type EntryForm = {
  item: Perishable;
  address: string;
  who: string;
  step: number;
  until: number;
  id: string;
  judge?: string;
  turn?: number;
  cancelled?: boolean;
  spot?: { x: number; z: number; level: number };
};
export type FairResult = {
  name: string;
  grade: number;
  day: number;
  contestant: string;
  owner: string;
  judge: string;
  lot: string;
};
export type FairBook = {
  cellars?: Record<string, Bottle[]>;
  entries?: Record<string, EntryForm>;
  results?: FairResult[];
};
const text = (x: unknown) => typeof x === 'string' && x.length < 320 && !/[<>\x00-\x1f|]/.test(x);
const pos = (n: number) => Number.isInteger(n) && n >= 0 && n < 1e8;
const crop = (key: string) => Object.hasOwn(CROP_BY_ID, key);
const grade = (n: number) => pos(n) && n <= 100;
function bottle(v: Bottle) {
  return (
    v &&
    ref(v.id) &&
    pos(v.day) &&
    text(v.name) &&
    text(v.source) &&
    grade(v.quality) &&
    Array.isArray(v.fruit) &&
    v.fruit.length <= 2 &&
    v.fruit.every(crop) &&
    (v.stored === undefined || pos(v.stored)) &&
    (v.oak === undefined || pos(v.oak))
  );
}
function goods(v: Perishable) {
  if (!v) return false;
  if (v.kind === 'bottle') return bottle(v.bottle);
  if (v.kind === 'stock') return [0, 1, 2].includes(v.i) && grade(v.quality) && text(v.source);
  if (v.kind !== 'harvest') return false;
  const a = v.batch;
  return (
    a &&
    pos(a.day) &&
    a.amount === 1 &&
    ref(a.id) &&
    crop(a.crop) &&
    text(a.source) &&
    [1, 2, 3].includes(a.quality)
  );
}
export function recoverExhibits(s: WorldState, x: Square, raw?: Square) {
  for (const [id, list] of Object.entries(raw?.cellars ?? {})) {
    if (!s.households[id] || !Array.isArray(list)) continue;
    const keys = new Set<string>();
    const rack = ((x.cellars ??= {})[id] = [] as Bottle[]);
    for (const v of list)
      if (bottle(v) && !keys.has(v.id) && rack.length < 2000) {
        keys.add(v.id);
        rack.push(v);
      }
  }
  for (const [id, b] of Object.entries(x.books)) {
    if (!s.households[id] || !b.n.nectar) continue;
    const rack = ((x.cellars ??= {})[id] ??= []);
    if (!rack.length)
      rack.push({
        id: 'mature.' + id,
        name: '🍾',
        source: b.t.vineyard || s.households[id].name,
        fruit: [],
        day: Math.max(0, b.n.nectar - 1),
        quality: 50,
      });
    delete b.n.nectar;
    delete b.t.vineyard;
  }
  for (const [id, f] of Object.entries(raw?.entries ?? {})) {
    if (
      !f ||
      !s.households[id] ||
      !s.lots[f.address] ||
      s.people[f.who]?.householdId !== id ||
      !pos(f.until) ||
      !ref(f.id) ||
      ![20, 21, 22].includes(f.step) ||
      !goods(f.item) ||
      (f.spot && (!pos(f.spot.x) || !pos(f.spot.z) || f.spot.level !== 0))
    )
      continue;
    if (f.judge && !s.people[f.judge]) delete f.judge;
    if (
      f.item.kind === 'bottle' &&
      x.cellars?.[id]?.some((b) => f.item.kind === 'bottle' && b.id === f.item.bottle.id)
    )
      continue;
    (x.entries ??= {})[id] = f;
  }
  if (Array.isArray(raw?.results))
    x.results = raw.results
      .filter(
        (b) =>
          b &&
          text(b.name) &&
          text(b.contestant) &&
          ref(b.owner) &&
          ref(b.lot) &&
          text(b.judge) &&
          pos(b.day) &&
          grade(b.grade),
      )
      .slice(-240);
}
export const farmGoods = ['🥚', '🥛', '🧶'];
const names: Record<string, string[]> = {
  apple: ['Äpple', 'Apple'],
  lemon: ['Citron', 'Lemon'],
  strawberry: ['Jordgubbe', 'Strawberry'],
  mint: ['Mynta', 'Mint'],
  rosemary: ['Rosmarin', 'Rosemary'],
  basil: ['Basilika', 'Basil'],
  carrot: ['Morot', 'Carrot'],
  tomato: ['Tomat', 'Tomato'],
  lettuce: ['Sallat', 'Lettuce'],
  pumpkin: ['Pumpa', 'Pumpkin'],
};
export const harvestName = (id: string, en = false) => names[id]?.[+en] ?? id;
export const cropTitle = (a: CropLot, en = false) =>
  harvestName(a.crop, en) + ' · ' + '★'.repeat(a.quality) + ' · ' + a.source + ' · D' + (a.day + 1);
export function ageOf(a: Bottle, day: number) {
  return Math.max(0, day - a.day);
}
export function oakDays(a: Bottle, day: number) {
  return (a.oak ?? 0) + (a.stored === undefined ? 0 : Math.max(0, day - a.stored));
}
export function valueOf(a: Bottle, day: number) {
  const days = ageOf(a, day),
    oak = oakDays(a, day);
  return Math.round(
    3 +
      0.14 * a.quality +
      Math.min(100, 5 * days) +
      Math.min(120, oak * 8) +
      Math.min(40, days * 0.003 * a.quality),
  );
}
export function bottleTitle(a: Bottle, day: number, en = false) {
  const name = a.name || a.fruit.map((k) => harvestName(k, en)).join(' + ');
  return (
    '🍾 ' +
    name +
    ' · ' +
    ageOf(a, day) +
    ' d' +
    (a.stored === undefined ? '' : en ? ' · Oak' : ' · Ek') +
    ' · $' +
    valueOf(a, day)
  );
}
export function itemTitle(v: Perishable, day: number, en = false) {
  switch (v.kind) {
    case 'bottle':
      return bottleTitle(v.bottle, day, en) + ' · ' + v.bottle.source;
    case 'harvest':
      return cropTitle(v.batch, en);
    case 'stock':
      return farmGoods[v.i] + ' · ' + v.source;
  }
}
