// The first five positions keep the identifiers from older albums.
// Array order is the catalogue order, not a ranking.
export const biomes = [
  ['Skogen', 'Forest', '#388464', '#aadc84'],
  ['Ängen', 'Meadow', '#a26824', '#f5ce67'],
  ['Vattnet', 'Water', '#34709b', '#79dadd'],
  ['Fjället', 'Highlands', '#695d88', '#c8c0eb'],
  ['Natten', 'Night', '#4a467b', '#9db8ec'],
] as const;
export const traits = [
  ['Fart', 'Speed'],
  ['List', 'Wit'],
  ['Mod', 'Courage'],
] as const;
export const fieldGuide = [
  ['Räv', 'Fox', 0, 7, 9, 3, '#ec7c35', '#ffdca1'],
  ['Groda', 'Frog', 2, 6, 6, 7, '#77c045', '#f0f796'],
  ['Fjäril', 'Butterfly', 1, 9, 6, 4, '#e86981', '#ffe98d'],
  ['Björn', 'Bear', 0, 3, 7, 9, '#985139', '#e8a065'],
  ['Delfin', 'Dolphin', 2, 8, 7, 4, '#628dc9', '#d5edff'],
  ['Älg', 'Moose', 0, 6, 4, 9, '#9b5335', '#e7b473'],
  ['Ekorre', 'Squirrel', 0, 9, 7, 3, '#bc532e', '#ffe0ac'],
  ['Grävling', 'Badger', 0, 4, 6, 9, '#8e899b', '#fff5dc'],
  ['Igelkott', 'Hedgehog', 0, 4, 9, 6, '#7f4a3e', '#ffcf98'],
  ['Kanin', 'Rabbit', 1, 8, 8, 3, '#e6d7dc', '#e8908e'],
  ['Bi', 'Bee', 1, 8, 5, 6, '#f8bc29', '#eaffff'],
  ['Nyckelpiga', 'Ladybug', 1, 5, 6, 8, '#d33e32', '#ffbc9b'],
  ['Häst', 'Horse', 1, 9, 3, 7, '#983c25', '#ffe4b2'],
  ['Anka', 'Duck', 1, 5, 8, 6, '#fcdb56', '#f38c21'],
  ['Bläckfisk', 'Octopus', 2, 3, 9, 7, '#ca589e', '#ffd9e2'],
  ['Haj', 'Shark', 2, 7, 3, 9, '#4e7a9c', '#ecf6fb'],
  ['Krabba', 'Crab', 2, 6, 5, 8, '#ed5f3b', '#ffbc7b'],
  ['Clownfisk', 'Clownfish', 2, 8, 4, 7, '#f67d2b', '#fffde8'],
  ['Fjällräv', 'Arctic fox', 3, 8, 6, 5, '#fff8e6', '#9dbed0'],
  ['Lodjur', 'Lynx', 3, 9, 5, 5, '#d98d49', '#ffcf8a'],
  ['Ren', 'Reindeer', 3, 7, 5, 7, '#a37d72', '#efcab2'],
  ['Get', 'Goat', 3, 5, 5, 9, '#f1e4c4', '#98715b'],
  ['Säl', 'Seal', 3, 7, 8, 4, '#817d90', '#ebe4ef'],
  ['Lunnefågel', 'Puffin', 3, 6, 8, 5, '#302e46', '#fcfeee'],
  ['Uggla', 'Owl', 4, 4, 8, 7, '#975f50', '#f3d396'],
  ['Fladdermus', 'Bat', 4, 9, 4, 6, '#493879', '#b783c4'],
  ['Katt', 'Cat', 4, 6, 9, 4, '#282444', '#e69e9a'],
  ['Mård', 'Marten', 4, 9, 8, 2, '#633337', '#fec446'],
  ['Eldfluga', 'Firefly', 4, 8, 9, 2, '#39736e', '#feff7c'],
  ['Varg', 'Wolf', 4, 7, 6, 6, '#686d90', '#ddf1f3'],
] as const;
export const cardNumber = (n: unknown): n is number => Number.isInteger(n) && !!fieldGuide[Number(n)];
export type Counts = { n: Record<string, number> };
export const owned = (b?: Counts) => fieldGuide.flatMap((_, i) => (b && b.n['card' + i] > 0 ? [i] : []));
export const tally = (k: number, t: number, biome: number) =>
  Number(fieldGuide[k][3 + t]) + (fieldGuide[k][2] === biome ? 2 : 0);
export const rankText = (k: number) => fieldGuide[k].slice(3, 6).join(' · ');
export function packFor(draw: number) {
  // Each pack contains one member of each habitat. Every sixth draw
  // completes a set even without trading.
  return biomes.map((_, b) => {
    const pool = fieldGuide.flatMap((a, i) => (a[2] === b ? [i] : []));
    return pool[(draw * (b % 2 ? 5 : 1) + b * 2) % pool.length];
  });
}
export function localDeck(salt: number) {
  return Array.from({ length: 5 }, (_, i) => (salt * 17 + i * 7) % fieldGuide.length);
}
