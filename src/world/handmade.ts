import type { WorldState, Household, PlacedObject } from '../core/types';
import { inkPattern } from '../life/square/ink';

// The stamp travels with the actual inventory object. There is no second
// balance to spend after selling a piece or leaving it to an heir.
export type WorkOfArt = {
  kind: number;
  maker: string;
  artist: string;
  place: string;
  day: number;
  material: number;
  colour: string;
  accent: string;
  pattern?: string;
  quality: number;
  uses: number;
  wearer?: string;
  lit?: boolean;
  history: string[];
  flowers?: number;
  planted?: number;
};
export const artNames = [
  ['Broderi', 'Cross stitch'],
  ['Blomvas', 'Flower vase'],
  ['Teservis', 'Tea set'],
  ['Halsband', 'Necklace'],
  ['Serveringsskål', 'Serving bowl'],
  ['Kruka', 'Planter'],
  ['Lykta', 'Lantern'],
  ['Skulptur', 'Sculpture'],
];
export const materials = [
  ['Linne', 'Linen'],
  ['Stengods', 'Stoneware'],
  ['Porslin', 'Porcelain'],
  ['Silver', 'Silver'],
  ['Terrakotta', 'Terracotta'],
  ['Guld', 'Gold'],
  ['Glas', 'Glass'],
  ['Trä', 'Wood'],
  ['Ull', 'Wool'],
  ['Bomull', 'Cotton'],
  ['Mässing', 'Brass'],
  ['Marmor', 'Marble'],
];
export const mediums = [
  [0, 8, 9],
  [1, 2, 6],
  [2, 1, 6],
  [3, 5, 10],
  [2, 4, 7],
  [4, 1, 2],
  [6, 10, 2],
  [11, 7, 10],
];
export const artSymbol = ['🧵', '🏺', '🍵', '📿', '🥣', '🌱', '🏮', '◆'];
export const artColours = [
  '#1b8c81',
  '#cf5263',
  '#d28732',
  '#524280',
  '#91aa50',
  '#5595cb',
  '#e4c487',
  '#e4e6ec',
];
export const trimColours = [
  '#b25139',
  '#f9d069',
  '#5a2a3b',
  '#f4e3bf',
  '#8e5a36',
  '#ecae7a',
  '#576d54',
  '#406f9b',
];
const label = (v: unknown) => typeof v === 'string' && v.length < 160;
const code = (v: unknown) => typeof v === 'string' && /^#[a-fA-F0-9]{6}$/.test(v);
export function artOf(o?: PlacedObject) {
  const a = o?.artwork;
  if (
    !a ||
    o.defId !== 'pot-handmade' ||
    !Number.isInteger(a.kind) ||
    !mediums[a.kind]?.includes(a.material) ||
    !code(a.colour) ||
    !code(a.accent) ||
    !label(a.artist) ||
    !label(a.maker) ||
    !label(a.place) ||
    !Number.isSafeInteger(a.day) ||
    !Number.isSafeInteger(a.uses) ||
    !Number.isSafeInteger(a.quality) ||
    a.quality < 1 ||
    a.quality > 5 ||
    (a.pattern !== undefined && !labelPattern(a.pattern)) ||
    !Array.isArray(a.history) ||
    a.history.length > 32 ||
    !a.history.every(label)
  )
    return;
  return a;
}
const labelPattern = (value: unknown) => typeof value === 'string' && inkPattern.test(value);
export function artsOf(s: WorldState, home: Household) {
  const lot = s.lots[home.homeLotId || ''];
  const all = [
    ...home.inventory.map((e) => e.object),
    ...Object.values(lot?.objects || {}).filter((o) => o.ownerHouseholdId === home.id),
  ];
  return all
    .flatMap((o) => {
      const a = artOf(o);
      return a ? [{ o, a, displayed: lot?.objects[o.id] === o }] : [];
    })
    .sort((u, v) => v.o.boughtAt - u.o.boughtAt || v.o.id.localeCompare(u.o.id));
}
export function artistLabel(o: PlacedObject, english = false) {
  const a = artOf(o);
  return a ? artNames[a.kind][+english] + ' · ' + a.artist + ' · ★' + a.quality : '';
}
export function sign(a: WorkOfArt, name: string) {
  if (a.history.at(-1) !== name) a.history.push(name.slice(0, 120));
  if (a.history.length > 32) a.history.splice(1, 1);
}
export function jewellery(s: WorldState, pid: string) {
  const home = s.households[s.people[pid]?.householdId];
  if (!home || !s.journal?.square.books[pid]?.t.necklace) return;
  const id = s.journal.square.books[pid].t.necklace;
  const a = artOf(home.inventory.find((e) => e.object.id === id)?.object);
  if (a?.wearer === pid && a.kind === 3) return a;
}
