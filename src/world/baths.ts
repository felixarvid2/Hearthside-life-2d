import type { TilePos } from '../core/types';
export const stations = [
  {
    title: 'Varm källa|Hot spring',
    minutes: 32,
    scene: 58,
    price: 0,
    restore: 24,
    x: 14.96,
    z: 10.96,
    w: 5.06,
    d: 4.05,
    spaces: [
      [16, 12],
      [18, 13],
      [15, 11],
      [19, 12],
      [15, 14],
      [18, 11],
      [17, 14],
      [17, 12],
    ],
  },
  {
    title: 'Bastu|Sauna',
    minutes: 16,
    scene: 8,
    price: 6,
    restore: 17,
    x: 18.9,
    z: 14.95,
    w: 4.04,
    d: 3.02,
    spaces: [
      [20, 15],
      [21, 15],
      [19, 15],
      [22, 15],
      [20, 17],
      [21, 17],
      [19, 17],
      [22, 17],
    ],
  },
  {
    title: 'Axelmassage|Shoulder massage',
    minutes: 28,
    scene: 18,
    price: 24,
    restore: 32,
    x: 16,
    z: 17.65,
    w: 3.52,
    d: 2.86,
    spaces: [
      [17, 19],
      [17, 18],
    ],
  },
  {
    title: 'Nagelvård|Nail salon',
    minutes: 24,
    scene: 28,
    price: 18,
    restore: 9,
    x: 11.92,
    z: 16.05,
    w: 2.04,
    d: 3.28,
    spaces: [
      [12, 17],
      [13, 17],
    ],
  },
  {
    title: 'Yoga|Yoga',
    minutes: 22,
    scene: 44,
    price: 0,
    restore: 14,
    x: 10.35,
    z: 12.45,
    w: 2.46,
    d: 3.22,
    spaces: [[11, 14]],
  },
  {
    title: 'Meditation|Meditation',
    minutes: 18,
    scene: 32,
    price: 0,
    restore: 18,
    x: 13.05,
    z: 12.1,
    w: 1.55,
    d: 2.93,
    spaces: [[13, 13]],
  },
];
export const polishes = [
  ['#b52e48', 'Lingon|Berry'],
  ['#dc8135', 'Aprikos|Apricot'],
  ['#9653b7', 'Violer|Violet'],
  ['#25afae', 'Havsglas|Sea glass'],
  ['#e6aca4', 'Puder|Blush'],
  ['#fde880', 'Guld|Gold'],
  ['#362b48', 'Midnatt|Midnight'],
  ['', 'Ta bort lack|Remove polish'],
];
export const isTreatment = (k: string) => k === 'square.spa2' || k === 'square.spa3';
export function bathLayout(key: string): TilePos[] | undefined {
  if (!/^square\.spa[0-5]$/.test(key)) return;
  return stations[+key.slice(-1)].spaces.map(([x, z]) => ({ x, z, level: 0 }));
}

// Separate dry spots keep a group of bathers from converging on one tile.
export const towels = [
  [14, 12],
  [18, 15],
  [14, 11],
  [20, 12],
  [14, 14],
  [18, 10],
  [16, 15],
  [17, 10],
];
export const inSpring = (x: number, z: number) => x > 15.12 && x < 19.88 && z > 11.12 && z < 14.88;
