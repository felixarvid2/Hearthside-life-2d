import type { WorldState, Lot, Person } from '../../core/types';
import type { ContentDB } from '../../content/types';
import { workplaces, jobText } from '../../content/jobs';
import { createLot } from '../lots';
import { buildHouse, type HousePlan } from '../housekit';
import { F, P, outline, area, line } from '../planKit';
import { keepAddresses } from './blocks';

type Centre = { name: string; equipment: string[]; palette: number };
const centres: Record<string, Centre> = {
  clinic: {
    name: 'Lönnens vårdcentral',
    equipment: ['desk-oak', 'bed-single-iron', 'square-lab', 'basin-console'],
    palette: 3,
  },
  lab: {
    name: 'Vikens forskningsstation',
    equipment: ['square-lab', 'desk-gaming', 'telescope-brass', 'bookcase-glazed-library'],
    palette: 4,
  },
  depot: {
    name: 'Bangården',
    equipment: ['locker-bank', 'desk-workshop-steel', 'table-workbench', 'service-counter'],
    palette: 1,
  },
  office: {
    name: 'Stadshuset',
    equipment: ['filing-cabinet-four', 'desk-standing', 'desk-oak', 'desk-executive'],
    palette: 2,
  },
  studio: {
    name: 'Redaktionen',
    equipment: ['desk-corner', 'desk-drafting', 'desk-standing', 'hifi-stack'],
    palette: 5,
  },
  schoolhouse: {
    name: 'Utbildningshuset',
    equipment: ['bookcase-open', 'desk-oak', 'desk-school', 'desk-standing'],
    palette: 4,
  },
};
const existing: Record<string, string> = {
  culinary: 'cafe',
  cafeHelper: 'cafe',
  hospitality: 'cafe',
  ice: 'cafe',
  pizza: 'cafe',
  dishes: 'cafe',
  education: 'school',
  tutor: 'school',
  library: 'library',
  archive: 'library',
  babysit: 'school',
  shelfStocker: 'market',
  flowers: 'market',
  landscaping: 'park',
  forestry: 'park',
  mowing: 'park',
  dogWalker: 'park',
  stable: 'park',
  athletics: 'gym',
  ref: 'gym',
  bowling: 'gym',
  lifeguard: 'pool',
  visualArts: 'arts',
  music: 'arts',
  museum: 'arts',
  ticket: 'arts',
  tour: 'arts',
};
const departments: Record<string, string> = {
  medicine: 'clinic',
  counsellor: 'clinic',
  marine: 'lab',
  science: 'lab',
  weather: 'lab',
  journalism: 'studio',
  design: 'studio',
  radio: 'studio',
  paper: 'studio',
  rail: 'depot',
  plumbing: 'depot',
  electric: 'depot',
  aviation: 'depot',
  mail: 'depot',
  rescue: 'depot',
  delivery: 'depot',
  wash: 'depot',
  education: 'schoolhouse',
  tutor: 'schoolhouse',
  babysit: 'schoolhouse',
};
function toolsFor(id: string): Centre {
  const info = workplaces[id];
  if (info)
    return {
      name: jobText[info.name] || info.name,
      equipment: info.props,
      palette: Object.keys(workplaces).indexOf(id) % 6,
    };
  return centres[id] ?? centres.office;
}
const showroom = new Set(['baker', 'stylist', 'potter', 'tailor', 'joiner', 'nurseryPlants']);
const medical = new Set(['vet', 'clinic', 'lab']);
// Equipment and seats use the same validated house kit as player-built rooms.
// A station always references the actual object, including after a save.
function plan(key: string, info: Centre): HousePlan {
  const shop = showroom.has(key),
    health = medical.has(key),
    studio = ['studio', 'sound', 'astronomy'].includes(key);
  const main = shop ? 16 : 18,
    colour = info.palette;
  const positions = shop
    ? [
        [5, 5],
        [11, 5],
        [17, 5],
        [14, 12],
      ]
    : health
      ? [
          [5, 12],
          [5, 6],
          [12, 6],
          [17, 10],
        ]
      : studio
        ? [
            [5, 5],
            [10, 7],
            [16, 5],
            [15, 13],
          ]
        : [
            [5, 6],
            [15, 6],
            [5, 12],
            [15, 12],
          ];
  const furniture = info.equipment.flatMap((item, i) => {
    const [x, z] = positions[i];
    return [...(item === 'hifi-stack' ? [F('counter-basic', x, z)] : []), F(item, x, z)];
  });
  // Each address has a waiting/rest area, a common reading shelf and a
  // different arrangement of utility furniture around its working area.
  furniture.push(
    F('bookcase-open', 8, 3),
    F('plant-potted', 3, 4),
    F('plant-potted', 20, 4),
    F('bench-low-cushion', 4, main - 2),
    F('plant-potted', 7, main - 2),
    F('bench-garden', 15, main + 2),
    F('plant-potted', 10, main + 1),
    F('plant-potted', 14, main + 1),
  );
  if (shop)
    furniture.push(
      F('cabinet-display-glass', 4, 10),
      F('counter-shaker', 9, 11),
      F('counter-shaker', 10, 11),
    );
  if (!shop && !health)
    furniture.push(F('desk-oak', 10, 12), F('chair-desk', 10, 13, 2), F('bookcase-open', 19, 14));
  if (health)
    furniture.push(
      F('counter-sink', 15, 3),
      F('counter-basic', 16, 3),
      F('plant-potted', 11, 13),
      F('bench-low-cushion', 16, 15, 2),
    );
  if (key === 'nurseryPlants') furniture.push(...line('garden-flowerbed', 5, 18, 2, 2, 0));
  const plan: HousePlan = {
    walls: outline(3, 3, 21, main),
    openings: [
      { dir: 'h', x: 12, z: main, defId: 'door-glazed' },
      ...[5, 8, 10, 14, 16, 19].map((x) => ({ dir: 'h' as const, x, z: main, defId: 'window-wide' })),
      ...[6, 9, 13].flatMap((z) => [3, 21].map((x) => ({ dir: 'v' as const, x, z, defId: 'window-sash' }))),
      ...[5, 11, 17].map((x) => ({ dir: 'h' as const, x, z: 3, defId: 'window-wide' })),
    ],
    rooms: [
      {
        name: info.name,
        probe: { x: 6, z: 8 },
        wall: P('plain-paint', colour),
        floor: P('oak-planks', health ? 2 : colour % 3),
      },
    ],
    exterior: P('brick-classic', colour % 4),
    floorAreas: [
      area(10, main - 2, 14, main - 1, P('stone-pavers', colour % 3)),
      area(9, main, 15, main + 1, P('stone-pavers', 1)),
    ],
    path: { to: { x: 12, z: main }, finish: P('stone-pavers') },
    furniture,
  };
  return plan;
}
export function workplace(s: WorldState, db: ContentDB, id: string) {
  const named = existing[id];
  if (named) {
    const current = Object.values(s.lots).find(
      (l) => l.kind === 'venue' && l.venueType === named && !l.ownerHouseholdId && l.built !== false,
    );
    if (current) return current;
  }
  const key = workplaces[id] ? id : (departments[id] ?? 'office');
  const known = Object.values(s.lots).find((l) => l.employment?.key === key);
  if (known) return known;
  const info = toolsFor(key),
    copy = { ...s, lots: { ...s.lots } };
  const number = Object.values(s.lots).filter((l) => l.employment).length;
  const lot = createLot(copy, {
    name: info.name,
    address: 'Verkstadsgatan ' + (number + 1),
    width: 24,
    depth: 24,
    kind: 'venue',
    venueType: 'workplace',
    landValue: 0,
    entry: { x: 12, z: 23, level: 0 },
  });
  const made = buildHouse(copy, db, lot, plan(key, info), info.name);
  lot.employment = { key, stations: info.equipment.map((defId) => made.find((o) => o.defId === defId)!.id) };
  lot.built = true;
  lot.map = { x: 22 + (number % 8) * 7, y: 15 + Math.floor(number / 8) * 10 };
  s.nextId = copy.nextId;
  s.lots[lot.id] = lot;
  keepAddresses(s);
  return lot;
}
