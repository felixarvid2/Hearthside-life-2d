import {activeTrip} from '../sim/lotTravel'
import { turnBack } from '../sim/city/paddling';
import { atVenue } from './venueContext';
import {localOrGuest} from '../sim/city/residents';
import {passageFor} from '../sim/city/connections';
import type { WorldState, TilePos, ScheduledEvent, OutfitCategory } from '../core/types';
import { active, members, member, fail, ok, ref, natural, note, type LifeContext } from './shared';
import { type Choice, type Job, task, free, local, stopKey, point } from './chapter';
import { adult } from './kinship';
import { wear } from './week';
import { transact } from '../core/state';
import { seasonDays } from '../core/season';
import { edgeKey, tileKey } from '../core/ids';
import { addOpening, addWallRun } from '../world/walls';
import { placeChecked, finishFor } from '../world/housekit';
import { outline } from '../world/planKit';
import { createLot } from '../world/lots';
import { furnishNeighborHouse } from '../world/starter';
import { entrySpots, placeOnLot } from '../sim/places';
import { applyRelDelta } from '../sim/relationships';
import { currentWeather } from '../sim/weather';
import { routeTo } from './studio/storeys';
import { coastAction } from './coast';
import { log } from './year';
type Visitor = {
  people: string[];
  site: number;
  arrival: number;
  end: number;
  fee: number;
  here: boolean;
  tent: boolean;
};
type Favourite = { family: string; site: number; next: number; friend: string; bench: string };
type Trip = {
  people: string[];
  start: number;
  phase: string;
  at: number;
  site: number;
  tent: boolean;
  bags: boolean;
  light: boolean;
  tarp: boolean;
  wet: boolean;
  castle: boolean;
  ending: boolean;
  old: Record<string, { category: OutfitCategory; index: number }>;
};
export type Camp = {
  trip?: Trip;
  paddle?: ScheduledEvent;
  sites: TilePos[];
  paths: TilePos[];
  pier: TilePos;
  kitchen: TilePos;
  owned: boolean;
  open: boolean;
  days: number[];
  price: number;
  guests: Visitor[];
  regulars: Favourite[];
  visits: number;
  week: boolean;
  swims: string[];
  company: boolean;
  guide: string;
  bread: boolean;
  rental: boolean;
  booking?: { person: string; at: number; kind: number };
  tours: number;
};
export const blankCamp = (): Camp => ({
  sites: [point(5, 20), point(10, 21), point(19, 22)],
  paths: [],
  pier: point(16, 30),
  kitchen: point(14, 15),
  owned: false,
  open: false,
  days: [0, 1, 2, 3, 4, 5, 6],
  price: 45,
  guests: [],
  regulars: [],
  visits: 0,
  week: false,
  swims: [],
  company: false,
  guide: '',
  bread: false,
  rental: false,
  tours: 0,
});
export const camp = (s: WorldState, h = s.activeHouseholdId) =>
  (s.journal!.chapters.camps[h] ??= blankCamp());
export function validCamp(k: Camp, s: WorldState) {
  const people = (ids: string[]) =>
    Array.isArray(ids) && ids.length && ids.every((id) => ref(id) && s.people[id]);
  const pos = (q: TilePos) => q && natural(q.x) && natural(q.z) && !q.level;
  return (
    k &&
    pos(k.pier) &&
    pos(k.kitchen) &&
    [k.sites, k.paths].every((a) => Array.isArray(a) && a.every(pos)) &&
    k.sites.length &&
    Array.isArray(k.days) &&
    Array.isArray(k.guests) &&
    k.guests.every((g) => g && people(g.people) && k.sites[g.site]) &&
    Array.isArray(k.regulars) &&
    k.regulars.every((r) => r && ref(r.family)) &&
    Array.isArray(k.swims) &&
    natural(k.price) &&
    (!k.trip || (people(k.trip.people) && k.trip.old && k.sites[k.trip.site]))
  );
}
export const windy = (s: WorldState) =>
  ['rain', 'snow'].includes(currentWeather(s)) || Math.floor(s.clock.minutes / 360) % 5 === 3;
export function sailing(now: number) {
  const day = Math.floor(now / 1440) * 1440;
  return day + [540, 840, 1080, 1980].find((x) => day + x >= now)!;
}
const shore = point(25, 21),
  woods = point(3, 6);
function dry(c: LifeContext, t: Trip) {
  for (const [id, v] of Object.entries(t.old))
    if (c.s.people[id]) wear(c, c.s.people[id], v.category, v.index);
  t.old = {};
  t.wet = false;
}
function settle(c: LifeContext, k: Camp) {
  for (const g of k.guests)
    if (g.here)
      for (const id of g.people) if (local(c.s, c.s.people[id])) c.sim.sendCamperHome(c.s.people[id]);
  k.guests = [];
}
function voyage(c: LifeContext, k: Camp, dest: string, phase: string) {
  const t = k.trip!,
    s = c.s;
  const r = c.sim.excursion(s,t.people, dest);
  if (r.ok) {
    t.phase = phase;
    t.at = s.clock.minutes + 50;
  }
  return r;
}
function visitors(c: LifeContext, k: Camp) {
  const s = c.s,
    day = Math.floor(s.clock.minutes / 1440),
    t = k.trip!;
  if (!k.open || !k.days.includes(day % 7)) return fail('Choose an open day.');
  const busy = [
    ...(t.tent || s.journal!.chapters.jobs.some((j) => j.key === 'campTent') ? [t.site] : []),
    ...k.guests.map((g) => g.site),
  ];
  const available = Object.values(s.households).filter(
    (h) =>
      h.id !== s.activeHouseholdId &&
      h.homeLotId &&
      h.memberIds.some((id) => adult(s.people[id])) &&
      !k.guests.some((g) => g.people.includes(h.memberIds[0])) &&
      h.memberIds.every((id) => {
        const p = s.people[id];
        return (
          localOrGuest(s,p)
        );
      }),
  );
  const regular = k.regulars.find(
    (r) => r.next <= day && !busy.includes(r.site) && available.some((h) => r.family === h.id),
  );
  const h =
    available.find((h) => h.id === regular?.family) ||
    available.find((h) => !k.regulars.some((r) => r.family === h.id));
  const site =
    regular?.site ??
    k.sites.findIndex((q, i) => !busy.includes(i) && routeTo(s.lots[s.activeLotId], c.db, q));
  if (!h || site < 0) return fail('No free household or pitch.');
  if (site === t.site && !t.tent) t.site = k.sites.findIndex((_, i) => i !== site && !busy.includes(i));
  if (t.site < 0) t.site = site;
  k.guests.push({
    people: [...h.memberIds],
    site,
    arrival: Math.max(s.clock.minutes+15,c.sim.inviteTo(h.memberIds.map(id=>s.people[id]),s.activeLotId,'tour',s.clock.minutes+15)),
    end: (day + 1) * 1440 + 600,
    fee: k.price,
    here: false,
    tent: false,
  });
  return ok;
}
// The selected tile is the middle of the four-by-four shared kitchen.
// Stage every wall and appliance before changing the live lot or its id counter.
function kitchen(c: LifeContext, k: Camp, q: TilePos) {
  const s = c.s,
    l = s.lots[s.activeLotId],
    x = q.x - 2,
    z = q.z - 2;
  const bad = fail('Select an empty 4 × 4 square with room for an entrance.');
  if (x < 1 || z < 1 || x + 4 >= l.width || z + 4 >= l.depth) return bad;
  const inside = (p: { x: number; z: number }) => p.x >= x && p.x <= x + 4 && p.z >= z && p.z <= z + 4;
  if (
    [...k.sites, k.pier, l.entry, ...Object.values(l.walls), ...Object.values(l.objects)].some(inside) ||
    (x + 4 >= 22 && z + 4 >= 17)
  )
    return bad;
  const lot = {
    ...l,
    objects: { ...l.objects },
    walls: { ...l.walls },
    floors: { ...l.floors },
    openings: { ...l.openings },
  };
  const state = { ...s, lots: { ...s.lots, [l.id]: lot } },
    finish = Object.values(l.walls)[0].sideA;
  try {
    for (const [a, b] of outline(x, z, x + 4, z + 4)) addWallRun(lot, 0, a, b, { a: finish, b: finish });
    const floor = finishFor(c.db, 'floor', { design: 'checker-tile', palette: 1 });
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) lot.floors[tileKey(0, x + i, z + j)] = { ...floor };
    addOpening(state, lot, c.db.openings['door-glazed'], edgeKey(0, 'h', x + 2, z + 4));
    addOpening(state, lot, c.db.openings['window-sash'], edgeKey(0, 'v', x, z + 2));
    for (const [i, defId] of ['fridge-standard', 'counter-basic', 'stove-basic', 'counter-sink'].entries())
      placeChecked(state, c.db, lot, { defId, x: x + i, z, rot: 0 }, 'Tallskär');
    if ([q, ...k.sites, k.pier].some((pt) => !routeTo(lot, c.db, pt))) return bad;
  } catch {
    return bad;
  }
  Object.assign(l, lot);
  s.nextId = state.nextId;
  k.kitchen = q;
  c.events.emit({ type: 'lot.changed', lotId: l.id, what: 'all' });
  return ok;
}
export function runCamp(c: LifeContext, a: Choice) {
  const s = c.s,
    h = active(s),
    ch = s.journal!.chapters,
    k = camp(s),
    t = k.trip,
    p = member(s, a.personId)!,
    now = s.clock.minutes,
    n = a.n || 0,
    lot = s.lots[s.activeLotId],
    q = a.point;
  const charge = (v: number) => transact(s, c.events, h.id, v * 100, 'family', 'Tallskär').ok;
  const bad = fail('Check the group, pitch and departure.'),
    low = fail('Not enough funds.');
  if (a.action === 'book') {
    const group = members(s).filter((q) => !a.ids || a.ids.includes(q.id));
    if (
      t ||
      !group.some(adult) ||
      !h.homeLotId ||
      lot.id !== h.homeLotId ||
      group.some((q) => !local(s, q)) ||
      s.journal!.coast.trips[h.id]
    )
      return bad;
    if (!s.journal!.coast.lots.length) {
      const r = coastAction(c, { kind: 'coast', action: 'create', personId: p.id });
      if (!r.ok) return r;
    }
    if (!ch.island) {
      const l = createLot(s, {
        name: 'Tallskär',
        address: 'Skärgården · 3',
        kind: 'residential',
        width: 32,
        depth: 32,
        landValue: 0,
        entry: point(16, 31),
      });
      furnishNeighborHouse(s, c.db, l.id);
      l.built = true;
      l.map = { x: 93, y: 14 };
      ch.island = l.id;
    }
    const at = sailing(now);
    k.trip = {
      people: group.map((q) => q.id),
      start: at,
      phase: 'wait',
      at,
      site: 0,
      tent: false,
      bags: false,
      light: false,
      tarp: false,
      wet: false,
      castle: false,
      ending: false,
      old: {},
    };
    return ok;
  }
  if (!t) return bad;
  if (a.action === 'home') {
    if (
      t.phase === 'wait' ||
      (lot.id === h.homeLotId && !activeTrip(s,s.activeHouseholdId,t.people))
    ) {
      delete k.trip;
      return ok;
    }
    if (!h.homeLotId || activeTrip(s,s.activeHouseholdId,t.people)) return bad;
    const back = lot.id === ch.island;
    const r = voyage(c, k, back ? s.journal!.coast.lots[0] : h.homeLotId, back ? 'back' : 'home');
    if (r.ok) {
      dry(c, t);
      settle(c, k);
      delete k.paddle;
      delete k.booking;
    }
    return r;
  }
  if (t.phase !== 'stay' || lot.id !== ch.island) return bad;
  const group = t.people
      .map((id) => s.people[id])
      .filter((q) => q.lifeStage !== 'baby' && (!a.ids || a.ids.includes(q.id))),
    site = k.sites[t.site];
  const job = (key: string, scene: number, time: number, to = site, who = group) =>
    task(c, who, 'camp' + key, scene, time, to, '', n, 'map');
  switch (a.action) {
    case 'pitch': {
      if (t.tent || !k.sites[n] || k.guests.some((g) => g.site === n)) return bad;
      const r = job('Tent', 36, 24, k.sites[n]);
      if (r.ok) t.site = n;
      return r;
    }
    case 'buy':
      if (k.owned) return bad;
      if (!charge(-120)) return low;
      k.owned = true;
      return ok;
    case 'bags':
      return t.tent ? job('Bags', 16, 9) : bad;
    case 'light':
      if (!t.tent) return bad;
      t.light = !t.light;
      return ok;
    case 'sleep':
      return t.bags ? job('Sleep', 14, 460) : bad;
    case 'pack':
      return t.tent ? job('Pack', 16, 12) : bad;
    case 'walk':
      return job('Walk', 68, 20, woods);
    case 'beach':
    case 'castle':
    case 'wade':
    case 'swim': {
      if (
        (a.action === 'swim' && !group.some(adult)) ||
        (!group.some(adult) && group.some((q) => q.lifeStage !== 'teen' && !k.swims.includes(q.id)))
      )
        return fail('Bring an adult to the water.');
      const r = job(a.action, a.action === 'castle' ? 36 : 67, 24, shore);
      if (r.ok) {
        for (const m of group) {
          t.old[m.id] ??= { ...m.outfits.current };
          wear(c, m, 'swim');
        }
        t.wet = true;
      }
      return r;
    }
    case 'tarp':
      return t.tent ? job('Tarp', 36, 12) : bad;
    case 'dry':
      return job('Dry', 33, 12, k.kitchen);
    case 'meal':
      return job('Meal', 31, 30, t.tarp ? site : k.kitchen);
    case 'paddle': {
      if (
        k.booking ||
        k.paddle ||
        ch.jobs.some((j) => j.house === h.id && j.key === 'campCanoe') ||
        !group.some(adult) ||
        (windy(s) && !n)
      )
        return fail('Choose the sheltered route or return the equipment.');
      const r = job('Canoe', 83, 2, k.pier);
      if (!r.ok) return r;
      if (!charge(-15)) {
        stopKey(c, 'campCanoe');
        return low;
      }
      return ok;
    }
    case 'cancel':
      if (k.paddle && s.passages?.[k.paddle.occurrence]) {
        turnBack(s,k.paddle);
        delete k.booking;
        return ok;
      }
      stopKey(c, 'campCanoe');
      stopKey(c, 'campTour');
      delete k.booking;
      delete k.paddle;
      return ok;
    case 'build': {
      if (
        !q ||
        q.level ||
        !adult(p) ||
        n > 3 ||
        q.x >= lot.width ||
        q.z >= lot.depth ||
        !routeTo(lot, c.db, q)
      )
        return fail('No clear path.');
      const same = (a: TilePos) => a.x === q.x && a.z === q.z;
      if (q.x >= 22 && q.z >= 17 && n !== 2) return bad;
      if (n === 0) {
        if (k.sites.some((v) => Math.hypot(v.x - q.x, v.z - q.z) < 3) || k.sites.length >= 18) return bad;
        k.sites.push(q);
      }
      if (n === 1) {
        const i = k.paths.findIndex(same);
        if (i < 0) k.paths.push(q);
        else k.paths.splice(i, 1);
      }
      if (n === 2) k.pier = q;
      if (n === 3) return kitchen(c, k, q);
      return ok;
    }
    case 'test':
      return k.sites[n] ? job('Path', 16, 5, k.pier, [p]) : bad;
    case 'open':
      if (!adult(p) || !a.days?.length || n < 1 || n > 250) return bad;
      k.open = true;
      k.days = a.days;
      k.price = n;
      return ok;
    case 'close':
      k.open = false;
      return ok;
    case 'invite':
      return visitors(c, k);
    case 'company':
      k.company = !k.company;
      if (!k.company) {
        stopKey(c, 'campTour');
        delete k.booking;
      }
      return ok;
    case 'hire':
      if (!k.company || !a.other || !s.people[a.other] || !adult(s.people[a.other]) || k.booking) return bad;
      k.guide = a.other;
      return ok;
    case 'bread':
      k.bread = !k.bread;
      return ok;
    case 'rental':
      k.rental = !k.rental;
      return ok;
    case 'tour':
      if (
        !k.company ||
        k.booking ||
        k.paddle ||
        ch.jobs.some((j) => j.key === 'campCanoe' && j.house === h.id) ||
        !k.guide ||
        (n && !k.rental) ||
        !local(s, p)
      )
        return bad;
      k.booking = { person: p.id, kind: n, at: now + 15 };
      return ok;
    case 'party': {
      const guests = k.guests
        .filter((g) => g.tent)
        .flatMap((g) => g.people.map((id) => s.people[id]).filter((p) => free(s, p)));
      return job('Party', 49, 40, k.pier, [...group, ...guests]);
    }
  }
  return bad;
}

export function campFinish(c: LifeContext, j: Job) {
  const s = c.s,
    k = camp(s, j.house),
    t = k.trip,
    who = j.who.map((id) => s.people[id]);
  if (!t || t.phase !== 'stay') return;
  switch (j.key) {
    case 'campTent':
      t.tent = true;
      break;
    case 'campBags':
      t.bags = true;
      break;
    case 'campPack':
      t.tent = t.light = t.tarp = t.bags = false;
      break;
    case 'campSleep':
      for (const p of who) {
        p.needs.energy = 100;
        p.restedAt = s.clock.minutes;
      }
      break;
    case 'campTarp':
      t.tarp = true;
      break;
    case 'campDry':
      dry(c, t);
      break;
    case 'campcastle':
      t.castle = true;
      break;
    case 'campswim':
      k.swims = [...new Set([...k.swims, ...j.who])];
      break;
    case 'campMeal':
      for (const p of who) p.needs.hunger = 100;
      break;
    case 'campPath':
      task(c, who, 'campArrive', 16, 5, k.sites[j.n]);
      break;
    case 'campCanoe':
      if(j.duration===2) {
        k.paddle=c.sim.castOff(j.house,who,j.n?'shelter':'headland',j.n?48:33);
        if(!k.paddle) {
          transact(s,c.events,j.house,1500,'family','Tallskär');
          note(c,'Tour cancelled.');
        }
        return;
      }
      delete k.paddle;
      task(c, who, 'campRest', 67, 10, shore);
      break;
    case 'campTour': {
      if (!k.booking) return;
      if(j.n&&j.duration===2) {
        k.paddle=c.sim.castOff(j.house,who,'tour',43);
        if (!k.paddle) {
          delete k.booking;
          note(c,'Tour cancelled.');
        }
        return;
      }
      transact(s, c.events, j.house, (65 + (k.bread ? 12 : 0) - (j.n ? 10 : 0)) * 100, 'sale', 'Tallskär');
      if (k.bread) for (const p of who) p.needs.hunger = 100;
      k.tours++;
      delete k.booking;
      delete k.paddle;
      break;
    }
    case 'campParty':
      t.ending = true;
      k.week = k.week || s.clock.minutes >= t.start + 8640;
      log(s, who[0], 'Sommarkväll på Tallskär', 'Summer evening at Tallskär');
      break;
    case 'campGuest': {
      const g = k.guests.find((g) => g.site === j.n);
      if (!g || g.tent) return;
      g.tent = true;
      const family = who[0].householdId,
        host = s.people[t.people[0]];
      const old = k.regulars.find((r) => r.family === family);
      const custom = s.journal!.chapters.shops[j.house]?.placed.find(
        (x) => x.lot === j.lot && x.plan.kind < 2,
      );
      const seat =
        s.lots[j.lot].objects[old?.bench || ''] ||
        s.lots[j.lot].objects[custom?.ids[0] || ''] ||
        Object.values(s.lots[j.lot].objects).find((o) => /bench|chair/.test(o.defId));
      const returning = s.people[old?.friend || ''];
      const neighbour = k.guests.find((x) => x !== g && x.tent);
      const friend = returning || s.people[neighbour?.people[0] || ''] || host;
      if (friend !== host) applyRelDelta(s, who[0].id, host.id, { friendship: 5 }, s.clock.minutes);
      if (old && free(s, friend)) task(c, [who[0], friend], 'campWelcome', 18, 12, undefined, friend.id);
      applyRelDelta(s, who[0].id, friend.id, { friendship: old ? 15 : 5 }, s.clock.minutes);
      if (seat)
        c.sim.queue(who[0].id, {
          interactionId: 'sit',
          target: { kind: 'object', objectId: seat.id, slotId: null },
          source: 'schedule',
        });
      if (old)
        log(
          s,
          host,
          who[0].firstName + ' är tillbaka på Tallskär',
          who[0].firstName + ' is back on Tallskär',
        );
      k.regulars = k.regulars.filter((r) => r.family !== family);
      k.regulars.push({
        family,
        site: g.site,
        next: Math.floor(s.clock.minutes / 1440) + 4 * seasonDays(s.settings),
        friend: friend.id,
        bench: seat?.id || '',
      });
      transact(s, c.events, j.house, g.fee * 100, 'sale', 'Tallskär', {
        occurrence: 'pitch:' + family + ':' + g.arrival,
      });
      break;
    }
  }
  for (const p of who) p.needs.fun = Math.min(100, p.needs.fun + 12);
}
// The last step ashore, not the camera address, settles a guided outing.
// Old saves may still have the earlier on-site chapter action running.
function landings(c:LifeContext){
  const s=c.s,ch=s.journal!.chapters;
  for(const [owner,k] of Object.entries(ch.camps)){
    const e=k.paddle;
    if(!e||s.passages?.[e.occurrence])continue;
    if(ch.jobs.some(j=>j.house===owner&&(j.key==='campCanoe'||(j.key==='campTour'&&j.n))))continue;
    delete k.paddle;
    if(!e.data?.course||e.data.turning||!k.trip||!s.households[owner])continue;
    const ids=String(e.data.personIds).split(',');
    if(!ids.length||ids.some(id=>s.people[id]?.location.kind!=='lot'||s.people[id].location.lotId!==ch.island))continue;
    const guided=e.data.course==='tour';
    campFinish(atVenue(c,owner,ch.island),{key:guided?'campTour':'campCanoe',house:owner,
      lot:ch.island,at:Number(e.data.start),who:ids,pending:[],duration:guided?43:33,
      id:guided?k.guide:'',n:guided?1:0});
  }
}
export function campTick(c: LifeContext) {
  landings(c);
  const s=c.s,ch=s.journal!.chapters
  for (const [owner,k] of Object.entries(ch.camps)){
    const t=k.trip,home=s.households[owner]?.homeLotId
    if(!t||!home||!s.lots[home])continue
    const here=t.people.map(id=>s.people[id]?.location).find(l=>l?.kind==='lot')
    const lot=t.phase==='stay'&&t.people.some(id=>s.people[id]?.location.lotId===ch.island)?ch.island:
      here?.lotId??(t.phase==='wait'?home:ch.island)
    if(!s.lots[lot])continue
    campVisit(atVenue(c,owner,lot),k)
  }
}
function campVisit(c:LifeContext,k:Camp){
  const s=c.s,ch=s.journal!.chapters,now=s.clock.minutes,t=k.trip!
  const l = s.lots[s.activeLotId],
    home = active(s).homeLotId!,
    via = s.journal!.coast.lots[0],
    arrived = t.people.every((id) => local(s, s.people[id]));
  if (t.phase === 'stay' && l.id!==ch.island && (k.paddle || t.people.some(id=>s.people[id]?.location.lotId===ch.island))) {
    c=atVenue(c,s.activeHouseholdId,ch.island);
    return runCampsite(c,k);
  }
  if (t.phase === 'stay' && l.id !== ch.island && !activeTrip(s,s.activeHouseholdId,t.people)) {
    dry(c, t);
    settle(c, k);
    delete k.paddle;
    delete k.booking;
    delete k.trip;
    return;
  }
  if (t.phase !== 'stay') {
    if (t.phase !== 'wait' && l.id === home && !activeTrip(s,s.activeHouseholdId,t.people)) {
      dry(c, t);
      settle(c, k);
      delete k.trip;
      return;
    }
    if (now < t.at || activeTrip(s,s.activeHouseholdId,t.people)) return;
    if (t.phase === 'home' && l.id === home) {
      delete k.trip;
      return;
    }
    if (t.phase === 'land' && l.id === ch.island) {
      t.phase = 'stay';
      k.visits++;
      return;
    }
    if (t.phase === 'wait' && (!arrived || l.id !== home)) {
      delete k.trip;
      note(c, 'Missed departure.');
      return;
    }
    if (!arrived || !['wait', 'via', 'back'].includes(t.phase) || (t.phase !== 'wait' && l.id !== via)) {
      if (l.id === home) {
        delete k.trip;
        note(c, 'Missed departure.');
      } else t.at = now + 15;
      return;
    }
    const r =
      t.phase === 'wait'
        ? voyage(c, k, via, 'via')
        : t.phase === 'via'
          ? voyage(c, k, ch.island, 'land')
          : voyage(c, k, home, 'home');
    if (!r.ok) {
      note(c, r.reason);
      t.at = now + 15;
    }
    return;
  }
  if (l.id !== ch.island) return;
  runCampsite(c,k);
}
function runCampsite(c:LifeContext,k:Camp){
  const s=c.s,ch=s.journal!.chapters,now=s.clock.minutes,l=s.lots[ch.island],t=k.trip!;
  const jobs = ch.jobs.filter((j) => j.house === s.activeHouseholdId);
  const book = k.booking;
  if (book && now >= book.at && !jobs.some((j) => j.key === 'campTour')) {
    const guide = s.people[k.guide],
      client = s.people[book.person];
    if (!guide || !client || !free(s, guide) || !free(s, client) || (book.kind && windy(s))) {
      delete k.booking;
      note(c, 'Tour cancelled.');
    } else {
      const who = [client];
      if (guide !== client) who.push(guide);
      const visitor = k.guests
        .filter((g) => g.tent)
        .flatMap((g) => g.people.map((id) => s.people[id]))
        .find((p) => adult(p) && free(s, p));
      if (visitor) who.push(visitor);
      const r = task(
        c,
        who,
        'campTour',
        book.kind ? 83 : 68,
        book.kind ? 2 : 45,
        book.kind ? k.pier : woods,
        k.guide,
        book.kind,
        'map',
      );
      if (r.ok) book.at = Number.MAX_SAFE_INTEGER;
      else delete k.booking;
    }
  }
  if (
    book &&
    !k.paddle && book.at === Number.MAX_SAFE_INTEGER &&
    !ch.jobs.some((j) => j.key === 'campTour' && j.house === s.activeHouseholdId)
  )
    delete k.booking;
  if (k.open && now % 1440 === 810) visitors(c, k);
  for (const g of [...k.guests]) {
    if (now < g.arrival) continue;
    const people = g.people.map((id) => s.people[id]);
    if (
      now >= g.end ||
      (!g.here &&
        people.some((p) => !localOrGuest(s,p)&&p.location.lotId!==l.id))
    ) {
      if (g.here) for (const p of people) if (local(s, p)) c.sim.sendCamperHome(p);
      k.guests.splice(k.guests.indexOf(g), 1);
      continue;
    }
    if (!g.here) {
      const spots = entrySpots(c.sim, l, people.length);
      people.forEach((p, i) => {if(p.location.kind!=='lot'||p.location.lotId!==l.id)placeOnLot({ events: c.events, now }, p, l, spots[i % spots.length])});
      g.here = true;
    }
    if (!g.tent && !jobs.some((j) => j.key === 'campGuest' && j.n === g.site))
      task(
        c,
        people.filter((p) => p.lifeStage !== 'baby'),
        'campGuest',
        36,
        15,
        k.sites[g.site],
        '',
        g.site,
      );
    if (g.tent && now % 1440 === 1320)
      task(
        c,
        people.filter((p) => free(s, p)),
        'campSleep',
        14,
        460,
        k.sites[g.site],
      );
  }
}
