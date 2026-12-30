import { VENUES } from '../neighbourhood';
import type { WorldState, Person } from '../../core/types';

// The subject, place, event to practise and technique are part of the same
// programme for the park, newspaper, radio and the live contest.
export const seasons = [
  [
    'Skördemarknad',
    'Harvest market',
    'market',
    'gardening',
    65,
    'Bind en skördebukett',
    'Tie a harvest bouquet',
    '#daa12d',
    '#5f984f',
  ],
  [
    'Teaterdagen',
    'Theatre day',
    'arts',
    'charisma',
    49,
    'Improvisera en scen',
    'Improvise a scene',
    '#bb3d5a',
    '#704992',
  ],
  [
    'Fiskelycka',
    'Angling day',
    'park',
    'fishing',
    67,
    'Kasta prick med flöte',
    'Cast at a target',
    '#158f9c',
    '#35acdb',
  ],
  [
    'Smaka på stan',
    'Taste of the town',
    'cafe',
    'cooking',
    4,
    'Lägg upp en provtallrik',
    'Plate a tasting dish',
    '#d96044',
    '#e58b39',
  ],
  [
    'Bokmässan',
    'Book fair',
    'library',
    'writing',
    41,
    'Läs din kortnovell',
    'Read a short story',
    '#3765a0',
    '#de8955',
  ],
  [
    'Vattenfest',
    'Water festival',
    'pool',
    'wellness',
    77,
    'Visa ett balansprogram',
    'Demonstrate a balance routine',
    '#268bbb',
    '#2da687',
  ],
  [
    'Vårens lopp',
    'Spring run',
    'gym',
    'fitness',
    53,
    'Spring på stället',
    'Run in place',
    '#ce5a61',
    '#597ab8',
  ],
  [
    'Färg på torget',
    'Street painting',
    'market',
    'painting',
    35,
    'Måla en miniatyr',
    'Paint a miniature',
    '#bd5b9c',
    '#319d84',
  ],
  [
    'Musik i det gröna',
    'Concert in the park',
    'park',
    'music',
    51,
    'Spela för publiken',
    'Play for the audience',
    '#6264ae',
    '#c95454',
  ],
  [
    'Stora kakdagen',
    'Cake show',
    'cafe',
    'baking',
    8,
    'Dekorera en tårta',
    'Decorate a cake',
    '#d95575',
    '#a374c6',
  ],
  [
    'Kvarterets kluring',
    'Mind games',
    'library',
    'logic',
    29,
    'Lös dagens kluring',
    'Solve today’s puzzle',
    '#5367af',
    '#d99335',
  ],
  [
    'I kvällsljus',
    'Golden hour',
    'arts',
    'photography',
    45,
    'Ta en gatubild',
    'Shoot a street portrait',
    '#b86549',
    '#486e88',
  ],
] as const;
export function showHours(day: number) {
  const venue = VENUES[subject(day)[2]];
  return { opening: Math.max(venue.open, 9 * 60), closing: Math.min(venue.close, 21 * 60) };
}
export const subject = (day: number) => seasons[day % seasons.length];
export function programme(s: WorldState, day = Math.floor(s.clock.minutes / 1440)) {
  const theme = subject(day);
  // Never turn a later special site (camp, sea, museum) into the town square.
  const reserved = s.journal?.square.books.town?.t;
  const places = Object.values(s.lots).filter(
    (l) =>
      l.kind === 'venue' &&
      l.venueType === theme[2] &&
      !(reserved && [0, 1, 2, 3, 4].some((i) => reserved['site' + i] === l.id)) &&
      !l.employment,
  );
  const venue = places[Math.floor(day / seasons.length) % places.length];
  return { theme, venue, day };
}
export const atFestival = (s: WorldState, id: string) => programme(s).venue?.id === id;
export function plaza(s: WorldState, day?: number) {
  const { venue } = programme(s, day);
  if (venue) return { level: venue.entry.level, x: venue.entry.x, z: Math.max(1, venue.entry.z - 3) };
}
export function eventSkill(p: Person, day: number) {
  if (p.lifeStage === 'child')
    return ['fitness', 'fishing', 'wellness'].includes(subject(day)[3]) ? 'motor' : 'creativity';
  return subject(day)[3];
}
export const liveNow = (s: WorldState) => {
  const { opening, closing } = showHours(Math.floor(s.clock.minutes / 1440));
  return s.clock.minutes % 1440 >= opening && s.clock.minutes % 1440 < closing;
};
