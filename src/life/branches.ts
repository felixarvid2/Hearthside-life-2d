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
];
export const units = [0, 0, 0, 18, 55, 80, 95, 115, 22, 25, 28];
const durations = [0, 0, 0, 0, 1440, 180, 1440, 60, 0, 10080, 240];
export type Branch = {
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
    b.returns.every((r) => r && natural(r.end) && natural(r.amount) && r.amount <= 120) &&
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
    if (!transact(s, c.events, home.id, n * 100, 'family', x.name).ok) return false;
    settled(x, n, day);
    return true;
  };
  const bad = fail('Check stock or funds.');
  switch (a.action) {
    case 'close':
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
      if (b.phase === 0 && home.funds < 1800 && !s.settings.unlimitedFunds) return bad;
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
      transact(s, c.events, id, amount * 100, 'family', x.name, { allowDebt: true });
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
      if (x.type !== 10) x.stock++;
      x.history.unshift('✓ ' + n);
      x.history.length = Math.min(7, x.history.length);
    }
    b.returns = b.returns.filter((r) => r.end > now);
    if (!running(x, now)) {
      b.arrival = 0;
      continue;
    }
    if (b.paid < day && x.staff) {
      credit(-x.staff * b.wage);
      b.paid = day;
    }
    if (b.station[3] && b.lot && s.lots[b.lot] && (!b.arrival || now >= b.arrival + 30)) {
      b.path = route(s.lots[b.lot], c.db, b.station[3]);
      b.arrival = now + 10;
    }
    if (b.station[3] && !b.path.length) continue;
    if (
      !x.staff ||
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
