import {type Spirits,recoverEchoes} from '../../world/city/spirits'
import {recoverWoodland} from './forest'
import {type Club,recoverClub} from './cards'
import {type Culture,readMuseum} from './museum'
import {type CivicLife,readCivicLife} from './festival'
import {recoverCraft} from './craft'
import {designSize} from './ink'
import {recoverAir,type ClimateBook} from '../../sim/air/records'
import {restoreTerms,type Terms} from './agreements'
import {restoreAlerts,type IncidentLog} from '../../sim/emergency/records'
import {recoverExhibits,type FairBook} from './exhibits'
import type { WorldState, Person } from '../../core/types';
import type { ContentDB } from '../../content/types';
import type { LifeContext } from '../shared';
import type { Result } from '../../game/api';
import { active, ref } from '../shared';
import { transact } from '../../core/state';
import { isAdult } from '../../core/relations';
import { applyRelDelta } from '../../sim/relationships';
import { cell } from '../../sim/cafeTraffic';

export type Entry = { n: Record<string, number>; t: Record<string, string> };
export type Lease = Terms & {
  previous?: string;
  id: string;
  lot: string;
  owner: string;
  tenant: string;
  room: string;
  tiles: string[];
  key: string;
  rent: number;
  condition: number;
  debt: number;
  since: number;
  rule: string;
  issue: number;
};
export type Square = Spirits & Club & Culture & CivicLife & ClimateBook & FairBook & IncidentLog & {
  books: Record<string, Entry>;
  leases: Lease[];
  history: { home: string; day: number; name: string; text: string }[];
};
export type Command = { kind: 'square'; personId: string; step: number; key: string; value?: string; station?:string };
export const clean = (v: unknown, max = 80): v is string =>
  typeof v === 'string' && v.length <= max && !/[\x00-\x1f<>|]/.test(v);
export function restore(s: WorldState, raw?: Square) {
  const x: Square = { books: {}, leases: [], history: [] };
  for (const [id, b] of Object.entries(raw?.books || {})) {
    if (
      !ref(id) ||
      !b ||
      (!s.households[id] && !s.people[id] && !s.lots[id] && id !== 'town' && !id.startsWith('late.'))
    )
      continue;
    const out = book(x, id);
    for (const [k, v] of Object.entries(b.n || {}))
      if ((ref(k) || ['🥚', '🥛', '🧶', '🐴'].includes(k)) && Number.isSafeInteger(v) && Math.abs(v) < 1e10)
        out.n[k] = v;
    for (const [k, v] of Object.entries(b.t || {}))
      if (ref(k) && clean(v, designSize(k))) out.t[k] = v;
  }
  if (Array.isArray(raw?.leases))
    for (const a of raw.leases.slice(0, 100)) {
      if (
        !a ||
        typeof a.tenant !== 'string' ||
        (a.previous && (!ref(a.previous) || !s.lots[a.previous])) ||
        !ref(a.id) ||
        !ref(a.room) ||
        !ref(a.lot) ||
        !s.lots[a.lot] ||
        !ref(a.owner) ||
        !s.households[a.owner] ||
        (a.tenant && (!ref(a.tenant) || !s.households[a.tenant])) ||
        !clean(a.key) ||
        !clean(a.rule) ||
        !Array.isArray(a.tiles) ||
        !a.tiles.every((k) => /^\d+:\d+:\d+$/.test(k)) ||
        ![a.rent, a.condition, a.debt, a.since, a.issue].every(
          (v) => Number.isSafeInteger(v) && v >= 0 && v < 1e8,
        ) ||
        a.rent > 50000 ||
        a.condition > 100
      )
        continue;
      restoreTerms(a);
      x.leases.push(a);
    }
  if (Array.isArray(raw?.history))
    x.history = raw.history
      .filter((a) => a && ref(a.home) && clean(a.text, 300) && clean(a.name) && Number.isInteger(a.day))
      .slice(-160);
  recoverEchoes(s,x,raw)
  readCivicLife(s,x,raw);
  readMuseum(s,x,raw);
  recoverWoodland(s,x);
  recoverClub(s,x,raw);
  recoverCraft(s,x);
  recoverExhibits(s,x,raw);
  restoreAlerts(s,x,raw);
  recoverAir(s,x,raw);
  return x;
}
export function book(x: Square, id: string): Entry {
  return (x.books[id] ??= { n: {}, t: {} });
}
export function log(s: WorldState, home: string, name: string, text: string) {
  const list = s.journal!.square.history;
  list.push({
    home,
    name,
    day: Math.floor(s.clock.minutes / 1440),
    text: text.replace(/[<>|\x00-\x1f]/g, '').slice(0, 300),
  });
  if (list.length > 160) list.shift();
}
export const pay = (c: LifeContext, id: string, dollars: number, label: string) =>
  transact(c.s, c.events, id, dollars * 100, dollars > 0 ? 'reward' : 'bill', label).ok;
export function bond(s: WorldState, a: Person, b: Person, k: number) {
  if (a.id === b.id) return;
  for (const [p, q] of [
    [a, b],
    [b, a],
  ])
    applyRelDelta(s, p.id, q.id, { friendship: k, trust: Math.sign(k) }, s.clock.minutes);
}
export const clamp = (n: number) => Math.max(0, Math.min(100, n));
export const add = (b: Entry, k: string, n = 1) => (b.n[k] = (b.n[k] || 0) + n);
export const rentDue = (u: Lease) => u.waived?0:Math.round((u.rent * (50 + u.condition / 2)) / 100);
export function restricted(s: WorldState, p: Person, lot: string) {
  const leases = s.journal?.square?.leases.filter(
    (a) =>
      a.lot === lot &&
      a.tenant &&
      a.tenant !== p.householdId &&
      a.key !== p.id &&
      !s.journal?.square.books[a.tenant]?.n['key.' + p.id],
  );
  if (!leases?.length) return;
  const blocked = new Set(leases.flatMap((u) => u.tiles));
  const l = p.location;
  if (l.kind === 'lot' && l.lotId === lot && blocked.has(cell(l)))
    for (const u of leases) if (u.tiles.includes(cell(l))) for (const k of u.tiles) blocked.delete(k);
  return blocked;
}
export type Option = [string, string];
export type Action = {
  key: string;
  piece?:string;
  title: string;
  run: (ctx: LifeContext, value: string, design?:string,attended?:string[]) => Result | void;
  cost?: number;
  scene?: number;
  minutes?: number;
  options?: Option[];
  binding?:string;
  station?:string;
  goal?: import('../../core/types').TilePos;
  input?: string;
  group?: Person[];
  why?: string;
  link?: string;
};
export function view(s: WorldState, db: ContentDB, p: Person, step: number) {
  const x = s.journal!.square,
    home = active(s),
    lot = s.lots[s.activeLotId],
    now = s.clock.minutes,
    day = Math.floor(now / 1440);
  const h = book(x, home.id),
    u = book(x, p.id),
    town = book(x, 'town'),
    land = book(x, lot.id);
  const family = home.memberIds.map((id) => s.people[id]).filter(Boolean);
  const others = Object.values(s.people).filter(
    (q) => q.id !== p.id && isAdult(q) && s.households[q.householdId],
  );
  const local = family.filter(
    (q) => q.location.kind === 'lot' && q.location.lotId === lot.id && q.lifeStage !== 'baby',
  );
  const neighbors = Object.values(s.households).filter(
    (a) => a.homeLotId && a.id !== home.id && a.memberIds.some((id) => s.people[id] && isAdult(s.people[id])),
  );
  const actions: Action[] = [],
    lines: string[] = [];
  const show = (...a: string[]) => lines.push(...a);
  const act = (key: string, title: string, run: Action['run'], props: Partial<Action> = {}) => {
    actions.push({ key, title, run, ...props });
  };
  const work = (key: string, title: string, scene: number, run: Action['run'], props: Partial<Action> = {}) =>
    act(key, title, run, { scene, minutes: 25, ...props });
  const link = (key: string, title: string) => act('go.' + key, title, () => {}, { link: key });
  const train = (k: string, amount = 1) => {
    add(u, k, amount);
    p.needs.fun = clamp(p.needs.fun + 7);
    p.needs.energy = clamp(p.needs.energy - 2);
  };
  const people = (list: Person[]): Option[] => list.map((q) => [q.id, q.firstName + ' ' + q.lastName]);
  return {
    step,
    x,
    s,
    db,
    p,
    home,
    lot,
    now,
    day,
    h,
    u,
    town,
    land,
    family,
    others,
    neighbors,
    local,
    actions,
    lines,
    show,
    act,
    work,
    link,
    people,
    train,
    adult: isAdult(p),
  };
}
export type View = ReturnType<typeof view>;
