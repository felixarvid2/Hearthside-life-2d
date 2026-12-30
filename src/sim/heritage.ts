import type { WorldState, Person } from '../core/types';
import type { Entry } from '../life/square/model';
import { hashString } from './context';

export const forms = ['ghost', 'vampire', 'wolf', 'witch', 'plant', 'fairy', 'mermaid', 'alien'];
export const formNames = [
  'Spöke|Ghost',
  'Vampyr|Vampire',
  'Varulv|Werewolf',
  'Häxa|Witch',
  'Växtfolk|Plant',
  'Älva|Fairy',
  'Sjöjungfru|Mermaid',
  'Utomjording|Alien',
];
export const pigments = [
  'Havsgrön|Sea green',
  'Koppar|Copper',
  'Ljung|Heather',
  'Blåbär|Blueberry',
  'Rosenröd|Rose',
  'Citron|Lemon',
];
export function changeForm(b: Entry, name: string) {
  const { t, n } = b;
  if (t.form !== name) {
    for (const k of [
      'changed',
      'controlled',
      'wild',
      'mask',
      'shade',
      'restHour',
      'instinct',
      'thirst',
      'dew',
      'tide',
      'nourish',
      'autoHowl',
      'returnAt',
    ])
      delete n[k];
    delete t.clan;
    delete t.spirit;
  }
  if (!name) {
    delete t.form;
    return;
  }
  t.form = name;
  n.power = 100;
  n.changed = 1;
  if (name === 'vampire') n.thirst = 100;
  if (name === 'wolf') n.instinct = 100;
  if (name === 'mermaid') n.tide = 100;
  if (name === 'fairy') n.dew = 100;
  if (name === 'plant') n.nourish = 100;
}
// Persist the lineage separately. A temporary change of appearance, moving
// out, or turning off fantasy does not erase the other parent's contribution.
export function inheritForms(s: WorldState, p: Person, parents: Person[]) {
  const x = s.journal?.square;
  if (!x?.books[p.householdId]?.n.magic) return;
  const seed = hashString(p.id + '|' + p.firstName + '|' + p.lastName);
  const lines = parents.flatMap((q, i) => {
    const a = x.books[q.id];
    if (!a || !x.books[q.householdId]?.n.magic) return [];
    const names = [a.t.form, a.t.hiddenForm].filter((f) => forms.includes(f) && f !== 'ghost');
    if (!names.length) return [];
    const name = names[(seed >>> (i * 5 + 4)) % names.length];
    return [
      { name, source: q.firstName, hue: name === a.t.hiddenForm ? a.n.hiddenHue : a.n.hue, mark: a.n.mark },
    ];
  });
  if (!lines.length) return;
  const b = (x.books[p.id] ??= { n: {}, t: {} });
  const line = lines[seed % lines.length];
  const other = lines.find((r) => r !== line);
  changeForm(b, line.name);
  b.t.ancestor = line.source;
  b.t.inherited = line.name;
  b.n.hue = line.hue ?? 0;
  b.n.mark = (other && seed % 3 === 0 ? other.mark : line.mark) ?? seed % 3;
  b.n.birthHue = b.n.hue;
  if (other) {
    b.t.otherAncestor = other.source;
    b.t.hiddenForm = other.name;
    b.n.hiddenHue = other.hue ?? 0;
  }
}
export function magical(s: WorldState, p: Person) {
  const x = s.journal?.square?.books;
  return x?.[p.householdId]?.n.magic ? x[p.id]?.t.form : undefined;
}
export function otherNeeds(u?: Entry): [string, string, number] | undefined {
  if (!u) return;
  switch (u.t.form) {
    case 'vampire':
      return ['Nattdryck', 'Tonic', u.n.thirst ?? 100];
    case 'wolf':
      return ['Lugn', 'Calm', u.n.instinct ?? 100];
    case 'fairy':
      return ['Nektar', 'Nectar', u.n.dew ?? 100];
    case 'plant':
      return ['Solljus', 'Sunlight', u.n.nourish ?? 100];
    case 'mermaid':
      return ['Fukt', 'Moisture', u.n.tide ?? 100];
  }
}
export function wetForm(s: WorldState, p: Person) {
  if (magical(s, p) === 'mermaid') return s.journal!.square.books[p.id];
}
