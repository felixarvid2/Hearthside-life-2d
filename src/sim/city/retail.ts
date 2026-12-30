import {booked} from './commitments'
// An open shop is a place, not a second list of people to draw. A sale
// requires one available clerk and one paying household, both at the till.
import type { Person, Lot } from '../../core/types';
import type { Tile } from '../../core/nav';
import { type SimCtx, hashString, setAnim } from '../context';
import { postOf, bodyOf, type Post } from '../../world/city/body';
import { position, poseOf } from '../../world/free/pose';
import { dist } from '../../world/free/math';
import { transact, isProcessed } from '../../core/state';
import { formatClock } from '../../core/clock';
import { type Branch, settled, running, durations, route } from '../../life/branches';
import type { Shop } from '../../life/enterprise';
import { planPassage, attach, passageFor } from './connections';
import { beginPost, leavePost, aimAt, nearby } from './duty';
import { streetMode, localOrGuest, placeResidents, neighbourTrip } from './residents';
import { takeOffLot } from '../places';
import { insertAction, makeAction } from '../queue';
import { cell } from '../cafeTraffic';
import { shiftOn } from '../careers';
import { schoolDayOn } from '../school';
import { applyRelDelta } from '../relationships';
import { addSkillXp } from '../skills';

type Visitor = NonNullable<Branch['customers']>[number];
type Clerk = NonNullable<Branch['clerks']>[number];
type Room = { x: Shop; b: Branch; lot: Lot; house: string; key: string; day: number };
type Duties = { held: Set<string>; present: Set<string>; booked: Set<string> };

function available(ctx: SimCtx, p: Person, duties: Duties, minutes: number) {
  const s = ctx.state;
  if (
    !p ||
    !p.isNpc || booked(s,p,minutes) ||
    !s.households[p.householdId]?.homeLotId ||
    !localOrGuest(s, p) ||
    p.carriedBy ||
    Object.values(s.people).some((q) => q.carriedBy === p.id) ||
    duties.held.has(p.id) ||
    duties.present.has(p.id) ||
    p.queue.some((a) => a.source !== 'autonomy' && !a.cancelRequested)
  )
    return false;
  if (
    s.schedule.some(
      (e) =>
        e.personId === p.id &&
        (e.kind === 'visitLeave' || (e.kind === 'visitArrive' && e.at <= ctx.now + minutes)),
    )
  )
    return false;
  if (s.journal?.family.stays.some((g) => g.child === p.id && g.here)) return false;
  return !onDuty(ctx, p, minutes);
}
function onDuty(ctx: SimCtx, p: Person, minutes: number) {
  const today = Math.floor(ctx.now / 1440);
  for (let day = today - 1; day <= today + 1; day++) {
    for (const w of [shiftOn(ctx.content, p, day), schoolDayOn(ctx.content, p, day)]) {
      if (w && w.start <= ctx.now + minutes && w.end > ctx.now && !isProcessed(ctx.state, w.occurrence))
        return true;
    }
  }
  return false;
}
function send(ctx: SimCtx, p: Person, lot: Lot, type: 'shop' | 'customer') {
  const loc = p.location,
    from = loc.lotId ?? ctx.state.households[p.householdId].homeLotId;
  if (!from || loc.kind !== 'lot') return;
  if (from === lot.id) {
    takeOffLot(ctx, p, { kind: 'offlot', place: 'errand', since: ctx.now, until: null, lotId: lot.id });
    beginPost(ctx, p, lot, type, loc);
    return ctx.now;
  }
  const trip = planPassage(ctx, {
    id: 'retail:' + p.id + ':' + ctx.now,
    people: [p.id],
    start: ctx.now,
    from,
    to: lot.id,
    exact: loc,
    mode: streetMode(ctx.state, p, from, lot.id),
    purpose: 'retail',
    fast: true,
  });
  if (!trip) return;
  trip.appointment = type;
  takeOffLot(ctx, p, { kind: 'offlot', place: 'errand', lotId: lot.id, since: ctx.now, until: trip.end });
  attach(ctx.state, trip);
  return trip.end;
}
function headOut(ctx: SimCtx, p: Person) {
  const d = leavePost(ctx, p);
  if (!d) return;
  const home = ctx.state.households[p.householdId]?.homeLotId;
  if (home && home !== d.lotId && neighbourTrip(ctx, p, d.lotId, home, 'home', d)) return;
  const lot = ctx.state.lots[d.lotId];
  if (lot) {
    p.location = {
      kind: 'lot',
      lotId: d.lotId,
      level: d.level,
      x: d.x,
      z: d.z,
      facing: d.facing,
      posture: 'standing',
    };
    setAnim(p, 'idle', ctx.now);
  } else if (home && ctx.state.lots[home]) placeResidents(ctx, ctx.state.lots[home], [p], true);
}
function assigned(ctx: SimCtx, room: Room, id: string, type: Post['type']) {
  const p = ctx.state.people[id];
  if (!p || p.location.lotId !== room.lot.id) return false;
  const r = passageFor(ctx.state, id);
  return postOf(p)?.type === type || (r?.purpose === 'retail' && r.appointment === type);
}
function bookTeam(ctx: SimCtx, room: Room, duties: Duties) {
  const { x, b, lot, key, day } = room,
    { state: s, now } = ctx;
  const hired = (b.crew ?? []).filter(Boolean).slice(0, x.staff);
  if (b.deputy && b.trial && b.trial > now && !hired.includes(b.deputy)) hired.push(b.deputy);
  const size = Math.max(x.staff, hired.length);
  const team = (b.clerks = (b.clerks ?? [])
    .filter(
      (v) =>
        assigned(ctx, room, v.id, 'shop') &&
        !onDuty(ctx, s.people[v.id], 32) &&
        (!hired.length || hired.includes(v.id)),
    )
    .slice(0, size));
  for (const [i, w] of team.entries()) {
    duties.present.add(w.id);
    w.till = i === 1 && b.second && lot.objects[b.second] ? b.second : b.station[3];
  }
  if (team.length < size && (now % 5 === 0 || !team.length)) {
    const candidates = hired.length
      ? hired.map((id) => s.people[id]).filter(Boolean)
      : Object.values(s.people)
          .filter((p) => !duties.booked.has(p.id) && ['adult', 'youngAdult', 'elder'].includes(p.lifeStage))
          .sort(
            (a, b) => hashString(key + day + ' roster ' + a.id) - hashString(key + day + ' roster ' + b.id),
          );
    for (const p of candidates) {
      if (p.householdId === room.house || !available(ctx, p, duties, 75) || !s.lots[lot.id]) continue;

      const at = send(ctx, p, lot, 'shop');
      if (at === undefined) continue;
      const till = team.length === 1 && b.second && lot.objects[b.second] ? b.second : b.station[3];
      team.push({ id: p.id, till, since: now });
      duties.present.add(p.id);
      if (team.length === size) break;
    }
  }
  // The owner may explicitly cover a shift. Move the actual controllable
  // person to the register, while preserving any player-ordered actions.
  const cover = [b.temp, ...hired]
    .filter((id): id is string => !!id)
    .map((id) => s.people[id])
    .find((p) => p && !p.isNpc && p.location.kind === 'lot' && p.location.lotId === lot.id);
  return { team, cover };
}
function receipt(ctx: SimCtx, room: Room, amount: number, ref: string) {
  const { x, b, house, day } = room;
  const occ = 'till:' + room.key + ':' + ref;
  if (isProcessed(ctx.state, 'money:' + occ)) return false;
  if (b.cash !== undefined) b.cash += amount;
  else if (
    !transact(ctx.state, ctx.events, house, amount * 100, 'family', x.name, {
      occurrence: occ,
      allowDebt: true,
    }).ok
  )
    return false;
  settled(x, amount, day);
  return true;
}
function payClerk(ctx: SimCtx, room: Room, p: Person, w: Clerk) {
  if (w.paid === room.day) return;
  const { x, b, day } = room;
  w.paid = day;
  const receiptId = 'staff:' + room.key + ':' + day + ':' + p.id;
  if (isProcessed(ctx.state, 'money:' + receiptId)) return;
  if (receipt(ctx, room, -b.wage, receiptId)) {
    transact(ctx.state, ctx.events, p.householdId, b.wage * 100, 'wage', x.name, { occurrence: receiptId });
    b.paid = day;
  }
}
function counter(ctx: SimCtx, room: Room, till: string) {
  const { lot } = room,
    obj = lot.objects[till];
  const def = obj && ctx.content.objects[obj.defId];
  if (!def || obj.condition.broken) return;
  const pose = poseOf(obj, def.footprint);
  const seats = ctx.nav.standTilesNear(lot.id, till).slice();
  const pos = { x: pose.x, z: pose.z };
  const front =
    room.b.customers?.find((u) => u.till === till && !u.paid)?.walk.at(-1) ??
    (room.b.second === till ? seats[0] : room.b.path.at(-1));
  // A register against a wall often has a single standing slot. The
  // second person takes a neighbour on the same side of the counter.
  if (front) {
    const seen = new Set(seats.map((p) => cell(p)));
    for (const a of nearby(ctx, lot, front, 1)) {
      if (seen.has(cell(a)) || !ctx.nav.canStep(lot.id, obj.level, front, a)) continue;
      if (dist(position(a), pos) > 2.1) continue;
      seats.push(a);
      seen.add(cell(a));
    }
  }
  const back = seats.slice().sort((a, b) => (front ? dist(b, front) - dist(a, front) : a.z - b.z));
  return { till, pose: pos, level: obj.level, back, front, seats };
}
type Till = NonNullable<ReturnType<typeof counter>>;
function staff(ctx: SimCtx, room: Room, desk: Till, w: Clerk, rank: number) {
  const p = ctx.state.people[w.id];
  const d = postOf(p);
  if (!d || d.rise) return;
  const { x, b, lot } = room;
  const duty = b.crew?.indexOf(p.id) ?? -1;
  const rest = (b.rest ?? 0) > ctx.now;
  const oven = duty === 1 && b.station[1] && lot.objects[b.station[1]];
  const rentals = duty === 2 && !!b.returns.length;
  const cycle = Math.floor((ctx.now - w.since) / 75);
  const prep =
    oven && !oven.condition.broken && (rank > 0 || (!b.customers?.length && (ctx.now - w.since) % 75 < 40));
  if (rest || prep || (rentals && rank > 0)) {
    const key = rest ? 'break' : prep ? 'oven:' + cycle : 'rentals';
    if (key !== d.key) {
      const look = desk.pose;
      const aim = {
        key,
        activity: 'shop.' + (rest ? 'rest' : prep ? 'oven' : 'rental'),
        look,
        until: ctx.now + 45,
      };
      if (
        prep &&
        !rest &&
        oven &&
        aimAt(ctx, p, d, { ...aim, look: undefined, gesture: 'cook', tool: oven.id })
      )
        return;
      const center = desk.front;
      if (
        center &&
        aimAt(ctx, p, d, {
          ...aim,
          gesture: rest ? 'eat' : 'kneelFix',
          goals: nearby(ctx, lot, center, 4).filter((t) => dist(t, center) >= 2.8),
        })
      )
        return;
    } else if (d.reached !== undefined) {
      payClerk(ctx, room, p, w);
      if (!rest) {
        if (prep) addSkillXp(ctx, p, 'baking', 0.18);
        if (rentals && ctx.now - d.reached > 8 && ctx.now % 10 === 0) {
          const r = b.returns.find((q) => !q.tended);
          if (r) r.tended = true;
        }
      }
    }
    return;
  }
  const key = 'cashier:' + desk.till + ':' + rank;
  if (d.key !== key) {
    const target = desk.back[rank % Math.max(1, desk.back.length)];
    const aim = {
      key,
      activity: 'shop.till',
      look: desk.pose,
      gesture: 'interact' as const,
      until: ctx.now + 600,
    };
    if (target && aimAt(ctx, p, d, { ...aim, goals: [target] })) return;
    if (!aimAt(ctx, p, d, { ...aim, goals: desk.back }) && desk.front)
      aimAt(ctx, p, d, { ...aim, goals: nearby(ctx, room.lot, desk.front, 1) });
    return;
  }
  if (d.reached === undefined || d.level !== desk.level || dist(d, desk.pose) > 3.6) return;
  payClerk(ctx, room, p, w);
  return p;
}
function coverCounter(ctx: SimCtx, room: Room, desk: Till, p?: Person) {
  if (!p || p.location.kind !== 'lot' || p.location.lotId !== room.lot.id || p.queue.length) return;
  if (p.location.level === desk.level && dist(p.location, desk.pose) <= 2.2) return p;
  const at = desk.back[0];
  if (at && room.b.temp === p.id && ctx.now % 5 === 0)
    insertAction(
      ctx,
      p,
      makeAction(
        ctx,
        p,
        {
          interactionId: 'goHere',
          target: { kind: 'tile', x: at.x, z: at.z, at: at.at, level: at.level ?? desk.level },
        },
        'schedule',
      ),
    );
}
function welcome(ctx: SimCtx, room: Room, duties: Duties, tills: Till[]) {
  const { b, x, day } = room,
    guests = b.customers!;
  const { state: s, now } = ctx;
  const wanted = Math.min(
    6 - guests.length,
    x.stock - x.order - guests.filter((g) => !g.paid).length,
    x.ad > day ? 4 : 2,
  );
  if (wanted <= 0 || x.last > now || !b.path.length || !tills.length) return;
  const options = Object.values(s.people).filter(
    (p) =>
      p.householdId !== room.house &&
      ['youngAdult', 'adult', 'elder'].includes(p.lifeStage) &&
      s.households[p.householdId]?.funds >= x.price * 100 &&
      !duties.booked.has(p.id) &&
      available(ctx, p, duties, 95),
  );
  const round = Math.floor(now / 30);
  options.sort((a, b) => hashString(round + ' shop ' + a.id) - hashString(round + ' shop ' + b.id));
  let count = 0;
  for (const p of options) {
    const lane = tills[(count + round) % tills.length],
      till = lane.till;
    const walk = route(room.lot, ctx.content, till);
    if (!walk.length) continue;
    const at = send(ctx, p, room.lot, 'customer');
    if (at === undefined) continue;
    const position = Math.ceil(at);
    guests.push({
      id: p.id,
      till,
      walk,
      at: position,
      end: position + 45 + guests.filter((g) => g.till === till && !g.paid).length * 6,
      paid: false,
    });
    duties.present.add(p.id);
    if (++count >= wanted) break;
  }
}

function purchase(ctx: SimCtx, room: Room, g: Visitor, buyer: Person, d: Post, seller: Person) {
  const { x, b } = room,
    { state: s, now } = ctx;
  if (g.paid || x.stock <= x.order || x.last > now || !route(room.lot, ctx.content, g.till).length) return;
  const fee = x.price * (x.type === 9 ? 7 : 1) + (b.coffee ? 8 : 0);
  if (x.price > 40 + x.quality * 12 || s.households[buyer.householdId]?.funds < 100 * fee) {
    g.end = now + 1;
    return;
  }
  const id = 'receipt:' + room.key + ':' + buyer.id + ':' + g.at;
  if (!transact(s, ctx.events, buyer.householdId, -fee * 100, 'family', x.name, { occurrence: id }).ok)
    return;
  if (x.type === 9 && s.journal) s.journal.coast.busy = now + 10080;
  g.paid = true;
  x.stock--;
  if (durations[x.type]) b.returns.push({ amount: x.price, end: now + durations[x.type], tended: false });
  else {
    x.sales++;
    receipt(ctx, room, x.price, id);
  }
  if (b.coffee) {
    b.coffee--;
    receipt(ctx, room, 8, id + ':coffee');
  }
  x.history.unshift('✓ ' + formatClock(now) + ' · ' + buyer.firstName + ' · ' + fee);
  x.history.length = Math.min(7, x.history.length);
  g.end = now + (x.type === 12 ? 60 : [1, 2].includes(x.type) ? 16 : 4);
  const pair = bodyOf(seller);
  if (pair && pair.level === d.level) {
    d.facing = Math.atan2(pair.x - d.x, pair.z - d.z);
    pair.facing = Math.atan2(d.x - pair.x, d.z - pair.z);
  }
  applyRelDelta(s, buyer.id, seller.id, { familiarity: 1, friendship: 0.5 }, now);
  applyRelDelta(s, seller.id, buyer.id, { familiarity: 1, friendship: 0.5 }, now);
  addSkillXp(ctx, seller, 'charisma', 2);
  if (x.type === 3) buyer.needs.hunger = Math.min(100, buyer.needs.hunger + 18);
  if ([5, 7, 11, 12].includes(x.type)) buyer.needs.fun = Math.min(100, buyer.needs.fun + 12);
  setAnim(seller, 'agree', now);
}
function visit(ctx: SimCtx, room: Room, desk: Till, g: Visitor, rank: number, seller?: Person) {
  const p = ctx.state.people[g.id],
    d = postOf(p);
  if (!d || d.rise || d.type !== 'customer') return;
  const key = (g.paid ? 'served' : rank === 0 ? 'pay' : 'queue' + rank) + ':' + desk.till;
  if (d.key !== key) {
    const food = [1, 2].includes(room.x.type),
      game = room.x.type === 12;
    const activity = g.paid
      ? game
        ? 'shop.pool'
        : food
          ? 'shop.meal'
          : 'shop.bag'
      : rank === 0
        ? 'shop.purchase'
        : 'shop.browse';
    const gesture = g.paid ? (game ? 'interact' : food ? 'eat' : 'carry') : rank === 0 ? 'talk' : 'idle';
    const stop = g.walk[Math.max(0, g.walk.length - 1 - 2 * rank)] ?? desk.front;
    if (!stop) return;
    const move = (goals: Tile[]) =>
      aimAt(ctx, p, d, { key, activity, gesture, look: desk.pose, goals, until: g.end });
    if (g.paid) {
      if (game && move(desk.seats)) return;
      const side = nearby(ctx, room.lot, stop, 3).filter(
        (a) => dist(a, stop) > 1.4 && !g.walk.some((t) => cell(t) === cell(a)),
      );
      if (move(side)) return;
    }
    if (!move([stop]) && !move(rank === 0 ? desk.seats : nearby(ctx, room.lot, stop, 1))) return;
    return;
  }
  if (d.reached === undefined || d.level !== desk.level) return;
  if (g.paid) {
    if (d.activity === 'shop.meal') p.needs.hunger = Math.min(100, p.needs.hunger + 6);
    if (d.activity === 'shop.pool') p.needs.fun = Math.min(100, p.needs.fun + 1);
    return;
  }
  if (rank === 0 && seller && ctx.now >= Math.max(g.at, d.reached) + 2 && dist(d, desk.pose) <= 3) {
    purchase(ctx, room, g, p, d, seller);
  }
}
function trading(ctx: SimCtx, room: Room, duties: Duties) {
  const { x, b, lot } = room,
    { state: s, now } = ctx;
  if (!running(x, now) || !lot.objects[b.station[3]] || lot.objects[b.station[3]].condition.broken) {
    b.clerks = [];
    b.customers = [];
    return;
  }
  const guests = (b.customers = (b.customers ?? []).filter(
    (g) =>
      g.end > now &&
      assigned(ctx, room, g.id, 'customer') &&
      g.till &&
      (g.till === b.station[3] || g.till === b.second) &&
      !!lot.objects[g.till] &&
      !onDuty(ctx, s.people[g.id], 26),
  ));
  for (const g of guests) duties.present.add(g.id);
  const { team, cover } = bookTeam(ctx, room, duties);
  const desks: Till[] = [],
    clerks = new Map<string, Person>();
  const rest = (b.rest ?? 0) > now;
  for (const id of [b.station[3], b.second]) {
    const desk = id && counter(ctx, room, id);
    if (!desk) continue;
    const roster = team.filter((v) => v.till === id);
    let seller = coverCounter(ctx, room, desk, cover);
    for (const [rank, w] of roster.entries()) {
      const worker = staff(ctx, room, desk, w, rank);
      if (!rest && !seller) seller = worker;
    }
    if (seller) clerks.set(desk.till, seller);
    if (id === b.station[3] || roster.length || guests.some((g) => g.till === id)) desks.push(desk);
  }
  const conflict =
    x.type === 9 && (!s.journal?.coast.owners.includes(room.house) || s.journal.coast.busy > now);
  if (!rest && !conflict && now % 30 === 0 && (team.length || cover) && x.stock > x.order)
    welcome(
      ctx,
      room,
      duties,
      desks.filter((t) => team.some((g) => g.till === t.till) || clerks.has(t.till)),
    );
  for (const desk of desks) {
    let rank = 0;
    for (const g of guests.filter((g) => g.till === desk.till).sort((a, b) => a.at - b.at)) {
      if (!assigned(ctx, room, g.id, 'customer')) continue;
      visit(ctx, room, desk, g, g.paid ? 0 : rank++, conflict ? undefined : clerks.get(desk.till));
    }
  }
}
export function runRetail(ctx: SimCtx) {
  const { state: s, now } = ctx;
  const rooms: Room[] = [];
  const duties: Duties = { held: new Set(), present: new Set(), booked: new Set() };
  for (const [house, record] of Object.entries(s.journal?.trades ?? {})) {
    if (!s.households[house]) continue;
    for (const [index, x] of record.shops.entries()) {
      const b = x.branch;
      if (!b?.station[3] || !s.lots[b.lot]) continue;
      for (const id of b.crew ?? []) if (id) duties.booked.add(id);
      rooms.push({ x, b, house, lot: s.lots[b.lot], key: house + ':' + index, day: Math.floor(now / 1440) });
    }
  }
  for (const v of Object.values(s.journal?.arc.cafes ?? {}))
    for (const cafe of v) {
      for (const p of cafe.staff) duties.held.add(p);
      for (const tab of cafe.tabs) duties.held.add(tab.guest);
    }
  for (const room of rooms) trading(ctx, room, duties);
  for (const p of Object.values(s.people)) {
    const d = postOf(p);
    if (!d || duties.present.has(p.id) || d.rise) continue;
    if (d.type === 'customer' || d.type === 'shop') headOut(ctx, p);
  }
}
