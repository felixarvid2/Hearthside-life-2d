import type { ContentDB } from '../../content/types';
import type { WorldState, Rot } from '../../core/types';
import type { Listing } from '../square/gallery';
import { roomShape, changeOpening, furnish } from './draw';
import { designFile } from './share';
import { modelHome } from './district';
import type { Blueprint } from './model';

// Local, playable designs stay available away from the public gallery.
type Furnishing = [string, number, number, Rot?];
type Example = [string, string, number, number, Furnishing[], number?];
const examples: Example[] = [
  [
    'Målarens vrå',
    'studio konst målning art',
    6,
    5,
    [
      ['square-studio', 0, 0],
      ['lamp-floor-round', 2, 0],
      ['armchair-lounge', 1, 3],
      ['plant-potted', 5, 0],
    ],
  ],
  [
    'Nattugglan',
    'dj musik dans dance',
    7,
    6,
    [
      ['square-dj', 2, 0],
      ['lamp-floor-round', 0, 0],
      ['sofa-tweed', 0, 3, 1],
      ['square-stage', 5, 0],
    ],
  ],
  [
    'Läslyckan',
    'bok läsrum reading library',
    6,
    5,
    [
      ['bookcase-open', 0, 0],
      ['bookcase-open', 1, 0],
      ['bookcase-open', 2, 0],
      ['armchair-lounge', 0, 3, 1],
      ['armchair-lounge', 4, 3, 3],
      ['lamp-floor-round', 5, 3],
    ],
  ],
  [
    'Sjöboden',
    'stuga semester cabin',
    8,
    6,
    [
      ['bed-single-pine', 0, 0],
      ['cupboard-bedside', 1, 0],
      ['fridge-standard', 7, 0],
      ['counter-sink', 6, 0],
      ['stove-basic', 5, 0],
      ['armchair-lounge', 1, 4, 1],
      ['lamp-floor-round', 0, 4],
      ['plant-potted', 7, 5],
    ],
  ],
  [
    'Stationshuset',
    'tåg spelrum train station',
    7,
    6,
    [
      ['train-table', 1, 1],
      ['model-railway', 4, 1],
      ['toy-chest', 0, 5, 2],
      ['bench-garden', 4, 5, 2],
      ['lamp-floor-round', 6, 0],
    ],
  ],
  [
    'Åttan',
    'biljard schack pool chess',
    8,
    6,
    [
      ['billiard-table', 2, 2],
      ['table-chess', 6, 2],
      ['chair-dining-oak', 5, 2, 1],
      ['chair-dining-oak', 7, 2, 3],
      ['sofa-tweed', 1, 5, 2],
      ['lamp-floor-round', 0, 0],
    ],
  ],
  [
    'Lilla björn',
    'barnrum nursery',
    5,
    5,
    [
      ['crib-wood', 0, 1],
      ['changing-table', 2, 0],
      ['toy-chest', 4, 4, 2],
      ['rocking-chair', 0, 4, 1],
      ['lamp-floor-round', 4, 0],
    ],
  ],
  [
    'Första steget',
    'gym yoga motion',
    6,
    6,
    [
      ['treadmill', 0, 0],
      ['treadmill', 2, 0],
      ['yoga-mat', 4, 1],
      ['bench-garden', 0, 5, 2],
      ['plant-potted', 5, 0],
    ],
  ],
  [
    'Rosenbad',
    'badkar spa bathroom',
    5,
    4,
    [
      ['bathtub', 0, 0],
      ['toilet-basic', 4, 0],
      ['bathroom-sink', 0, 3, 2],
      ['plant-potted', 4, 3],
    ],
  ],
  [
    'Kanelbullen',
    'kök middag kitchen',
    7,
    6,
    [
      ['fridge-standard', 0, 0],
      ['counter-basic', 1, 0],
      ['counter-sink', 2, 0],
      ['counter-basic', 3, 0],
      ['stove-basic', 4, 0],
      ['table-dining-oak', 1, 3],
      ['chair-dining-oak', 1, 4, 2],
      ['chair-dining-oak', 2, 4, 2],
      ['lamp-floor-round', 6, 0],
    ],
  ],
  [
    'Måndag morgon',
    'tvättstuga laundry',
    5,
    4,
    [
      ['square-laundry', 0, 0],
      ['clothes-rail-steel', 3, 0],
      ['counter-sink', 0, 3, 2],
    ],
  ],
  [
    'Små genier',
    'labb teleskop space',
    7,
    6,
    [
      ['square-lab', 0, 0],
      ['bookcase-glazed-library', 3, 0],
      ['square-stars', 5, 0],
      ['desk-school', 0, 5, 2],
      ['chair-desk', 0, 4],
    ],
  ],
  [
    'Extrapoäng',
    'bowling party',
    8,
    8,
    [
      ['square-bowling', 1, 0],
      ['square-bowling', 5, 0],
      ['bench-garden', 1, 7, 2],
      ['bench-garden', 5, 7, 2],
      ['lamp-floor-round', 3, 0],
    ],
  ],
  [
    'Duett',
    'piano konserter music',
    6,
    5,
    [
      ['piano-upright', 0, 0],
      ['square-stage', 4, 0],
      ['bench-garden', 0, 4, 2],
      ['lamp-floor-round', 3, 0],
    ],
  ],
  [
    'Gryning',
    'sovrum bedroom',
    5,
    5,
    [
      ['bed-single-pine', 0, 0],
      ['bed-single-pine', 2, 0],
      ['cupboard-bedside', 1, 0],
      ['lamp-floor-round', 4, 0],
      ['toy-chest', 0, 4, 2],
    ],
  ],
  [
    'Grönkvist',
    'uterum växter plants',
    6,
    4,
    [
      ['plant-potted', 0, 0],
      ['plant-potted', 1, 0],
      ['plant-potted', 4, 0],
      ['plant-potted', 5, 0],
      ['bench-garden', 0, 3, 2],
      ['chair-adirondack', 5, 3, 2],
    ],
  ],
];
const colours = [
  ['#ead4ad', '#bf8651', '#9d543d', '#f6c860'],
  ['#acc8d1', '#796079', '#47546e', '#7cbaab'],
  ['#ead1b6', '#cd8854', '#387f72', '#eec471'],
  ['#d4dfbc', '#a87c55', '#98603f', '#f2d89e'],
  ['#f9c9b9', '#d5a362', '#a04358', '#f5d992'],
  ['#cfceeb', '#a27e7f', '#785789', '#94d2b7'],
];
export function starterShelf(db: ContentDB, s?: WorldState) {
  const offers: Listing[] = [];
  function add(a: Blueprint, tag: string) {
    const file = designFile(db, a);
    if (file.ok)
      offers.push({ data: file.text, tag, author: 'Hearthside', license: 'remix', group: 'Hearthside' });
  }
  for (const [i, [name, tag, w, d, items]] of examples.entries()) {
    const [wall, floor, body, detail] = colours[i % colours.length];
    const scheme = {
      name,
      wall,
      floor,
      body,
      detail,
      wallPattern: i % 2 ? ('panel' as const) : ('plain' as const),
      floorPattern: i === 8 || i === 9 ? ('tile' as const) : ('wood' as const),
    };
    const a = roomShape(w, d, scheme);
    a.kind = i === 3 ? 'house' : 'room';
    a.name = name;
    changeOpening(a, { x: Math.floor(w / 2), z: d - 1 }, 0, 's', 'door-glazed');
    for (const x of [1, w - 2]) changeOpening(a, { x, z: 0 }, 0, 'n', 'window-sash');
    for (const [id, x, z, rot = 0] of items) furnish(db, a, { x, z }, 0, id, rot, scheme);
    add(a, tag);
  }
  if (s) {
    add(modelHome(s, db, 'Ekbacken', true), 'villa pool familj family');
    add(modelHome(s, db, 'Spirean', false), 'litet hem starter home');
  }
  return offers;
}
