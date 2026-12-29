import { ingredients } from './produce';
import { freshness } from './arc';
import type { WorldState, Person } from '../core/types';
import { tileKey } from '../core/ids';
import { computeRooms, roomAt, type Room } from '../world/rooms';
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
export const roomCode = (r: Room) => [r.level, r.tiles[0].x, r.tiles[0].z, r.tiles.length].join('.');
export function meets(v: Cafe, p: Person) {
  return (
    p.lifeStage !== 'baby' &&
    p.lifeStage !== 'toddler' &&
    (v.audience === 'all' || (v.audience === 'adult' && isAdult(p)) || p.lifeStage === v.audience)
  );
}
export function publicVenue(s: WorldState, v: Cafe) {
  const lot = s.lots[s.activeLotId];
  const rooms = computeRooms(lot, 0);
  const open = (r?: Room) => !!r && (!v.rooms[roomCode(r)] || v.rooms[roomCode(r)] === 'open');
  if (v.activity === 'pool')
    return Object.values(lot.objects).some(
      (o) => o.defId === 'billiard-table' && o.level === 0 && open(roomAt(rooms, o.x, o.z)),
    );
  return rooms.some((r) => !r.outdoor && open(r));
}
export function customerPath(c: LifeContext, v: Cafe) {
  const { s } = c,
    lot = s.lots[s.activeLotId],
    rooms = computeRooms(lot, 0);
  const blocked = new Set<string>();
  const targets: { x: number; z: number }[] = [];
  const tables = Object.values(lot.objects).filter((o) => o.level === 0 && o.defId === 'billiard-table');
  for (const r of rooms) {
    const closed = ['private', 'staff'].includes(v.rooms[roomCode(r)]);
    for (const t of r.tiles) {
      if (closed) blocked.add(tileKey(0, t.x, t.z));
      else if (!r.outdoor && v.activity !== 'pool') targets.push(t);
    }
  }
  if (v.activity === 'pool')
    for (const o of tables) {
      if (blocked.has(tileKey(0, o.x, o.z))) continue;
      targets.push(...c.sim.nav.standTilesNear(lot.id, o.id));
    }
  if (blocked.has(tileKey(0, lot.entry.x, lot.entry.z))) return;
  const busy = new Set(
    (s.journal!.arc.cafes[s.activeHouseholdId] || []).flatMap((shop) =>
      shop.tabs
        .filter((t) => t.paused === undefined)
        .map((t) => {
          const dest = t.walk?.at(-1);
          return dest?.x + ',' + dest?.z;
        }),
    ),
  );
  const goals = targets.filter(
    (t) =>
      !busy.has(t.x + ',' + t.z) &&
      !blocked.has(tileKey(0, t.x, t.z)) &&
      c.sim.nav.isWalkable(lot.id, 0, t.x, t.z),
  );
  if (!goals.length) return;
  const path = c.sim.nav.findPath(lot.id, 0, lot.entry, goals, { blocked });
  if (path && !path.some((t) => (t.level || 0) > 0 || blocked.has(tileKey(0, t.x, t.z))))
    return [lot.entry, ...path].map(({ x, z }) => ({ x, z }));
}
export function earnSkill(c: LifeContext, p: Person, id: string, xp: number) {
  c.sim.practice(p, id, xp);
}
export function endLesson(c: LifeContext, t: Tab) {
  if (t.lesson === undefined) return;
  const guest = c.s.people[t.guest],
    teacher = c.s.people[t.teacher || ''],
    mins = taught(t, c.s.clock.minutes);
  if (guest && teacher && mins > 0) {
    earnSkill(c, guest, 'cooking', ((5 + (teacher.skills.cooking?.level || 1) * 3) * mins) / 30);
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
    const h = household(s);
    if (b.score.position === 1) {
      const stock = s.journal!.trades[owner.id];
      if (
        v.activity === 'class' ||
        !(stock?.produce >= 2) ||
        h.score.pies > 2 ||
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
    } else if (b.score.position === 2) {
      const plate = Object.values(s.items).find(
        (it) =>
          it.lotId === owner.homeLotId &&
          it.kind === 'dishes' &&
          it.recipeId === 'cafe' &&
          !Object.values(s.people).some((u) =>
            u.queue.some((a) => a.target.kind === 'item' && a.target.itemId === it.id),
          ),
      );
      if (!plate) continue;
      delete s.items[plate.id];
      c.events.emit({ type: 'item.changed', itemId: plate.id, lotId: plate.lotId });
    } else {
      const t = v.tabs.find((t) => !t.served && t.paused === undefined && t.lesson === undefined);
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
        (v.staff.some((id) => onShift(s, id)) ? 1 : 0) +
        (v.perk === 2 ? 1 : 0) -
        (minutes > 90 ? 1 : 0) -
        (expensive || t.rate + t.entry > 50 ? 1 : 0),
    ),
  );
  const gross = subtotal(t, now);
  const wages = Math.round(t.wages || 0);
  const net = gross - wages;
  const pay = transact(
    s,
    c.events,
    p.householdId,
    net,
    net >= 0 ? 'sale' : 'wage',
    v.name + ' · ' + guest.firstName,
    { allowDebt: true },
  );
  if (!pay.ok) return fail(pay.reason);
  history.score[key] = t.entry + t.rate;
  history.score['review.' + key] = rating;
  if (expensive)
    log(s, p, guest.firstName + ' märkte prishöjningen', guest.firstName + ' noticed the higher price');
  const place = t.walk?.at(-1);
  if (place && v.activity !== 'class' && t.served)
    c.sim.cafeDishes(s.activeLotId, place.x, place.z, t.served);
  v.total += net;
  v.tabs.splice(v.tabs.indexOf(t), 1);
  v.closed++;
  v.stars += rating;
  if (v.activity === 'pool') {
    earnSkill(c, guest, 'logic', Math.min(20, minutes / 3));
    guest.needs.fun = Math.min(100, guest.needs.fun + minutes / 3);
  }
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
  if (v.perk === 1 || rating < 3) applyRelDelta(s, guest.id, p.id, { friendship: rating < 3 ? -2 : 2 }, now);
  log(s, p, v.name + ' · ' + rating + '★', v.name + ' · ' + rating + '★');
  return ok;
}
export function serve(c: LifeContext, v: Cafe, t: Tab, p: Person) {
  const { s } = c,
    g = s.people[t.guest],
    h = household(s);
  if (!g || t.paused !== undefined || t.lesson !== undefined || t.served >= 2) return fail('Order complete.');
  if (v.activity === 'class') {
    t.lesson = s.clock.minutes;
    t.teacher = p.id;
    play(s, p.id, 5);
    return ok;
  } else {
    const premium = Math.round((h.batches?.[0]?.quality || 0) * 50);
    if (!takePortion(h, s.clock.minutes)) return fail('Bake a pie first.');
    t.items += (v.perk === 3 ? 1200 : 800) + premium;
    g.needs.hunger = Math.min(100, g.needs.hunger + 30);
  }
  t.served++;
  play(s, p.id, 5);
  return ok;
}
export function cafeAction(
  c: LifeContext,
  p: Person,
  q: Person | undefined,
  a: ArcAction,
): typeof ok | ReturnType<typeof fail> {
  const { s } = c,
    home = active(s),
    arc = s.journal!.arc,
    list = (arc.cafes[home.id] ??= []),
    idx = a.n ?? 0,
    act = a.action,
    val = a.value || '',
    v = list[idx];
  if (!atHome(s, p) || !isAdult(p)) return fail('Select an adult at home.');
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
  if (act === 'biz.zone') {
    const r = computeRooms(s.lots[s.activeLotId], 0).find((r) => roomCode(r) === val);
    if (!r || v.tabs.length) return fail('Close the open tabs first.');
    v.rooms[val] = v.rooms[val] === 'private' ? 'staff' : v.rooms[val] === 'staff' ? 'open' : 'private';
    return ok;
  }
  if (act === 'biz.settings') {
    const [activity, audience, entry, rate] = val.split(',');
    if (
      !['pool', 'cafe', 'class'].includes(activity) ||
      !['all', 'adult', 'teen'].includes(audience) ||
      ![+entry, +rate].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= Math.min(200, 50 + v.stars)) ||
      v.tabs.length
    )
      return fail('Check prices and close open tabs.');
    Object.assign(v, { activity, audience, entry: +entry, rate: +rate });
    return ok;
  }
  if (act === 'biz.perk' && v.stars >= 10 && ['1', '2', '3'].includes(val) && !v.perk) {
    v.perk = +val;
    return ok;
  }
  if (!q || q.householdId === home.id) return fail('Choose a neighbour.');
  if (act === 'biz.shift' && v.staff.includes(q.id)) {
    const [position, shift] = val.split(',').map(Number);
    if (![0, 1, 2].includes(position) || ![0, 1, 2, 3].includes(shift)) return fail('Choose a shift.');
    const z = profile(s, q).score;
    z.position = position;
    z.shift = shift;
    for (const tab of v.tabs)
      if (tab.teacher === q.id && (position !== 0 || !onShift(s, q.id))) endLesson(c, tab);
    return ok;
  }
  if (act === 'biz.staff' && isAdult(q)) {
    if (v.staff.includes(q.id)) {
      for (const tab of v.tabs) if (tab.teacher === q.id) endLesson(c, tab);
      v.staff = v.staff.filter((id) => id !== q.id);
    } else if (
      v.staff.length < 3 &&
      !list.some((b) => b.staff.includes(q.id) || b.tabs.some((t) => t.guest === q.id))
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
  if (act === 'biz.in') {
    if (
      !meets(v, q) ||
      v.tabs.length >= 8 ||
      list.some((b) => b.tabs.some((t) => t.guest === q.id) || b.staff.includes(q.id))
    )
      return fail('Choose another customer.');
    if (!publicVenue(s, v)) return fail('Check the customer room and equipment.');
    const walk = customerPath(c, v);
    if (!walk) return fail('No public route to the counter.');
    v.tabs.push({
      walk,
      guest: q.id,
      start: s.clock.minutes,
      rate: v.rate,
      entry: v.entry,
      served: 0,
      items: 0,
    });
    play(s, p.id, 75);
    return ok;
  }
  const t = v.tabs.find((t) => t.guest === q.id);
  if (!t) return fail('Choose a customer.');
  if (act === 'biz.pause') {
    if (t.paused === undefined) {
      endLesson(c, t);
      t.paused = s.clock.minutes;
    } else {
      const walk = customerPath(c, v);
      if (!walk) return fail('No public route to the counter.');
      t.walk = walk;
      t.away = (t.away || 0) + s.clock.minutes - t.paused;
      delete t.paused;
    }
    return ok;
  }
  if (act === 'biz.stop' && t.lesson !== undefined) {
    endLesson(c, t);
    return ok;
  }
  if (act === 'biz.serve') return serve(c, v, t, p);
  if (act === 'biz.out') return settle(c, v, t, p);
  return fail('Choose a service.');
}
