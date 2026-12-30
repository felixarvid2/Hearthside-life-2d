import {localOrGuest} from '../sim/city/residents';
import type { WorldState, Person, Lot } from '../core/types';
import type { ContentDB } from '../content/types';
import { active, fail, ok, natural, ref, type LifeContext } from './shared';
import { scheduleVisit } from '../sim/visitors';
import { log } from './year';
import { applyRelDelta } from '../sim/relationships';
import { schoolDayOn } from '../sim/school';
import { shiftOn } from '../sim/careers';
import { ensureLotBuilt } from '../world/lotBuilders';
import { transact } from '../core/state';
import { hashString } from '../sim/context';

export type Stay = {
  child: string;
  host: string;
  helper: string;
  bed: string;
  start: number;
  end: number;
  weekly: boolean;
  here: boolean;
  daycare?: boolean;
  outfit?: number;
  prior?: number;
};
type PromiseDate = {
  child: string;
  adult: string;
  friend: string;
  at: number;
  activity: number;
  missed: boolean;
};
type Recipe = { name: string; note: string; learned: string[]; last: number };
type Rights = { adult: string; child: string; mask: number };
type Room = { child: string; lot: string; item: string; color: string; last: number };
export type Family = {
  stays: Stay[];
  dates: PromiseDate[];
  recipes: Recipe[];
  rights: Rights[];
  rooms: Room[];
};
export type FamilyAction = {
  kind: 'kinship';
  action:
    | 'stay'
    | 'cancel'
    | 'rights'
    | 'promise'
    | 'postpone'
    | 'meet'
    | 'sorry'
    | 'decorate'
    | 'play'
    | 'recipe'
    | 'cook';
  personId: string;
  other?: string;
  target?: string;
  value?: string;
  n?: number;
  start?: number;
  end?: number;
  repeat?: boolean;
  daycare?: boolean;
  look?: number;
};
export function familyFrom(s: WorldState, f?: Family): Family {
  const person = (id: string) => ref(id) && !!s.people[id],
    lot = (id: string) => ref(id) && !!s.lots[id];
  const valid = <T>(a: T[] | undefined, test: (item: T) => boolean) =>
    Array.isArray(a) ? a.slice(0, 200).filter((x) => x && test(x)) : [];
  return {
    stays: valid(
      f?.stays,
      (x) =>
        person(x.child) &&
        person(x.helper) &&
        ref(x.host) &&
        !!s.households[x.host] &&
        (x.daycare === true || ref(x.bed)) &&
        natural(x.start) &&
        natural(x.end) &&
        x.start < x.end &&
        x.end - x.start <= 7 * 1440 &&
        typeof x.here === 'boolean' &&
        typeof x.weekly === 'boolean',
    ),
    dates: valid(
      f?.dates,
      (x) =>
        person(x.child) &&
        person(x.adult) &&
        person(x.friend) &&
        natural(x.at) &&
        natural(x.activity) &&
        x.activity < 3,
    ),
    recipes: valid(
      f?.recipes,
      (x) =>
        typeof x.name === 'string' &&
        typeof x.note === 'string' &&
        Array.isArray(x.learned) &&
        x.learned.every(ref) &&
        natural(x.last),
    ),
    rights: valid(f?.rights, (x) => person(x.child) && person(x.adult) && natural(x.mask) && x.mask < 8),
    rooms: valid(
      f?.rooms,
      (x) =>
        person(x.child) && lot(x.lot) && ref(x.item) && /^#[0-9a-f]{6}$/i.test(x.color) && natural(x.last),
    ),
  };
}
export const adult = (p: Person) => ['adult', 'youngAdult', 'elder'].includes(p.lifeStage);
export const pupil = (p: Person) => ['child', 'teen'].includes(p.lifeStage);
export const wish = (p: Person) => hashString(p.id) % 3;
export const paint = ['#639982', '#7195ca', '#d98270'];
export function beds(l: Lot, db: ContentDB) {
  return Object.values(l.objects).filter((o) =>
    db.objects[o.defId]?.interactions.some((i) => db.interactions[i]?.behavior === 'sleep'),
  );
}
export const permission = (s: WorldState, child: Person, helper: Person) =>
  s.journal?.family?.rights.find((x) => x.child === child.id && x.adult === helper.id)?.mask ??
  (helper.householdId === child.householdId ? 7 : 0);
export function available(db: ContentDB, p: Person, start: number) {
  const w = shiftOn(db, p, Math.floor(start / 1440));
  return !w || start < w.start - 45 || start >= w.end;
}
function bond(s: WorldState, a: Person, b: Person, n: number) {
  for (const [x, y] of [
    [a, b],
    [b, a],
  ])
    applyRelDelta(s, x.id, y.id, { trust: n, friendship: n }, s.clock.minutes);
}
export function overlaps(x: Stay, y: Stay) {
  const week = 10080;
  const i = x.weekly ? Math.max(0, Math.floor((y.start - x.start) / week)) : 0;
  const j = y.weekly ? Math.max(0, Math.floor((x.start - y.start) / week)) : 0;
  for (const a of x.weekly ? [i, i + 1] : [0])
    for (const b of y.weekly ? [j, j + 1] : [0])
      if (x.start + a * week < y.end + b * week && y.start + b * week < x.end + a * week) return true;
  return false;
}
export function familyAction(c: LifeContext, a: FamilyAction) {
  const { s, db } = c,
    f = s.journal!.family,
    h = active(s),
    now = s.clock.minutes,
    p = s.people[a.personId],
    o = s.people[a.other || ''],
    v = a.value?.trim() || '',
    n = a.n ?? 0;
  if (!p || !natural(n)) return fail('Choose a person.');
  const own = h.id === p.householdId;
  const child = pupil(p);
  const involved = own || o?.householdId === h.id;
  const pay = (amount: number, title: string) =>
    transact(s, c.events, h.id, -100 * amount, 'family', title).ok;
  const no = fail('Check people, time and availability.');
  switch (a.action) {
    case 'rights': {
      if (!own || !child || !o || !adult(o) || n > 7) return no;
      f.rights = f.rights.filter((x) => x.child !== p.id || x.adult !== o.id);
      f.rights.push({ adult: o.id, child: p.id, mask: n });
      return ok;
    }
    case 'stay': {
      if (
        !child ||
        !o ||
        !adult(o) ||
        !involved ||
        p.householdId === o.householdId ||
        !natural(a.start) ||
        !natural(a.end) ||
        a.start < now ||
        a.end <= a.start ||
        a.end - a.start > 6 * 1440
      )
        return no;
      const lot = s.lots[s.households[o.householdId]?.homeLotId || ''];
      if (!lot || !ensureLotBuilt(s, db, lot.id).ok) return no;
      if (
        Object.values(s.journal!.coast.trips).some(
          (r) => r.people.includes(p.id) && r.start < a.end! && r.back > a.start!,
        )
      )
        return no;
      if (!(permission(s, p, o) & 1) || (!a.daycare && !(permission(s, p, o) & 2)))
        return fail('Allow pickup and bedtime in the child’s household first.');
      if (!available(db, o, a.start)) return fail('Work overlaps pickup. Choose another adult or time.');
      const day = Math.floor(a.start / 1440),
        school = schoolDayOn(db, p, day);
      if (school && a.start >= school.start && a.start < school.end)
        return fail('Choose a time after school.');
      if (a.daycare && Math.floor(a.start / 1440) !== Math.floor(a.end / 1440)) return no;
      const x: Stay = {
        daycare: !!a.daycare,
        outfit: a.look,
        child: p.id,
        host: o.householdId,
        helper: o.id,
        bed: v,
        start: a.start,
        end: a.end,
        weekly: !!a.repeat,
        here: false,
      };
      const free = beds(s.lots[lot.id], db)
        .filter(
          (b) =>
            !Object.values(s.people).some((q) =>
              q.queue.some(
                (a) =>
                  a.target.kind === 'object' &&
                  a.target.objectId === b.id &&
                  a.interactionId === 'sleep' &&
                  x.start < now + 480,
              ),
            ),
        )
        .find((b) => b.id === v || (!v && !f.stays.some((y) => y.bed === b.id && overlaps(x, y))));
      if (!a.daycare && !free) return fail('Place a guest bed in Buy mode first.');
      x.bed = a.daycare ? '' : free!.id;
      if (f.stays.some((y) => ((!!x.bed && y.bed === x.bed) || y.child === p.id) && overlaps(x, y)))
        return fail('This bed or child is already booked.');
      f.stays.push(x);
      return ok;
    }
    case 'cancel': {
      const x = f.stays[n];
      if (!x || x.child !== p.id || (!own && x.host !== h.id)) return no;
      if (x.here) {
        x.end = Math.floor(now);
        x.weekly = false;
        c.sim.syncGuests();
      } else f.stays.splice(n, 1);
      return ok;
    }
    case 'promise': {
      const friend = s.people[a.target || ''];
      if (
        !child ||
        !o ||
        !adult(o) ||
        !involved ||
        !friend ||
        !pupil(friend) ||
        friend === p ||
        !natural(a.start) ||
        a.start <= now ||
        n > 2 ||
        f.dates.some((d) => d.child === p.id)
      )
        return no;
      f.dates.push({ child: p.id, adult: o.id, friend: friend.id, activity: n, at: a.start, missed: false });
      return ok;
    }
    case 'postpone':
    case 'meet':
    case 'sorry': {
      const d = f.dates[n];
      if (!d || p.id !== d.child || (!own && s.people[d.adult]?.householdId !== h.id)) return no;
      const helper = s.people[d.adult],
        friend = s.people[d.friend];
      if (!helper || !friend) return no;
      if (a.action === 'postpone' && !d.missed) {
        d.at += 1440;
        return ok;
      }
      if (a.action === 'sorry' && d.missed) {
        bond(s, p, helper, 2);
        d.missed = false;
        d.at = Math.floor(now) + 1440;
        return ok;
      }
      if (
        a.action !== 'meet' ||
        now < d.at ||
        now > d.at + 120 ||
        d.missed ||
        ![helper, p, friend].every((x) => available(db, x, now))
      )
        return no;
      for (const who of [friend, helper])
        if (who.isNpc && localOrGuest(s,who) && who.location.lotId!==s.activeLotId)
          scheduleVisit(s, who.id, Math.ceil(now) + 1, 'playdate:' + who.id + ':' + d.at, {
            lotId: s.activeLotId,
            invitedBy: p.id,
          });
      bond(s, p, helper, 5);
      bond(s, p, friend, d.activity === wish(p) ? 12 : 6);
      for (const x of [p, friend]) {
        x.needs.fun = Math.min(100, x.needs.fun + 30);
        x.needs.social = Math.min(100, x.needs.social + 25);
      }
      if (permission(s, p, helper) & 4 && d.activity === 2 && p.school)
        p.school.performance = Math.min(100, p.school.performance + 5);
      log(
        s,
        p,
        p.firstName + ' höll en träff med ' + friend.firstName,
        p.firstName + ' met ' + friend.firstName,
      );
      f.dates.splice(n, 1);
      return ok;
    }
    case 'decorate':
    case 'play': {
      const l = s.lots[s.activeLotId],
        item = l.objects[v];
      if (
        !child ||
        h.homeLotId !== l.id ||
        (!own && !f.stays.some((x) => x.child === p.id && x.host === h.id))
      )
        return no;
      const old = f.rooms.find((x) => x.child === p.id && x.lot === l.id);
      if (a.action === 'play') {
        if (
          !old ||
          !l.objects[old.item] ||
          old.last > now ||
          p.location.kind !== 'lot' ||
          p.location.lotId !== l.id
        )
          return no;
        const opt = c.sim
          .options(p.id, { kind: 'object', objectId: old.item, slotId: null })
          .find((x) => x.enabled && /read|sit|play|draw|computer/i.test(x.interactionId));
        if (!opt) return fail('Choose an accessible chair, bookcase or toy.');
        const r = c.sim.queue(p.id, { interactionId: opt.interactionId, target: opt.target });
        if (!r.ok) return r;
        old.last = Math.ceil(now) + 240;
        p.needs.fun = Math.min(100, p.needs.fun + 10);
        return ok;
      }
      if (!item || !paint[n] || !pay(25, 'Room')) return no;
      item.dyes = { body: paint[n], detail: '#ffe3ae' };
      f.rooms = f.rooms.filter((x) => x !== old);
      f.rooms.push({ child: p.id, lot: l.id, item: v, color: paint[n], last: 0 });
      p.needs.fun = Math.min(100, p.needs.fun + (wish(p) === n ? 25 : 10));
      c.events.emit({ type: 'lot.changed', lotId: l.id, what: 'objects' });
      return ok;
    }
    case 'recipe':
    case 'cook': {
      if (!own || !o || p === o || (!adult(p) && !adult(o))) return no;
      const together = [p, o].every((x) => x.location.kind === 'lot' && x.location.lotId === s.activeLotId);
      if (!together) return fail('Gather both cooks on the same lot.');
      const fresh = a.action === 'recipe',
        recipe = fresh
          ? { name: v, note: (a.target || '').slice(0, 100), learned: [p.id], last: 0 }
          : f.recipes[n];
      if (
        !recipe ||
        !recipe.name ||
        recipe.name.length > 32 ||
        (fresh && f.recipes.some((x) => x.name === v)) ||
        (!fresh && !recipe.learned.includes(p.id)) ||
        recipe.last > now ||
        !pay(12, 'Family recipe')
      )
        return no;
      if (fresh) f.recipes.push(recipe);
      if (!recipe.learned.includes(o.id)) recipe.learned.push(o.id);
      recipe.last = Math.ceil(now) + 120;
      for (const x of [p, o]) x.needs.hunger = Math.min(100, x.needs.hunger + 50);
      bond(s, p, o, 4);
      log(
        s,
        p,
        p.firstName + ' och ' + o.firstName + ' lagade ' + recipe.name,
        p.firstName + ' and ' + o.firstName + ' made ' + recipe.name,
      );
      return ok;
    }
  }
}
export function familyTick(c: LifeContext) {
  const { s } = c;
  for (const d of s.journal!.family.dates)
    if (!d.missed && s.clock.minutes > d.at + 120) {
      d.missed = true;
      const p = s.people[d.child],
        a = s.people[d.adult];
      if (p && a) {
        bond(s, p, a, -5);
        log(s, p, 'Missat löfte · ' + a.firstName, 'Broken promise · ' + a.firstName);
      }
    }
}
