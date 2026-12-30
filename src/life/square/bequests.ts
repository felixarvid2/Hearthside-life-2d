import type { Household, Person, PlacedObject, WorldState } from '../../core/types';
import {artistLabel,artOf,sign} from '../../world/handmade'
import { isAdult } from '../../core/relations';
import { transact } from '../../core/state';
import { addMemory } from '../../sim/relationships';
import { moveInProblem } from '../../sim/split';
import { ownsObject } from '../../building/plans';
import { keeper } from '../heirlooms';
import { pack } from '../moving';
import { atVenue } from '../venueContext';
import { fail, ref, type LifeContext } from '../shared';
import { year } from '../year';
import { book, log, type View, type Option, type Entry } from './model';

// A living will is indexed by the ids of people, not their current
// addresses. Each amount is a share of the same pre-distribution balance.
const line = 'legacy.',
  gift = 'give.',
  pending = 'owed.';
export function convertWill(a: Entry) {
  const first = a.t.beneficiary;
  if (!ref(first)) return;
  if (a.n[line + first] === undefined) {
    a.n[line + first] = [10, 25, 50, 75, 100].includes(a.n.share) ? a.n.share * 100 : 2500;
    if (ref(a.t.bequest)) a.t[gift + a.t.bequest] = first;
  }
  delete a.t.bequest;
  delete a.n.share;
}
function clauses(u: Entry) {
  return Object.keys(u.n)
    .filter((k) => k.startsWith(line) && ref(k.slice(line.length)))
    .map((k) => k.slice(line.length));
}
function goods(u: Entry, who: string) {
  return Object.entries(u.t)
    .filter(([k, id]) => k.startsWith(gift) && ref(k.slice(gift.length)) && id === who)
    .map(([k]) => k.slice(gift.length));
}
const fullname = (p: Person) => p.firstName + ' ' + p.lastName;
const amount = (n: number) => '$' + (n / 100).toFixed(2).replace(/\.00$/, '');
const basis = (v: number) => (Number.isInteger(v) && v >= 0 && v <= 10000 ? v : 0);
function recipient(s: WorldState, id: string, signer: string) {
  const p = s.people[id];
  return p && p.id !== signer && s.households[p.householdId]?.memberIds.includes(p.id) ? p : undefined;
}
export function distribute(s: WorldState, signer: string, u: Entry, balance: number) {
  const parts = clauses(u);
  let weight = 0,
    allocated = 0;
  return parts.map((id) => {
    const bp = Math.min(10000 - weight, basis(u.n[line + id]));
    const target = recipient(s, id, signer) ?? recipient(s, u.t.reserveHeir, signer);
    weight += bp;
    // Keep traditional whole-dollar shares in legacy saves. Exact fractional
    // shares use cents. A fully assigned estate never leaves rounding dust.
    const cents =
      weight === 10000 && bp > 0
        ? balance - allocated
        : bp % 100 === 0
          ? Math.floor((balance * bp) / 1e6) * 100
          : Math.floor((balance * bp) / 1e4);
    allocated += cents;
    return { id, bp, target, cents, items: goods(u, id) };
  });
}
type Asset = { id: string; name: string; object: PlacedObject; stored: boolean };
function pool(s: WorldState, home: Household) {
  const lot = s.lots[home.homeLotId!];
  const items = new Map<string, PlacedObject>();
  if (lot)
    for (const o of Object.values(lot.objects))
      if (ownsObject(lot, o, home.id) && !/^(?:stairs|staircase|ramp)/.test(o.defId)) items.set(o.id, o);
  for (const { object } of home.inventory) items.set(object.id, object);
  return items;
}
function assetList(v: View) {
  const { s, home, db } = v;
  const list = new Map<string, Asset>();
  const stored = new Set(home.inventory.map((e) => e.object.id));
  for (const [id, object] of pool(s, home)) {
    const heir = s.journal!.heirlooms.find((e) => e.objectId === id);
    const name = heir?.name || artistLabel(object) || db.objects[object.defId]?.name || object.defId;
    list.set(id, { id, name, object, stored: stored.has(id) });
  }
  return list;
}
function itemLabel(a: Asset) {
  const o = a.object;
  return a.name + ' · ' + (a.stored ? '📦 ' + o.id : '⌂ ' + (o.level + 1) + ' · ' + o.x + ',' + o.z);
}
function change(b: Entry, p: Person, bp: number) {
  b.t.beneficiary = p.id;
  b.n[line + p.id] = bp;
}
export function terms(v: View) {
  const { s, home, p, h, u, others, act, show, people } = v;
  convertWill(u);
  const assets = assetList(v);
  const parts = distribute(s, p.id, u, Math.max(0, home.funds));
  const candidates = Object.values(s.people).filter((o) => !!recipient(s, o.id, p.id));
  const options = (set: Person[]): Option[] =>
    set.map((q) => [q.id, fullname(q) + ' · ' + s.households[q.householdId].name]);
  const available = (set: Person[]) =>
    options(set.filter((q) => q.householdId !== home.id)).concat(
      options(set.filter((q) => q.householdId === home.id)),
    );
  const used = parts.reduce((sum, z) => sum + z.bp, 0);
  const pct = (n: number) => n / 100 + '%';
  const list = parts.map((z) => z.id);
  const missing = 'Mottagare saknas|Recipient unavailable';
  const showCash = parts.reduce(
    (n, a) => n + (a.target && a.target.householdId !== home.id ? a.cents : 0),
    0,
  );
  const selected = u.t.beneficiary;
  const current = parts.find((z) => z.id === selected);
  const member = recipient(s, selected, p.id);
  show('✎ ' + fullname(p) + ' · ' + pct(used) + ' / 100%');
  for (const part of parts) {
    const q = part.target;
    const prefix =
      (selected === part.id ? '▸ ' : '') +
      (s.people[part.id] ? fullname(s.people[part.id]) : '⚠ ' + (q ? ' → ' + fullname(q) : '–'));
    show(
      prefix +
        ' · ' +
        pct(part.bp) +
        ' · ' +
        amount(part.cents) +
        (q ? ' → ' + s.households[q.householdId].name : ''),
    );
    for (const id of part.items) show('🎁 ' + (assets.get(id)?.name || '⚠ ' + (u.t['caption.' + id] || id)));
  }
  const left = ' · ' + amount(home.funds - showCash);
  show('Kvar i hushållet' + left + '|Stays at home' + left);
  if (!h.t.leader && h.t.heir) show('♛ ' + (s.people[h.t.heir]?.firstName || '–'));
  const newRecipients = candidates.filter((q) => !list.includes(q.id));
  if (newRecipients.length)
    act(
      'will',
      parts.length ? 'Lägg till mottagare|Add recipient' : 'Testamente|Will',
      (_, id) => {
        change(u, s.people[id], Math.min(2500, 10000 - used));
        u.t.signer = p.firstName;
      },
      { options: available(newRecipients) },
    );
  if (parts.length > 1)
    act(
      'editWill',
      'Ändra mottagare|Edit a share',
      (_, id) => {
        u.t.beneficiary = id;
      },
      {
        options: parts
          .filter((z) => z.id !== selected)
          .map((z) => [z.id, s.people[z.id] ? fullname(s.people[z.id]) : missing]),
      },
    );
  if (parts.length) {
    const backup = recipient(s, u.t.reserveHeir, p.id);
    if (backup) show('↪ ' + fullname(backup));
    act(
      'reserveHeir',
      'Ersättare om någon saknas|Fallback recipient',
      (_, id) => {
        if (id === 'home') delete u.t.reserveHeir;
        else u.t.reserveHeir = id;
      },
      { options: [['home', 'Behåll i hushållet|Keep at home'], ...available(candidates)] },
    );
  }
  if (current) {
    const rest = 10000 - used + current.bp;
    if (member) {
      act(
        'shareWill',
        'Sätt andel för ' + member.firstName + '|Set share for ' + member.firstName,
        (_, raw) => {
          const val = raw.trim().replace(',', '.');
          if (!/^\d{1,3}(\.\d{1,2})?$/.test(val)) return fail('Choose a percentage with up to two decimals.');
          const n = Math.round(+val * 100);
          if (n > rest) return fail('The total may not exceed 100%.');
          change(u, member, n);
        },
        { input: '0 – ' + pct(rest) },
      );
      const gifts = [...assets.values()].filter((a) => !u.t[gift + a.id] && !h.t[pending + a.id]);
      if (gifts.length)
        act(
          'bequest',
          'Ge föremål till ' + member.firstName + '|Leave an item to ' + member.firstName,
          (_, id) => {
            u.t[gift + id] = member.id;
            u.t['caption.' + id] = assets.get(id)!.name.slice(0, 120);
          },
          { options: gifts.sort((a, b) => +b.stored - +a.stored).map((a) => [a.id, itemLabel(a)]) },
        );
    } else show(missing);
    if (current.items.length)
      act(
        'releaseItem',
        'Ta bort föremål|Remove an item',
        (_, id) => {
          delete u.t[gift + id];
          delete u.t['caption.' + id];
        },
        {
          options: current.items.map((id) => [
            id,
            assets.has(id) ? itemLabel(assets.get(id)!) : '⚠ ' + (u.t['caption.' + id] || id),
          ]),
        },
      );
    act('removeHeir', 'Ta bort mottagare|Remove recipient', () => {
      for (const id of current.items) {
        delete u.t[gift + id];
        delete u.t['caption.' + id];
      }
      delete u.n[line + selected];
      const next = parts.find((z) => z.id !== selected);
      if (!next) {
        delete u.t.beneficiary;
        delete u.t.reserveHeir;
      } else u.t.beneficiary = next.id;
    });
  }
  const guard = s.people[h.t.guard];
  const caretakers = others.filter((o) => o.householdId === home.id || !moveInProblem({ state: s }, p, o));
  if (guard) show('♥ ' + fullname(guard) + (guard.householdId !== home.id ? ' → ' + home.name : ''));
  if (caretakers.length) {
    const title = 'Vårdnad om barn|Care for children';
    act(
      'guard',
      title,
      (_, id) => {
        h.t.guard = id;
      },
      { options: options(caretakers) },
    );
    if (caretakers.some((q) => q.householdId !== home.id))
      show(
        'En vårdnadshavare utifrån flyttar in med sina barn om sista vuxna går bort.|An outside guardian and their children move in if the last adult dies.',
      );
  }
  if (guard)
    act('removeGuard', 'Återkalla vårdnadsval|Clear guardian', () => {
      delete h.t.guard;
    });
  const adults = others.filter((o) => o.householdId === home.id || o === guard);
  for (const [i, pet] of year(s, home.id).pets.entries()) {
    const key = 'animalCare.' + i;
    show('🐾 ' + pet.name + ' → ' + (s.people[h.t[key]]?.firstName || guard?.firstName || '–'));
    if (adults.length)
      act(
        'guardian' + i,
        pet.name + ' · Omsorg|' + pet.name + ' · Care',
        (_, id) => {
          h.t[key] = id;
        },
        { options: people(adults) },
      );
  }
  for (const [key, person] of Object.entries(h.t)) {
    if (!key.startsWith(pending)) continue;
    const id = key.slice(pending.length);
    const a = assets.get(id);
    if (a && s.people[person]) {
      show('⏳ ' + a.name + ' → ' + s.people[person].firstName);
      act('claim.' + id, 'Överlämna ' + a.name + '|Hand over ' + a.name, (c) => {
        if (!deliver(c, home, h, id))
          return fail('Free the object and clear its surface before handing it over.');
      });
    }
  }
}

function handOver(s: WorldState, from: Entry, who: Person, id: string) {
  const to = book(s.journal!.square, who.householdId);
  if (to === from) return;
  const up = 'upgrade.' + id,
    maker = 'maker.' + id;
  if (from.n[up]) to.n[up] = from.n[up];
  if (from.t[maker]) to.t[maker] = from.t[maker];
  delete from.n[up];
  delete from.t[maker];
}
function clear(h: Entry, id: string) {
  delete h.t[pending + id];
  delete h.t['sender.' + id];
}
function deliver(c: LifeContext, home: Household, h: Entry, id: string) {
  const { s } = c;
  const who = recipient(s, h.t[pending + id], '');
  const obj = pool(s, home).get(id);
  const donor = h.t['sender.' + id] || home.name;
  if (!who || !obj) {
    log(s, home.id, donor, '⚠ ' + (c.db.objects[obj?.defId || '']?.name || id));
    clear(h, id);
    return false;
  }
  const l = s.lots[home.homeLotId!];
  if (who.householdId !== home.id) {
    if (
      l?.objects[id] &&
      Object.values(s.people).some(
        (q) =>
          q.queue.some((a) => a.target.kind === 'object' && a.target.objectId === id) ||
          (q.location.kind === 'offlot' && q.location.post?.slot?.objectId === id),
      )
    )
      return false;
    const transfer = pack(atVenue(c, home.id, home.homeLotId ?? s.activeLotId), [id]);
    if (!transfer.ok) return false;
    const dest=s.households[who.householdId]
    transfer.send(dest);
    const art=artOf(dest.inventory.find(e=>e.object.id===id)?.object)
    if(art){sign(art,dest.name); delete art.wearer}
    handOver(s, h, who, id);
  }
  const heir = s.journal!.heirlooms.find((e) => e.objectId === id);
  if (heir && heir.history.at(-1)?.personId !== who.id) {
    if (heir.history.length >= 100) heir.history.splice(1, 1);
    heir.history.push(keeper(s, who));
  }
  const objName = heir?.name || artistLabel(obj) || c.db.objects[obj.defId]?.name || obj.defId;
  const text = donor + ' → ' + fullname(who) + ' · ' + objName;
  addMemory(s, who, { kind: 'gift', importance: 3, text });
  log(s, home.id, donor, '🎁 ' + text);
  if (home.id !== who.householdId) log(s, who.householdId, who.firstName, '🎁 ' + text);
  clear(h, id);
  return true;
}
export function outstanding(c: LifeContext, home: Household, h: Entry) {
  const orders = Object.keys(h.t)
    .filter((k) => k.startsWith(pending))
    .map((k) => k.slice(pending.length));
  // Return things resting on a table first. Never remove the supporting
  // piece while something still depends on it.
  let count = 0;
  do {
    count = 0;
    for (const id of orders) if (h.t[pending + id] && deliver(c, home, h, id)) count++;
  } while (count > 0);
}
export function executeWill(c: LifeContext, home: Household, signer: string, u: Entry, h: Entry) {
  const { s } = c;
  convertWill(u);
  const balance = Math.max(0, home.funds - (u.n.careInflow || 0));
  const name = u.t.signer || home.name;
  for (const { id, bp, cents, target, items } of distribute(s, signer, u, balance)) {
    if (!target) {
      log(s, home.id, name, '↩ ' + bp / 100 + '% · ' + items.length + ' 🎁');
      continue;
    }
    if (cents > 0 && home.id !== target.householdId) {
      const key = 'will:' + signer + ':' + id;
      const out = transact(s, c.events, home.id, -cents, 'family', 'Will', { occurrence: key + ':out' });
      if (out.ok)
        transact(s, c.events, target.householdId, cents, 'family', 'Inheritance', {
          occurrence: key + ':in',
        });
    }
    const text = name + ' → ' + fullname(target) + ' · ' + bp / 100 + '% · ' + amount(cents);
    log(s, home.id, name, text);
    if (home.id !== target.householdId) log(s, target.householdId, target.firstName, text);
    if (cents) addMemory(s, target, { kind: 'gift', importance: 3, text });
    for (const obj of items) {
      if (h.t[pending + obj]) continue;
      h.t[pending + obj] = target.id;
      h.t['sender.' + obj] = name;
    }
  }
  outstanding(c, home, h);
}
