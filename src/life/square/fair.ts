import type { WorldState, Person, Lot } from '../../core/types';
import { newId } from '../../core/ids';
import { type LifeContext, fail, note } from '../shared';
import { type Job, free, nearby, point } from '../chapter';
import { atVenue } from '../venueContext';
import { available, request, cancelCall } from '../callout';
import { type View, type Option, book, add, clamp, log, pay, bond } from './model';
import { consume, produce } from './farmyard';
import { harvestList, storeCrop, weigh } from '../produce';
import { type EntryForm, type Perishable, farmGoods, ageOf, oakDays, itemTitle } from './exhibits';
import { travelFor } from '../../sim/city/connections';
import { cell, occupiedTiles } from '../../sim/cafeTraffic';
import { dist } from '../../world/free/math';

function market(s: WorldState) {
  return Object.values(s.lots).find((l) => l.kind === 'venue' && l.venueType === 'market');
}
function restore(c: LifeContext, house: string, f: EntryForm) {
  const { s } = c,
    x = s.journal!.square;
  if (!x.entries || x.entries[house] !== f) return;
  delete x.entries[house];
  if (f.judge) {
    const b = x.books[f.judge];
    if (b?.t.callValue === f.id && s.people[f.judge]) cancelCall(c, s.people[f.judge]);
  }
  const a = f.item;
  if (a.kind === 'bottle') {
    const list = ((x.cellars ??= {})[house] ??= []);
    if (!list.some((b) => b.id === a.bottle.id)) list.push(a.bottle);
  } else if (a.kind === 'stock') produce(book(x, house), farmGoods[a.i], a.source, a.quality);
  else storeCrop(s, house, a.batch.crop, 1, a.batch.quality, a.batch.source, a.batch);
  if (s.activeHouseholdId === house) note(c, '↩ ' + itemTitle(a, Math.floor(s.clock.minutes / 1440)), f.who);
}
function take(v: View, token: string): Perishable | undefined {
  const { s, h, x, home } = v;
  const [type, id] = token.split(':');
  if (type === 'bottle') {
    const rack = x.cellars?.[home.id],
      bottle = rack?.find((b) => b.id === id);
    if (!rack || !bottle) return;
    rack.splice(rack.indexOf(bottle), 1);
    return { kind: 'bottle', bottle };
  }
  if (type === 'crop') {
    const batch = weigh(s, home.id, [id])?.[0];
    if (batch) return { kind: 'harvest', batch };
  }
  if (type === 'farm') {
    const i = +id,
      good = farmGoods[i];
    if (good) {
      const o = consume(h, good);
      if (o) return { kind: 'stock', i, ...o };
    }
  }
}
function enter(c: LifeContext, v: View, venue: Lot, token: string) {
  const { home, p, x, s, step } = v;
  if (!free(s, p) || p.lifeStage === 'toddler' || x.entries?.[home.id])
    return fail('Someone is busy or away.');
  const item = take(v, token);
  if (!item) return fail('Choose an available option.');
  const entry: EntryForm = {
    item,
    step,
    address: venue.id,
    who: p.id,
    id: newId(s, 'evt'),
    until: Math.ceil(s.clock.minutes) + 300,
  };
  (x.entries ??= {})[home.id] = entry;
  if (p.location.lotId !== venue.id) {
    const r = c.sim.travel([p.id], venue.id);
    if (!r.ok) {
      restore(c, home.id, entry);
      return r;
    }
    entry.until = Math.ceil(r.arriveAt) + 240;
  }
}
export function displays(v: View) {
  const { s, h, x, p, home, day, show, act, lot } = v;
  const venue = market(s),
    f = x.entries?.[home.id];
  if (!venue) return;
  if (f) {
    show('🏆 ' + s.people[f.who]?.firstName + ' → ' + venue.name);
    show(itemTitle(f.item, day) + '|' + itemTitle(f.item, day, true));
    if (f.judge) show('⚖ ' + s.people[f.judge]?.firstName);
    act('withdraw', 'Ta tillbaka bidrag|Withdraw entry', (c) => restore(c, home.id, f));
    return;
  }
  const list = x.results
    ?.filter((o) => o.lot === venue.id)
    .sort((a, b) => b.grade - a.grade || a.day - b.day)
    .slice(0, 4);
  if (list?.length) {
    show('🏆 ' + venue.name);
    for (const r of list) show(r.grade + ' · ' + r.contestant + ' · ' + r.name + ' · ⚖ ' + r.judge);
  }
  if (lot.id === venue.id && p.location.lotId === lot.id)
    act('fairBack', 'Till gården|Return to the farm', (c) => c.sim.travelHome([p.id]));
  if (h.n.showDay === day + 1) return;
  const options: Option[] = [];
  const offer = (id: string, a: Perishable) => {
    options.push([id, itemTitle(a, day) + '|' + itemTitle(a, day, true)]);
  };
  for (const a of x.cellars?.[home.id] ?? []) offer('bottle:' + a.id, { kind: 'bottle', bottle: a });
  for (const a of harvestList(s, home.id)) offer('crop:' + a.id, { kind: 'harvest', batch: a });
  for (const [i, good] of farmGoods.entries())
    if (h.n[good]) {
      const o: Perishable = {
        kind: 'stock',
        i,
        quality: h.n['quality' + i] ?? 60,
        source: h.t['source' + i] || good,
      };
      offer('farm:' + i, o);
    }
  if (options.length)
    act(
      'enterFair',
      'Ställ ut · ' + venue.name + '|Exhibit · ' + venue.name,
      (c, key) => enter(c, v, venue, key),
      { options },
    );
}
// The contest follows the entered item and both people. It cannot run
// from a timer in the farm book while either participant is still travelling.
function table(c: LifeContext, p: Person, lot: Lot) {
  const e = lot.entry,
    claimed = occupiedTiles(c.s, lot.id, p.id);
  const others = Object.values(c.s.journal?.square.entries ?? {}).filter(
    (f) => f.spot && f.address === lot.id,
  );
  // Keep the easel out of the entrance lane and the sightlines of
  // nearby trees, awnings and lamps at each quarter turn of the camera.
  const scenery = Object.values(lot.objects).filter((o) => !o.level);
  const sites = [];
  for (let dz = 4; dz <= Math.min(14, lot.depth - 2); dz++)
    for (let dx = -7; dx <= 7; dx++) {
      if (Math.abs(dx) < 3) continue;
      const q = point(e.x + dx, lot.depth - dz);
      let room = 5;
      for (const o of scenery) {
        const x = Math.abs(o.x - q.x),
          z = Math.abs(o.z - q.z);
        const tall = /tree|lamp|stand|fountain/.test(o.defId);
        room = Math.min(
          room,
          Math.hypot(x, z) - (tall ? 1.35 : 0) - (tall && Math.abs(x - z) <= 1 ? 0.85 : 0),
        );
      }
      sites.push({ q, score: room - 0.02 * dz });
    }
  for (const { q } of sites.sort((a, b) => b.score - a.score)) {
    if (others.some((f) => dist(q, f.spot!) < 3) || claimed.has(cell(q)) || !nearby(c, p, q, [], true))
      continue;
    for (const dir of [-1, 1]) {
      const t = point(q.x + dir, q.z);
      if (
        c.sim.nav.isWalkable(lot.id, 0, t.x, t.z) &&
        !claimed.has(cell(t)) &&
        c.sim.nav.canStep(lot.id, 0, q, t)
      )
        return q;
    }
  }
}
export function marketHours(c: LifeContext) {
  const { s } = c,
    x = s.journal!.square;
  if (!x.entries) return;
  for (const [house, f] of Object.entries(x.entries)) {
    const p = s.people[f.who],
      lot = s.lots[f.address],
      q = f.judge && s.people[f.judge];
    const now = s.clock.minutes;
    if (!s.households[house]) {
      delete x.entries[house];
      continue;
    }
    const running = s.journal!.chapters.jobs.some((j) => j.key === 'fair.judge' && j.id === f.id);
    if (running) continue;
    if (!lot || !p || p.householdId !== house || now > f.until) {
      restore(c, house, f);
      continue;
    }
    const here = atVenue(c, house, lot.id);
    if (q) {
      const b = x.books[q.id];
      if (!b || b.t.callValue !== f.id || b.n.callPhase !== 1) restore(here, house, f);
      continue;
    }
    if (f.turn && now < f.turn) continue;
    f.turn = now + 3;
    if (p.location.kind !== 'lot' || p.location.lotId !== lot.id) {
      const t = travelFor(s, p.id);
      if (!t && now + 190 >= f.until) restore(here, house, f);
      continue;
    }
    if (!free(here.s, p)) continue;
    const goal = table(here, p, lot);
    if (!goal) continue;
    const judges = Object.values(s.people)
      .filter((o) => o.householdId !== house && available(here, o, 70))
      .sort(
        (a, b) =>
          Number(b.location.lotId === lot.id) - Number(a.location.lotId === lot.id) ||
          (b.skills.gardening?.level || 0) - (a.skills.gardening?.level || 0),
      );
    for (const guest of judges) {
      const r = request(here, p, {
        guest,
        code: 'fair.judge',
        scene: 55,
        step: f.step,
        minutes: 16,
        value: f.id,
        goal,
      });
      if (!r.ok) continue;
      f.judge = guest.id;
      f.spot = goal;
      if (house === s.activeHouseholdId) note(c, guest.firstName + ' · ⚖ · ' + lot.name, p.id);
      break;
    }
  }
}
export function judge(c: LifeContext, j: Job) {
  const { s } = c,
    x = s.journal!.square;
  const f = x.entries?.[j.house],
    p = s.people[j.who[0]],
    q = s.people[j.who[1]];
  if (
    !f ||
    !q ||
    !p ||
    j.started === undefined ||
    f.id !== j.id ||
    f.judge !== q.id ||
    p.id !== f.who ||
    j.lot !== f.address
  )
    return;
  const a = p.location,
    b = q.location;
  if (
    a.kind !== 'lot' ||
    b.kind !== 'lot' ||
    a.lotId !== f.address ||
    b.lotId !== a.lotId ||
    a.level !== b.level ||
    dist(a, b) > 2.25
  ) {
    restore(c, j.house, f);
    return;
  }
  const item = f.item,
    h = book(x, j.house),
    u = book(x, p.id),
    d = Math.floor(s.clock.minutes / 1440);
  delete x.entries![j.house];
  h.n.showDay = d + 1;
  const skill =
    item.kind === 'bottle' ? u.n.press : item.kind === 'harvest' ? p.skills.gardening?.level : u.n.ranch;
  const rating =
    item.kind === 'bottle'
      ? 0.74 * item.bottle.quality + Math.min(24, ageOf(item.bottle, d) * 4 + oakDays(item.bottle, d) * 3)
      : item.kind === 'harvest'
        ? 37 + 17 * item.batch.quality - Math.min(28, Math.max(0, d - item.batch.day - 1) * 3)
        : item.quality * 0.91;
  const grade = clamp(Math.round(rating + Math.min(9, skill || 0) + (q.skills.gardening?.level || 0) * 0.35));
  const name = itemTitle(item, d).slice(0, 280);
  const results = (x.results ??= []);
  results.push({
    name,
    grade,
    day: d,
    contestant: p.firstName,
    owner: j.house,
    lot: f.address,
    judge: q.firstName,
  });
  if (results.length > 240) results.shift();
  const winners = results.filter(
    (a) => a.owner !== j.house && a.day === d && a.lot === j.lot && a.grade > grade,
  );
  const place = 1 + winners.length,
    prize = grade >= 92 ? 85 : grade >= 82 ? 55 : grade >= 65 ? 25 : 0;
  const msg = grade + ' / 100 · ' + name + ' · ⚖ ' + q.firstName;
  h.t.fair = msg.slice(0, 310);
  h.n.fairGrade = grade;
  log(s, j.house, p.firstName, '🏆 ' + msg);
  if (prize) {
    pay(c, j.house, Math.ceil(prize / place), 'County fair · ' + name);
    add(h, 'prestige');
  }
  bond(s, p, q, 3);
  if (s.activeHouseholdId === j.house) note(c, '🏆 ' + msg, p.id);
}
