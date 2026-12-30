import {position} from '../world/free/pose'
import {privateSpace} from './square/privacy'
import {livesHere} from '../sim/city/residents';
import {passageFor} from '../sim/city/connections';
import { arrived, available, cafePosition, dining } from './cafePeople';
import { hashString } from '../sim/context';
import { createLot } from '../world/lots';
import { ensureLotBuilt } from '../world/lotBuilders';
import { buyObject } from '../building/commands';
import { planSell } from '../building/plans';
import { note } from './shared';
import { ingredients } from './produce';
import { freshness } from './arc';
import type { WorldState, Person } from '../core/types';

import type { Tile } from '../core/nav';
import type { Lot } from '../core/types';
import { stairLinks } from '../world/levels';
import { cell, floorNode, sameCell,reached } from '../sim/cafeTraffic';
import { computeRooms, type Room } from '../world/rooms';
import { transact } from '../core/state';
import { isAdult } from '../core/relations';
import { applyRelDelta, peekRel } from '../sim/relationships';

import { type LifeContext, active, atHome, ok, fail } from './shared';
import {
  household,
  profile,
  subtotal,
  duration,
  taught,
  takePortion,
  type Cafe,
  type Tab,
  type ArcAction,
} from './arc';
import { log } from './year';
import { play } from './village';
export {roomAddress as roomCode} from '../world/rooms';
import {roomAddress as roomCode} from '../world/rooms';
// Legacy specialisations keep their first point when an older world is opened.
export const perks = (v: Cafe) => [1, 2, 3].map((k, i) => v.perks?.[i] ?? Number(v.perk === k));
export const freePoints = (v: Cafe) =>
  Math.max(0, Math.floor(v.stars / 10) - perks(v).reduce((n, k) => n + k, 0));
export const poolRoom = (v: Cafe) => v.activity.split('+').includes('pool');
export const teaching = (v: Cafe) => v.activity.split('+').includes('class');
export const kitchen = (v: Cafe) => v.activity === 'pool' || v.activity.split('+').includes('cafe');
export function meets(v: Cafe, p: Person) {
  return (
    (!v.trait || p.traits.includes(v.trait)) &&
    (!v.interest || (p.skills[v.interest]?.level || 0) >= 1) &&
    p.lifeStage !== 'baby' &&
    p.lifeStage !== 'toddler' &&
    (v.audience === 'all' || (v.audience === 'adult' && isAdult(p)) || p.lifeStage === v.audience)
  );
}
// Unenclosed upper storeys and dug cellars have usable floor even when
// the room detector marks the surrounding void as outdoors.
export function cafeRooms(lot: Lot) {
  return Array.from({ length: lot.levels }, (_, level) =>
    computeRooms(lot, level).flatMap((r) => {
      if (!level || !r.outdoor) return [r];
      const tiles = r.tiles.filter((t) => lot.floors[cell(t, level)]);
      return tiles.length ? [{ ...r, tiles, outdoor: false }] : [];
    }),
  ).flat();
}
export function publicVenue(s: WorldState, v: Cafe) {
  const lot = s.lots[s.activeLotId];
  if (poolRoom(v))
    return Object.values(lot.objects).some(
      (o) => o.defId === 'billiard-table' && (!v.zones?.[cell(o)] || v.zones[cell(o)] === 'open'),
    );
  return cafeRooms(lot).some((r) => !r.outdoor && (!v.rooms[roomCode(r)] || v.rooms[roomCode(r)] === 'open'));
}
function landings(c: LifeContext) {
  const lot = c.s.lots[c.s.activeLotId];
  return new Set(stairLinks(lot, c.db).flatMap((l) => [cell(l.foot, l.level), cell(l.head, l.level + 1)]));
}
export function customerPath(
  c: LifeContext,
  v: Cafe,
  omit?: Tab,
  from?: Tile,
  guest = omit?.guest || '',
  floor = omit?.floor,
) {
  const { s } = c,
    lot = s.lots[s.activeLotId],
    nav = c.sim.nav;
  const blocked = new Set(Object.keys(v.zones || {}).filter((k) => v.zones![k] !== 'open'));
  const privacy=privateSpace(s,s.people[guest],lot,nav)
  for(const k of privacy?.blocked??[])blocked.add(k)
  const targets: Tile[] = [];
  const accepts = (t: { level?: number }) => floor === undefined || (t.level ?? 0) === floor;
  for (const r of cafeRooms(lot)) {
    const closed = ['private', 'staff'].includes(v.rooms[roomCode(r)]);
    for (const t of r.tiles) {
      if (closed) blocked.add(cell(t, r.level));
      else if (!r.outdoor && accepts(r)) targets.push({ ...t, level: r.level });
    }
  }
  if (blocked.has(cell(lot.entry))) return;
  const busy = landings(c);
  busy.add(cell(lot.entry));
  for (const shop of s.journal!.arc.cafes[s.activeHouseholdId] || []) {
    if ((shop.lot || active(s).homeLotId) !== lot.id) continue;
    for (const t of shop.tabs) {
      const d = t.walk?.at(-1);
      if (t !== omit && t.paused === undefined && d) busy.add(cell(d));
    }
  }
  for (const p of Object.values(s.people)) {
    const loc = p.location;
    if (p.id !== guest && loc.kind === 'lot' && loc.lotId === lot.id && loc.posture !== 'walking')
      busy.add(cell(loc));
  }
  const walkable=(t:Tile)=>t.at?nav.isClear?.(lot.id,t.level??0,t.at)??nav.isWalkable(lot.id,t.level??0,t.x,t.z):nav.isWalkable(lot.id,t.level??0,t.x,t.z)
  const free = (t: Tile) =>
    accepts(t) &&
    !busy.has(cell(t)) &&
    !blocked.has(cell(t)) &&
    walkable(t);
  const start =
    from && walkable(from) && !blocked.has(cell(from))
      ? from
      : lot.entry;
  const groups: Tile[][] = [];
  const objects = Object.values(lot.objects).filter((o) => accepts(o) && !blocked.has(cell(o)));
  if (poolRoom(v)) {
    const tables = objects
      .filter((o) => o.defId === 'billiard-table')
      .map((o) => {
        const near = nav.standTilesNear(lot.id, o.id);
        const count = v.tabs.filter(
          (t) => t !== omit && t.paused === undefined && near.some((k) => sameCell(k, t.walk?.at(-1))),
        ).length;
        return { near, priority: count === 1 ? 0 : count === 0 ? 1 : 2 };
      });
    groups.push(...tables.sort((a, b) => a.priority - b.priority).map((t) => t.near));
  } else {
    if (kitchen(v)) {
      groups.push(dining(c, guest, blocked).map((d) => d.slot.approach));
      groups.push(
        objects
          .filter((o) => o.defId.startsWith('table-dining'))
          .flatMap((o) => nav.standTilesNear(lot.id, o.id)),
      );
    }
    groups.push(targets);
  }
  for (const group of groups) {
    const goals = group.filter(free).map((t) => floorNode(t));
    if (!goals.length) continue;
    const route = nav.findPath(lot.id, start.level ?? 0, start, goals, { blocked,access:privacy?.access });
    if (route) return [start, ...route].map((t) => floorNode(t, start.level ?? 0));
  }
}
function order(c: LifeContext, v: Cafe, t: Tab) {
  const lot = c.s.lots[c.s.activeLotId],
    dest = t.walk?.at(-1);
  if (!kitchen(v) || !dest) return;
  t.table =
    dining(c, t.guest, new Set()).find((d) => reached(dest,d.slot.approach))?.table ??
    Object.values(lot.objects).find(
      (o) =>
        o.defId.startsWith('table-dining') &&
        c.sim.nav.standTilesNear(lot.id, o.id).some((k) => sameCell(k, dest)),
    )?.id;
  if (t.requested !== undefined) return;
  const options = Array.from(
    new Set(
      (household(c.s).batches || [])
        .filter(
          (b) =>
            b.left &&
            !b.reserved &&
            b.expires > c.s.clock.minutes &&
            (!v.menu?.length || v.menu.includes(b.flavour)),
        )
        .map((b) => b.flavour),
    ),
  );
  if (options.length)
    t.requested =
      options[Array.from(t.guest).reduce((a, ch) => a + ch.charCodeAt(0), v.closed) % options.length];
}
export function earnSkill(c: LifeContext, p: Person, id: string, xp: number) {
  c.sim.practice(p, id, xp);
}
export function endLesson(c: LifeContext, t: Tab) {
  if (t.lesson === undefined){delete t.teacher; return}
  const guest = c.s.people[t.guest],
    teacher = c.s.people[t.teacher || ''],
    mins = taught(t, c.s.clock.minutes);
  if (guest && teacher && mins > 0) {
    const skill = t.subject || 'cooking';
    earnSkill(c, guest, skill, ((5 + (teacher.skills[skill]?.level || 1) * 3) * mins) / 30);
    t.items += Math.floor(50 * mins);
    t.served++;
  }
  delete t.lesson;
  delete t.teacher;
}
// Each employee has one job and one working window across this household's venues.
export const shiftWindows = [
  [0, 24],
  [6, 14],
  [14, 22],
  [22, 6],
] as const;
export function onShift(s: WorldState, id: string) {
  const slot = s.journal!.arc.people[id]?.score.shift || 0;
  const [start, end] = shiftWindows[slot] || shiftWindows[0],
    hour = (s.clock.minutes % 1440) / 60;
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}
export function runStaff(c: LifeContext, v: Cafe) {
  const { s } = c;
  if (!v.tabs.some((x) => x.paused === undefined)) return;
  const owner = s.households[s.activeHouseholdId];
  for (const id of v.staff) {
    if (!onShift(s, id) || !s.people[id]) continue;
    const employee = s.people[id],
      b = profile(s, employee);
    if (b.score.breakUntil > s.clock.minutes) continue;
    if (b.score.workload >= 5) {
      b.score.workload = 0;
      b.score.breakUntil = s.clock.minutes + 30;
      log(s, employee, 'Tar rast', 'On break');
      continue;
    }
    const h = household(s),
      route = v.routes?.[id];
    if (!route || route.job === 4 || !arrived(employee, route.path)) continue;
    if (route.job === 3) {
      const guest = v.tabs.find((t) => t.guest === route.target && !t.welcomed && t.paused === undefined);
      if (!guest || !arrived(s.people[guest.guest], guest.walk)) continue;
      guest.welcomed = true;
      applyRelDelta(s, id, guest.guest, { friendship: 2 + perks(v)[0] }, s.clock.minutes);
    } else if (route.job === 1) {
      const stock = s.journal!.trades[owner.id];
      if (
        !kitchen(v) ||
        !(stock?.produce >= 2) ||
        (h.batches || []).filter((x) => !x.reserved).reduce((sum, x) => sum + x.left, 0) > 2 ||
        !Object.values(s.lots[s.activeLotId].objects).some((o) => /stove|oven/.test(o.defId))
      )
        continue;
      const supply = ingredients(s, owner.id, 2)!;
      (h.batches ??= []).push({
        flavour: 0,
        expires: s.clock.minutes + 2880 + 240 * supply.quality,
        left: 4,
        quality: supply.quality,
        crop: supply.id,
      });
      h.batches.sort((a, b) => a.expires - b.expires);
      freshness(h, s.clock.minutes);
      earnSkill(c, employee, 'cooking', 10);
    } else if (route.job === 2) {
      const plate = route.plate && s.items[route.plate];
      const sink = s.lots[s.activeLotId].objects[route.target];
      if (
        !plate ||
        !sink ||
        employee.location.kind !== 'lot' ||
        employee.location.level !== sink.level ||
        !freePlate(s, plate)
      )
        continue;
      delete s.items[plate.id];
      c.events.emit({ type: 'item.changed', itemId: plate.id, lotId: plate.lotId });
    } else {
      const t = v.tabs.find(
        (t) =>
          t.guest === route.target &&
          !t.served &&
          t.paused === undefined &&
          t.lesson === undefined &&
          arrived(s.people[t.guest], t.walk),
      );
      if (!t || !serve(c, v, t, employee).ok) continue;
    }
    b.score.workload = (b.score.workload || 0) + 1;
    if (owner.memberIds.length)
      applyRelDelta(s, id, owner.memberIds[0], { friendship: v.tabs.length > 5 ? -2 : 1 }, s.clock.minutes);
  }
}
function settle(c: LifeContext, v: Cafe, t: Tab, p: Person) {
  const { s } = c,
    now = s.clock.minutes,
    guest = s.people[t.guest];
  if (!guest || !v.tabs.includes(t)) return fail('Choose a customer.');
  const minutes = duration(t, now);
  if (minutes < 5) return fail('Allow five minutes for the visit.');
  endLesson(c, t);
  const history = profile(s, guest),
    key = 'price.' + p.householdId + '.' + s.journal!.arc.cafes[p.householdId].indexOf(v);
  const expensive = history.score[key] !== undefined && history.score[key] < t.entry + t.rate;
  const rating = Math.max(
    1,
    Math.min(
      5,
      2 +
        t.served +
        (t.welcomed ? 1 : 0) +
        (t.won ? 1 : 0) +
        (v.staff.some((id) => onShift(s, id)) ? 1 : 0) +
        Math.min(1, perks(v)[1]) -
        (minutes > 90 ? 1 : 0) -
        (expensive || t.rate + t.entry > 50 ? 1 : 0),
    ),
  );
  // Display purchases were already paid for when ownership changed hands.
  const prepaid = t.prepaid || 0;
  const bill = Math.max(0, subtotal(t, now) - prepaid);
  const customer = s.households[guest.householdId];
  const paid = customer ? Math.min(bill, Math.max(0, customer.funds)) : bill;
  const gross = paid + prepaid;
  const wages = Math.round(t.wages || 0);
  const net = gross - wages;
  const pay = v.independent
    ? ok
    : transact(
        s,
        c.events,
        p.householdId,
        net,
        net >= 0 ? 'sale' : 'wage',
        v.name + ' · ' + guest.firstName,
        { allowDebt: true },
      );
  if (!pay.ok) return fail(pay.reason);
  if (customer && paid) transact(s, c.events, customer.id, -paid, 'bill', v.name);
  if (v.independent) v.ledger = (v.ledger || 0) + net;
  if (v.match?.players.includes(t.guest)) v.match = v.moreMatches?.shift();
  if (v.moreMatches) v.moreMatches = v.moreMatches.filter((m) => !m.players.includes(t.guest));
  history.score[key] = t.entry + t.rate;
  history.score.lastCafe = now;
  history.score['review.' + key] = rating;
  if (expensive)
    log(s, p, guest.firstName + ' märkte prishöjningen', guest.firstName + ' noticed the higher price');
  const place = t.walk?.at(-1);
  if (place && kitchen(v) && t.servedAt !== undefined)
    c.sim.cafeDishes(s.activeLotId, place.x, place.z, t.portions ?? t.served, place.level,s.activeHouseholdId,place.at);
  v.total += net;
  v.tabs.splice(v.tabs.indexOf(t), 1);
  v.closed++;
  v.stars += rating;
  v.receipts.unshift(
    guest.firstName +
      ' · ' +
      Math.ceil(minutes) +
      ' min · $' +
      (gross / 100).toFixed(2) +
      ' − $' +
      (wages / 100).toFixed(2) +
      ' · ' +
      rating +
      '★',
  );
  v.receipts = v.receipts.slice(0, 8);
  const [friends, service, premium] = perks(v);
  const change = rating < 3 ? -2 : friends * 2 + (t.welcomed ? service : 0) - (expensive ? premium : 0);
  if (change) applyRelDelta(s, guest.id, p.id, { friendship: change }, now);
  log(s, p, v.name + ' · ' + rating + '★', v.name + ' · ' + rating + '★');
  return ok;
}
export function serve(c: LifeContext, v: Cafe, t: Tab, p: Person, lesson = !kitchen(v)) {
  const { s } = c,
    g = s.people[t.guest],
    h = household(s);
  if (!g || t.paused !== undefined || t.teacher || t.lesson !== undefined || t.served >= 2) return fail('Order complete.');
  if (lesson) {
    if (!teaching(v) || v.tabs.some((other) => other.teacher === p.id))
      return fail('Choose an available teacher.');
    t.subject = v.subject || 'cooking';
    // A teacher can accept a booking before the student reaches the
    // table. Training time and fees only begin when both have arrived.
    t.teacher = p.id;
    if(arrived(g,t.walk)){
       t.lesson = s.clock.minutes;
       play(s, p.id, 5);
    }
    return ok;
  } else {
    if (!kitchen(v)) return fail('Choose a kitchen.');
    if (
      !h.batches?.some(
        (x) => !x.reserved && x.flavour === t.requested && x.left && x.expires > s.clock.minutes,
      )
    )
      delete t.requested;
    if (t.requested === undefined) order(c, v, t);
    const batch = h.batches?.find(
      (x) => !x.reserved && x.flavour === t.requested && x.left && x.expires > s.clock.minutes,
    );
    if (!batch || !takePortion(h, s.clock.minutes, false, t.requested))
      return fail('Prepare a dish from the menu first.');
    const premium = Math.round((batch.quality || 0) * 50);
    t.portions = (t.portions || 0) + 1;
    t.items += 800 + 400 * perks(v)[2] + premium;
    // Each bite fills hunger when the guest is actually at the table.
  }
  t.served++;
  t.servedAt = s.clock.minutes;
  play(s, p.id, 5);
  return ok;
}
export function cafeAction(
  c: LifeContext,
  p: Person,
  q: Person | undefined,
  a: ArcAction,
  automatic=false,
): typeof ok | ReturnType<typeof fail> {
  const { s } = c,
    home = active(s),
    arc = s.journal!.arc,
    list = (arc.cafes[home.id] ??= []),
    idx = a.n ?? 0,
    act = a.action,
    val = a.value || '',
    v = list[idx];
  if (!isAdult(p) || ((p.location.kind !== 'lot' || p.location.lotId !== s.activeLotId)&&!(automatic&&act==='biz.in'&&v?.auto&&v.tabs.length<6)))
    return fail('Select an available adult.');
  if (act === 'biz.new' && !atHome(s, p)) return fail('Go home first.');
  if (act === 'biz.new') {
    if (!val.trim() || list.length >= 24) return fail('Choose a business name.');
    if (!transact(s, c.events, home.id, -7500, 'purchase', val).ok) return fail('Not enough funds.');
    list.push({
      name: val.trim().slice(0, 32),
      activity: 'cafe',
      audience: 'all',
      entry: 0,
      rate: 12,
      tabs: [],
      closed: 0,
      total: 0,
      stars: 0,
      perk: 0,
      staff: [],
      rooms: {},
      receipts: [],
    });
    return ok;
  }
  if (!v) return fail('Choose a business.');
  if (act === 'biz.go')
    return s.activeLotId === (v.lot || home.homeLotId)
      ? c.sim.travelHome([p.id])
      : c.sim.travel([p.id], (v.lot || home.homeLotId)!);
  if (s.activeLotId !== (v.lot || home.homeLotId)) return fail('Visit this business first.');
  if (act === 'biz.zone') {
    const r = cafeRooms(s.lots[s.activeLotId]).find((r) => roomCode(r) === val);
    if (!r || v.tabs.length) return fail('Close the open tabs first.');
    v.rooms[val] = v.rooms[val] === 'private' ? 'staff' : v.rooms[val] === 'staff' ? 'open' : 'private';
    v.zones ??= {};
    for (const t of r.tiles) v.zones[cell(t, r.level)] = v.rooms[val];
    return ok;
  }
  if (act === 'biz.menu') {
    if (v.tabs.length) return fail('Close the open tabs first.');
    const menu = val ? val.split(',').map(Number) : [];
    if (menu.length > 5 || !menu.every((n) => Number.isInteger(n) && n >= 0 && n < 5))
      return fail('Check the menu.');
    v.menu = [...new Set(menu)];
    return ok;
  }
  if (act === 'biz.settings') {
    const [activity, audience, entry, rate] = val.split(',');
    if (
      !['pool', 'cafe', 'class', 'cafe+class', 'pool+class', 'pool+cafe+class', 'shop'].includes(activity) ||
      !['all', 'adult', 'teen'].includes(audience) ||
      ![+entry, +rate].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= Math.min(200, 50 + v.stars)) ||
      v.tabs.length
    )
      return fail('Check prices and close open tabs.');
    Object.assign(v, { activity, audience, entry: +entry, rate: +rate });
    return ok;
  }
  if (act === 'biz.perk' && freePoints(v) > 0 && ['1', '2', '3'].includes(val)) {
    const ranks = perks(v);
    if (ranks[+val - 1] >= 3) return fail('Choose another perk.');
    ranks[+val - 1]++;
    v.perks = ranks;
    return ok;
  }
  const action = business(c, p, v, act, val, q);
  if (action) return action;
  if (!q || q.householdId === home.id) return fail('Choose a neighbour.');
  if (act === 'biz.shift' && v.staff.includes(q.id)) {
    const [position, shift, backup] = val.split(',').map(Number);
    if (![0, 1, 2, 3].includes(position) || ![0, 1, 2, 3].includes(shift)) return fail('Choose a shift.');
    const z = profile(s, q).score;
    z.position = position;
    if ([0, 1, 2, 3].includes(backup)) z.backup = backup;
    else delete z.backup;
    if (v.routes) delete v.routes[q.id];
    z.shift = shift;
    for (const tab of v.tabs)
      if (tab.teacher === q.id && (position !== 0 || !onShift(s, q.id))) endLesson(c, tab);
    return ok;
  }
  if (act === 'biz.staff' && isAdult(q)) {
    if (v.staff.includes(q.id)) {
      for (const tab of v.tabs) if (tab.teacher === q.id) endLesson(c, tab);
      if (v.routes) delete v.routes[q.id];
      v.staff = v.staff.filter((id) => id !== q.id);
    } else if (
      v.staff.length < 6 &&
      !Object.values(arc.cafes).some(shops=>shops.some((b) => b.staff.includes(q.id) || b.tabs.some((t) => t.guest === q.id)))
    )
      v.staff.push(q.id);
    else return fail('No free role.');
    return ok;
  }
  if (act === 'biz.return') {
    const key = 'review.price.' + home.id + '.' + idx;
    if (v.tabs.length > 6 || !(profile(s, q).score[key] >= 3))
      return fail('Choose a satisfied returning customer.');
    const friends = Object.values(s.people)
      .filter(
        (u) =>
          u !== q &&
          available(s, u) &&
          u.householdId !== home.id &&
          meets(v, u) &&
          !list.some((b) => b.staff.includes(u.id) || b.tabs.some((t) => t.guest === u.id)) &&
          (u.householdId === q.householdId || peekRel(s, q.id, u.id).friendship > 0),
      )
      .sort((a, b) => peekRel(s, q.id, b.id).friendship - peekRel(s, q.id, a.id).friendship);
    if (!friends.length) return fail('No companion available.');
    const request = { ...a, action: 'biz.in' };
    const first = cafeAction(c, p, q, request);
    if (!first.ok) return first;
    const second = cafeAction(c, p, friends[0], request);
    if (!second.ok) v.tabs.pop();
    return second;
  }
  if (
    act === 'biz.in' ||
    (act === 'biz.pause' && v.tabs.some((t) => t.guest === q.id && t.paused !== undefined))
  ) {
    if (!openNow(v, s.clock.minutes)) return fail('Outside opening hours.');
  }
  if (act === 'biz.in') {
    if (
      !meets(v, q) ||
      v.tabs.length >= 8 ||
      Object.values(arc.cafes).some(shops=>shops.some((b) => b.tabs.some((t) => t.guest === q.id) || b.staff.includes(q.id)))
    )
      return fail('Choose another customer.');
    if (!available(s, q) || s.households[q.householdId]?.funds < v.entry * 100)
      return fail('Choose an available customer.');
    if (!publicVenue(s, v)) return fail('Check the customer room and equipment.');
    const floor = val === '' ? undefined : Number(val);
    if (
      floor !== undefined &&
      (!Number.isInteger(floor) || floor < 0 || floor >= s.lots[s.activeLotId].levels)
    )
      return fail('Choose a floor.');
    const walk = customerPath(c, v, undefined, cafePosition(q,s.activeLotId), q.id, floor);
    if (!walk) return fail('No public route to the counter.');
    v.tabs.push({
      walk,
      floor,
      guest: q.id,
      start: s.clock.minutes,
      rate: v.rate,
      entry: v.entry,
      served: 0,
      items: 0,
    });
    order(c, v, v.tabs.at(-1)!);
    play(s, p.id, 75);
    return ok;
  }
  const t = v.tabs.find((t) => t.guest === q.id);
  if (!t) return fail('Choose a customer.');
  if (act === 'biz.pause') {
    if (t.paused === undefined) {
      if (v.match?.players.includes(t.guest)) v.match = v.moreMatches?.shift();
      if (v.moreMatches) v.moreMatches = v.moreMatches.filter((m) => !m.players.includes(t.guest));
      endLesson(c, t);
      t.paused = s.clock.minutes;
    } else {
      if (!available(s, q)) return fail('Choose an available customer.');
      const walk = customerPath(c, v, t, cafePosition(q,s.activeLotId));
      if (!walk) return fail('No public route to the counter.');
      t.walk = walk;
      order(c, v, t);
      t.arrival = s.clock.minutes;
      t.away = (t.away || 0) + s.clock.minutes - t.paused;
      delete t.paused;
    }
    return ok;
  }
  if (act === 'biz.stop' && (t.teacher||t.lesson !== undefined)) {
    endLesson(c, t);
    return ok;
  }
  if (act === 'biz.teach') return serve(c, v, t, p, true);
  if (act === 'biz.serve') return serve(c, v, t, p);
  if (act === 'biz.out') return settle(c, v, t, p);
  return fail('Choose a service.');
}

export const subjects = [
  'cooking',
  'logic',
  'painting',
  'charisma',
  'fitness',
  'gardening',
  'writing',
  'programming',
  'guitar',
];
export function openNow(v: Cafe, now: number) {
  const a = v.opens ?? 0,
    b = v.closes ?? 24,
    h = (now % 1440) / 60;
  return a < b ? h >= a && h < b : h >= a || h < b;
}
function business(c: LifeContext, p: Person, v: Cafe, act: string, val: string, q?: Person) {
  const { s } = c,
    hh = active(s),
    site = s.lots[s.activeLotId],
    now = s.clock.minutes;
  if (act === 'biz.buy') {
    if (v.lot || v.tabs.length || v.stock || v.ledger || hh.funds < 350000)
      return fail('Close the tabs and set aside $3,500.');
    const l = createLot(s, {
      name: v.name,
      address: 'Torget ' + (Object.keys(s.lots).length + 1),
      width: 24,
      depth: 24,
      kind: 'venue',
      venueType: 'cafe',
      landValue: 350000,
      entry: { x: 12, z: 23, level: 0 },
    });
    l.built = false;
    const built = ensureLotBuilt(s, c.db, l.id);
    if (!built.ok) {
      delete s.lots[l.id];
      return fail(built.reason);
    }
    if (!transact(s, c.events, hh.id, -350000, 'purchase', v.name).ok) {
      delete s.lots[l.id];
      return fail('Not enough funds.');
    }
    l.ownerHouseholdId = hh.id;
    l.map = { x: 22 + (Object.keys(s.lots).length % 50), y: 45 };
    Object.assign(v, { lot: l.id, rooms: {}, zones: {}, routes: {}, ledger: 0, independent: true });
    delete v.forSale;
    return ok;
  }
  if (act === 'biz.hours') {
    const [start, end, mode] = val.split(',').map(Number);
    if (
      ![start, end].every((n) => Number.isInteger(n) && n >= 0 && n <= 24) ||
      start === 24 ||
      start === end ||
      ![0, 1].includes(mode)
    )
      return fail('Choose opening hours.');
    v.opens = start;
    v.closes = end;
    v.auto = !!mode;
    v.nextGuest = now + 1;
    return ok;
  }
  if (act === 'biz.bank') {
    if (v.tabs.length) return fail('Settle all bills first.');
    const sum = v.ledger || 0;
    if (!v.independent) {
      v.independent = true;
      v.ledger = 0;
      return ok;
    }
    if (!sum || !transact(s, c.events, hh.id, sum, sum >= 0 ? 'sale' : 'wage', v.name).ok)
      return fail('Check the balance.');
    v.ledger = 0;
    return ok;
  }
  if (act === 'biz.filters') {
    const [subject, trait, interest] = val.split(',');
    if (
      !subjects.includes(subject) ||
      (interest && !subjects.includes(interest)) ||
      (trait && !Object.values(s.people).some((u) => u.traits.includes(trait)))
    )
      return fail('Choose an audience.');
    Object.assign(v, { subject, trait, interest });
    return ok;
  }
  if (act === 'biz.list') {
    if (!val) {
      delete v.forSale;
      delete v.stock;
      return ok;
    }
    const o = site.objects[val];
    if (
      !o ||
      v.stock ||
      !planSell(s, c.db, site.id, hh.id, val).ok ||
      c.db.objects[o.defId]?.stair ||
      o.supportId ||
      [v.match, ...(v.moreMatches || [])].some((m) => m?.table === val) ||
      (v.zones?.[cell(o)] && v.zones[cell(o)] !== 'open')
    )
      return fail('Choose a free item in public space.');
    v.forSale = val;
    return ok;
  }
  if (act === 'biz.restock' && v.stock) {
    const req = v.stock;
    const res = buyObject(site.id, hh.id, req).apply({ state: s, content: c.db, events: c.events });
    if (res.ok) {
      v.forSale = Object.values(site.objects).find(
        (o) => o.defId === req.defId && o.x === req.x && o.z === req.z && o.level === req.level,
      )?.id;
      delete v.stock;
    }
    return res;
  }
  if (act === 'biz.sell') {
    const o = site.objects[v.forSale || ''],
      t = v.tabs.find((t) => t.guest === q?.id && t.paused === undefined);
    if (
      !q ||
      !t ||
      !o ||
      t.purchased ||
      t.choice !== o.id ||
      [v.match, ...(v.moreMatches || [])].some((m) => m?.table === o.id) ||
      Object.values(s.people).some((u) => u.cafeVisit?.seatObj === o.id) ||
      !planSell(s, c.db, site.id, hh.id, o.id).ok ||
      Object.values(s.people).some((u) =>
        u.queue.some((a) => a.target.kind === 'object' && a.target.objectId === o.id),
      )
    )
      return fail('Wait for a customer to choose a free item.');
    const customer = s.households[q.householdId],
      price = Math.round(c.db.objects[o.defId].price * 1.25);
    if (
      !customer ||
      customer.inventory.length >= 200 ||
      !transact(s, c.events, customer.id, -price, 'purchase', v.name).ok
    )
      return fail('The customer cannot afford it.');
    const { defId, level, x, z, rot, finishes } = o;
    v.stock = { defId, level, x, z, rot, finishes };
    delete site.objects[o.id];
    delete v.forSale;
    o.ownerHouseholdId = customer.id;
    o.purchasePrice = price;
    o.boughtAt = now;
    customer.inventory.push({ object: o, storedAt: now });
    t.purchased = defId;
    t.prepaid = price;
    t.items += price;
    c.events.emit({ type: 'lot.changed', lotId: site.id, what: 'objects' });
    return ok;
  }
}
function freePlate(s: WorldState, it: import('../core/types').WorldItem) {
  return (
    it.lotId === s.activeLotId &&
    it.kind === 'dishes' &&
    it.recipeId === 'cafe' &&
    !Object.values(s.people).some((u) =>
      u.queue.some((a) => a.target.kind === 'item' && a.target.itemId === it.id),
    )
  );
}
function serviceRoutes(c: LifeContext, v: Cafe) {
  const { s } = c,
    l = s.lots[s.activeLotId],
    now = s.clock.minutes,
    nav = c.sim.nav,
    paths = (v.routes ??= {});
  const activeTabs = v.tabs.filter((t) => t.paused === undefined);
  const taken = new Set<string>();
  const closed = new Set(Object.keys(v.zones || {}).filter((k) => v.zones![k] === 'private'));
  for (const id of Object.keys(paths))
    if (!activeTabs.length || !v.staff.includes(id) || !onShift(s, id)) delete paths[id];
  if (!activeTabs.length) return;
  for (const id of v.staff) {
    const u = s.people[id];
    if (!u || !onShift(s, id) || !available(s, u)) {
      delete paths[id];
      continue;
    }
    const z = profile(s, u).score,
      previous = paths[id];
    const at = cafePosition(u,s.activeLotId) ?? l.entry;
    if (u.cafeVisit?.crossing && previous) continue;
    const reserved = landings(c);
    // Keep the doorway and the walk from the street free. A waiter
    // parked on the only way through a wall used to block all diners.
    for(const t of activeTabs)if(!arrived(s.people[t.guest],t.walk))
       for(const q of t.walk??[])reserved.add(cell(q));
    for (const t of activeTabs) if (t.walk?.length) reserved.add(cell(t.walk.at(-1)!));
    for (const [k, r] of Object.entries(paths))
      if (k !== id && r.path.length) reserved.add(cell(r.path.at(-1)!));
    for (const q of Object.values(s.people)) {
      const loc = q.location;
      if (q !== u && loc.kind === 'lot' && loc.lotId === l.id && loc.posture !== 'walking')
        reserved.add(cell(loc));
    }
    function assign(job: number, target: string, goals: Tile[]) {
      const open = goals
        .map((t) => floorNode(t))
        .filter(
          (t) =>
            !reserved.has(cell(t)) && !closed.has(cell(t)) && (nav.isClear?.(l.id,t.level??0,position(t))??nav.isWalkable(l.id, t.level ?? 0, t.x, t.z)),
        );
      if (!open.length) return false;
      if (
        previous?.job === job &&
        previous.target === target &&
        open.some((t) => sameCell(t, previous.path.at(-1))) &&
        (u.cafeVisit?.waiting || 0) < 8
      )
        return true;
      const privacy=privateSpace(s,u,l,nav)
      const path = nav.findPath(l.id, at.level ?? 0, at, open, { blocked: privacy?.blocked.size?new Set([...closed,...privacy.blocked]):closed,access:privacy?.access });
      if (!path) return false;
      paths[id] = { start: now, job, target, path: [at, ...path].map((t) => floorNode(t, at.level ?? 0)) };
      return true;
    }
    let planned = false;
    for (const job of z.breakUntil > now ? [] : [z.position || 0, z.backup]) {
      if (job === undefined) continue;
      if (job === 2) {
        // Pick up this particular stack first. Washing is possible only
        // after the worker reaches a usable station, possibly downstairs.
        const plates = Object.values(s.items).filter(
          (it) =>
            freePlate(s, it) &&
            !closed.has(cell(it.position)) &&
            !Object.entries(paths).some(([k, r]) => k !== id && (r.plate === it.id || r.target === it.id)),
        );
        const held = plates.find(
          (it) =>
            it.id === previous?.plate ||
            (previous?.target === it.id && arrived(u, previous.path) && sameCell(it.position, at)),
        );
        if (held) {
          planned = Object.values(l.objects).some(
            (o) =>
              /sink|dishwasher/.test(o.defId) &&
              !closed.has(cell(o)) &&
              assign(job, o.id, nav.standTilesNear(l.id, o.id)),
          );
          if (planned) paths[id].plate = held.id;
        } else planned = plates.some((it) => assign(job, it.id, [floorNode(it.position)]));
      } else if (job === 1) {
        if (!(s.journal!.trades[s.activeHouseholdId]?.produce >= 2) || household(s).score.pies > 2) continue;
        planned = Object.values(l.objects).some(
          (o) =>
            /stove|oven/.test(o.defId) &&
            !closed.has(cell(o)) &&
            assign(job, o.id, nav.standTilesNear(l.id, o.id)),
        );
      } else {
        for (const t of activeTabs) {
          if(job===0&&!arrived(s.people[t.guest],t.walk))continue;
          if (taken.has(job + t.guest) || (job === 3 ? t.welcomed : t.served || t.lesson !== undefined))
            continue;
          const d = t.walk?.at(-1);
          if (!d) continue;
          const near = [
            [0, 1],
            [1, 0],
            [0, -1],
            [-1, 0],
          ]
            .map(([x, z]) => ({ x: d.x + x, z: d.z + z, level: d.level ?? 0 }))
            .filter((k) => nav.canStep(l.id, d.level ?? 0, d, k));
          if (assign(job, t.guest, near)) {
            taken.add(job + t.guest);
            planned = true;
            break;
          }
        }
      }
      if (planned) break;
    }
    if (!planned) {
      const goals = [
        [1, 0],
        [-1, 0],
        [1, -1],
        [-1, -1],
        [2, 0],
        [-2, 0],
      ].map(([x, z]) => ({ x: x + l.entry.x, z: z + l.entry.z, level: l.entry.level }));
      if (!assign(4, 'rest', goals)) delete paths[id];
    }
  }
}
function billiards(c: LifeContext, v: Cafe) {
  const { s } = c,
    lot = s.lots[s.activeLotId],
    now = s.clock.minutes;
  const waiting = v.tabs.filter((t) => t.paused === undefined && arrived(s.people[t.guest], t.walk));
  const tables = Object.values(lot.objects).filter(
    (o) =>
      o.defId === 'billiard-table' &&
      !s.journal?.evening.pairs.some((r) => r.table === o.id) &&
      !Object.values(s.people).some((p) =>
        p.queue.some((a) => a.target.kind === 'object' && a.target.objectId === o.id),
      ),
  );
  const previous = [v.match, ...(v.moreMatches || [])];
  const matches: import('./arc').Match[] = [];
  const playing = new Set<string>();
  for (const table of tables) {
    const seats = c.sim.nav.standTilesNear(lot.id, table.id);
    const pair = waiting.filter(
      (t) => !playing.has(t.guest) && seats.some((k) => sameCell(k, t.walk?.at(-1))),
    );
    if (pair.length < 2) continue;
    const r = previous.find(
      (m) => m?.table === table.id && m.players.every((id) => pair.some((t) => t.guest === id)),
    ) ?? {
      kind: 'pool' as const,
      players: pair.slice(0, 2).map((t) => t.guest),
      table: table.id,
      shot: 0,
      next: now + 2,
      score: [0, 0],
      turn: 0,
    };
    matches.push(r);
    r.players.forEach((id) => playing.add(id));
    if (r.winner || now < r.next) continue;
    const i = r.turn,
      u = s.people[r.players[i]],
      other = s.people[r.players[1 - i]];
    if (!u || !other) {
      continue;
    }
    r.shot = now;
    r.next = now + 4;
    u.needs.fun = Math.min(100, u.needs.fun + 5);
    if (hashString(u.id + now) % 10 < 5 + (u.skills.logic?.level || 1) / 2) r.score[i]++;
    if (r.score[i] >= 3) {
      r.winner = u.id;
      v.wins = (v.wins || 0) + 1;
      const t = waiting.find((t) => t.guest === u.id)!;
      t.won = (t.won || 0) + 1;
      earnSkill(c, u, 'logic', 12);
      earnSkill(c, other, 'logic', 5);
      applyRelDelta(s, u.id, other.id, { friendship: 3 }, now);
      log(s, u, 'Vann i biljard · ' + v.name, 'Won at pool · ' + v.name);
    } else r.turn = 1 - i;
  }
  v.match = matches.shift();
  v.moreMatches = matches;
}
export function venueTick(c: LifeContext, v: Cafe, owner: Person) {
  const { s } = c,
    now = s.clock.minutes,
    here = s.activeLotId === (v.lot || active(s).homeLotId);
  if (!here) return;
  const open = openNow(v, now);
  if (open && v.auto && now >= (v.nextGuest || 0) && v.tabs.length < 6) {
    v.nextGuest = now + 30;
    const guest = Object.values(s.people).find(
      (u) =>
        u.householdId !== owner.householdId &&
        meets(v, u) &&
        available(s, u) &&
        (s.households[u.householdId]?.funds ?? 0) >= v.entry * 100 &&
        livesHere(s,u) && u.isNpc && now-(s.journal!.arc.people[u.id]?.score.lastCafe??-Infinity)>=180 &&
        !Object.values(s.journal!.arc.cafes).some(list=>list.some(
          (sh) => sh.staff.includes(u.id) || sh.tabs.some((t) => t.guest === u.id),
        )),
    );
    if (guest)
      cafeAction(c, owner, guest, {
        kind: 'arc',
        action: 'biz.in',
        personId: owner.id,
        n: s.journal!.arc.cafes[owner.householdId].indexOf(v),
      },true);
  }
  if (!v.tabs.length) {
    delete v.routes;
    delete v.match;
    delete v.moreMatches;
    return;
  }
  if (v.reroute) {
    delete v.routes;
    delete v.match;
    delete v.moreMatches;
  }
  for (const t of [...v.tabs]) {
    if (t.paused !== undefined) continue;
    const person = s.people[t.guest];
    const route=person&&passageFor(s,person.id)
    if(route&&(route.purpose==='cafe'||route.purpose==='neighbour'&&available(s,person)))continue;
    if (!person || (!person.cafeVisit && !available(s, person))) {
      endLesson(c, t);
      t.paused = now;
      continue;
    }
    if(t.teacher){
       const teacher=s.people[t.teacher];
       const present=teacher?.location.kind==='lot'&&teacher.location.lotId===s.activeLotId;
       if(!present||t.lesson!==undefined&&!arrived(person,t.walk))endLesson(c,t);
       else if(t.lesson===undefined&&arrived(person,t.walk)){
          t.lesson=now;
          play(s,teacher.id,5);
       }
    }
    const urgent = Math.min(person.needs.bladder, person.needs.energy) < 10;
    if (!open || (v.auto && (duration(t, now) >= 90 || (urgent && duration(t, now) >= 10)))) {
      if (duration(t, now) >= 5) settle(c, v, t, owner);
      else {
        endLesson(c, t);
        t.paused = now;
      }
      continue;
    }
    if (v.reroute) {
      const from = cafePosition(s.people[t.guest],s.activeLotId);
      const path = publicVenue(s, v) && customerPath(c, v, t, from);
      if (!path || !customerPath(c, v, t)) {
        endLesson(c, t);
        t.paused = now;
        note(c, 'No safe customer route. Visit paused.', owner.id);
        continue;
      }
      t.walk = path;
      order(c, v, t);
      t.arrival = now;
    }
    if (kitchen(v) && t.requested === undefined && household(s).score.pies > 0 && now % 5 === 0)
      order(c, v, t);
    if (v.forSale && !t.purchased && duration(t, now) >= 5 && arrived(s.people[t.guest], t.walk))
      t.choice = v.forSale;
  }
  delete v.reroute;
  serviceRoutes(c, v);
  if (poolRoom(v)) billiards(c, v);
}
