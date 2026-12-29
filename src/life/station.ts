import type { WorldState, Person } from '../core/types';
import type { EventAction } from './evening';
import { active, member, ref, natural, ok, fail, type LifeContext } from './shared';
import { transact } from '../core/state';
import { branch, settled, route, running } from './branches';
import { computeRooms } from '../world/rooms';
import { newId } from '../core/ids';
import { skillLevelFor } from '../sim/skills';
import { pack } from './moving';

export type Camera = { lot: string; x: number; z: number; r: number; zoom: number; level: number };
type Project = {
  tries?: Record<string, number>;
  dream: string;
  hobby: string;
  mentor: string;
  model: string;
  step: number;
  color: number;
  next: number;
  practice: number;
  certificate: boolean;
};
type Decision = {
  proposal: string;
  budget: number;
  paid: number;
  hours: number;
  voters: string[];
  done: boolean;
};
type Transfer = { kind: string; id: string; name: string; to: string };
type Flat = { payer: string; rate: number; day: number };
export type Succession = {
  projects: Record<string, Project>;
  rooms: Record<string, string>;
  property: Record<string, string>;
  council: Record<string, Decision>;
  plans: Record<string, Transfer[]>;
  flats: Record<string, Flat>;
  cameras: Record<string, Camera>;
  signs: Record<string, { name: string; width: number; height: number }>;
};
export function readLegacy(s: WorldState, x?: Succession) {
  const out: Succession = {
    projects: {},
    rooms: {},
    property: {},
    council: {},
    plans: {},
    flats: {},
    cameras: {},
    signs: {},
  };
  const str = (v: string) => typeof v === 'string' && v.length <= 120;
  for (const [id, p] of Object.entries(x?.projects || {}))
    if (
      ref(id) &&
      s.people[id] &&
      p &&
      [p.dream, p.hobby, p.mentor, p.model].every(str) &&
      (!p.tries || (typeof p.tries === 'object' && Object.values(p.tries).every(natural))) &&
      [p.next, p.step, p.practice, p.color].every(natural)
    )
      out.projects[id] = p;
  for (const [id, d] of Object.entries(x?.council || {}))
    if (
      ref(id) &&
      d &&
      str(d.proposal) &&
      [d.paid, d.hours, d.budget].every(natural) &&
      Array.isArray(d.voters) &&
      d.voters.every(ref)
    )
      out.council[id] = d;
  for (const [id, row] of Object.entries(x?.plans || {}))
    if (ref(id) && Array.isArray(row))
      out.plans[id] = row
        .filter((r) => r && ref(r.to) && ref(r.id) && str(r.kind) && str(r.name))
        .slice(0, 40);
  for (const [id, r] of Object.entries(x?.flats || {}))
    if (ref(id) && r && ref(r.payer) && natural(r.day) && natural(r.rate) && r.rate <= 500) out.flats[id] = r;
  for (const [id, r] of Object.entries(x?.cameras || {}))
    if (
      ref(id) &&
      r &&
      ref(r.lot) &&
      [r.x, r.z, r.zoom, r.level, r.r].every(Number.isFinite) &&
      r.zoom >= 0.48 &&
      r.zoom <= 4.2 &&
      natural(r.r) &&
      r.r < 4 &&
      natural(r.level)
    )
      out.cameras[id] = r;
  for (const k of ['rooms', 'property'] as const)
    for (const [id, v] of Object.entries(x?.[k] || {})) if (ref(id) && str(v)) out[k][id] = v;
  for (const [id, v] of Object.entries(x?.signs || {}))
    if (
      ref(id) &&
      v &&
      str(v.name) &&
      natural(v.width) &&
      v.width <= 22 &&
      natural(v.height) &&
      v.height <= 32
    )
      out.signs[id] = v;
  return out;
}
export const project = (x: Succession, id: string) =>
  (x.projects[id] ??= {
    dream: '',
    hobby: '',
    mentor: '',
    model: '',
    color: 0,
    step: 0,
    next: 0,
    practice: 0,
    certificate: false,
  });
export function legacyTick(c: LifeContext) {
  const { s } = c,
    now = s.clock.minutes;
  if (now % 1440 !== 480) return;
  for (const [h, f] of Object.entries(s.journal!.evening.legacy.flats)) {
    const p = s.people[f.payer],
      day = Math.floor(now / 1440);
    if (!p || !s.households[h] || day <= f.day || p.householdId === h) continue;
    f.day = day;
    if (transact(s, c.events, p.householdId, -100 * f.rate, 'family', 'Room').ok)
      transact(s, c.events, h, 100 * f.rate, 'family', 'Room');
  }
}
export function legacyAction(c: LifeContext, a: EventAction, p: Person) {
  const { s } = c,
    j = s.journal!,
    h = active(s),
    l = s.lots[s.activeLotId],
    z = j.evening.legacy,
    now = Math.ceil(s.clock.minutes),
    day = Math.floor(now / 1440);
  const id = a.id || '',
    n = a.n || 0,
    v = a.value?.trim() || '',
    q = ref(v) ? s.people[v] : undefined,
    t = j.trades[h.id],
    x = t?.shops[n],
    b = x && branch(x, day),
    f = project(z, p.id);
  const no = fail('Check the time, location and participants.'),
    low = fail('Check stock or funds.');
  const pay = (m: number, name: string, hid = h.id) => transact(s, c.events, hid, m * 100, 'family', name).ok;
  const plans = (z.plans[h.id] ??= []);
  const decision = z.council[h.id];
  if (!ref(id) && id !== '') return no;
  const onLoan = (id: string) => Object.values(j.evening.clubs).some((club) => club.entries.includes(id));
  if (
    ['craft', 'sell', 'gift'].includes(a.action) &&
    (onLoan(p.id) || (a.action === 'gift' && q && onLoan(q.id)))
  )
    return fail('Return the exhibit first.');
  switch (a.action) {
    case 'dream':
    case 'hobby':
      if (a.action === 'dream' && f.dream !== v) {
        f.certificate = false;
        f.practice = 0;
      }
      f[a.action] = v.slice(0, 36);
      return ok;
    case 'mentor':
      if (!q || !['youngAdult', 'adult', 'elder'].includes(q.lifeStage) || p === q) return no;
      f.mentor = q.id;
      return ok;
    case 'lesson':
    case 'craft': {
      if (now < f.next) return fail('Finish the current task first.');
      if (a.action === 'lesson') {
        if (
          !s.people[f.mentor] ||
          f.certificate ||
          !f.dream ||
          s.people[f.mentor].location.kind !== 'lot' ||
          p.location.kind !== 'lot'
        )
          return no;
        if (f.practice >= 3 && n !== [2, 0, 1][['rail', 'bread', 'pool'].indexOf(f.dream)])
          return fail('Try another tool.');
        if (++f.practice > 3) f.certificate = true;
      } else {
        const work = l.objects[id];
        if (
          !work ||
          !['counter', 'dining', 'games', 'desk', 'end', 'coffee'].includes(
            c.db.objects[work.defId].subcategory || '',
          ) ||
          f.step >= 3
        )
          return no;
        if (!f.step) {
          if (!v || !pay(-25, 'Model')) return low;
          f.model = v.slice(0, 22);
          f.color = n % 4;
        }
        f.step++;
      }
      const skill = f.dream === 'bread' ? 'baking' : f.dream === 'pool' ? 'logic' : 'handiness';
      const sk = (p.skills[skill] ??= { level: 1, xp: 0 });
      sk.xp += f.certificate ? 130 : 40;
      sk.level = skillLevelFor(c.db.skills[skill], sk.xp);
      f.next = now + 45;
      return ok;
    }
    case 'sell':
    case 'gift': {
      if (f.step !== 3 || now < f.next) return no;
      if (q && a.action === 'gift') {
        const g = project(z, q.id);
        if (g.step) return no;
        g.model = f.model;
        g.color = f.color;
        g.step = 3;
      } else if (a.action === 'sell') pay(f.certificate ? 130 : 65, f.model);
      else return no;
      f.step = 0;
      f.model = '';
      return ok;
    }
    case 'room': {
      const room = computeRooms(l, n).find((r) => r.id === Number(id) && !r.outdoor);
      if (l.id !== h.homeLotId || !room || n >= l.levels) return no;
      z.rooms[l.id + ':' + n + ':' + id] = v;
      for (const o of Object.values(l.openings))
        if (room.sides.some((k) => k.wallId === o.wallId) && c.db.openings[o.defId]?.kind === 'door') {
          o.access = v === 'home' || q ? 2 : 0;
          o.guestKey = q?.id || '';
        }
      c.events.emit({ type: 'lot.changed', lotId: l.id, what: 'openings' });
      return ok;
    }
    case 'sign':
      if (l.id !== h.homeLotId || !l.openings[id] || n < 6 || n > 22 || !natural(a.m) || a.m < 8 || a.m > 32)
        return no;
      z.signs[id] = { name: v.slice(0, 16), width: n, height: a.m };
      return ok;
    case 'property':
      if (!l.objects[id] || l.id !== h.homeLotId || !q) return no;
      z.property[id] = q.id;
      return ok;
    case 'roommate':
      if (
        !q ||
        !s.households[q.householdId]?.homeLotId ||
        h.id === q.householdId ||
        n > 500 ||
        !h.homeLotId ||
        Object.values(z.flats).some((g) => g.payer === q.id)
      )
        return no;
      z.flats[h.id] = { payer: q.id, rate: n, day };
      return ok;
    case 'endRent': {
      const tenant = z.flats[h.id]?.payer;
      if (tenant && s.people[tenant]?.location.kind === 'lot')
        s.schedule.push({
          kind: 'visitLeave',
          at: now + 1,
          occurrence: 'move-back:' + tenant + ':' + now,
          personId: tenant,
        });
      delete z.flats[h.id];
      return ok;
    }
    case 'propose':
      if (!v || n < 20 || n > 5000 || (decision && !decision.done && decision.paid)) return no;
      z.council[h.id] = { proposal: v, budget: n, paid: 0, voters: [], hours: 0, done: false };
      return ok;
    case 'contribute': {
      if (!decision || decision.done) return no;
      const left = decision.budget - decision.hours * 10 - decision.paid;
      if (n) {
        const amt = Math.min(n, left);
        if (!pay(-amt, decision.proposal)) return low;
        decision.paid += amt;
      } else {
        if (f.next > now) return no;
        decision.hours++;
        f.next = now + 60;
        p.needs.energy = Math.max(0, p.needs.energy - 4);
      }
      if (!decision.voters.includes(p.id)) decision.voters.push(p.id);
      if (decision.hours * 10 + decision.paid >= decision.budget) {
        decision.done = true;
        pay(decision.budget, decision.proposal);
      }
      return ok;
    }
    case 'plan': {
      if (!q || !['youngAdult', 'adult', 'elder'].includes(q.lifeStage) || plans.length >= 40) return no;
      const kind = a.ids?.[0] || '';
      let name = '';
      if (kind === 'business' && x) {
        name = x.name;
        branch(x, day).key ??= newId(s, 'plan');
      }
      if (kind === 'property' && l.id === h.homeLotId && l.objects[id])
        name = c.db.objects[l.objects[id].defId].name;
      if (kind === 'cottage' && j.coast.owners.includes(h.id) && !j.coast.owners.includes(q.householdId))
        name = 'Talltorpet';
      if (kind === 'home' && q.householdId === h.id && h.homeLotId) name = s.lots[h.homeLotId].name;
      if (!name) return no;
      const key = kind === 'business' ? x.branch!.key! : id;
      z.plans[h.id] = [
        ...plans.filter((r) => r.id !== key || r.kind !== kind),
        { kind, id: key, name, to: q.id },
      ];
      return ok;
    }
    case 'decline':
      plans.splice(n, 1);
      return ok;
    case 'confirm': {
      const row = plans[n],
        dest = row && s.people[row.to],
        other = dest && s.households[dest.householdId];
      if (!row || !dest || !other) return no;
      if (row.kind === 'business') {
        const i = t?.shops.findIndex((x) => x.branch?.key === row.id) ?? -1;
        if (i < 0) return no;
        const company = t.shops[i],
          account = branch(company, day);
        if (other !== h) {
          let recipient = j.trades[other.id];
          if (!recipient) {
            recipient = {
              shops: [],
              courses: {},
              shifts: {},
              produce: 0,
              keep: false,
              bank: 0,
              loan: 0,
              properties: [],
              day,
            };
            j.trades[other.id] = recipient;
          }
          if (
            recipient.shops.length >= 24 ||
            h.memberIds.some((id) => s.people[id]?.queue.some((a) => a.interactionId === 'bakeryStep'))
          )
            return no;
          t.shops.splice(i, 1);
          recipient.shops.push(company);
        }
        company.owner = dest.id;
        account.manager = dest.firstName + ' ' + dest.lastName;
      } else if (row.kind === 'cottage') {
        const i = j.coast.owners.indexOf(h.id);
        if (i < 0 || j.coast.owners.includes(other.id)) return no;
        j.coast.owners[i] = other.id;
      } else if (row.kind === 'property') {
        if (other !== h) {
          const r = pack(c, [row.id]);
          if (!r.ok) return r;
          r.send(other);
        }
        z.property[row.id] = dest.id;
      } else if (row.kind === 'home' && other === h && h.homeLotId) {
        z.property[h.homeLotId] = dest.id;
        h.memberIds = [dest.id, ...h.memberIds.filter((i) => i !== dest.id)];
      } else return no;
      plans.splice(n, 1);
      return ok;
    }
  }
  if (!x || !b || !h.memberIds.includes(x.owner)) return no;
  const amt = a.m ?? 0;
  if (!natural(amt) || amt > 100000) return no;
  switch (a.action) {
    case 'bank':
      if (!amt || !pay(-amt, x.name)) return low;
      b.cash = (b.cash || 0) + amt;
      return ok;
    case 'dividend': {
      if (!amt || b.cash === undefined || b.cash < amt) return low;
      const partner = b.partner && s.people[b.partner],
        share = partner ? Math.floor((amt * (b.percent || 0)) / 100) : 0;
      if (partner && s.households[partner.householdId]) pay(share, x.name, partner.householdId);
      else if (share) return no;
      pay(amt - share, x.name);
      b.cash -= amt;
      return ok;
    }
    case 'associate':
      if (!q || !s.households[q.householdId]?.homeLotId || q.id === x.owner || amt > 90 || !amt || b.partner)
        return no;
      b.partner = q.id;
      b.percent = amt;
      return ok;
    case 'buyout': {
      const other = b.partner && s.people[b.partner];
      if (!amt || !other || (other.householdId === h.id && other.id === x.owner) || !pay(-amt, x.name))
        return low;
      pay(amt, x.name, other.householdId);
      b.partner = '';
      b.percent = 0;
      return ok;
    }
    case 'orderCoffee': {
      const bakery = t.shops[amt],
        seller = bakery && branch(bakery, day);
      if (
        !seller ||
        bakery.type !== 3 ||
        x === bakery ||
        bakery.stock <= bakery.order ||
        b.cash === undefined ||
        seller.cash === undefined ||
        b.cash < bakery.price
      )
        return low;
      bakery.stock--;
      bakery.sales++;
      b.cash -= bakery.price;
      seller.cash += bakery.price;
      settled(x, -bakery.price, day);
      settled(bakery, bakery.price, day);
      b.coffee = (b.coffee || 0) + 1;
      return ok;
    }
    case 'crew': {
      if (
        !q ||
        !['teen', 'youngAdult', 'adult', 'elder'].includes(q.lifeStage) ||
        amt > 2 ||
        t.shops.some((y) => y !== x && y.evening === x.evening && y.branch?.crew?.includes(q.id))
      )
        return no;
      const crew = (b.crew ??= ['', '', '']);
      for (let i = 0; i < 3; i++) if (crew[i] === q.id) crew[i] = '';
      crew[amt] = q.id;
      x.staff = crew.filter(Boolean).length;
      return ok;
    }
    case 'substitute':
      b.temp = b.temp === p.id ? '' : p.id;
      return ok;
    case 'rest':
      b.rest = (b.rest || 0) > now ? 0 : now + 30;
      return ok;
    case 'mentorShift':
      if (!q) return no;
      b.trial = b.trial ? 0 : now + 10080;
      b.deputy = b.trial ? q.id : '';
      return ok;
    case 'second':
      if (!l.objects[id] || b.lot !== l.id || !route(l, c.db, id).length || id === b.station[3]) return no;
      b.second = b.second === id ? '' : id;
      return ok;
    case 'refund': {
      if (x.type !== 12 || !b.returns.length) return no;
      b.returns.shift();
      x.stock++;
      return ok;
    }
    case 'custom':
      if (x.type !== 11 || !x.stock || !v || !running(x, now)) return low;
      b.recipe = v.slice(0, 22);
      x.stock--;
      b.returns.push({ amount: x.price + 20, end: now + 60, tended: false });
      return ok;
    default:
      return no;
  }
}
