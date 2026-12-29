import type { WorldState, Person } from '../core/types';
import { stageLength } from '../core/lifeStages';
import { familyTie, commitmentOf, peekRel } from '../sim/relationships';
import { ref } from './shared';
export type ArcAction = {
  kind: 'arc';
  personId: string;
  action: string;
  other?: string;
  n?: number;
  value?: string;
  ids?: string[];
};
export type Batch = { crop?: string; quality?: number; flavour: number; expires: number; left: number };
export type RecordBook = { batches?: Batch[]; score: Record<string, number>; choice: Record<string, string> };
export type Tab = {
  paused?: number;
  away?: number;
  lesson?: number;
  teacher?: string;
  wages?: number;
  walk?: { x: number; z: number }[];
  guest: string;
  start: number;
  rate: number;
  entry: number;
  items: number;
  served: number;
};
export type Cafe = {
  name: string;
  activity: string;
  audience: string;
  rate: number;
  entry: number;
  tabs: Tab[];
  staff: string[];
  closed: number;
  total: number;
  stars: number;
  perk: number;
  rooms: Record<string, string>;
  receipts: string[];
};
export type Pair = {
  a: string;
  b: string;
  interest: string[];
  together: boolean;
  no: string;
  ask: string;
  verb: string;
  past: boolean;
  visits: number;
};
export type Arc = {
  people: Record<string, RecordBook>;
  homes: Record<string, RecordBook>;
  cafes: Record<string, Cafe[]>;
  pairs: Pair[];
  disabled: boolean;
  designs: Record<string, RecordBook>;
};
const validText = (x: unknown): x is string => typeof x === 'string' && x.length < 180;
function map<T>(m: Record<string, T> | undefined, check: (x: T, k: string) => boolean, limit = 800) {
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(m || {}).slice(0, limit)) if (ref(k) && check(v, k)) out[k] = v;
  return out;
}
export function readArc(s: WorldState, x?: Arc): Arc {
  const books = (m?: Record<string, RecordBook>) =>
    Object.fromEntries(
      Object.entries(map(m, (b) => !!b)).map(([k, b]) => [
        k,
        {
          batches: Array.isArray(b.batches)
            ? b.batches
                .filter(
                  (x) =>
                    x &&
                    (x.crop === undefined || validText(x.crop)) &&
                    (x.quality === undefined ||
                      (Number.isFinite(x.quality) && x.quality >= 0 && x.quality <= 3)) &&
                    Number.isInteger(x.flavour) &&
                    x.flavour >= 0 &&
                    x.flavour < 5 &&
                    Number.isSafeInteger(x.left) &&
                    x.left > 0 &&
                    x.left <= 4 &&
                    Number.isFinite(x.expires),
                )
                .slice(0, 200)
            : undefined,
          score: map(b.score, (n) => Number.isFinite(n) && Math.abs(n) < 1e10),
          choice: map(b.choice, validText),
        },
      ]),
    );
  const cafes = map(
    x?.cafes,
    (list) =>
      Array.isArray(list) &&
      list.length <= 24 &&
      list.every(
        (z) =>
          z &&
          [z.name, z.activity, z.audience].every(validText) &&
          Number.isSafeInteger(z.total) &&
          [z.rate, z.entry, z.closed, z.stars, z.perk].every((n) => Number.isSafeInteger(n) && n >= 0) &&
          z.rate <= 200 &&
          z.entry <= 200 &&
          Array.isArray(z.tabs) &&
          z.tabs.length <= 12 &&
          z.tabs.every(
            (t) =>
              t &&
              [t.paused, t.away, t.lesson, t.wages].every(
                (n) => n === undefined || (Number.isFinite(n) && n >= 0 && n < 1e10),
              ) &&
              (!t.teacher || ref(t.teacher)) &&
              (!t.walk ||
                (Array.isArray(t.walk) &&
                  t.walk.length <= 4096 &&
                  t.walk.every(
                    (u) => u && [u.x, u.z].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 64),
                  ))) &&
              ref(t.guest) &&
              s.people[t.guest] &&
              [t.start, t.rate, t.entry, t.items, t.served].every(
                (n) => Number.isFinite(n) && n >= 0 && n < 1e9,
              ) &&
              t.rate <= 200 &&
              t.entry <= 200,
          ) &&
          Array.isArray(z.staff) &&
          z.staff.every(ref) &&
          Array.isArray(z.receipts) &&
          z.receipts.every(validText) &&
          z.rooms &&
          typeof z.rooms === 'object',
      ),
  );
  return {
    people: books(x?.people),
    homes: books(x?.homes),
    designs: books(x?.designs),
    cafes,
    disabled: x?.disabled === true,
    pairs: Array.isArray(x?.pairs)
      ? x.pairs
          .filter(
            (r) =>
              r &&
              ref(r.a) &&
              ref(r.b) &&
              s.people[r.a] &&
              s.people[r.b] &&
              r.a !== r.b &&
              Array.isArray(r.interest) &&
              r.interest.every(ref) &&
              [r.ask, r.verb, r.no].every(validText) &&
              Number.isSafeInteger(r.visits),
          )
          .slice(0, 500)
      : [],
  };
}
export const book = (m: Record<string, RecordBook>, k: string) => (m[k] ??= { score: {}, choice: {} });
export const profile = (s: WorldState, p: Person) => book(s.journal!.arc.people, p.id);
export const household = (s: WorldState, id = s.activeHouseholdId) => book(s.journal!.arc.homes, id);
export const inc = (b: RecordBook, k: string, n = 1) => (b.score[k] = (b.score[k] || 0) + n);
export const dayPart = (s: WorldState, p: Person) =>
  Math.min(
    0.999,
    (p.stageDays || 0) /
      (stageLength(s.settings, p.lifeStage) ??
        stageLength({ ...s.settings, aging: 'normal' }, p.lifeStage) ??
        10),
  );
export const phase = (s: WorldState, p: Person) =>
  p.lifeStage === 'baby'
    ? dayPart(s, p) < 0.33
      ? 'newborn'
      : 'infant'
    : p.lifeStage === 'child' && dayPart(s, p) >= 0.7
      ? 'preteen'
      : p.lifeStage;
export function pairFor(s: WorldState, a: string, b: string) {
  return s.journal!.arc.pairs.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
}
export function kin(s: WorldState, p: Person, q: Person) {
  if (p.id === q.id || ['parent', 'sibling', 'child'].includes(familyTie(s, p.id, q.id))) return true;
  function family(w: Person) {
    const set = new Set([w.id]);
    for (let i = 0; i < 3; i++)
      for (const id of [...set]) for (const par of s.people[id]?.parentIds || []) set.add(par);
    for (const id of [...set]) {
      const partner = commitmentOf(s, id)?.otherId;
      if (partner && id !== w.id) set.add(partner);
    }
    return set;
  }
  const a = family(p),
    b = family(q);
  return (
    [...a].some((id) => b.has(id)) ||
    (p.lifeStage === 'teen' && p.householdId === q.householdId && familyTie(s, p.id, q.id) !== 'roommate')
  );
}
export function peer(s: WorldState, p: Person, q: Person) {
  return (
    !s.journal?.arc?.disabled &&
    p.lifeStage === 'teen' &&
    q.lifeStage === 'teen' &&
    Math.abs(Math.floor(dayPart(s, p) * 3) - Math.floor(dayPart(s, q) * 3)) <= 1 &&
    !kin(s, p, q) &&
    !s.journal?.arc?.people[p.id]?.score.optout &&
    !s.journal?.arc?.people[q.id]?.score.optout
  );
}
export function cleanPairs(s: WorldState) {
  const arc = s.journal!.arc;
  for (const x of arc.pairs) {
    const a = s.people[x.a],
      b = s.people[x.b];
    if (!a || !b || !peer(s, a, b)) {
      x.past = !!(x.past || x.together || x.visits);
      x.together = false;
      x.ask = '';
      x.interest = [];
      x.verb = '';
    }
  }
}
export const like = (s: WorldState, p: Person, q: Person) =>
  Math.min(peekRel(s, p.id, q.id).friendship, peekRel(s, q.id, p.id).friendship);
export const duration = (t: Tab, now: number) => Math.max(0, (t.paused ?? now) - t.start - (t.away || 0));
export const taught = (t: Tab, now: number) =>
  t.lesson === undefined ? 0 : Math.min(30, Math.max(0, now - t.lesson));
export function subtotal(t: Tab, now: number) {
  return (
    t.entry * 100 +
    Math.ceil((t.rate * 100 * duration(t, now)) / 60) +
    t.items +
    Math.floor(taught(t, now) * 50)
  );
}
export function freshness(h: RecordBook, now: number) {
  if (!h.batches?.length) {
    h.score.pies = 0;
    return;
  }
  h.batches = h.batches.filter((x) => x.expires > now && x.left > 0);
  h.score.pies = h.batches.reduce((n, x) => n + x.left, 0);
}
export function takePortion(h: RecordBook, now: number) {
  freshness(h, now);
  const batch = h.batches?.[0];
  if (!batch) return false;
  batch.left--;
  freshness(h, now);
  return true;
}
export function pantry(s: WorldState, p: Person) {
  return !!s.journal?.arc?.homes[p.householdId]?.score.fresh;
}
