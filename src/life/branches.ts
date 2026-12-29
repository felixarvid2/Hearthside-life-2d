import type { WorldState, Lot, TilePos } from '../core/types';
import type { ContentDB } from '../content/types';
import type { LifeContext } from './shared';
import { active, fail, ok, ref, natural, member } from './shared';
import { routeTo } from './studio/storeys';
import type { Shop, Trade, TradeAction } from './enterprise';
import { transact } from '../core/state';
import { rotatedSize } from '../core/geometry';

import { hashString } from '../sim/context';

export const sectors: [string, string][] = [
  ['Butik', 'Store'],
  ['Kafé', 'Café'],
  ['Restaurang', 'Restaurant'],
  ['Bageri', 'Bakery'],
  ['Hund- och kattpensionat', 'Pet hotel'],
  ['Cykeluthyrning', 'Bike hire'],
  ['Bed & breakfast', 'Bed & breakfast'],
  ['Båtuthyrning', 'Boat hire'],
  ['Fiskebutik', 'Fish shop'],
  ['Stuguthyrning', 'Holiday rentals'],
  ['Renoveringsfirma', 'Renovations'],
  ['Hobbybutik', 'Hobby shop'],
  ['Biljardhall', 'Pool hall'],
];
export const supplies: [string, string][] = [
  ['', ''],
  ['', ''],
  ['', ''],
  ['Baka en sats', 'Bake a batch'],
  ['Inred djurplats', 'Prepare enclosure'],
  ['Köp cykel', 'Buy bike'],
  ['Förbered gästrum', 'Prepare guest room'],
  ['Köp roddbåt', 'Buy rowboat'],
  ['Köp dagens fångst', 'Buy fresh catch'],
  ['Förbered stugvecka', 'Prepare cottage week'],
  ['Köp virke', 'Buy timber'],
  ['Köp lok och delar', 'Buy train kits'],
  ['Förbered bord', 'Set up table'],
];
export const jobs: [string, string][] = [
  ['', ''],
  ['', ''],
  ['', ''],
  ['Sälj bakverk', 'Sell pastries'],
  ['Ta emot djur', 'Check in pet'],
  ['Hyr ut cykel', 'Rent bike'],
  ['Checka in gäst', 'Check in guest'],
  ['Hyr ut båt', 'Rent boat'],
  ['Sälj fisk', 'Sell fish'],
  ['Hyr ut en vecka', 'Rent for a week'],
  ['Lämna offert', 'Quote for a job'],
  ['Sälj startpaket', 'Sell starter kit'],
  ['Boka klubbtimme', 'Reserve club hour'],
];
export const units = [0, 0, 0, 18, 55, 80, 95, 115, 22, 25, 28, 17, 100];
const durations = [0, 0, 0, 0, 1440, 180, 1440, 60, 0, 10080, 240, 0, 60];
export type Branch = {
  temp?: string;
  key?: string;
  cash?: number;
  crew?: string[];
  partner?: string;
  percent?: number;
  deputy?: string;
  trial?: number;
  rest?: number;
  coffee?: number;
  second?: string;
  customers?: { id: string; at: number; end: number; till: string; paid: boolean; walk: TilePos[] }[];
  manager: string;
  wage: number;
  closed: boolean;
  lot: string;
  station: string[];
  till: number;
  week: number;
  total: number;
  prior: number;
  paid: number;
  expires: number;
  returns: { end: number; amount: number; tended: boolean }[];
  path: TilePos[];
  arrival: number;
  recipe: string;
  phase: number;
};
export function branch(x: Shop, day: number): Branch {
  return (x.branch ??= {
    manager: '',
    wage: 22,
    closed: false,
    lot: '',
    station: [],
    till: 0,
    week: Math.floor(day / 7),
    total: 0,
    prior: 0,
    paid: day - 1,
    expires: 0,
    returns: [],
    path: [],
    arrival: 0,
    recipe: '',
    phase: 0,
  });
}
export function validBranch(b: Branch) {
  return (
    !!b &&
    (b.cash === undefined || Number.isSafeInteger(b.cash)) &&
    (!b.crew || (Array.isArray(b.crew) && b.crew.length <= 3 && b.crew.every((v) => !v || ref(v)))) &&
    (!b.partner || (ref(b.partner) && natural(b.percent) && b.percent <= 90)) &&
    (!b.customers ||
      (Array.isArray(b.customers) &&
        b.customers.length <= 6 &&
        b.customers.every(
          (g) =>
            g &&
            ref(g.id) &&
            ref(g.till) &&
            natural(g.at) &&
            natural(g.end) &&
            Array.isArray(g.walk) &&
            g.walk.length <= 4096 &&
            g.walk.every((p) => p && natural(p.x) && natural(p.z)),
        ))) &&
    [b.manager, b.lot, b.recipe].every((x) => typeof x === 'string' && x.length <= 100) &&
    [b.week, b.wage, b.expires, b.arrival, b.phase].every(natural) &&
    [b.total, b.prior, b.till, b.paid].every(Number.isSafeInteger) &&
    b.wage <= 100 &&
    b.phase <= 4 &&
    Array.isArray(b.station) &&
    b.station.length <= 4 &&
    b.station.every((x) => !x || ref(x)) &&
    Array.isArray(b.returns) &&
    b.returns.length <= 128 &&
    b.returns.every((r) => r && natural(r.end) && natural(r.amount) && r.amount <= 140) &&
    Array.isArray(b.path) &&
    b.path.length <= 4096 &&
    b.path.every((p) => p && natural(p.x) && natural(p.z) && natural(p.level ?? 0))
  );
}
export function settled(x: Shop, n: number, day: number) {
  const b = branch(x, day),
    w = Math.floor(day / 7);
  if (w > b.week) {
    b.prior = w === b.week + 1 ? b.total : 0;
    b.week = w;
    b.total = 0;
  }
  b.total += n;
  b.till += n;
  x.net += n;
}
export function route(l: Lot, db: ContentDB, id: string, customer = true) {
  const o = l.objects[id];
  if (!o) return [];
  const { w, d } = rotatedSize(db.objects[o.defId].footprint, o.rot);
  const plan = customer
    ? { ...l, openings: Object.fromEntries(Object.entries(l.openings).filter(([, v]) => !v.access)) }
    : l;
  for (const [x, z] of [
    [o.x, o.z + d],
    [o.x + w, o.z],
    [o.x - 1, o.z],
    [o.x, o.z - 1],
  ]) {
    if (x < 0 || z < 0 || x >= l.width || z >= l.depth) continue;
    const path = routeTo(plan, db, { level: o.level, x, z });
    if (path) return path;
  }
  return [];
}
export function running(x: Shop, now: number) {
  const hour = (now % 1440) / 60;
  return !x.branch?.closed && (x.evening ? hour >= 16 && hour < 23 : hour >= 7 && hour < 16);
}
export function competing(t: Trade, x: Shop, name: string, evening = x.evening) {
  return (
    !!name &&
    t.shops.some(
      (y) => y !== x && y.evening === evening && y.branch?.manager.toLowerCase() === name.toLowerCase(),
    )
  );
}
export function manageBranch(c: LifeContext, a: TradeAction, t: Trade, x: Shop, day: number) {
  const { s, db } = c,
    p = member(s, a.personId)!,
    b = branch(x, day),
    now = s.clock.minutes,
    i = a.choice || 0,
    v = a.value?.trim() || '',
    home = active(s),
    l = s.lots[s.activeLotId];
  const pay = (n: number) => {
    if (b.cash !== undefined) {
      if (b.cash + n < 0) return false;
      b.cash += n;
    } else if (!transact(s, c.events, home.id, n * 100, 'family', x.name).ok) return false;
    settled(x, n, day);
    return true;
  };
  const bad = fail('Check stock or funds.');
  switch (a.action) {
    case 'close':
      b.customers = [];
      b.closed = !b.closed;
      b.path = [];
      b.arrival = 0;
      return ok;
    case 'supervise':
      if (v.length > 24 || i < 10 || i > 100 || !natural(i)) return fail('Choose a daily wage of 10–100.');
      if (competing(t, x, v)) return fail('Manager already booked for this shift.');
      b.manager = v;
      b.wage = i;
      if (v && !x.staff) x.staff = 1;
      return ok;
    case 'station': {
      const o = l.objects[v];
      if (!o || i > 3 || (l.ownerHouseholdId && l.ownerHouseholdId !== home.id))
        return fail('Choose your premises.');
      if (x.type === 12 && i === 3 && o.defId !== 'billiard-table') return fail('Choose a free table.');
      if (i === 1 && db.objects[o.defId].subcategory !== 'stove') return fail('Choose an oven.');
      const path = route(l, db, v, i === 3);
      if (!path.length) return fail('No public route to the counter.');
      if (b.lot !== l.id) {
        b.phase = 0;
        b.station = [];
      }
      b.lot = l.id;
      while (b.station.length <= i) b.station.push('');
      b.station[i] = v;
      if (i === 3) {
        b.path = path;
        b.arrival = Math.ceil(now) + 10;
      }
      return ok;
    }
    case 'bake': {
      if (
        x.type !== 3 ||
        b.lot !== l.id ||
        !b.station[3] ||
        p.location.kind !== 'lot' ||
        p.location.lotId !== l.id ||
        b.phase > 3
      )
        return fail('Set up four stations first.');
      if (b.station.length !== 4 || !b.station.every((id) => l.objects[id]))
        return fail('Set up four stations first.');
      if (b.phase === 0 && (b.cash ?? home.funds / 100) < 18 && !s.settings.unlimitedFunds) return bad;
      if (b.phase === 0)
        b.recipe =
          s.journal!.family.recipes.find((q) => q.name === v && q.learned.includes(p.id))?.name || '';
      const goal = route(l, db, b.station[b.phase], false).at(-1);
      if (!goal) return fail('Check the next station.');
      if (p.queue.some((a) => a.interactionId === 'bakeryStep'))
        return fail('Finish the current task first.');
      return c.sim.queue(p.id, {
        interactionId: 'bakeryStep',
        target: { kind: 'tile', x: goal.x, z: goal.z, level: goal.level },
        data: { branch: a.index || 0, phase: b.phase },
        source: 'player',
      });
    }
    case 'prepare': {
      const cost = units[x.type];
      if (x.type < 3 || x.stock + x.order + b.returns.length >= 40) return bad;
      if (x.type === 9 && (!s.journal?.coast.owners.includes(home.id) || x.stock + b.returns.length > 0))
        return fail('Buy a cottage and check the calendar first.');
      if (x.type === 7 && !s.journal?.coast.pier) return fail('Build a pier first.');
      if (!pay(-cost)) return bad;
      x.stock += x.type === 3 || x.type === 8 ? 3 : 1;
      if (x.type === 8) b.expires = day + 1;
      return ok;
    }
    case 'service': {
      if (!running(x, now) || x.type < 3 || x.stock <= 0 || x.last > now)
        return fail('Check opening hours, available stock and reservations.');
      if (b.station[3] && (!s.lots[b.lot] || !route(s.lots[b.lot], db, b.station[3]).length))
        return fail('No public route to the counter.');
      if (x.type === 9) {
        const k = s.journal!.coast;
        if (
          !k.owners.includes(home.id) ||
          k.busy > now ||
          Object.values(k.trips).some((r) => r.lot === k.lots[0] && r.back > now && r.start < now + 10080)
        )
          return fail('The family is using the cottage.');
        k.busy = Math.ceil(now) + 10080;
      }
      const term = durations[x.type];
      if (term) b.returns.push({ amount: x.price, end: Math.ceil(now) + term, tended: false });
      else {
        pay(x.price);
        x.sales++;
      }
      x.stock--;
      x.last = Math.ceil(now) + 30;
      return ok;
    }
    case 'tend': {
      const r = b.returns[i];
      if (!r || r.tended || !pay(-5)) return bad;
      r.tended = true;
      return ok;
    }
    default:
      return fail('Choose a task.');
  }
}
export function storeTick(c: LifeContext, id: string, t: Trade, day: number) {
  const { s } = c,
    now = s.clock.minutes;
  for (const x of t.shops) {
    const b = branch(x, day);
    function credit(amount: number) {
      if (b.cash !== undefined) b.cash += amount;
      else transact(s, c.events, id, amount * 100, 'family', x.name, { allowDebt: true });
      settled(x, amount, day);
    }
    if (x.type === 8 && b.expires && day >= b.expires) {
      x.stock = 0;
      b.expires = 0;
      x.order = 0;
    }
    for (const r of b.returns.filter((r) => r.end <= now)) {
      const n = r.amount * (x.type === 9 ? 7 : 1) + (r.tended ? 12 : 0);
      credit(n);
      x.sales++;
      if (x.type !== 10 && x.type !== 11) x.stock++;
      x.history.unshift('✓ ' + n);
      x.history.length = Math.min(7, x.history.length);
    }
    b.returns = b.returns.filter((r) => r.end > now);
    if (!running(x, now)) {
      b.arrival = 0;
      b.customers = [];
      b.temp = '';
      continue;
    }
    if (
      x.type === 12 &&
      b.station[3] &&
      b.returns.length &&
      s.lots[b.lot]?.objects[b.station[3]]?.condition.broken
    ) {
      x.stock += b.returns.length;
      b.returns = [];
    }
    if (b.paid < day && x.staff) {
      credit(-x.staff * b.wage);
      b.paid = day;
    }
    if (b.station[3] && b.lot && s.lots[b.lot] && (!b.arrival || now >= b.arrival + 30)) {
      b.path = route(s.lots[b.lot], c.db, b.station[3]);
      b.arrival = now + 10;
    }
    if (b.trial && b.trial <= now) {
      b.trial = 0;
      b.deputy = '';
    }
    if (b.station[3] && b.lot && s.lots[b.lot] && [0, 1, 2, 3, 11, 12].includes(x.type)) {
      const team = b.crew?.filter(Boolean).length || x.staff;
      const deputy = b.trial && b.trial > now && b.deputy && s.people[b.deputy];
      const temp = b.temp && s.people[b.temp]?.location;
      const ready =
        !!(temp && temp.kind === 'lot' && temp.lotId === b.lot) ||
        ((team > 0 || !!deputy) && (b.rest || 0) <= now);
      const people = (b.customers = (b.customers || []).filter((g) => g.end > now));
      const l = s.lots[b.lot];
      for (const g of people) {
        if (
          !g.paid &&
          s.people[g.id]?.location.kind === 'offlot' &&
          now >= g.at &&
          now <= g.end - 10 &&
          ready &&
          x.stock > x.order &&
          route(l, c.db, g.till).length &&
          x.price <= 40 + x.quality * 12
        ) {
          g.paid = true;
          x.stock--;
          if (x.type === 12) b.returns.push({ amount: x.price, end: now + 60, tended: false });
          else {
            x.sales++;
            credit(x.price);
          }
          if (b.coffee) {
            b.coffee--;
            credit(8);
          }
          x.history.unshift(
            '✓ ' +
              String(Math.floor(now / 60) % 24).padStart(2, '0') +
              ':' +
              String(now % 60).padStart(2, '0') +
              ' · ' +
              x.price,
          );
          x.history.length = Math.min(7, x.history.length);
          g.end = now + 15;
        }
      }
      if (now % 30 === 0 && x.stock > x.order && b.path.length && now >= x.last) {
        const used = new Set(
          Object.values(s.journal!.trades).flatMap((rec) =>
            rec.shops.flatMap((y) => [
              ...(y.branch?.crew || []),
              ...(y.branch?.customers?.map((g) => g.id) || []),
            ]),
          ),
        );
        const choices = Object.values(s.people).filter(
          (p) =>
            !used.has(p.id) &&
            p.householdId !== id &&
            p.location.kind === 'offlot' &&
            p.location.place === 'home' &&
            p.lifeStage === 'adult',
        );
        const count = Math.min(x.stock - x.order, choices.length, 6 - people.length, x.ad > day ? 4 : 2);
        for (let i = 0; i < count; i++) {
          const till = i % 2 && b.second && team > 1 ? b.second : b.station[3],
            walk = route(l, c.db, till);
          if (walk.length)
            people.push({
              id: choices[i].id,
              till,
              walk,
              at: now + 10 + 5 * people.filter((g) => g.till === till && !g.paid).length,
              end: now + 35,
              paid: false,
            });
        }
      }
      continue;
    }
    if (b.station[3] && !b.path.length) continue;
    if (
      !x.staff ||
      (b.rest || 0) > now ||
      now < x.last ||
      now % 60 !== 0 ||
      x.price > 35 + x.quality * 12 + Math.max(0, b.wage - 22) ||
      x.stock <= x.order ||
      x.type === 9
    )
      continue;
    if (b.manager && hashString(x.name + day + now) % 4 === 1) continue;
    if (!b.manager && now % 180 !== 0) continue;
    const sold = Math.min(x.stock - x.order, x.staff + (x.ad > day ? 1 : 0));
    for (let i = 0; i < sold; i++) {
      x.stock--;
      if (durations[x.type]) b.returns.push({ end: now + durations[x.type], amount: x.price, tended: false });
      else {
        x.sales++;
        credit(x.price);
      }
    }
    x.history.unshift('☀ ' + day + ' · ' + sold + ' × ' + x.price);
    x.history.length = Math.min(7, x.history.length);
  }
}
