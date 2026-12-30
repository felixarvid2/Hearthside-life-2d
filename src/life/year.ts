import { isAdult } from '../core/relations';
import type { WorldState, Person } from '../core/types';
import type { GameEvent } from '../core/events';
import { MAX_HOUSEHOLD_SIZE } from '../sim/tuning';
import { seasonFor, seasonDays } from '../core/season';
import { transact } from '../core/state';
import { applyRelDelta, commitmentOf } from '../sim/relationships';
import { active, member, atHome, ok, fail, ref, natural, note, type LifeContext } from './shared';
export type YearAction = {
  kind: 'year';
  personId: string;
  action:
    | 'pet'
    | 'play'
    | 'walk'
    | 'train'
    | 'vet'
    | 'date'
    | 'makeup'
    | 'wedding'
    | 'expect'
    | 'pram'
    | 'holiday'
    | 'language';
  value?: string;
  choice?: number;
  index?: number;
};
export type Pet = {
  playing?: number;
  species: 'cat' | 'dog';
  owner: string;
  coat: string;
  trait: string;
  day: number;
  name: string;
  bond: number;
  skill: number;
  health: number;
  last: number;
};
type Entry = { day: number; year: number; who: string; sv: string; en: string };
type Pregnancy = { name: string; sex: 'boy' | 'girl'; parent: string; due: number };
export interface Year {
  pets: Pet[];
  entries: Entry[];
  expected?: Pregnancy;
  leave: Record<string, number>;
  love: Record<string, number>;
  partyUntil: number;
  lastDay: number;
  lastDate: number;
  pram: boolean;
}
export const coats = ['#f5bb60', '#8e7168', '#f4e3bf', '#454058', '#ce7240'];
const clean = (v: unknown, n = 24): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= n;
// The simulation advances in 15-second ticks, including saves made while a care action runs.
const time = (n: unknown): n is number => typeof n === 'number' && n >= 0 && Number.isSafeInteger(4 * n);
export function yearsFrom(s: WorldState, data?: Record<string, Year>) {
  const result: Record<string, Year> = {};
  for (const id of Object.keys(s.households)) {
    const a = data?.[id];
    if (!a || !ref(id)) continue;
    const numbers = (map: Record<string, number>) =>
      Object.fromEntries(Object.entries(map || {}).filter(([k, v]) => ref(k) && !!s.people[k] && time(v)));
    const e = a.expected;
    result[id] = {
      pets: Array.isArray(a.pets)
        ? a.pets
            .filter(
              (p) =>
                p &&
                clean(p.name) &&
                coats.includes(p.coat) &&
                ['dog', 'cat'].includes(p.species) &&
                ref(p.owner) &&
                [p.day, p.bond, p.skill, p.health].every(natural) &&
                time(p.last) &&
                ['calm', 'playful'].includes(p.trait),
            )
            .slice(0, 4)
        : [],
      entries: Array.isArray(a.entries)
        ? a.entries
            .filter(
              (e) =>
                e && natural(e.day) && natural(e.year) && ref(e.who) && clean(e.sv, 200) && clean(e.en, 200),
            )
            .slice(0, 240)
        : [],
      expected:
        e && clean(e.name) && time(e.due) && ref(e.parent) && ['boy', 'girl'].includes(e.sex) ? e : undefined,
      leave: numbers(a.leave),
      love: numbers(a.love),
      partyUntil: time(a.partyUntil) ? a.partyUntil : 0,
      lastDay: natural(a.lastDay) ? a.lastDay : 0,
      lastDate: time(a.lastDate) ? a.lastDate : 0,
      pram: !!a.pram,
    };
  }
  return result;
}
const dayOf = (s: WorldState) => Math.floor(s.clock.minutes / 1440);
export function year(s: WorldState, id = s.activeHouseholdId): Year {
  return (s.journal!.years[id] ??= {
    pets: [],
    entries: [],
    leave: {},
    love: {},
    partyUntil: 0,
    lastDay: dayOf(s),
    lastDate: 0,
    pram: false,
  });
}
export function log(s: WorldState, p: Person, sv: string, en: string) {
  const y = year(s, p.householdId),
    day = dayOf(s),
    number = 1 + Math.floor(day / (4 * seasonDays(s.settings)));
  y.entries.unshift({ day, year: number, who: p.id, sv, en });
  y.entries.length = Math.min(240, y.entries.length);
}
export function yearEvent(c: LifeContext, e: GameEvent) {
  const { s } = c;
  if (!s.journal) return;
  if (e.type === 'tick') {
    const day = dayOf(s);
    for (const [house, y] of Object.entries(s.journal.years)) {
      if (!s.households[house] || !y) continue;
      if (day > y.lastDay) {
        for (const pet of y.pets) {
          const holiday = s.journal.coast?.trips[house];
          if (holiday?.sitter && holiday.start <= s.clock.minutes && holiday.back > s.clock.minutes) continue;
          pet.health = Math.max(0, pet.health - (day - pet.day > 56 ? 4 : 2));
          pet.bond = Math.max(0, pet.bond - 1);
        }
        y.lastDay = day;
      }
      const b = y.expected;
      if (b && s.clock.minutes >= b.due) {
        const parent = s.people[b.parent];
        if (!parent) {
          delete y.expected;
          continue;
        }
        delete y.expected;
        const r = c.sim.welcomeBaby(parent.id, b.name, b.sex);
        if (!r.ok) {
          y.expected = { ...b, due: s.clock.minutes + 360 };
          if (parent.householdId === s.activeHouseholdId) note(c, r.reason, parent.id);
          continue;
        }
        const kin = year(s, parent.householdId);
        kin.entries = kin.entries.filter((e) => e.who !== r.personId || e.day !== day);
        log(s, parent, b.name + ' föddes', b.name + ' was born');
        kin.leave[parent.id] = s.clock.minutes + 3 * 1440;
        const family = s.journal.arc?.homes[parent.householdId]?.choice;
        if (family?.more) {
          const [name, ...rest] = family.more.split(',');
          family.more = rest.join(',');
          if (name)
            kin.expected = { ...b, name, sex: b.sex === 'girl' ? 'boy' : 'girl', due: s.clock.minutes + 1 };
        }
      }
    }
    return;
  }
  if (e.type === 'birthday' || e.type === 'person.added') {
    const p = s.people[e.personId];
    if (p && !p.isNpc)
      log(
        s,
        p,
        p.firstName + (e.type === 'birthday' ? ' fyllde år' : ' flyttade in'),
        p.firstName + (e.type === 'birthday' ? ' had a birthday' : ' moved in'),
      );
  }
  if (e.type === 'social' && e.accepted && /kiss|flirt|marry|wedding|propose/i.test(e.socialId)) {
    const p = s.people[e.actorId],
      q = s.people[e.targetId],
      other = commitmentOf(s, e.actorId);
    if (!p || !q) return;
    if (other && other.otherId !== q.id) {
      applyRelDelta(s, other.otherId, p.id, { trust: -10, romance: -6 }, s.clock.minutes);
      log(s, p, 'Svartsjuka efter en flirt', 'Jealous after a flirt');
    } else log(s, p, p.firstName + ' ♥ ' + q.firstName, p.firstName + ' ♥ ' + q.firstName);
  }
}
export function yearAction(c: LifeContext, a: YearAction) {
  const { s, events } = c,
    p = member(s, a.personId),
    home = active(s),
    y = year(s),
    now = s.clock.minutes,
    day = dayOf(s);
  if (!p) return fail('Choose a household member.');
  const index = a.index ?? 0,
    i = a.choice ?? 0,
    v = a.value?.trim() || '';
  const pay = (price: number, label: string) =>
    transact(s, events, home.id, -price * 100, 'family', label).ok;
  const fun = (n: number) => {
    p.needs.fun = Math.min(100, p.needs.fun + n);
    p.needs.social = Math.min(100, p.needs.social + n);
  };
  const adult = ['youngAdult', 'adult', 'elder'].includes(p.lifeStage);
  if (a.action === 'language' && [0, 1, 2].includes(i)) {
    y.love[p.id] = i;
    return ok;
  }
  if (!atHome(s, p)) return fail('Go home first.');
  switch (a.action) {
    case 'pet': {
      if (
        !clean(v) ||
        !natural(i) ||
        !coats[i] ||
        !natural(index) ||
        index > 3 ||
        y.pets.length >= 4 ||
        !adult
      )
        return fail('Choose a name, coat and adult owner. Maximum four pets.');
      if (!pay(85, 'Pet adoption')) return fail('Not enough funds.');
      y.pets.push({
        species: index % 2 ? 'dog' : 'cat',
        owner: p.id,
        name: v,
        trait: index > 1 ? 'playful' : 'calm',
        day,
        coat: coats[i],
        bond: 15,
        skill: 0,
        health: 100,
        last: 0,
      });
      log(s, p, v + ' kom hem', v + ' came home');
      break;
    }
    case 'play':
    case 'train':
    case 'walk':
    case 'vet': {
      const pet = y.pets[index];
      if (!pet || !natural(index) || p.lifeStage === 'baby') return fail('Select a pet.');
      if (pet.last > now) return fail('Let your pet rest for one hour.');
      if (a.action === 'vet') {
        if (!pay(25, 'Veterinarian')) return fail('Not enough funds.');
        pet.health = 100;
      } else if (pet.health < 20) return fail('Visit the vet first.');
      if (a.action === 'train') pet.skill = Math.min(10, pet.skill + 1);
      if (a.action === 'walk') pet.health = Math.min(100, pet.health + 5);
      pet.owner = p.id;
      pet.bond = Math.min(100, pet.bond + (pet.trait === 'playful' && a.action === 'play' ? 12 : 6));
      pet.last = now + 60;
      pet.playing = a.action === 'play' ? now + 30 : 0;
      fun(12 + pet.skill);
      if (pet.skill === 10 && a.action === 'train')
        log(s, p, pet.name + ' lärde sig alla trick', pet.name + ' mastered every trick');
      break;
    }
    case 'date':
    case 'makeup':
    case 'wedding': {
      const partner = commitmentOf(s, p.id),
        q = partner && s.people[partner.otherId];
      if (!q || !isAdult(p) || !isAdult(q) || now < y.lastDate || ![0, 1, 2].includes(i))
        return fail('Choose a partner and wait until the next date.');
      const wedding = a.action === 'wedding';
      if (wedding && partner?.status !== 'spouse') return fail('Get married before hosting a reception.');
      if (!pay(wedding ? 160 : i === 1 ? 35 : 10, 'Date')) return fail('Not enough funds.');
      y.lastDate = now + 360;
      const score = i === (y.love[q.id] ?? q.firstName.length % 3) ? 9 : 4;
      for (const [u, w] of [
        [p, q],
        [q, p],
      ])
        applyRelDelta(
          s,
          u.id,
          w.id,
          { friendship: 3, trust: a.action === 'makeup' ? 10 : 2, romance: score },
          now,
        );
      if (wedding) y.partyUntil = now + 300;
      const title = wedding
        ? ['Bröllopspicknick', 'Bröllopsbankett', 'Bröllopsdans'][i]
        : a.action === 'date'
          ? 'Dejt'
          : 'Försoning';
      log(
        s,
        p,
        title + ' ♥ ' + q.firstName,
        (wedding
          ? ['Wedding picnic', 'Wedding banquet', 'Wedding dance'][i]
          : a.action === 'date'
            ? 'Date'
            : 'Reconciliation') +
          ' ♥ ' +
          q.firstName,
      );
      fun(20);
      break;
    }
    case 'expect':
      if (
        !adult ||
        p.lifeStage === 'elder' ||
        y.expected ||
        !clean(v) ||
        home.memberIds.length >= MAX_HOUSEHOLD_SIZE
      )
        return fail('Choose an adult, a baby name and a household with room.');
      y.expected = { parent: p.id, due: now + 4320, name: v, sex: i ? 'boy' : 'girl' };
      log(s, p, 'Väntar barn', 'Expecting a baby');
      break;
    case 'pram': {
      const child = member(s, v);
      if (!adult || !child || !atHome(s, child) || !['baby', 'toddler'].includes(child.lifeStage))
        return fail('Choose a little one at home.');
      if (!y.pram && !pay(55, 'Pram')) return fail('Not enough funds.');
      y.pram = true;
      child.needs.energy = Math.min(100, child.needs.energy + 20);
      fun(10);
      applyRelDelta(s, child.id, p.id, { trust: 3 }, now);
      log(s, p, 'Barnvagnstur med ' + child.firstName, 'Stroll with ' + child.firstName);
      break;
    }
    case 'holiday': {
      const k = ['spring', 'summer', 'autumn', 'winter'].indexOf(seasonFor(now, s.settings));
      if (y.partyUntil > now || !pay(40, 'Season celebration'))
        return fail('Wait for the party to end or save up.');
      y.partyUntil = now + 240;
      log(
        s,
        p,
        ['Vårkalas', 'Midsommar', 'Skördefest', 'Jul och snölek'][k],
        ['Spring party', 'Midsummer', 'Harvest feast', 'Christmas and snow play'][k],
      );
      for (const id of home.memberIds) {
        const m = s.people[id];
        if (m) m.needs.fun = Math.min(100, m.needs.fun + 30);
      }
      break;
    }
    default:
      return fail('Unknown activity.');
  }
  return ok;
}
