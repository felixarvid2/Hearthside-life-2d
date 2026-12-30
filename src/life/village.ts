import {collection,canPerform} from '../../pixel/stories/catalogue'
import { booked } from '../sim/city/commitments'
import { isVisitPending } from '../sim/visitors'
import { task, type Job } from './chapter'
import {localOrGuest} from '../sim/city/residents';
import { boardPosition, movePiece, furnish, type Build, type Meeting } from './publicSpace';
import type { WorldState, Person, Lot } from '../core/types';
import { active, member, fail, ok, ref, natural, note, type LifeContext } from './shared';
import { hashString } from '../sim/context';
import { onLeave } from './coast';
import { homeworkDueDay, schoolDayOn } from '../sim/school';
import { shiftOn } from '../sim/careers';
import { applyRelDelta, peekRel } from '../sim/relationships';
import { lotIsOpen, venueInfo } from '../world/neighbourhood';
import { here, invite, start, type Pair } from './evening';
import { project } from './station';
import { settled, running, branch } from './branches';
import { transact } from '../core/state';
import { ageUpProblem } from '../sim/aging';

type Party = {
  who: string;
  lot: string;
  at: number;
  end: number;
  age: boolean;
  stage: string;
  lit: boolean;
  people: string[];
};
type Offer = { who: string; guest: string; until: number; kind: number };

export type Village = {
  crowd: number;
  visits: number;
  quiet: Record<string, number>;
  loans: Record<string, string>;
  parties: Record<string, Party>;
  garden: Record<string, Build>;
  feeders: Record<string, number>;
  flowers: Record<string, number>;
  offers: Record<string, Offer>;
  favorites: Record<string, { lot: string; count: number; day: number }>;
  regulars: Meeting;
  fair: { lot: string; day: number; sold: number; people: string[]; shops: string[]; last: number };
  target: string;
  school: string;
  history: string[];
  last: number;
  sky?: string;
  clearedAt?: number;
  curfew: number;
  poses: Record<string, { scene: number; at: number; duration: number; variant: number; preview?: boolean; phrase?: string }>;
};
export type VillageAction = {
  kind: 'village';
  action: string;
  personId: string;
  id?: string;
  n?: number;
  variant?: number;
  flag?: boolean;
  ids?: string[];
};
export function readVillage(s: WorldState, x?: Village): Village {
  const v: Village = {
    crowd: 2,
    visits: 1,
    quiet: {},
    loans: {},
    parties: {},
    garden: {},
    feeders: {},
    flowers: {},
    offers: {},
    favorites: {},
    regulars: { lot: '', people: [], next: 0, moves: 0, day: -1 },
    fair: { lot: '', day: -1, sold: 0, people: [], shops: [], last: -1 },
    target: '',
    school: '',
    history: [],
    last: -1,
    curfew: 1080,
    poses: {},
  };
  if (!x) return v;
  const lot = (id: string) => ref(id) && !!s.lots[id],
    person = (id: string) => ref(id) && !!s.people[id],
    list = (ids: string[]) => (Array.isArray(ids) ? ids.filter(person).slice(0, 40) : []);
  for (const k of ['crowd', 'visits'] as const) if (natural(x[k]) && x[k] <= 2) v[k] = x[k];
  for (const k of ['target', 'school'] as const) if (lot(x[k])) v[k] = x[k];
  if (natural(x.curfew) && x.curfew >= 960 && x.curfew <= 1200) v.curfew = x.curfew;
  if (typeof x.sky === 'string') v.sky = x.sky;
  if (natural(x.clearedAt) && x.clearedAt <= s.clock.minutes) v.clearedAt = x.clearedAt;
  if (natural(x.last) && x.last <= s.clock.minutes) v.last = x.last;
  for (const k of ['quiet', 'feeders', 'flowers'] as const)
    for (const [id, n] of Object.entries(x[k] || {})) if (ref(id) && natural(n)) v[k][id] = n;
  for (const [id, b] of Object.entries(x.loans || {})) if (person(b) && person(id)) v.loans[id] = b;
  for (const [id, b] of Object.entries(x.garden || {}))
    if (lot(id) && b && [b.type, b.step, b.next].every(natural) && b.type < 3 && b.step <= 5)
      v.garden[id] = b;
  for (const [id, f] of Object.entries(x.favorites || {}))
    if (person(id) && f && lot(f.lot) && natural(f.day) && natural(f.count)) v.favorites[id] = f;
  for (const [id, b] of Object.entries(x.parties || {}))
    if (
      ref(id) &&
      b &&
      person(b.who) &&
      lot(b.lot) &&
      natural(b.at) &&
      b.at <= s.clock.minutes &&
      natural(b.end) &&
      b.end <= b.at + 100 &&
      typeof b.stage === 'string'
    )
      v.parties[id] = { ...b, people: list(b.people), age: b.age === true, lit: b.lit === true };
  for (const [id, o] of Object.entries(x.offers || {}))
    if (
      ref(id) &&
      o &&
      person(o.who) &&
      person(o.guest) &&
      natural(o.until) &&
      natural(o.kind) &&
      o.kind <= 2
    )
      v.offers[id] = o;
  for (const [id, r] of Object.entries(x.poses || {}))
    if (
      person(id) &&
      r &&
      [r.at, r.scene, r.duration, r.variant].every(natural) &&
      r.scene < 100 &&
      (r.phrase===undefined || r.preview===true && typeof r.phrase==='string' && collection.byId.has(r.phrase)) &&
      r.variant < 4 &&
      r.duration <= 180
    )
      v.poses[id] = r;
  const m = x.regulars,
    f = x.fair;
  if (m && lot(m.lot) && [m.moves, m.day, m.next].every(natural))
    v.regulars = {
      ...m,
      people: list(m.people),
      fen: boardPosition(m.fen),
      lastMove: typeof m.lastMove === 'string' ? m.lastMove.slice(0, 10) : undefined,
    };
  if (f && lot(f.lot) && [f.day, f.sold].every(natural) && Number.isSafeInteger(f.last))
    v.fair = {
      ...f,
      people: list(f.people),
      shops: Array.isArray(f.shops) ? f.shops.filter(ref).slice(0, 50) : [],
    };
  if (Array.isArray(x.history))
    v.history = x.history.filter((i) => typeof i === 'string' && i.length < 240).slice(0, 20);
  return v;
}
const young = (p: Person) => ['baby', 'toddler'].includes(p.lifeStage);
function free(c: Pick<LifeContext, "s"|"db">, p: Person, at: number, until: number) {
  const day = Math.floor(at / 1440);
  return (
    !young(p) &&
    ![
      schoolDayOn(c.db, p, day),
      schoolDayOn(c.db, p, day + 1),
      shiftOn(c.db, p, day - 1),
      shiftOn(c.db, p, day),
      shiftOn(c.db, p, day + 1),
    ].some((w) => w && !onLeave(c.s, p, w.start) && w.start < until + 25 && w.end > at)
  );
}
export function play(s: WorldState, id: string, scene: number, variant = 0, duration = 12) {
  s.journal!.village.poses[id] = { scene, variant, duration, at: Math.floor(s.clock.minutes) };
}
export function marketDay(s: WorldState) {
  const now = s.clock.minutes,
    f = s.journal?.village.fair;
  return f && Math.floor(now / 1440) === f.day && now % 1440 >= 480 && now % 1440 < 1320 ? f : undefined;
}
function placesExist(s: WorldState) {
  return Object.values(s.lots).some(publicPlace);
}
export function publicPlace(l: Lot) {
  return !!venueInfo(l);
}
function remember(s: WorldState, msg: string) {
  const v = s.journal!.village,
    now = Math.floor(s.clock.minutes);
  v.history.unshift(
    String(Math.floor(now / 60) % 24).padStart(2, '0') +
      ':' +
      String(now % 60).padStart(2, '0') +
      ' · ' +
      msg.slice(0, 210),
  );
  v.history.length = Math.min(20, v.history.length);
}
export const together = [
  'parcel',
  'dishes',
  'study',
  'help',
  'reconcile',
  'passCup',
  'peek',
  'wrap',
  'bread',
];
function modelReady(s: WorldState, id: string) {
  const e = s.journal!.evening,
    f = e.legacy.projects[id];
  return (
    f?.step === 3 && s.clock.minutes >= f.next && !Object.values(e.clubs).some((g) => g.entries.includes(id))
  );
}
export function pairMoment(c: LifeContext, r: Pair) {
  const { s } = c,
    [p, q] = r.players.map((i) => s.people[i]);
  if (!p || !q || !together.includes(r.kind) || r.shot || s.clock.minutes < r.start + 6) return;
  r.shot = s.clock.minutes;
  if (r.kind === 'parcel') {
    const z = s.journal!.evening.legacy,
      f = project(z, p.id),
      g = project(z, q.id);
    if (
      !modelReady(s, p.id) ||
      g.step ||
      Object.values(s.journal!.evening.clubs).some((k) => k.entries.includes(q.id))
    )
      return;
    Object.assign(g, { step: 3, color: f.color, model: f.model, next: 0 });
    remember(s, p.firstName + ' → ' + q.firstName + ' · ' + f.model);
    f.model = '';
    f.step = 0;
  } else if (r.kind === 'reconcile') applyRelDelta(s, p.id, q.id, { friendship: 5 }, s.clock.minutes);
  else if (r.kind === 'help') advance(c, r.lot);
  else if (r.kind === 'study') {
    const student = [p, q].find((a) => homeworkDueDay(s, c.db, a, s.clock.minutes) !== null);
    if (student) c.sim.helpWithSchoolwork(student.id);
  } else if (r.kind === 'dishes') {
    const station = s.lots[r.lot].objects[r.table];
    const plate = Object.values(s.items).find(
      (i) =>
        i.lotId === r.lot &&
        !i.stored &&
        i.kind === 'dishes' &&
        station &&
        !station.condition.broken &&
        i.position.level === station.level &&
        (!i.ownerHouseholdId || i.ownerHouseholdId === p.householdId) &&
        !Object.values(s.people).some((w) =>
          w.queue.some((a) => a.target.kind === 'item' && a.target.itemId === i.id),
        ),
    );
    if (plate) {
      delete s.items[plate.id];
      c.events.emit({ type: 'item.changed', itemId: plate.id, lotId: r.lot });
    }
  }
}
function advance(c: LifeContext, id: string) {
  const { s } = c;
  const build = s.journal!.village.garden[id];
  if (!build || build.step >= 5) return;
  if (build.step === 4 && !furnish(c, s.lots[id], build)) {
    build.next = s.clock.minutes + 720;
    return;
  }
  build.step++;
  build.next = Math.ceil(s.clock.minutes) + 720;
  remember(s, s.lots[id].name + ' · ' + build.step + '/5');
}
// The contact list, the dial action and the other end of the phone all
// check the same timetable. A missed or cancelled call never creates a visit.
export function invitationProblem(s: WorldState, db: LifeContext['db'], host: Person, q: Person){
  if(!q||young(q)||young(host)||q.householdId===host.householdId||!here(host,s.activeLotId))
    return 'Choose a neighbour to call.'
  if(here(q,s.activeLotId))return 'Already here.'
  if(isVisitPending(s,q.id)||s.journal?.chapters.jobs.some(j=>j.key==='village.call'&&j.id===q.id))
    return 'Already invited.'
  const t=s.clock.minutes
  if(!free({s,db},q,t,t+92))return 'At school or work.'
  if(!localOrGuest(s,q)||booked(s,q,90))return 'Busy right now.'
}
export function finishCall(c: LifeContext,job: Job) {
  const {s,db}=c,p=member(s,job.who[0]),q=s.people[job.id]
  if(!p||!q)return
  const why=invitationProblem(s,db,p,q)
  if(why){note(c,why,p.id);return}
  const when=Math.floor(s.clock.minutes)+1
  invite(s,q,job.lot,when,when+90,p.id)
  note(c,q.firstName+' → '+s.lots[job.lot].name,p.id)
}
export function villageAction(c: LifeContext, a: VillageAction) {
  const { s } = c,
    j = s.journal!,
    v = j.village,
    l = s.lots[s.activeLotId],
    p = member(s, a.personId),
    id = a.id || '',
    q = s.people[id],
    n = a.n ?? 0,
    h = active(s),
    now = Math.floor(s.clock.minutes);
  const no = fail('Check the time, location and participants.');
  if (!p || !natural(n) || (id && !ref(id)) || (a.ids && !Array.isArray(a.ids))) return no;
  const side = a.variant ?? 0;
  if (!natural(side) || side > 3) return no;
  if (together.includes(a.action)) {
    if (a.action === 'help' && (!v.garden[l.id] || v.garden[l.id].step >= 5))
      return fail('Choose an unfinished community project.');
    if (a.action === 'study' && q && ![p, q].some((w) => homeworkDueDay(s, c.db, w, now) !== null))
      return fail('No homework right now.');
    if (
      a.action === 'dishes' &&
      !Object.values(s.items).some(
        (i) =>
          i.lotId === l.id &&
          !i.stored &&
          i.kind === 'dishes' &&
          (!i.ownerHouseholdId || i.ownerHouseholdId === p.householdId),
      )
    )
      return fail('The dishes are gone.');
    if (
      !q ||
      (a.action === 'parcel' &&
        (!modelReady(s, p.id) ||
          j.evening.legacy.projects[q.id]?.step ||
          Object.values(j.evening.clubs).some((k) => k.entries.includes(q.id))))
    )
      return no;
    return start(c, { kind: 'evening', action: a.action, personId: p.id }, p, q);
  }
  switch (a.action) {
    case 'crowd':
    case 'visits':
      if (n > 2) return no;
      v[a.action] = n;
      if (a.action === 'visits' && !n) delete v.offers[h.id];
      return ok;
    case 'rehearse': {
      const phrase=collection.byId.get(id)
      if(!phrase || !here(p,l.id) || !canPerform(phrase.scene,p.lifeStage) || p.carriedBy) return no
      if(p.queue.some(a=>a.source!=='autonomy'&&!a.cancelRequested))return fail('Someone is busy or away.')
      play(s,p.id,0,0,12)
      v.poses[p.id].preview=true
      v.poses[p.id].phrase=id
      return ok
    }
    case 'scene':
      if (n >= 100 || !here(p, l.id)) return no;
      play(s, p.id, n, side, 15);
      v.poses[p.id].preview = true;
      return ok;
    case 'birthday': {
      if (!young(p) && !free(c, p, now, now + 100))
        return fail('Choose 100 free minutes outside work or school.');
      if (p.cooldowns['@gather'] > now) return fail('This person already celebrated today.');
      if (
        !here(p, l.id) ||
        v.parties[h.id]?.end > now ||
        (a.flag && (s.settings.aging === 'off' || ageUpProblem({ state: s }, p)))
      )
        return no;
      const guests = [...new Set(a.ids || [])]
        .filter((i) => ref(i) && s.people[i] && free(c, s.people[i], now, now + 100))
        .slice(0, 12);
      const party = (v.parties[h.id] = {
        who: p.id,
        lot: l.id,
        at: now,
        end: now + 100,
        people: guests,
        lit: false,
        stage: p.lifeStage,
        age: !!a.flag,
      });
      p.cooldowns['@gather'] = now + 1440;
      for (const i of guests)
        if (s.people[i].householdId !== h.id) invite(s, s.people[i], l.id, now + 1, party.end, p.id);
      remember(s, '🎂 ' + p.firstName + ' · ' + l.name);
      return ok;
    }
    case 'cancel':
      if (!v.parties[h.id]) return no;
      v.parties[h.id].end = now;
      return ok;
    case 'feeders':
    case 'flowers':
      if (h.homeLotId !== l.id && !publicPlace(l)) return no;
      if (n > 3) return no;
      v[a.action][l.id] = n;
      return ok;
    case 'build':
      if (!publicPlace(l) || v.garden[l.id] || n > 2) return no;
      v.garden[l.id] = { type: n, step: 0, next: now + 720 };
      play(s, p.id, 90);
      return ok;
    case 'install': {
      const b = v.garden[l.id];
      return b && b.step === 5 && publicPlace(l) && furnish(c, l, b) ? ok : no;
    }
    case 'contribute': {
      const b = v.garden[l.id];
      if (!b || b.step >= 5 || !here(p, l.id) || p.cooldowns['@workday'] > now) return no;
      if (b.step === 4 && !furnish(c, l, b)) return fail('Leave some space outside for the project.');
      p.cooldowns['@workday'] = now + 120;
      play(s, p.id, 90 + b.step, 0, 45);
      advance(c, l.id);
      return ok;
    }
    case 'school':
      if ((id && !s.lots[id]?.venueType) || n < 960 || n > 1200) return no;
      v.school = id;
      v.curfew = n;
      return ok;
    case 'market':
      if ((!publicPlace(l) && (placesExist(s) || h.homeLotId !== l.id)) || marketDay(s)) return no;
      v.target = l.id;
      if (a.flag) {
        const day = Math.floor(now / 1440) + (now % 1440 >= 1320 ? 1 : 0);
        if (v.fair.day === day && v.fair.lot) return no;
        v.fair = { lot: l.id, day, people: [], shops: v.fair.shops, sold: 0, last: -1 };
      }
      return ok;
    case 'stall': {
      const shop = j.trades[h.id]?.shops[n];
      if (!shop || ![0, 1, 2, 3, 11].includes(shop.type) || !v.fair.lot) return no;
      const b = branch(shop, Math.floor(now / 1440));
      b.key ??= 'stall:' + h.id + ':' + n + ':' + now;
      const i = v.fair.shops.indexOf(b.key);
      if (i < 0) v.fair.shops.push(b.key);
      else v.fair.shops.splice(i, 1);
      return ok;
    }
    case 'call': {
      const problem=invitationProblem(s,c.db,p,q)
      if(problem)return fail(problem)
      return task(c,[p],'village.call',0,2,undefined,q.id,0,'phone')
    }
    case 'ask':
      if (
        !q ||
        q.householdId === h.id ||
        !free(c, q, now, now + 90) ||
        !here(p, l.id) ||
        !localOrGuest(s,q) || here(q, l.id)
      )
        return no;
      invite(s, q, l.id, now + 1, now + 90, p.id);
      return ok;
    case 'yes':
    case 'no': {
      const o = v.offers[h.id],
        friend = o && s.people[o.guest],
        host = o && s.people[o.who];
      if (!o || !friend || !host || o.until <= now) return no;
      if (a.action === 'no') {
        v.quiet[h.id] = now + 2880;
        delete v.offers[h.id];
        return ok;
      }
      if (
        !here(host, l.id) ||
        (!here(friend, l.id) && !localOrGuest(s,friend)) ||
        !free(c, friend, now, now + 75) ||
        (friend.location.kind === 'offlot' && friend.location.transit)
      )
        return no;
      if (!here(friend, l.id)) invite(s, friend, l.id, now + 1, now + 75, host.id);
      if (o.kind === 1 && !v.loans[host.id]) v.loans[host.id] = friend.id;
      applyRelDelta(s, host.id, friend.id, { friendship: 3 }, now);
      play(s, host.id, 85 + o.kind, 1);
      play(s, friend.id, 85 + o.kind, 0, 18);
      remember(s, host.firstName + ' + ' + friend.firstName + ' · ' + l.name);
      delete v.offers[h.id];
      return ok;
    }
    case 'returnTool':
      if (!v.loans[p.id]) return no;
      delete v.loans[p.id];
      play(s, p.id, 86, 2);
      return ok;
    default:
      return no;
  }
}

// Advance once per simulation minute, irrespective of how often the scene is rendered.
export function villageTick(c: LifeContext) {
  const { s } = c,
    j = s.journal!,
    v = j.village,
    now = s.clock.minutes,
    day = Math.floor(now / 1440),
    time = now % 1440;
  if (v.last >= now) return;
  v.last = now;
  const sky = s.weather?.current || 'clear';
  if ((v.sky === 'rain' || v.sky === 'snow') && sky !== 'rain' && sky !== 'snow') v.clearedAt = now;
  v.sky = sky;
  for (const [id, x] of Object.entries(v.poses)) if (x.at + x.duration <= now) delete v.poses[id];
  for (const [hid, party] of Object.entries(v.parties)) {
    const p = s.people[party.who];
    if (!p || !s.lots[party.lot] || party.end <= now) {
      delete v.parties[hid];
      continue;
    }
    if (!party.lit && party.at + 70 <= now && here(p, party.lot)) {
      party.lit = true;
      if (party.age && p.lifeStage === party.stage && s.settings.aging !== 'off') c.sim.celebrateCake(p.id);
      p.needs.fun = Math.min(100, p.needs.fun + 25);
      for (const q of Object.values(s.people))
        if (q !== p && here(q, party.lot)) applyRelDelta(s, p.id, q.id, { friendship: 5 }, now);
      remember(s, '🎁 ' + p.firstName + ' · ' + s.lots[party.lot].name);
    }
  }
  if (time % 5) return;
  const people = Object.values(s.people),
    out = people.filter(
      (p) => p.householdId !== s.activeHouseholdId && !young(p) &&
        localOrGuest(s, p) && !p.queue.some(a => a.source === 'player' && !a.cancelRequested),
    );
  const venues = Object.values(s.lots).filter(publicPlace);
  const publicNow = venues.filter((l) => lotIsOpen(l, time));
  const present = (p: Person) =>
    p.location.kind === 'lot'
      ? p.location.lotId
      : p.location.place === 'visiting' && !p.location.transit
        ? p.location.lotId
        : '';
  if (time % 30 === 0) {
    for (const p of people) {
      const id = present(p);
      if (!id || !s.lots[id]?.venueType) continue;
      const past = v.favorites[p.id];
      if (!past || (past.lot === id && past.day !== day) || day - past.day > 2)
        v.favorites[p.id] = { lot: id, count: past?.lot === id ? past.count + 1 : 1, day };
    }
    for (const [id, b] of Object.entries(v.garden))
      if (
        s.lots[id] &&
        b.step < 5 &&
        now >= b.next &&
        time >= 480 &&
        time <= 1080 &&
        people.some((p) => present(p) === id)
      )
        advance(c, id);
    if (day % 7 === 5 && time >= 360 && time < 1320 && v.fair.day !== day) {
      const place =
        venues.find((l) => l.id === v.target) || venues.find((l) => l.venueType === 'park') || venues[0];
      if (place) v.fair = { lot: place.id, day, shops: v.fair.shops, sold: 0, last: -1, people: [] };
    }
    if (time === 450 || (time > 450 && time < 600 && v.regulars.day !== day)) {
      const park = venues.find((l) => l.venueType === 'park');
      const pair = out
        .filter(
          (p) => free(c, p, 600 + day * 1440, 810 + day * 1440) && !['child', 'teen'].includes(p.lifeStage),
        )
        .sort((a, b) => a.id.localeCompare(b.id))
        .slice(0, 2);
      if (park && pair.length === 2) {
        const people = pair.map((p) => p.id),
          last = v.regulars;
        const same = last.people.join() === people.join();
        v.regulars = {
          lot: park.id,
          people,
          next: now,
          moves: same ? last.moves : 0,
          day,
          fen: same ? last.fen : undefined,
          lastMove: same ? last.lastMove : undefined,
        };
      }
    }
  }
  const m = v.regulars;
  if (s.lots[m.lot] && m.day === day && time >= 600 && time < 810) {
    if (
      ['rain', 'snow'].includes(s.weather?.current || '') &&
      s.lots[m.lot]?.venueType === 'park' &&
      !Object.keys(s.lots[m.lot].roofs || {}).length
    ) {
      const cafe =
        publicNow.find((l) => l.venueType === 'cafe') || publicNow.find((l) => l.venueType === 'library');
      if (cafe) {
        m.lot = cafe.id;
        remember(s, '♟ → ' + cafe.name);
      }
    }
    if (
      now >= m.next &&
      m.people.length === 2 &&
      m.people.every((id) => s.people[id] && present(s.people[id]) === m.lot)
    ) {
      movePiece(m);
      m.next = now + 15;
    }
  }
  const h = active(s),
    host = s.people[h.memberIds.find((i) => s.people[i] && !young(s.people[i])) || ''];
  if (
    host &&
    v.visits &&
    s.settings.visitors &&
    time === (v.visits === 2 ? 960 : 1020) &&
    (!v.quiet[h.id] || v.quiet[h.id] < now) &&
    (v.visits === 2 || day % 2 === 0)
  ) {
    const candidates = out.filter((p) => free(c, p, now, now + 150) && p.lifeStage !== 'child');
    const friend = candidates.sort(
      (a, b) => peekRel(s, host.id, b.id).friendship - peekRel(s, host.id, a.id).friendship,
    )[0];
    if (friend) {
      v.offers[h.id] = {
        guest: friend.id,
        who: host.id,
        kind: v.loans[host.id] ? 2 : Math.floor(day / 2) % 3,
        until: now + 120,
      };
      note(c, '✉ ' + friend.firstName + ' → ' + host.firstName, host.id);
    }
  }
  const f = marketDay(s);
  if (f) {
    for (const p of people)
      if (present(p) === f.lot && !f.people.includes(p.id) && f.people.length < 40) f.people.push(p.id);
    if (
      time % 60 === 0 &&
      f.last !== now &&
      time >= 600 &&
      time < 1200 &&
      people.some((p) => present(p) === f.lot)
    ) {
      f.last = now;
      for (const [hid, t] of Object.entries(j.trades))
        for (const shop of t.shops) {
          const b = shop.branch;
          if (
            !b?.key ||
            !f.shops.includes(b.key) ||
            !running(shop, now) ||
            shop.stock <= shop.order ||
            !s.households[hid]
          )
            continue;
          if (b.cash === undefined) {
            if (!transact(s, c.events, hid, shop.price * 100, 'family', shop.name).ok) continue;
          } else b.cash += shop.price;
          shop.sales++;
          shop.stock--;
          f.sold++;
          settled(shop, shop.price, day);
          remember(s, '✓ ' + shop.name + ' · +' + shop.price);
        }
    }
  }
}
