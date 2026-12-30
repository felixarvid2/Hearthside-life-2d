import type { WorldState, Person, Lot } from '../core/types';
import { tileKey } from '../core/ids';
import { bodyOf } from './city/body';

export const ruins = [
  {
    name: ['Solporten', 'Sun gate'],
    x: 8,
    z: 8,
    w: 6,
    d: 3,
    open: 'gate',
    door: [10, 11],
    dig: [11, 9],
    ink: '#da9045',
    glyph: '☀',
  },
  {
    name: ['Måntemplet', 'Moon temple'],
    x: 4,
    z: 5,
    w: 4,
    d: 4,
    open: 'shrine',
    door: [5, 9],
    dig: [5, 7],
    ink: '#617fbc',
    glyph: '☽',
  },
  {
    name: ['Tidvattenhallen', 'Tidal hall'],
    x: 16,
    z: 5,
    w: 4,
    d: 4,
    open: 'tide',
    door: [17, 9],
    dig: [18, 6],
    ink: '#498d82',
    glyph: '≋',
  },
  {
    name: ['Stjärnvalvet', 'Star vault'],
    x: 9,
    z: 1,
    w: 5,
    d: 3,
    open: 'vault',
    door: [12, 4],
    dig: [11, 2],
    ink: '#a05f8c',
    glyph: '✦',
  },
];
export const glyphs = ['☀', '☽', '✦'];
export const gateClue = (data: Record<string, number>) =>
  (1 + Math.min(3, data.seals || 0) + (data.sigilKey || 0)) % 3;
export function blocks(s: WorldState, p: Person | undefined, lot: Lot) {
  const books = s.journal?.square.books;
  if (books?.town?.t.site2 !== lot.id) return;
  const l = bodyOf(p),
    known = p && books[p.householdId]?.n;
  const blocked = new Set<string>();
  for (const r of ruins) {
    const leaving =
      l?.lotId === lot.id && !l.level && l.x >= r.x && l.x < r.x + r.w && l.z >= r.z && l.z < r.z + r.d;
    const locked = !known?.[r.open];
    if (leaving && locked) continue;
    for (let i = 0; i < r.w; i++)
      for (let j = 0; j < r.d; j++) {
        if (locked || j === 0 || i === 0 || i === r.w - 1 || (j === r.d - 1 && r.door[0] !== r.x + i))
          blocked.add(tileKey(0, r.x + i, r.z + j));
      }
  }
  return blocked;
}
export const weights = [1, 2, 4, 8];
export const targetMass = (seed: number) => 4 + (seed % 9);
export const mass = (selection: number) =>
  weights.reduce((sum, n, i) => sum + ((1 << i) & selection ? n : 0), 0);
export function rotateStone(encoded: number, ring: number) {
  const n = encoded % 4,
    m = (encoded >> 2) % 4,
    l = (encoded >> 4) % 4;
  const a = [n, m, l];
  a[ring] = (a[ring] + 1) % 4;
  if (ring < 2) a[ring + 1] = (a[ring + 1] + 1) % 4;
  return a[0] + 4 * a[1] + 16 * a[2];
}
export const ringValues = (encoded: number) => [encoded % 4, (encoded >> 2) % 4, (encoded >> 4) % 4];
export function solved(seed: number) {
  return ((seed * 7 + 27) % 63) + 1;
}
export const finds = [
  ['Solhjul', 'Sun disk'],
  ['Skördeskål', 'Harvest bowl'],
  ['Bärnstensnål', 'Amber pin'],
  ['Mantelspänne', 'Cloak clasp'],
  ['Flodpärla', 'River pearl'],
  ['Månskära', 'Moon sickle'],
  ['Vaxsigill', 'Wax seal'],
  ['Nattlykta', 'Night lamp'],
  ['Nätvikt', 'Net weight'],
  ['Bronsfisk', 'Bronze fish'],
  ['Lotsbricka', 'Pilot token'],
  ['Snäcktrumpet', 'Shell horn'],
  ['Stjärnkarta', 'Star chart'],
  ['Lodlina', 'Plumb bob'],
  ['Spegelsten', 'Mirror stone'],
  ['Fyrkrona', 'Beacon crown'],
];
export const periods = [
  ['Fiskarbyn', 'Fishing village'],
  ['Handelsplatsen', 'Trading port'],
  ['Fyrstaden', 'Lighthouse city'],
];
export const styles = [
  ['Våg', 'Wave'],
  ['Band', 'Braid'],
  ['Stråle', 'Sunbeam'],
];
export function specimen(id: number, seed: number) {
  const no = (id * 19 + seed * 3 + 13) % 997;
  const period = (id + Math.floor(no / 7)) % 3;
  const mould = period;
  const replica = id % 4 === (Math.floor(id / 4) + seed + 2) % 4;
  const wear = replica ? (period + 1) % 3 : period;
  const worth = 25 + Math.floor(id / 4) * 24 + (id % 4) * 8;
  return { name: finds[id], ink: ruins[Math.floor(id / 4)].ink, period, mould, replica, wear, worth };
}
