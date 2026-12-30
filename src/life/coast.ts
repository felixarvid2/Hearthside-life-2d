import {atVenue} from './venueContext'
import {activeTrip} from '../sim/lotTravel'
import {localOrGuest} from '../sim/city/residents';
import type { WorldState, Person } from '../core/types';
import { natural, ref, active, member, fail, ok, type LifeContext } from './shared';
import { previewPlot, modelHome } from './studio/district';
import { emptyPlan, drawRoom, trim } from './studio/draw';
import { patio, pond } from './studio/garden';
import { findSite, buildProject } from './studio/build';
import { cover } from './studio/storeys';
import { transact } from '../core/state';
import { scheduleVisit } from '../sim/visitors';
import { log, year } from './year';
import { currentWeather } from '../sim/weather';
import { applyRelDelta } from '../sim/relationships';

import { adult } from './kinship';
import { schoolDayOn } from '../sim/school';
import type { ContentDB } from '../content/types';

export type Trip = {
  start: number;
  back: number;
  lot: string;
  people: string[];
  paid: number;
  bikes: boolean;
  sitter: boolean;
  aboard: boolean;
};
export type Coast = {
  lots: string[];
  owners: string[];
  busy: number;
  day: number;
  trips: Record<string, Trip>;
  repairs: number[];
  pier: string;
  fish: Record<string, { count: number; next: number }>;
  festival: number;
};
export type CoastAction = {
  kind: 'coast';
  personId: string;
  action:
    | 'create'
    | 'reserve'
    | 'cancel'
    | 'depart'
    | 'return'
    | 'buy'
    | 'share'
    | 'give'
    | 'repair'
    | 'pier'
    | 'fish'
    | 'release'
    | 'grill'
    | 'party';
  choice?: number;
  target?: string;
  start?: number;
  back?: number;
  bikes?: boolean;
  sitter?: boolean;
  people?: string[];
};
export function coastFrom(s: WorldState, a?: Coast): Coast {
  const day = Math.floor(s.clock.minutes / 1440);
  const k: Coast = {
    lots: [],
    owners: [],
    busy: 0,
    day,
    trips: {},
    repairs: [0, 0, 0],
    pier: '',
    fish: {},
    festival: 0,
  };
  if (!a || !Array.isArray(a.lots) || a.lots.length !== 2 || !a.lots.every((id) => ref(id) && s.lots[id]))
    return k;
  k.lots = a.lots;
  if (Array.isArray(a.owners)) k.owners = [...new Set(a.owners.filter((id) => ref(id) && s.households[id]))];
  if (Array.isArray(a.repairs) && a.repairs.length === 3 && a.repairs.every((i) => natural(i) && i <= 3))
    k.repairs = a.repairs;
  if (natural(a.busy)) k.busy = a.busy;
  if (natural(a.festival)) k.festival = a.festival;
  if (natural(a.day)) k.day = a.day;
  if (ref(a.pier)) k.pier = a.pier;
  for (const [id, b] of Object.entries(a.trips || {}))
    if (
      ref(id) &&
      s.households[id] &&
      b &&
      k.lots.includes(b.lot) &&
      natural(b.start) &&
      natural(b.back) &&
      b.back > b.start &&
      natural(b.paid) &&
      b.paid < 10000 &&
      Array.isArray(b.people) &&
      b.people.every((x) => ref(x) && s.people[x])
    )
      k.trips[id] = b;
  for (const [id, b] of Object.entries(a.fish || {}))
    if (ref(id) && s.households[id] && b && natural(b.count) && natural(b.next)) k.fish[id] = b;
  return k;
}
export function jetty(db: ContentDB, size: number) {
  const a = emptyPlan('Bryggan', 12);
  patio(a, { x: 0, z: 0 }, { x: size + 2, z: 5 }, 'wood');
  pond(db, a, { x: 1, z: 1 }, { x: size + 1, z: 4 }, 'lagoon-tile', 'w');
  if (size > 4) {
    drawRoom(a, { x: size + 3, z: 1 }, { x: size + 5, z: 4 }, 0);
    cover(db, a, { x: size + 3, z: 1 }, { x: size + 5, z: 4 }, 0, 'gable', 'cedar-shake');
  }
  return trim(a);
}
export const fare = (n: number, nights: number, bike: boolean, sitter: boolean, rate: number) =>
  n * (24 + (bike ? 8 : 0)) + nights * rate + (sitter ? 15 * (nights + 1) : 0);
export const rent = (k: Coast, id: string, index: number) =>
  index === 1 ? 145 : k.owners.includes(id) ? 0 : 85;
export function onLeave(s: WorldState, p: Person, minute: number) {
  if(s.journal?.chapters?.camps[p.householdId]?.trip?.people.includes(p.id))return true;
  const b = s.journal?.coast?.trips[p.householdId];
  return b && b.people.includes(p.id) && minute >= Math.floor(b.start / 1440) * 1440 && minute < b.back;
}
export function coastAction(c: LifeContext, a: CoastAction, instantTaxi=false) {
  const { s, db } = c,
    k = s.journal!.coast,
    h = active(s),
    id = h.id,
    p = member(s, a.personId),
    now = s.clock.minutes,
    n = a.choice ?? 0,
    v = a.target || '',
    t = k.trips[id],
    l = s.lots[s.activeLotId],
    day = Math.floor(now / 1440);
  if (!p || !natural(n)) return fail('Choose a person.');
  const pay = (price: number, label: string) => transact(s, c.events, id, -100 * price, 'family', label).ok;
  const low = fail('Not enough funds.'),
    bad = fail('Check the island, dates and household.');
  if (a.action === 'create') {
    if (k.lots.length) return bad;
    const staging = { ...s, lots: { ...s.lots } };
    const lots = [];
    for (const [i, name] of ['Talltorpet', 'Solviken'].entries()) {
      const result = previewPlot(staging, db, name, {
        plan: modelHome(staging, db, name, i === 1),
        tenure: 'sale',
      });
      if (!result.ok) return result;
      const { lot, nextId } = result;
      delete lot.price;
      lot.address = 'Lindö · ' + (i + 1);
      staging.nextId = nextId;
      staging.lots[lot.id] = lot;
      lots.push(lot);
    }
    s.nextId = staging.nextId;
    for (const lot of lots) {
      s.lots[lot.id] = lot;
      k.lots.push(lot.id);
    }
    return ok;
  }
  if (!k.lots.length) return bad;
  const owner = k.owners.includes(id),
    there = k.lots.includes(l.id) && p.location.kind === 'lot' && p.location.lotId === l.id;
  switch (a.action) {
    case 'reserve': {
      const { start, back, people } = a;
      if (
        t ||
        !natural(start) ||
        !natural(back) ||
        start < now ||
        back <= start ||
        back - start > 8 * 1440 ||
        !k.lots[n] ||
        !people?.length ||
        people.some((x) => !member(s, x)) ||
        new Set(people).size !== people.length ||
        !people.some((x) => adult(s.people[x]))
      )
        return bad;
      if(instantTaxi){
        if(start!==Math.ceil(now)||back-start<120)return bad
      }else if (![540, 840, 1080].includes(start % 1440) || ![960, 1200].includes(back % 1440)) return bad;
      const lot = k.lots[n],
        nights = Math.floor(back / 1440) - Math.floor(start / 1440);
      if (
        people.some(
          (x) =>
            s.people[x].location.kind === 'offlot' &&
            s.people[x].location.place === 'work' &&
            start < now + 60,
        )
      )
        return bad;
      if (nights && people.length > (n === 0 ? 2 : 4)) return fail('Not enough beds.');
      if (
        (n === 0 && ((k.owners.length && !owner) || k.busy > start)) ||
        Object.values(k.trips).some((r) => r.lot === lot && start < r.back && r.start < back)
      )
        return fail('This cottage is booked.');
      for (const x of people) {
        const pupil = s.people[x];
        if (pupil.school)
          for (let d = day; d <= Math.floor(back / 1440); d++) {
            const w = schoolDayOn(db, pupil, d);
            if (w && w.end > start && w.start < back) return fail('Choose a weekend or leave after school.');
          }
        if (s.journal!.family.stays.some((r) => r.child === x && r.start < back && r.end > start)) return bad;
      }
      const paid = fare(people.length, nights, !!a.bikes, !!a.sitter, rent(k, id, n));
      if (!pay(paid, 'Lindö')) return low;
      k.trips[id] = { start, back, people, lot, bikes: !!a.bikes, sitter: !!a.sitter, paid, aboard: false };
      return ok;
    }
    case 'cancel':
      if (s.journal?.taxis?.[id]?.to===t?.lot&&t)return fail('Cancel the taxi first.')
      if (!t || t.aboard) return bad;
      pay(-t.paid, 'Lindö');
      delete k.trips[id];
      return ok;
    case 'depart':
    case 'return': {
      if(s.journal?.taxis?.[id])return fail('Cancel the taxi first.')
      if (!t || t.aboard !== (a.action === 'return') || !h.homeLotId) return bad;
      if (!t.aboard && (now < t.start || now >= t.back)) return bad;
      const ids = t.people.filter((x) => member(s, x));
      const r = c.sim.excursion(s,ids, t.aboard ? h.homeLotId : t.lot);
      if (!r.ok) return r;
      if (t.aboard) delete k.trips[id];
      else {
        t.aboard = true;
        log(s, p, 'På färjan till Lindö', 'Ferry to Lindö');
      }
      return ok;
    }
    case 'buy':
      if (!adult(p) || k.owners.length || Object.values(k.trips).some((x) => x.lot === k.lots[0] && x !== t))
        return bad;
      if (!pay(2200, 'Talltorpet')) return low;
      k.owners.push(id);
      return ok;
    case 'share':
    case 'give': {
      if (!owner || !adult(p) || !ref(v) || !s.households[v]?.homeLotId || k.owners.includes(v)) return bad;
      if (a.action === 'give') k.owners = k.owners.filter((x) => x !== id);
      k.owners.push(v);
      log(s, p, 'Ny delägare · ' + s.households[v].name, 'New co-owner · ' + s.households[v].name);
      return ok;
    }
    case 'repair': {
      const j = Number(v);
      if (
        !owner ||
        !there ||
        l.id !== k.lots[0] ||
        ![0, 1, 2].includes(j) ||
        ![1, 2, 3].includes(n) ||
        k.repairs[j]
      )
        return bad;
      if (!pay([0, 40, 85, 160][n], 'Talltorpet')) return low;
      k.repairs[j] = n;
      if (j === 0) for (const roof of Object.values(l.roofs || {})) roof.pitch = 35;
      if (j === 1) for (const o of Object.values(l.openings)) if (o.defId.includes('window')) o.trim = n;
      if (j === 2)
        for (const o of Object.values(l.objects))
          if (/bed|sofa/.test(o.defId)) o.dyes = { body: '#497d70', detail: '#f5cf82' };
      c.events.emit({ type: 'lot.changed', lotId: l.id, what: 'all' });
      return ok;
    }
    case 'pier': {
      if (!there || !owner || l.id !== k.lots[0] || ![3, 5].includes(n)) return bad;
      const plan = jetty(db, n),
        at = findSite(s, db, plan);
      if (!at) return fail('Make space for the pier.');
      const before = new Set(Object.keys(l.pools || {}));
      const r = c.build?.(buildProject(s, { kind: 'construct', plan, at })) || bad;
      if (r.ok) k.pier = Object.keys(l.pools || {}).find((x) => !before.has(x)) || '';
      return r;
    }
    case 'fish':
    case 'release':
    case 'grill': {
      if (!there) return bad;
      const fish = (k.fish[id] ??= { next: 0, count: 0 });
      if (a.action === 'fish') {
        if (fish.next > now || n > 2) return bad;
        const good = n === (currentWeather(s) === 'rain' ? 1 : now % 1440 < 720 ? 0 : 2);
        const pal = member(s, v);
        if (!pay(3, 'Lindö')) return low;
        fish.next = Math.ceil(now) + 60;
        fish.count += good ? 2 : 1;
        if (pal && pal !== p && pal.location.kind === 'lot' && pal.location.lotId === l.id) {
          applyRelDelta(s, pal.id, p.id, { friendship: 5, trust: 2 }, now);
          pal.needs.fun = Math.min(100, pal.needs.fun + 25);
        }
        p.needs.fun = Math.min(100, p.needs.fun + 20);
        return ok;
      }
      if (!fish.count) return bad;
      fish.count--;
      if (a.action === 'grill') {
        const recipe = s.journal!.family.recipes.find((x) => x.learned.includes(p.id));
        for (const x of h.memberIds) {
          const m = s.people[x];
          if (m.location.kind === 'lot' && m.location.lotId === l.id)
            m.needs.hunger = Math.min(100, m.needs.hunger + (recipe ? 55 : 35));
        }
        log(s, p, recipe?.name || 'Grillkväll', 'Barbecue');
      } else p.needs.fun = Math.min(100, p.needs.fun + 8);
      return ok;
    }
    case 'party': {
      if (!there || k.festival > now || !pay(75, 'Midsommar')) return bad;
      k.festival = Math.ceil(now) + 240;
      year(s).partyUntil = k.festival;
      for (const m of Object.values(s.people))
        if (k.owners.includes(m.householdId) || m.householdId === id) {
          if (m.isNpc && localOrGuest(s,m) && m.location.lotId!==l.id)
            scheduleVisit(s, m.id, Math.ceil(now) + 1, 'midsummer:' + m.id + ':' + day, {
              invitedBy: p.id,
              lotId: l.id,
            });
          if (m.id !== p.id) applyRelDelta(s, m.id, p.id, { friendship: 8 }, now);
          m.needs.social = Math.min(100, m.needs.social + 35);
        }
      log(s, p, 'Midsommar på Lindö', 'Midsummer on Lindö');
      return ok;
    }
  }
}
export function coastTick(c: LifeContext) {
  const { s } = c,
    k = s.journal!.coast,
    now = s.clock.minutes,
    day = Math.floor(now / 1440);
  if (!k.lots.length) return;
  if (k.day < day) {
    k.day = day;
    for (const [i, id] of k.owners.entries())
      if (s.households[id])
        transact(
          s,
          c.events,
          id,
          -100 * (Math.floor(30 / k.owners.length) + Number(i < 30 % k.owners.length)),
          'family',
          'Talltorpet',
          { allowDebt: true, occurrence: 'torp:' + id + ':' + day },
        );
  }
  for (const [id, t] of Object.entries(k.trips)) {
    const family=s.households[id]
    if(!family||!family.homeLotId){delete k.trips[id];continue}
    const people=t.people.map(pid=>s.people[pid]).filter(p=>p?.householdId===id)
    const home=people.every(p=>p.location.kind==='lot'&&p.location.lotId===family.homeLotId)
    if(!people.length||t.back<=now&&!t.aboard){
      if(!t.aboard)transact(s,c.events,id,t.paid*100,'family','Lindö')
      delete k.trips[id]
      continue
    }
    if(s.journal?.taxis?.[id]?.to===t.lot||s.journal?.taxis?.[id]?.from===t.lot)continue
    const moving=activeTrip(s,id,t.people)
    if(t.aboard&&home&&now>t.start+90&&!moving){
      delete k.trips[id]
      continue
    }
    if(!moving&&now%10===0&&now>=t.start&&(!t.aboard||now>=t.back)){
      const here=atVenue(c,id,t.aboard?t.lot:family.homeLotId)
      const r=coastAction(here,{kind:'coast',action:t.aboard?'return':'depart',personId:people[0].id})
      if(!r.ok&&t.aboard&&home)delete k.trips[id]
    }
    if (t.aboard && t.lot === k.lots[0] && now % 60 === 0) {
      for (const x of t.people) {
        const m = s.people[x];
        if (m && m.location.kind === 'lot' && m.location.lotId === t.lot) {
          const shelter = k.repairs[0] + k.repairs[1];
          if (currentWeather(s) === 'rain' && shelter < 2) m.needs.fun = Math.max(0, m.needs.fun - 3);
          if (k.repairs[2]) m.needs.energy = Math.min(100, m.needs.energy + 1);
        }
      }
    }
  }
}
