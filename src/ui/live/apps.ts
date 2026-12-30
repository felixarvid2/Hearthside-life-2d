import { catalogue } from '../book/catalogue';
import { squareTitle } from '../book/square';
import { t } from '../book/kit';

// Keys without a prefix name a shared form. Plain numbers are individual
// activities around town, never a request to open a book or pick a version.
export type App = {
  id: string;
  title: () => string;
  icon: string;
  tint: string;
  items: string[];
};
const app = (id: string, icon: string, sv: string, en: string, tint: string, items: string): App => ({
  id,
  icon,
  title: () => t(sv, en),
  tint,
  items: items.split(' '),
});
export const apps: App[] = [
  app('journeys', 'car', 'Resor', 'Trips', '#6dbbb3', 'taxi coast camp outings city 6 36 37 38 39 40 41 58'),
  app(
    'people',
    'people',
    'Kontakter',
    'Contacts',
    '#efa385',
    'contacts village heart together 5 kinship 4 traditions 50',
  ),
  app(
    'agenda',
    'clock',
    'Kalender',
    'Calendar',
    '#f8c56d',
    'overview calendar week routines feelings challenge homeLife 7 35',
  ),
  app(
    'family',
    'family',
    'Familj',
    'Family',
    '#ec9192',
    'cosy beginnings year nursery class afterSchool teens 30 kinship 26 generations history succession 28 29',
  ),
  app(
    'profession',
    'briefcase',
    'Jobb',
    'Work',
    '#70ac9e',
    'work shifts 10 11 shops cafe station 0 commission 13 14 15 16',
  ),
  app(
    'place',
    'home',
    'Bostad',
    'Housing',
    '#9dbcd5',
    'bank move homes 1 2 3 23 24 25 27 quarter council district 9',
  ),
  app('care', 'pulse', 'Hälsa', 'Health', '#eb897e', '12 feelings details24 27 19 39'),
  app('animals', 'leaf', 'Djur & gård', 'Animals & farm', '#8bbb79', 'pets 17 18 19 20 21 22 35 54 pantry'),
  app('play', 'billiards', 'Fritid', 'Leisure', '#aa99cd', 'clubhouse pantry wood 30 31 32 33 34 8 15 36'),
  app(
    'keepsakes',
    'camera',
    'Minnen',
    'Memories',
    '#88b2d8',
    'album viewer history heirlooms 51 52 53 55 56 57 59',
  ),
  app(
    'design',
    'build',
    'Hus & rum',
    'Building',
    '#eaab68',
    'plans library materials outdoors atelier renovate 43 share',
  ),
  app('publish', 'sparkle', 'Skapa', 'Create', '#bd9dbb', '45 46 47 48 49 42 44 transfer share'),
];
export const targets = new Map(catalogue.map((x) => [x.id, x]));
export const districtKeys = Array.from({ length: 60 }, (_, i) => String(i));
export const districtKey = (key: string) => /^(?:[0-9]|[1-5][0-9])$/.test(key);
export const allActivities = () =>
  Array.from(
    new Set([
      ...apps.flatMap((it) => it.items),
      ...catalogue.filter((p) => p.id !== 'square').map((p) => p.id),
      ...districtKeys,
    ]),
  );
export const parentOf = (key: string) => apps.find((a) => a.items.includes(key));
export const titleOf = (key: string) => {
  if (districtKey(key)) return squareTitle(+key);
  if (key === 'contacts') return t('Bjud in', 'Invite');
  if (key === 'taxi') return t('Ring taxi', 'Call taxi');
  if (key === 'cosy') return t('Myspys', 'Cuddle');
  return targets.get(key)?.title() ?? apps.find((a) => a.id === key)?.title() ?? '';
};
const symbols =
  'roller home key sound people person walk letter star leaf clock chart pulse search build camera star heart park pulse sun leaf flag sun hygiene box key warning moon family people billiards brush sound person people moon park walk gym boat map swap home share edit briefcase book settings tag star home moon moon leaf family search sun boat key'.split(
    ' ',
  );
export const iconOf = (key: string) => {
  if (key === 'contacts') return 'people';
  if (key === 'taxi') return 'car';
  if (key === 'cosy') return 'heart';
  const value = districtKey(key) ? symbols[Number(key)] : targets.get(key)?.icon;
  return value === 'flag'
    ? 'park'
    : value === 'share'
      ? 'export'
      : value === 'calendar'
        ? 'clock'
        : value || 'star';
};
const clues: Record<string, string> = {
  contacts: 'bjud in ring telefon kom hem gäst besök vän granne invite friend neighbour visit call guest',
  taxi: 'taxi bil ring skjuts stugan lindö torpet cab cottage hire ride lift',
  cosy: 'myspysa dubbelsäng försök få barn tvillingar gravid test baby cuddle bed twins',
  beginnings:
    'gravid barn sjukvård klinik familjeplanering graviditetstest föräldraledig baby parent birth medical',
  nursery: 'barnvakt bebis vagga nanny baby adopt adoption',
  year: 'planera barn flytta födelsedag ledighet fira baby birthday leave',
  heart:
    'partner puss kärlek dejt romantik flirt bröllop gifta gift kär romans uppbrott romance kiss date marry wedding divorce',
  village: 'ringa bjud in hem samtal prata vän granne schack invite call friend neighbour chess',
  together: 'grupp dans dejt bjud lek group play dance invite date',
  kinship: 'vårdnad umgänge skilda föräldrar syskon custody parents',
  calendar: 'händelse lägg till fest planera möte schema event date party',
  week: 'hämta lämna skola frukost kvällsrutin barnvakt pickup bedtime school breakfast',
  feelings: 'känslor humör mående behov önskan mood feelings needs wish',
  details24: 'utseende färg kläder mode smink frisyr kropp hair face makeup appearance clothing',
  pantry: 'mat laga recept baka tårta kylskåp äta ingredienser food cook recipe bake cake',
  homeLife: 'mat städa lunch middag frukost sysslor städning städhjälp cook clean chores dinner',
  15: 'tatuering motiv design foto fotograf tattoo photo camera',
  12: 'sjuk läkare boka mottagning sjukhus behandling doktor doctor sick clinic appointment',
  19: 'veterinär behandling resor sjuk vet pet care',
  22: 'häst rida tävla hinder bana stall horse race ride',
  23: 'element klimat värme temperatur fönster el heat cold window weather',
  3: 'ljud ljudnivå buller grannar noise neighbours',
  27: 'eld brand larm räddningstjänst ring brandkår utrymning rescue drill fire service',
  26: 'arv testamente inheritance will',
  54: 'odla blomma grönsak plantor trädgård grow garden flowers',
  coast:
    'stuga skärgård färja semester boka resa hyra lindö fiska båten cottage rent trip holiday ferry boat fishing',
  camp: 'tält vandring semester resa ö läger kanot tävling friluft camp holiday canoe hike',
  40: 'segelbåt segla fiska segling sail fishing',
  outings: 'boka utflykt fest resa grupp trip party travel',
  39: 'spa snö skidor skidåkning varmt bad ski spa',
  13: 'polis utredning detektiv vittne detective police',
  14: 'forskare laboratorium robot science scientist robot',
  1: 'hyr ut bygga lägenhet rum hyra hyresvärd rent room tenant landlord',
  2: 'kontrakt hyra lägenhet rum contract rent room',
  bank: 'pengar räkningar betala spara lån låna bolån bills pay save money loans',
  work: 'karriär jobb sök yrke anställning frilans uppdrag career freelance job',
  shifts: 'arbete uppgifter schema aktiv arbetsplats workplace tasks career',
  shops: 'butik affär egen verksamhet anställ starta företag ägare business hire store shop',
  cafe: 'kafé gäster betala öppettider meny business café guests menu opening',
  clubhouse: 'tåg biljard spela tävling spel järnväg pool billiards train railway',
  31: 'bowling spela bollar game lanes',
  33: 'musik piano låt instrument gitarr royalties music song',
  34: 'sång komedi sjunga musik music sing comedy',
  44: 'export dela fil skicka share send',
  42: 'synka spara moln sync save cloud',
  48: 'tillägg moddar mods packs',
  viewer: 'rörelse animationer prova visa motion animations',
  traditions: 'helg högtid jul födelsedag holiday birthday celebration',
  heirlooms: 'smycken minnen gåva gift keepsake',
  library: 'ritning spara placera hus house plan place save',
  plans: 'vägg golv rum bygg tomt house lot floor build walls',
  outdoors: 'tomt trädgård staket pool utomhus garden pool',
  transfer: 'spara dela ladda fil import export backup save',
};
export const plain = (s: string) =>
  s
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
export const keywords = (id: string) => plain([titleOf(id), parentOf(id)?.title(), clues[id]].join(' '));
