import {atFestival} from '../../world/city/calendar'
import type { WorldState, Person, Lot } from '../../core/types';
import type { Shell } from '../hud/shell';
import type { PickResult } from '../../game/api';
import { stations } from '../../content/square';
import { isAdult } from '../../core/relations';
import { activities } from './phone';
import { t } from '../book/kit';

// These tags also cover repainted furniture, catalogue variants and new
// models that expose the same functions. They do not grant any privileges.
const uses: Record<string, string> = {
  fridge: 'pantry homeLife week 20 21 35 cafe',
  kitchen: 'pantry homeLife cafe 27 35 week',
  cooking: 'pantry homeLife cafe 27 35',
  stove: 'pantry 27 homeLife cafe traditions',
  dining: 'homeLife week together traditions pantry 4 cafe',
  dishes: 'homeLife week cafe',
  food: 'pantry 35 homeLife',
  party: 'together traditions year 4 calendar',
  coffee: 'cafe shops homeLife 16',
  register: 'cafe shops station 10 11 bank',
  market: 'shops station 9 20 21 22',
  bed: 'week routines beginnings year feelings 12 homeLife',
  sleep: 'routines week feelings',
  double: 'beginnings year heart',
  nightstand: 'routines week feelings calendar',
  sofa: 'together homeLife 3 23',
  tv: 'together 16 3 7 28 viewer',
  games: 'clubhouse 31 together',
  seat: 'together wood homeLife 25',
  screen: 'viewer 16 7 33',
  gaming: 'clubhouse 31 16',
  arcade: 'clubhouse 31 16',
  cards: '30 village together clubhouse',
  chess: 'village together',
  billiards: 'clubhouse cafe 31',
  train: 'clubhouse wood',
  toys: 'week nursery afterSchool 30 together',
  kids: 'nursery 30 week afterSchool class',
  crib: 'nursery beginnings week year',
  bassinet: 'nursery beginnings year week',
  toddler: 'nursery week afterSchool',
  'changing-table': 'nursery beginnings week',
  'high-chair': 'nursery homeLife week',
  'wedding-arch': 'heart together year traditions album',
  clothing: 'details24 24 15',
  wardrobe: 'details24 24 15',
  mirror: 'details24 feelings 15 16 12',
  dresser: 'details24 24 heirlooms 15',
  vanity: 'details24 15',
  bath: '39 23 12 24 routines',
  plumbing: 'homeLife 23 24 25',
  laundry: '24 23 homeLife 25',
  shower: 'routines 23 24',
  radio: '3 33 34 7',
  light: '23 3 27 materials',
  lamp: '23 27',
  clock: 'calendar routines week 10 overview',
  fireplace: '23 27 51',
  fire: '27 23',
  'fire-pit': '36 27 23 37',
  candle: '27 28 51',
  desk: 'work class afterSchool shifts 10 11 46 7',
  homework: 'class afterSchool week teens',
  writing: 'work 7 33 47 10 history',
  computer:
    'work 10 shifts bank 42 43 44 45 46 47 48 49 shops class 7 calendar transfer library viewer city 13 14',
  tablet: 'taxi calendar coast camp village 42 44 7 46 48 viewer',
  books: 'class week afterSchool history generations 8 47',
  bookcase: 'history generations class teens week album 8 47',
  shelf: 'heirlooms 8 25 library',
  science: '14 36 57 13 12',
  telescope: '36 57 56 41',
  globe: 'city 6 outings coast camp 41 58',
  instrument: '33 34 afterSchool 3 16',
  music: '33 34 3 16',
  speaker: '3 34',
  art: '32 15 8 materials album 44',
  creative: '32 15 44 45',
  pottery: '32 8 49',
  photography: '15 album 13 16 44',
  camera: '15 album 13 viewer 16 44',
  picture: 'album history heirlooms 8 15 28 59',
  trophy: '8 heirlooms 22 31 50',
  workbench: 'wood 14 25 32 commission renovate 45',
  handmade: 'wood 25 32 49',
  storage: 'heirlooms 25 move materials 9',
  bin: 'homeLife 9 25',
  outdoor: 'outdoors 35 23 6',
  plant: '54 35 9 outdoors',
  garden: '54 35 20 21 22 9 outdoors',
  fishing: 'coast 40 56 outings',
  aquarium: 'pets coast 40',
  tent: 'camp 37 36 38 41',
  exercise: 'feelings 12 18 39 38',
  wellness: '39 12 feelings',
  toy: 'nursery afterSchool 30',
  playground: '30 nursery afterSchool together 37',
  snow: '39 35 23',
  stairs: '1 2 atelier plans 3',
  wall: 'atelier materials 3 23 1 2',
  window: '23 3 atelier',
  door: 'taxi outings coast camp 6 1 2 move homes',
  doormat: 'taxi village outings coast camp 6 1 2',
  umbrella: '23 6 coast 40',
};
export function activityList(sh: Shell, s: WorldState, p: Person, pick: PickResult) {
  const keys = new Set<string>();
  const add = (a: string) =>
    a
      .split(' ')
      .filter(Boolean)
      .forEach((id) => keys.add(id));
  if(s.activeLotId===s.journal?.square.books.town?.t.harbour)add('56 58')
  if (pick.kind === 'person') {
    const q = s.people[pick.personId];
    if (q === p) {
      if(s.journal?.square.books[p.householdId]?.n.magic)add('51 53 54 55')
      add('taxi village calendar feelings details24 together week');
      if (isAdult(p)) add('heart beginnings year work bank 12 shops 26');
      if (p.school) add('class afterSchool teens');
      add('routines outings camp coast 6 history 46 47');
    } else if (q) {
      if (isAdult(q) && isAdult(p)) add('heart year kinship beginnings');
      if (q.lifeStage === 'teen') add('teens class afterSchool week');
      if (q.lifeStage === 'child') add('class week afterSchool 30');
      if (q.lifeStage === 'baby') add('nursery beginnings week');
      add('village together kinship 5 calendar 4 47 50');
    }
  } else if (pick.kind === 'wall') add('23 3 atelier 1 2 materials plans 27');
  else if (pick.kind === 'item') add('pantry homeLife week 35 cafe');
  else if (pick.kind === 'floor') add('40 39 23 6 outdoors together');
  else if (pick.kind === 'object') {
    const lot = s.lots[pick.lotId || s.activeLotId],
      object = lot?.objects[pick.objectId];
    const def = sh.api.content.objects[object?.defId];
    if (!def) return [];
    if (atFestival(s,lot.id))add('7')
    if (lot.id===s.journal?.square.books.town?.t.site0)add('8')
    if(s.journal?.heirlooms.some(a=>a.objectId===object.id))add('heirlooms 52 51 59 history')
    if(object.joinery)add('45 48 43 atelier materials')
    if(object.artwork)add('32 26 heirlooms 8')
    const station = stations.find((z) => def.id === 'square-' + z.id);
    if (station) add(String(station.chapter));
    const types = [...def.tags, ...def.id.split('-')];
    for (const tag of types) if (uses[tag]) add(uses[tag]);
    if (s.journal?.chapters.shops[s.activeHouseholdId]?.placed.some((o) => o.ids.includes(object.id)))
      add('wood commission');
    if (lot.venueType === 'school') add('class afterSchool');
    if (def.slots.some((t) => t.kind === 'sleep')) add('routines week beginnings');
    if (
      def.slots.some((t) => t.kind === 'sleep') &&
      def.slots.filter((t) => t.kind === 'sleep').length > 1 &&
      isAdult(p)
    )
      keys.add('cosy');
    add('materials 25 heirlooms');
  }
  return [...keys];
}
export function atAddress(s: WorldState, lot: Lot) {
  const list = ['city', 'outings', '6'];
  const j = s.journal!;
  if (atFestival(s,lot.id))list.unshift('7')
  if (lot.id===j.square.books.town?.t.site0)list.unshift('8')
  if (j.chapters.island === lot.id) list.unshift('camp', '37');
  if (j.coast.lots.includes(lot.id)) list.unshift('coast', '40');
  if (lot.venueType === 'school') list.unshift('class', 'afterSchool', 'week');
  if (lot.employment) list.unshift('shifts', 'work', '11');
  if (lot.kind === 'residential') list.unshift('village', '1', '2', '3', 'homes', 'bank');
  if (String(lot.venueType) === 'park') list.unshift('pets', '18', '4', '35');
  if (String(lot.venueType) === 'cafe') list.unshift('cafe', 'station', 'shops');
  if (lot.id === j.square.books.town?.t.site2) list.unshift('40', '41', '56', '58');
  if(lot.id===j.square.books.town?.t.harbour)list.unshift('56','58')
  return [...new Set(list)];
}
export function animalChoices(sh: Shell, id: string) {
  const { api } = sh,
    s = api.state(),
    a = s?.animals?.[id];
  if (!s || !a) return;
  if (a.house !== s.activeHouseholdId) {
    activities(sh, '19', id);
    return;
  }
  const pet = ['cat', 'dog'].includes(a.species);
  const list = pet
    ? ['pets', '18', '19', '17', 'outings']
    : a.species === 'horse'
      ? ['22', '19', '35']
      : a.species === 'hen'
        ? ['20', '35', '19']
        : ['21', '35', '19'];
  activities(sh, 'nearby', id, { list, title: a.name || t('Djur', 'Animals'), target: id });
}
