import { drawRoom, emptyPlan } from './studio/draw';
import { townhouse } from './studio/storeys';
import { previewPlot } from './studio/district';
import { active, member, fail, ok, natural, ref, type LifeContext } from './shared';
import type { WorldState, Lot } from '../core/types';
import { Rng, seedRng } from '../core/rng';
import { addHousehold, transact } from '../core/state';
import { randomPersonDraft } from '../characters/names';
import { createPerson, applyHouseholdTies } from '../sim/people';
import { applyRelDelta } from '../sim/relationships';
import { districtCommand, modelHome, type District } from './studio/district';
import { log } from './year';
export type City = {
  cellars: Record<string, string>;
  apartments: Record<string, string[]>;
  name: string;
  day: number;
  mode: number;
  freeze: boolean;
  vehicles: Record<string, number>;
  garage: string[];
  terrain: Record<string, number>;
  services: Record<string, number>;
  budget: number;
  projects: number[];
  voted: number;
  ventures: Record<string, string>;
  lastVisit: number;
  lastVote: number;
};
export type CityAction = {
  kind: 'city';
  action:
    | 'cellar'
    | 'custom'
    | 'mode'
    | 'needs'
    | 'aging'
    | 'vehicle'
    | 'garage'
    | 'district'
    | 'land'
    | 'build'
    | 'settleFamily'
    | 'visit'
    | 'vote'
    | 'fund'
    | 'rename'
    | 'festival';
  value?: string;
  choice?: number;
  index?: number;
  personId: string;
};
export const venues = ['library', 'gym', 'cafe', 'library', 'cafe', 'park', 'gym', 'market'] as const;
export function cityFrom(s: WorldState, a?: City): City {
  const values = (v: Record<string, number> | undefined, max: number) =>
    Object.fromEntries(Object.entries(v || {}).filter(([id, n]) => ref(id) && natural(n) && n <= max));
  const list = (a: unknown): string[] => (Array.isArray(a) ? a.filter(ref) : []);
  const cellars = Object.fromEntries(
    Object.entries(a?.cellars || {}).filter(([id, k]) => ref(id) && s.lots[id] && ref(k) && !!s.lots[k]),
  );
  const apartments = Object.fromEntries(
    Object.entries(a?.apartments || {}).filter(
      ([id, units]) =>
        ref(id) &&
        s.lots[id] &&
        Array.isArray(units) &&
        units.length <= 4 &&
        units.every((k) => ref(k) && !!s.lots[k]),
    ),
  );
  return {
    cellars,
    apartments,
    name: typeof a?.name === 'string' ? a.name.slice(0, 30) : s.neighbourhood?.street || 'Hearthside',
    day: natural(a?.day) ? a.day : Math.floor(s.clock.minutes / 1440),
    mode: natural(a?.mode) ? a.mode : s.settings.unlimitedFunds ? 1 : 0,
    freeze: a?.freeze === true,
    vehicles: values(a?.vehicles, 3),
    garage: list(a?.garage),
    services: values(a?.services, 7),
    terrain: values(a?.terrain, 5),
    budget: natural(a?.budget) ? a.budget : 300,
    projects: Array.isArray(a?.projects) ? a.projects.filter((n) => natural(n) && n < 4).slice(0, 4) : [],
    voted: natural(a?.voted) ? a.voted : 0,
    lastVisit: natural(a?.lastVisit) ? a.lastVisit : 0,
    lastVote: natural(a?.lastVote) ? a.lastVote : 0,
    ventures: Object.fromEntries(
      Object.entries(a?.ventures || {}).filter(([k, v]) => ref(k) && !!s.people[k] && ref(v) && !!s.lots[v]),
    ),
  };
}
function settle(c: LifeContext, lot: Lot, name: string) {
  const { s, db } = c;
  if (
    lot.kind !== 'residential' ||
    lot.ownerHouseholdId ||
    Object.values(s.households).some((h) => h.homeLotId === lot.id)
  )
    return fail('Choose an empty home.');
  const rng = new Rng(seedRng((s.seed + s.nextId) >>> 0));
  const hh = addHousehold(s, name, 0, lot.id, false);
  transact(s, null, hh.id, 400000, 'start', 'Moving in');
  if (!lot.rent) lot.ownerHouseholdId = hh.id;
  const ids = (['adult', 'adult', 'child'] as const).map((stage) => {
    const m = randomPersonDraft(rng, db, {
      lifeStage: stage,
      lastName: name,
      careerChance: stage === 'child' ? 0 : 0.8,
    });
    return createPerson(s, db, m, hh.id, {
      kind: 'offlot',
      place: 'home',
      lotId: lot.id,
      since: s.clock.minutes,
      until: null,
    }).id;
  });
  applyHouseholdTies(s, ids, [
    { a: 0, b: 1, tie: 'spouse' },
    { a: 0, b: 2, tie: 'child' },
    { a: 1, b: 2, tie: 'child' },
  ]);
  s.neighbourhood?.npcHouseholdIds.push(hh.id);
  return ok;
}
function addAnnex(c: LifeContext, lot: Lot, unit: number) {
  const { s, db } = c;
  const name = (unit ? 'Apt. ' + unit : 'Källare') + ' · ' + lot.name.slice(0, 20);
  const plan = unit ? modelHome(s, db, name, false) : emptyPlan(name);
  if (!unit) drawRoom(plan, { x: 3, z: 3 }, { x: 10, z: 9 }, 0);
  const r = previewPlot(s, db, name, { plan, tenure: unit ? 'rent' : 'sale' });
  if (!r.ok) return r;
  const annex = r.lot;
  annex.address = lot.address + ' ' + (unit ? '#' + unit : 'B');
  annex.map = lot.map;
  if (!unit) {
    delete annex.price;
    annex.ownerHouseholdId = s.activeHouseholdId;
    annex.ground = 'paving';
  }
  s.lots[annex.id] = annex;
  s.nextId = r.nextId;
  const city = s.journal!.city;
  if (unit) (city.apartments[lot.id] ??= []).push(annex.id);
  else city.cellars[lot.id] = annex.id;
  return ok;
}
function develop(c: LifeContext, d: District, index: number, n: number, name: string) {
  const source =
    n < 8
      ? { venue: venues[n] }
      : {
          plan: n === 10 ? townhouse(c.db, name, emptyPlan(name)) : modelHome(c.s, c.db, name, n === 9),
          tenure: n === 10 ? ('rent' as const) : ('sale' as const),
        };
  const r = districtCommand(c, { kind: 'develop', districtId: d.id, index, name, source });
  if (!r.ok) return r;
  if (n === 10) {
    const lot = c.s.lots[d.plots[index]!]!;
    delete lot.rent;
    lot.kind = 'venue';
    lot.venueType = 'park';
    for (let i = 1; i <= 3; i++) {
      const r = addAnnex(c, lot, i);
      if (!r.ok) return r;
    }
  }
  if (n < 8) c.s.journal!.city.services[d.plots[index]!] = n;
  return ok;
}
export function cityTick(c: LifeContext) {
  const { s } = c,
    city = s.journal!.city,
    day = Math.floor(s.clock.minutes / 1440);
  if (city.day >= day) return;
  city.day = day;
  if (city.projects.includes(1))
    for (const m of Object.values(s.people)) m.needs.fun = Math.min(100, m.needs.fun + 5);
  if (city.projects.includes(2))
    for (const m of Object.values(s.people))
      if (m.school) m.school.performance = Math.min(100, m.school.performance + 2);
  if (city.mode !== 2) return;
  const people = Object.values(s.people).filter((p) => p.isNpc && p.lifeStage === 'adult');
  city.budget += Object.keys(s.households).length * 4 + Object.keys(city.ventures).length * 12;
  const districts = s.journal!.districts;
  const lots = districts
    .flatMap((d) => d.plots)
    .map((id) => id && s.lots[id])
    .filter((x): x is Lot => !!x);
  const units = Object.values(city.apartments)
    .flat()
    .map((id) => s.lots[id])
    .filter(Boolean);
  const empty = [...lots, ...units].find(
    (l) =>
      l.kind === 'residential' &&
      !s.journal?.coast?.lots.includes(l.id)&&!l.ownerHouseholdId &&
      !Object.values(s.households).some((h) => h.homeLotId === l.id),
  );
  if (s.settings.townLife !== false && empty && lots.some((l) => l.kind === 'venue'))
    settle(c, empty, 'Lind' + day);
  const shop = lots.find((l) => l.kind === 'venue' && !Object.values(city.ventures).includes(l.id));
  const person = people.find((p) => !city.ventures[p.id]);
  if (shop && person) city.ventures[person.id] = shop.id;
  if (people.length > 1 && s.settings.townLife !== false) {
    const u = people[day % people.length],
      v = people[(day + 1) % people.length];
    for (const [a, b] of [
      [u, v],
      [v, u],
    ])
      applyRelDelta(s, a.id, b.id, { friendship: 5, trust: 2 }, s.clock.minutes);
  }
}
export function cityAction(c: LifeContext, a: CityAction) {
  const { s } = c,
    city = s.journal!.city,
    p = member(s, a.personId),
    home = active(s),
    now = s.clock.minutes;
  const i = a.choice ?? 0,
    j = a.index ?? 0,
    v = a.value?.trim() || '';
  if (!p || !natural(i) || !natural(j)) return fail('Choose a person.');
  const pay = (price: number) => transact(s, c.events, home.id, -price * 100, 'purchase', 'City').ok;
  const d = s.journal!.districts[j];
  switch (a.action) {
    case 'cellar': {
      const lot = s.lots[home.homeLotId || ''];
      if (
        !lot ||
        city.cellars[lot.id] ||
        lot.id !== s.activeLotId ||
        lot.rent ||
        (lot.ownerHouseholdId && lot.ownerHouseholdId !== home.id) ||
        (!s.settings.unlimitedFunds && home.funds < 50000)
      )
        return fail('Choose an owned house and save 500.');
      const r = addAnnex(c, lot, 0);
      if (r.ok) pay(500);
      return r;
    }
    case 'custom': {
      const [id, kind] = v.split('|'),
        n = Number(kind);
      const plan = s.journal!.designs.find((q) => q.id === id);
      if (!d || i >= 9 || d.plots[i] || !plan || !natural(n) || n >= 8)
        return fail('Choose a house design and empty plot.');
      const r = districtCommand(c, {
        kind: 'develop',
        districtId: d.id,
        index: i,
        name: plan.name,
        source: { plan, tenure: 'sale' },
      });
      if (!r.ok) return r;
      const lot = s.lots[d.plots[i]!]!;
      delete lot.price;
      lot.kind = 'venue';
      lot.venueType = venues[n];
      city.services[lot.id] = n;
      return ok;
    }
    case 'rename':
      if (!v || v.length > 30) return fail('Choose a town name.');
      city.name = v;
      break;
    case 'mode':
      if (i > 2) return fail('Invalid mode.');
      city.mode = i;
      s.settings.unlimitedFunds = i === 1;
      if (i !== 1) city.freeze = false;
      break;
    case 'needs':
      if (city.mode !== 1) return fail('Creative mode only.');
      city.freeze = !city.freeze;
      break;
    case 'aging':
      s.settings.aging = s.settings.aging === 'off' ? 'normal' : 'off';
      break;
    case 'garage':
      if (!city.garage.includes(home.id)) {
        if (!pay(300)) return fail('Save 300.');
        city.garage.push(home.id);
      }
      break;
    case 'vehicle':
      if (
        i > 3 ||
        (i === 3 && !city.garage.includes(home.id)) ||
        (city.vehicles[home.id] !== i && !pay([0, 5, 50, 600][i]))
      )
        return fail('Check funds and garage.');
      city.vehicles[home.id] = i;
      break;
    case 'district': {
      if (i > 3) return fail('Choose a landscape.');
      const r = districtCommand(c, { kind: 'district', name: v });
      if (!r.ok) return r;
      const district = s.journal!.districts.at(-1)!;
      for (let k = 0; k < 9; k++)
        city.terrain[district.id + ':' + k] = [0, k % 3 === 0 ? 2 : 1, k < 3 ? 3 : 0, k % 2 ? 4 : 0][i];
      break;
    }
    case 'land':
      if (!d || i >= 9 || d.plots[i] || !['0', '1', '2', '3', '4', '5'].includes(v))
        return fail('Select open land.');
      city.terrain[d.id + ':' + i] = Number(v);
      break;
    case 'build': {
      const n = Number(v);
      if (!d || i >= 9 || !natural(n) || n > 10) return fail('Choose a plot.');
      const name =
        [
          'Alma',
          'Salvia',
          'Aurora',
          'Saga',
          'Oregano',
          'Eken',
          'Olympia',
          'Torget',
          'Linden',
          'Rosen',
          'Björken',
        ][n] +
        ' ' +
        (i + 1);
      return develop(c, d, i, n, name);
    }
    case 'settleFamily': {
      const lot = d && s.lots[d.plots[i] || ''];
      if (!lot || !v || v.length > 24) return fail('Choose a family name and home.');
      return settle(c, lot, v);
    }
    case 'visit': {
      const service = city.services[s.activeLotId];
      if (
        service === undefined ||
        city.lastVisit > now ||
        p.location.kind !== 'lot' ||
        p.location.lotId !== s.activeLotId ||
        !pay(10)
      )
        return fail('Visit this venue and wait one hour between activities.');
      const key = (['social', 'hygiene', 'energy', 'fun', 'hunger', 'fun', 'fun', 'social'] as const)[
        service
      ];
      p.needs[key] = Math.min(100, p.needs[key] + 45);
      if (service === 0 && p.school) p.school.performance = Math.min(100, p.school.performance + 5);
      city.lastVisit = now + 60;
      break;
    }
    case 'fund':
      if (!pay(100)) return fail('Save 100.');
      city.budget += 100;
      break;
    case 'vote': {
      if (i >= 4 || city.projects.includes(i) || city.budget < 200 || city.lastVote > now)
        return fail('One new project per day. Budget 200.');
      const votes = Object.keys(s.households).filter((_, k) => (k + i + city.day) % 3 !== 0).length;
      city.voted = votes;
      city.lastVote = now + 1440;
      if (votes * 2 >= Object.keys(s.households).length) {
        city.budget -= 200;
        city.projects.push(i);
      }
      break;
    }
    case 'festival':
      if (!city.projects.includes(3) || city.budget < 100) return fail('Fund a festival first.');
      city.budget -= 100;
      for (const m of Object.values(s.people)) m.needs.fun = 100;
      log(s, p, 'Stadsfest i ' + city.name, 'Festival in ' + city.name);
      break;
    default:
      return fail('Unknown action.');
  }
  return ok;
}
