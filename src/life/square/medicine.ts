import type { Person } from '../../core/types';
import { hashString } from '../../sim/context';
import { type View, type Option, book, add } from './model';
import { type Pet } from '../year';

// These are the game's fictional cases. The clues, tools, animation and
// convalescence stay attached to the same patient through shift changes.
type Condition = [
  label: string,
  sign: string,
  extra: string,
  test: string,
  prepare: string,
  treat: string,
  hours: number,
  prepareScene: number,
  treatmentScene: number,
  badge: string,
];
const clinic: Condition[] = [
  [
    'Infektion|Infection',
    'Feber och hosta|Fever and cough',
    'Grumligt prov|Cloudy sample',
    'Läs av provet|Read sample',
    'Blanda medicin|Compound medicine',
    'Behandla|Treat',
    12,
    36,
    93,
    '⚗',
  ],
  [
    'Fraktur|Fracture',
    'Svullen tass eller fot|Swollen paw or foot',
    'Spricka på bilden|A line across the bone',
    'Ta en bild|Take an image',
    'Förbered gips|Prepare cast',
    'Operera|Operate',
    48,
    43,
    93,
    '🩹',
  ],
  [
    'Pollenallergi|Hay fever',
    'Kliande ögon|Itchy eyes',
    'Björkpollen i päls eller hår|Birch pollen on coat or hair',
    'Testa pollen|Test for pollen',
    'Hämta filter|Fetch filter',
    'Skölj ögonen|Rinse eyes',
    6,
    17,
    93,
    '❀',
  ],
  [
    'Värmestress|Heat stress',
    'Törst och trötthet|Thirst and fatigue',
    'Hög temperatur efter tid i solen|Overheated after time in the sun',
    'Kontrollera temperaturen|Read temperature',
    'Kyl handdukar|Chill towels',
    'Kyl och vila|Cool down and rest',
    8,
    65,
    57,
    '☀',
  ],
  [
    'Öronbesvär|Earache',
    'Lutar huvudet|Tilts head',
    'Rött i ena örat|Redness in one ear',
    'Titta i örat|Check ear',
    'Ta fram droppar|Fetch drops',
    'Hjälp med örat|Treat ear',
    18,
    36,
    93,
    '◔',
  ],
  [
    'Stukning|Sprain',
    'Haltar efter lek|Limp after play',
    'Hel benvävnad på bilden|No fracture on the image',
    'Kontrollera rörelsen|Check movement',
    'Gör ett stöd|Make a support',
    'Linda och prova stöd|Fit support',
    24,
    43,
    55,
    '⚕',
  ],
  [
    'Tandvärk|Toothache',
    'Tuggar bara på ena sidan|Chews on one side',
    'Skadad tand|Chipped tooth',
    'Titta med spegel|Examine with mirror',
    'Förbered verktyg|Lay out tools',
    'Laga tanden|Repair tooth',
    16,
    17,
    93,
    '◇',
  ],
  [
    'Magbesvär|Stomach ache',
    'Vill inte äta|No appetite',
    'Samma måltid gav fler besvär|Another diner has the same symptoms',
    'Fråga om maten|Review meals',
    'Förbered skonkost|Prepare bland food',
    'Prova ett mellanmål|Try a snack',
    10,
    65,
    65,
    '♨',
  ],
];
export function condition(t: number) {
  return clinic[t] ?? clinic[0];
}
export const diagnoses = () => clinic.map(([name], i) => [String(i), name] as Option);
export function triage(v: View, id: string, pet?: Pet) {
  const { day, step, s } = v;
  if (pet && pet.health < 60) return 1;
  const count = s.journal!.square.books[pet ? id.split('.')[0] : id]?.n['previous' + step] || 0;
  const mix = hashString([step, day, count, id, s.weather?.current].join('.'));
  if (pet && pet.trait === 'playful' && mix % 5 === 1) return 5;
  if (s.people[id]?.needs.hunger < 18 || (pet && pet.health < 68)) return 7;
  return mix % clinic.length;
}
export function tests(v: View) {
  const { step, u, show, work } = v,
    key = 'case' + step,
    k = key + 'test',
    plan = key + 'plan';
  const t = u.n[key + 'type'],
    [label, sign, detail, test] = condition(t);
  const phase = u.n[key];
  show(sign);
  if (u.n[k]) show('✓ ' + detail.replace('|', '|✓ '));
  else if (phase === 2)
    work(
      'sample',
      test,
      43,
      () => {
        u.n[k] = 1;
      },
      { minutes: 12 },
    );
  if (phase < 3) return;
  show('✓ ' + label.replace('|', '|✓ '));
  if (phase === 3 && !u.n[plan])
    work(
      'aftercare',
      'Gör en hemvårdsplan|Plan aftercare',
      17,
      () => {
        u.n[plan] = 1;
      },
      { minutes: 10 },
    );
  if (u.n[plan]) show('♥ Vårdplan klar|♥ Care plan ready');
}
export function discharged(v: View, q: Person | undefined, address: string) {
  const { p, u, step, s, x, now, day } = v,
    key = 'case' + step,
    type = u.n[key + 'type'];
  const record = book(x, q ? q.id : address.split('.')[0]);
  const [, , , , , , hours, , , badge] = condition(type);
  const covered = !!u.n[key + 'plan'],
    tested = !!u.n[key + 'test'];
  const duration = Math.ceil(hours * 60 * (covered ? 0.75 : 1));
  const text = p.firstName + ' · D' + (day + 1) + ' · ' + badge;
  add(record, 'previous' + step);
  if (q) {
    q.needs.energy = 100;
    record.t.doctor = p.id;
    record.n.follow = Math.ceil(now) + Math.max(360, Math.min(1440, duration));
    record.n.recovery = Math.ceil(now) + duration;
    record.t.treatment = text;
    record.n.condition = type;
    record.n.aftercare = +covered;
    record.n.sickPenalty = covered ? 1 : hours >= 24 ? 4 : 2;
  } else {
    const i = address.split('.')[1];
    record.n['condition' + i] = type;
    record.n['aftercare' + i] = +covered;
    record.t['record' + i] = text;
  }
  if (covered) add(u, 'plans');
  if (tested) add(u, 'tests');
  return (tested ? 6 : 0) + (covered ? 9 : 0);
}
