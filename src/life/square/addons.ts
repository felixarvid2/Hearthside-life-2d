import type { Entry } from './model';
import { readShape, type Shape, frames } from '../../world/woodshop';
import type { Person, NeedId, WorldState } from '../../core/types';
import { NEED_IDS } from '../../core/types';
import { isAdult } from '../../core/relations';
const clean = (v: unknown, n: number): v is string =>
  typeof v === 'string' && v.length <= n && !/[\x00-\x1f<>|\u202a-\u202e\u2066-\u2069]/.test(v);
export const bases = [
  'chair-dining-oak',
  'chair-dining-cushion',
  'armchair-lounge',
  'sofa-tweed',
  'bench-garden',
];
export const kinds = ['chair', 'furniture', 'job', 'social', 'wish', 'rule', 'ink'];
import { inkPattern } from './ink';
export { inkPattern };
export type Pack = {
  format: 'hearthside-addon';
  version: 1;
  type: string;
  name: string;
  author: string;
  tag: string;
  level: number;
  pattern: string;
  revision?: number;
  dependency?: string;
  license?: string;
  scope?: string;
  days?: string;
  hour?: number;
  requires?: Requirement[];
  career?: Vocation;
  moment?: Moment;
  shape?: Shape;
  base?: string;
  colour?: string;
  branch?: string;
  answer?: string;
  cost?: number;
};
export function parsePack(text: string): Pack | undefined {
  try {
    if (typeof text !== 'string' || text.length > 8192) return;
    const obj = JSON.parse(text);
    if (
      obj?.format !== 'hearthside-addon' ||
      obj.version !== 1 ||
      !kinds.includes(obj.type) ||
      (obj.career !== undefined && (obj.type !== 'job' || !vocation(obj.career, obj.days))) ||
      (obj.moment !== undefined && (!['social', 'wish', 'rule'].includes(obj.type) || !moment(obj.moment))) ||
      (obj.requires !== undefined && !requirements(obj.requires, obj.name)) ||
      !clean(obj.name, 36) ||
      !obj.name.trim() ||
      !clean(obj.author, 32) ||
      !clean(obj.tag, 32) ||
      ![0, 1, 2, 3].includes(obj.level) ||
      (obj.revision !== undefined &&
        (!Number.isInteger(obj.revision) || obj.revision < 1 || obj.revision > 999)) ||
      (obj.license !== undefined && !['use', 'remix', 'credit'].includes(obj.license)) ||
      (obj.dependency !== undefined && (!clean(obj.dependency, 36) || obj.dependency === obj.name)) ||
      (obj.scope !== undefined && !['all', 'teen', 'adult', 'friend'].includes(obj.scope)) ||
      (obj.days !== undefined && !/^[0-6]{0,7}$/.test(obj.days)) ||
      (obj.hour !== undefined && (!Number.isInteger(obj.hour) || obj.hour < 6 || obj.hour > 20)) ||
      (obj.branch !== undefined && !clean(obj.branch, 28)) ||
      (obj.answer !== undefined && !clean(obj.answer, 36)) ||
      (obj.type === 'furniture' &&
        (!frames.includes(obj.base) ||
          !readShape(obj.base, obj.shape) ||
          obj.scope === 'friend' ||
          !Number.isInteger(obj.cost) ||
          obj.cost < 40 ||
          obj.cost > 2000)) ||
      (obj.type === 'chair' &&
        (!bases.includes(obj.base) ||
          !/^#[0-9a-f]{6}$/i.test(obj.colour) ||
          !Number.isInteger(obj.cost) ||
          obj.cost < 40 ||
          obj.cost > 2000)) ||
      (obj.type === 'ink' && (!clean(obj.pattern, 1024) || !inkPattern.test(obj.pattern)))
    )
      return;
    return {
      format: 'hearthside-addon',
      version: 1,
      type: obj.type,
      name: obj.name,
      author: obj.author,
      tag: obj.tag,
      level: obj.level,
      pattern: obj.type === 'ink' ? obj.pattern : '',
      revision: obj.revision ?? 1,
      license: obj.license ?? 'use',
      dependency: obj.dependency || '',
      scope: obj.scope || 'all',
      ...(obj.career ? { career: vocation(obj.career, obj.days) } : {}),
      ...(obj.moment ? { moment: moment(obj.moment) } : {}),
      ...(obj.requires ? { requires: requirements(obj.requires, obj.name) } : {}),
      ...(obj.type === 'job' ? { days: obj.days || '', hour: obj.hour ?? 9, branch: obj.branch || '★' } : {}),
      ...(obj.type === 'furniture'
        ? { base: obj.base, cost: obj.cost, shape: readShape(obj.base, obj.shape) }
        : {}),
      ...(obj.type === 'chair' ? { base: obj.base, colour: obj.colour, cost: obj.cost } : {}),
      ...(obj.type === 'social' ? { answer: obj.answer || '✓' } : {}),
    };
  } catch {
    return;
  }
}
export const packs = (b: Entry) =>
  Object.entries(b.t)
    .filter(([k]) => /^pack\d+$/.test(k))
    .flatMap(([k, v]) => {
      const a = parsePack(v);
      return a ? [{ k, a }] : [];
    });

export type Requirement = { name: string; author: string; min: number };
export const whenList = [
  'clock',
  'meal',
  'sleep',
  'swim',
  'study',
  'read',
  'work',
  'play',
  'chat',
  'outdoors',
] as const;
export const acts = ['talk', 'show', 'teach', 'craft', 'music', 'practice', 'watch', 'relax'] as const;
export const roles = ['all', 'peers', 'family', 'friends', 'close'] as const;
export const places = ['here', 'home', 'park', 'cafe', 'library', 'gym', 'arts'] as const;
export const weatherList = ['all', 'clear', 'rain', 'snow', 'cloudy'] as const;
export type Moment = {
  need: NeedId;
  below: number;
  gain: number;
  at: number;
  when: (typeof whenList)[number];
  minutes: number;
  activity: (typeof acts)[number];
  role: (typeof roles)[number];
  place: (typeof places)[number];
  days: string;
  weather: (typeof weatherList)[number];
  cooldown: number;
  no: string;
  success: string;
  friendly: number;
};
export type Vocation = {
  mode: 'freelance' | 'full' | 'part';
  length: number;
  pay: number;
  profession: string;
  branches: [string, string];
  promotion: number;
  minute: number;
  duties: number[];
  mastery: number;
};
export const duties = [
  { id: 'write', area: 'library', scene: 36, skill: 'writing' },
  { id: 'pottery', site: 3, station: 'square-studio', scene: 76, skill: 'creativity' },
  { id: 'research', site: 4, station: 'square-lab', scene: 37, skill: 'logic' },
  { id: 'music', site: 3, station: 'square-dj', scene: 66, skill: 'music' },
  { id: 'stories', site: 3, station: 'square-stage', scene: 88, skill: 'charisma' },
  { id: 'meet', area: 'cafe', scene: 88, skill: 'charisma' },
  { id: 'sport', area: 'gym', scene: 43, skill: 'fitness' },
  { id: 'astro', site: 4, station: 'square-stars', scene: 51, skill: 'logic' },
  { id: 'guide', site: 0, scene: 88, skill: 'charisma' },
  { id: 'outdoors', area: 'park', scene: 45, skill: 'gardening' },
  { id: 'fromHome', area: 'home', scene: 36, skill: 'logic' },
  { id: 'flex', area: 'here', scene: 36, skill: 'writing' },
];
export function defaultJob(): Vocation {
  return {
    mode: 'freelance',
    length: 90,
    pay: 40,
    profession: '',
    branches: ['Chef', 'Specialist'],
    promotion: 3,
    minute: 0,
    duties: [11],
    mastery: 1,
  };
}
export const defaultMoment = (): Moment => ({
  need: 'fun',
  gain: 8,
  below: 100,
  at: 720,
  when: 'clock',
  minutes: 20,
  activity: 'talk',
  role: 'all',
  place: 'here',
  days: '0123456',
  weather: 'all',
  cooldown: 60,
  no: 'Nej',
  success: '',
  friendly: 2,
});
const integer = (n: number, a: number, b: number) => Number.isInteger(n) && n >= a && n <= b;
const days = (s: string) => typeof s === 'string' && /^[0-6]{1,7}$/.test(s) && new Set(s).size === s.length;
function vocation(v: Vocation, week?: string): Vocation | undefined {
  if (
    !v ||
    !['freelance', 'part', 'full'].includes(v.mode) ||
    !integer(v.length, v.mode === 'full' ? 300 : 30, v.mode === 'part' ? 240 : 480) ||
    (v.mode === 'freelance' ? !!week : !week || !days(week)) ||
    !integer(v.pay, 5, 1000) ||
    !integer(v.mastery, 1, 10) ||
    !clean(v.profession, 36) ||
    !/^([a-z][A-Za-z0-9._-]*)?$/.test(v.profession) ||
    v.profession in Object.prototype ||
    !integer(v.promotion, 1, 12) ||
    !integer(v.minute, 0, 59) ||
    !Array.isArray(v.branches) ||
    v.branches.length !== 2 ||
    !v.branches.every((s) => clean(s, 28) && s.trim()) ||
    !Array.isArray(v.duties) ||
    !v.duties.length ||
    v.duties.length > 7 ||
    !v.duties.every((n) => integer(n, 0, duties.length - 1))
  )
    return;
  const { mode, length, pay, profession, branches, promotion, minute, mastery } = v;
  return { mode, length, pay, profession, branches, promotion, minute, mastery, duties: [...v.duties] };
}
function moment(t: Moment): Moment | undefined {
  if (
    !t ||
    !NEED_IDS.includes(t.need) ||
    !whenList.includes(t.when) ||
    !acts.includes(t.activity) ||
    !roles.includes(t.role) ||
    !places.includes(t.place) ||
    !weatherList.includes(t.weather) ||
    !days(t.days) ||
    !integer(t.friendly, 0, 6) ||
    !integer(t.below, 1, 100) ||
    !integer(t.gain, 1, 20) ||
    !integer(t.minutes, 5, 120) ||
    !integer(t.cooldown, 10, 10080) ||
    !integer(t.at, 0, 1439) ||
    !clean(t.no, 36) ||
    !clean(t.success, 54)
  )
    return;
  const {
    need,
    below,
    gain,
    at,
    when,
    minutes,
    activity,
    role,
    place,
    days: week,
    weather,
    cooldown,
    no,
    success,
    friendly,
  } = t;
  return {
    need,
    below,
    gain,
    at,
    when,
    minutes,
    activity,
    role,
    place,
    days: week,
    weather,
    cooldown,
    no,
    success,
    friendly,
  };
}
function requirements(list: Requirement[], owner: string) {
  if (
    !Array.isArray(list) ||
    list.length > 6 ||
    list.some(
      (r) =>
        !r ||
        !clean(r.name, 36) ||
        !r.name.trim() ||
        r.name === owner ||
        !clean(r.author, 32) ||
        !integer(r.min, 1, 999),
    )
  )
    return;
  if (new Set(list.map((r) => r.name)).size !== list.length) return;
  return list.map(({ name, author, min }) => ({ name, author, min }));
}
export function meets(p: Person, a: Pack) {
  return a.scope === 'adult'
    ? isAdult(p)
    : a.scope === 'teen'
      ? isAdult(p) || p.lifeStage === 'teen'
      : !['toddler', 'baby'].includes(p.lifeStage);
}
export function dependencies(a: Pack): Requirement[] {
  const deps = [...(a.requires || [])];
  if (a.dependency && !deps.some((r) => r.name === a.dependency))
    deps.push({ name: a.dependency, author: '', min: 1 });
  return deps;
}
// Troubleshooting state is deliberately outside the saved world.
const skipped = new WeakSet<Entry>();
export function withoutAddons(s: WorldState) {
  const books = s.journal?.square?.books;
  if (books) for (const id of Object.keys(s.households)) if (books[id]) skipped.add(books[id]);
}
export const muted = (h: Entry) => skipped.has(h) || !!h.n.pause;
export function toggle(h: Entry) {
  const reenable = muted(h);
  skipped.delete(h);
  h.n.pause = reenable ? 0 : 1;
}
export function reason(h: Entry, a: Pack) {
  if (muted(h)) return '⏸';
  const list = packs(h);
  const done = new Set<string>(),
    checking = new Set<string>();
  function check(r: Requirement): string {
    const found = list.find((o) => o.a.name === r.name);
    if (!found || (r.author && found.a.author !== r.author) || (found.a.revision ?? 1) < r.min)
      return [r.author, r.name, 'v' + r.min + '+'].filter(Boolean).join(' · ');
    if (h.n[found.k]) return '⏸ ' + r.name;
    if (done.has(r.name)) return '';
    if (checking.has(r.name)) return '↻ ' + r.name;
    checking.add(r.name);
    for (const d of dependencies(found.a)) {
      const problem = check(d);
      if (problem) return problem;
    }
    done.add(r.name);
    checking.delete(r.name);
    return '';
  }
  return check({ name: a.name, author: a.author, min: a.revision ?? 1 });
}
export function enabled(b: Entry, name: string) {
  const a = packs(b).find((o) => o.a.name === name);
  return !!a && !reason(b, a.a);
}

export function revisionList(h: Entry, k: string) {
  const current = parsePack(h.t[k]);
  const available = new Map<number, Pack>();
  if (!current) return [];
  const remember = (s: string) => {
    const a = parsePack(s);
    if (a && a.type === current.type && a.name === current.name && a.author === current.author)
      available.set(a.revision!, a);
  };
  for (const i of Object.keys(h.t)) if (i.startsWith('archive.' + k + '.')) remember(h.t[i]);
  remember(h.t['previous.' + k]);
  remember(h.t[k]);
  return [...available.values()].sort((a, b) => b.revision! - a.revision!);
}
function retain(h: Entry, k: string) {
  for (const a of revisionList(h, k)) {
    h.t['archive.' + k + '.' + a.revision] = JSON.stringify(a);
  }
  h.t['previous.' + k] = h.t[k];
}
export function installPack(h: Entry, a: Pack) {
  const all = packs(h);
  const old = all.find((p) => p.a.name === a.name);
  if (old) {
    if (old.a.author !== a.author || a.type !== old.a.type || a.revision! <= old.a.revision!) return;
    const existing = revisionList(h, old.k).find((e) => e.revision === a.revision);
    if (existing && JSON.stringify(existing) !== JSON.stringify(a)) return;
    retain(h, old.k);
    h.t[old.k] = JSON.stringify(a);
    return old.k;
  }
  if (all.length >= 32) return;
  let n = h.n.serial || 0;
  while (h.t['pack' + ++n]) {}
  h.n.serial = n;
  const k = 'pack' + n;
  h.t[k] = JSON.stringify(a);
  return k;
}
export function restoreVersion(h: Entry, k: string, revision: number) {
  const a = revisionList(h, k).find((o) => o.revision === revision);
  if (!a) return false;
  retain(h, k);
  h.t[k] = JSON.stringify(a);
  return true;
}
export function removePack(h: Entry, k: string) {
  delete h.t[k];
  delete h.n[k];
  delete h.t['previous.' + k];
  for (const key of Object.keys(h.t)) if (key.startsWith('archive.' + k + '.')) delete h.t[key];
}

// Resolve the installed contract on demand so revisions, absences and
// disabled packages are reflected in the same calendar as ordinary jobs.
export function scheduledShift(s: WorldState, p: Person, day: number) {
  const books = s.journal?.square.books,
    b = books?.[p.id],
    h = books?.[p.householdId],
    k = b?.t.contract;
  if (!k || !h || !b || b.t.employer !== p.householdId || b.n['leave.' + k] === day + 1) return;
  const a = parsePack(h.t[k]);
  const work = a?.career;
  if (
    !a ||
    !work ||
    !meets(p, a) ||
    (!isAdult(p) && (p.lifeStage !== 'teen' || work.mode === 'full')) ||
    reason(h, a) ||
    !a.days?.includes(String(day % 7))
  )
    return;
  const start = 1440 * day + (a.hour ?? 9) * 60 + work.minute;
  if (!isAdult(p) && (start % 1440) + work.length > 21 * 60) return;
  return {
    kind: 'shift' as const,
    people: [p.id],
    contract: k,
    start,
    end: start + work.length,
    label: a.name,
  };
}
