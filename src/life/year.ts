import { circuits, completed } from './agility';
import { caller, homeVet, houseCalls, cancelCall } from './callout';
import { book, add } from './square/model';
import { task, type Job } from './chapter';
import { boarding } from '../sim/animals/tasks';
import { companion } from '../sim/animals/body';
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
    | 'come'
    | 'eat'
    | 'wash'
    | 'walk'
    | 'turnBack'
    | 'train'
    | 'vet'
    | 'cancelVet'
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
type Pregnancy = { other?:string; name: string; sex: 'boy' | 'girl'; parent: string; due: number };
import {readInvitation,type Invitation} from './couple'
export interface Year {
  couple?:Invitation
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
      couple:readInvitation(s,id,a.couple),
      expected:
        e && clean(e.name) && time(e.due) && ref(e.parent) && ['boy', 'girl'].includes(e.sex) ? {
          name:e.name,sex:e.sex,due:e.due,parent:e.parent,
          ...(ref(e.other)&&e.other!==e.parent&&s.people[e.other]&&isAdult(s.people[e.other])?{other:e.other}:{})
        } : undefined,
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
    if (Number.isInteger(s.clock.minutes)) {
      houseCalls(c);
      circuits(c);
    }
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
        const r = c.sim.welcomeBaby(parent.id, b.name, b.sex,b.other);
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
  if (a.action === 'turnBack') return c.sim.walkPet(p, index, true) ? ok : fail('Already on the way home.');
  if (a.action === 'cancelVet') {
    const a = companion(s, home.id, index),
      q = a && caller(s, a);
    if (!q) return fail('Select a pet.');
    cancelCall(c, q);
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
      c.sim.syncAnimals();
      log(s, p, v + ' kom hem', v + ' came home');
      break;
    }
    case 'come':
    case 'eat':
    case 'wash':
    case 'play':
    case 'train':
    case 'walk':
    case 'vet': {
      const pet = y.pets[index];
      if (!pet || !natural(index) || p.lifeStage === 'baby') return fail('Select a pet.');
      c.sim.syncAnimals();
      const animal = companion(s, home.id, index);
      if (
        !animal ||
        animal.bound ||
        animal.course ||
        boarding(s, animal) ||
        caller(s, animal) ||
        animal.term ||
        s.journal!.chapters.jobs.some((j) => j.house === home.id && j.key.startsWith('pet.') && j.n === index)
      )
        return fail('Your pet is busy.');
      if (pet.last > now && !['come', 'eat', 'wash', 'vet'].includes(a.action))
        return fail('Let your pet rest for one hour.');
      if (a.action === 'vet' && home.funds < 2500 && !s.settings.unlimitedFunds)
        return fail('Not enough funds.');
      if (!['vet', 'eat', 'wash', 'come'].includes(a.action) && pet.health < 20)
        return fail('Visit the vet first.');
      if (a.action === 'walk') {
        if (p.queue.some((a) => a.source !== 'autonomy') || !c.sim.walkPet(p, index))
          return fail('Choose a free walker with a clear path to the park.');
        pet.owner = p.id;
        return ok;
      }
      if (a.action === 'vet') return homeVet(c, p, animal);
      const activity = a.action;
      const minutes = { train: 17, play: 13, eat: 8, come: 2, wash: 15, exam: 25 }[activity];
      const scene = { train: 55, play: 57, eat: 65, come: 88, wash: 93, exam: 93 }[activity];
      return task(c, [p], 'pet.' + activity, scene, minutes, undefined, animal.id, index, 'family');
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

export function finishPet(c: LifeContext, j: Job) {
  const s = c.s,
    p = s.people[j.who[0]],
    a = companion(s, j.house, j.n),
    pet = year(s, j.house).pets[j.n];
  if (!p || !a || !pet || a.id !== j.id || a.lotId !== j.lot) return;
  if (j.key === 'pet.agility') return completed(c, j);
  const verb = j.key.slice(4);
  if (verb === 'exam') {
    if (!transact(s, c.events, j.house, -2500, 'family', 'Veterinarian').ok) {
      note(c, 'Not enough funds.', p.id);
      return;
    }
    const vet = s.people[j.who[1]];
    if (vet && vet.householdId !== j.house) {
      transact(s, c.events, vet.householdId, 2500, 'family', 'Veterinarian');
      add(book(s.journal!.square, vet.id), 'skill19');
      book(s.journal!.square, j.house).t['record' + j.n] = vet.firstName + ' · D' + (dayOf(s) + 1) + ' · ♥';
    }
    pet.health = a.health = 100;
  }
  if (verb === 'eat') a.hunger = 100;
  if (verb === 'wash') pet.health = a.health = Math.min(100, pet.health + 4);
  if (verb === 'train') {
    if (pet.skill === 9) log(s, p, pet.name + ' lärde sig alla trick', pet.name + ' mastered every trick');
    pet.skill = Math.max(pet.skill, Math.min(10, pet.skill + 1));
  }
  pet.owner = p.id;
  pet.bond = Math.min(
    100,
    pet.bond + (verb === 'play' && pet.trait === 'playful' ? 12 : verb === 'come' ? 1 : 6),
  );
  if (['play', 'train', 'exam'].includes(verb)) pet.last = s.clock.minutes + 60;
  pet.playing = verb === 'play' ? s.clock.minutes + 20 : 0;
  p.needs.fun = Math.min(100, p.needs.fun + Math.min(20, 7 + pet.skill));
  p.needs.social = Math.min(100, p.needs.social + 10);
}
