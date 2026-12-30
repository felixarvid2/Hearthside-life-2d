import type { WorldState, Person, Household } from '../../core/types';
import { newId } from '../../core/ids';
import { isAdult } from '../../core/relations';
import { peekRel, applyRelDelta, addMemory } from '../../sim/relationships';
import { fail } from '../shared';
import { type View, type Entry, type Square, book, add, bond, log } from './model';

// A confidence belongs to a person. Hearing it does not inform partners,
// housemates or the town newspaper. Retellings keep their original source.
function copyLetter(
  x: Square,
  who: string,
  source: string,
  witness: string,
  id: string,
  text: string,
  at: number,
) {
  const u = book(x, who);
  u.t.secret = source;
  u.t.seal = id;
  u.t.whisper = text;
  u.t.confidant = witness;
  u.n.whenHeard = Math.ceil(at);
  delete u.n.partyWitness;
}
function forget(b: Entry) {
  for (const k of ['secret', 'seal', 'whisper', 'confidant']) delete b.t[k];
  delete b.n.whenHeard;
  delete b.n.partyWitness;
}
export function gathering(v: View, who: Person[]) {
  const { s, p, x, now } = v,
    id = newId(s, 'mail');
  for (const q of who) {
    if (x.books[q.id]?.t.seal && !x.books[q.id]?.n.partyWitness) continue;
    copyLetter(x, q.id, p.id, p.id, id, '🍲 ' + p.firstName, now);
    book(x, q.id).n.partyWitness = 1;
  }
}
export function listen(v: View) {
  const { h, u, p } = v;
  if (!u.t.secret) return;
  h.t.secret = u.t.secret;
  h.t.reader = p.id;
  h.t.confidant = u.t.confidant || u.t.secret;
  h.t.whisper = u.t.whisper || '';
  if (u.t.seal) h.t.seal = u.t.seal;
  else delete h.t.seal;
}
const named = (s: WorldState, id: string) =>
  s.people[id]?.firstName || s.journal!.kin.find((q) => q.id === id)?.name || '–';
const quote = (s: WorldState, b: Entry) =>
  (b.t.whisper || named(s, b.t.secret)) + ' · ' + named(s, b.t.confidant || b.t.secret);
function print(v: View, letter: Entry) {
  const { s, p, x, h, home } = v;
  const source = s.people[letter.t.secret],
    seal = letter.t.seal;
  if (!source || h.t.scandal || (!seal && letter !== h)) return fail('Choose an available option.');
  const witness = s.people[letter.t.confidant];
  const subject = book(x, source.householdId);
  const news = '📢 ' + quote(s, letter) + ' → ' + p.firstName;
  for (const value of new Set([h, subject])) {
    if (value.t.scandal) continue;
    value.t.scandal = source.id;
    value.t.publisher = p.id;
    value.t.published = quote(s, letter);
    value.n.becamePublic = Math.ceil(v.now);
    add(value, 'prestige', -3);
    add(value, 'unity', -2);
  }
  for (const other of new Set([p, witness])) {
    if (!other || other === source) continue;
    applyRelDelta(s, source.id, other.id, { friendship: -12, trust: -18 }, v.now);
    applyRelDelta(s, other.id, source.id, { friendship: -6, trust: -4 }, v.now);
    addMemory(s, source, { kind: 'other', importance: 2, withId: other.id, text: news });
  }
  if (home.id !== source.householdId) log(s, source.householdId, source.firstName, news);
  log(s, home.id, p.firstName, news);
  for (const b of Object.values(x.books)) {
    if (seal ? b.t.seal === seal : b.t.secret === source.id && !b.t.seal) {
      forget(b);
      delete b.t.reader;
    }
  }
}
export function privateNews(v: View) {
  const { s, p, x, home, h, u, lot, adult, show, work, act, now } = v;
  const visible = Object.values(s.people).filter(
    (o) => o.id !== p.id && isAdult(o) && o.location.kind === 'lot' && o.location.lotId === lot.id,
  );
  if (adult) {
    for (const q of visible) {
      const z = x.books[q.id],
        name = q.firstName;
      work(
        'confide.' + q.id,
        'Förtro dig för ' + name + '|Confide in ' + name,
        88,
        (_, text) => {
          copyLetter(x, q.id, p.id, p.id, newId(s, 'mail'), text, now);
          applyRelDelta(s, p.id, q.id, { friendship: 3, trust: 4 }, now);
          addMemory(s, q, { kind: 'other', importance: 1, withId: p.id, text: '✉ ' + p.firstName });
        },
        {
          minutes: 12,
          group: [q],
          input: 'Hemlighet|Secret',
          why: z?.t.seal ? '✉ ' + name : peekRel(s, p.id, q.id).trust < 0 ? '♥' : '',
        },
      );
    }
  }
  const canRead = h.t.secret && (!h.t.reader || h.t.reader === p.id);
  const direct = u.t.seal && u.t.secret && u.t.confidant !== p.id && !u.n.partyWitness;
  const letter = direct ? u : canRead ? h : undefined;
  if (u.t.seal) show('✉ ' + quote(s, u));
  if (letter && adult) {
    const target = s.people[letter.t.secret];
    if (target && letter.t.seal && letter === u) {
      for (const q of visible.filter((q) => q !== target && !x.books[q.id]?.t.seal)) {
        work(
          'retell.' + q.id,
          'Berätta för ' + q.firstName + '|Tell ' + q.firstName,
          88,
          () => {
            copyLetter(x, q.id, target.id, p.id, letter.t.seal, letter.t.whisper, now);
            applyRelDelta(s, p.id, q.id, { familiarity: 4 }, now);
            applyRelDelta(s, q.id, p.id, { trust: -2 }, now);
          },
          { binding: letter.t.seal, minutes: 12, group: [q] },
        );
      }
      act('silence', 'Bevara förtroendet|Keep the confidence', () => {
        if (canRead && h.t.seal === letter.t.seal) {
          forget(h);
          delete h.t.reader;
        }
        if (target !== p) applyRelDelta(s, target.id, p.id, { trust: 8 }, now);
        forget(u);
      });
    }
    if (target && !h.t.scandal) act('publish', 'Avslöja hemligheten|Reveal secret', () => print(v, letter));
  }
  if (h.t.scandal) {
    const source = s.people[h.t.scandal],
      writer = s.people[h.t.publisher];
    show('📢 ' + (h.t.published || named(s, h.t.scandal)) + ' → ' + named(s, h.t.publisher));
    if (adult) {
      work('apology', 'Gör offentlig avbön|Public apology', 43, () => {
        if (source && source !== p) bond(s, source, p, 10);
        if (source && writer && source !== writer) applyRelDelta(s, source.id, writer.id, { trust: 6 }, now);
        log(s, home.id, p.firstName, '📢 ✓ ' + (h.t.published || named(s, h.t.scandal)));
        delete h.t.scandal;
        delete h.t.publisher;
        delete h.t.published;
        add(h, 'unity', 2);
        add(h, 'prestige', 1);
        succession(s, h, home);
      });
    }
  }
  if (!h.n.court) return;
  if (h.t.sovereign) show('♛ ' + named(s, h.t.sovereign));
  if (h.t.regent) show('♜ ' + named(s, h.t.regent) + ' → ' + named(s, h.t.titled));
  if (!adult) return;
  for (const q of visible.filter((a) => a.householdId !== home.id)) {
    const recipient = x.books[q.householdId];
    if (recipient?.t.scandal || h.t.scandal) continue;
    work(
      'banquet.' + q.id,
      'Hovmiddag med ' + q.firstName + '|State dinner with ' + q.firstName,
      8,
      () => {
        const level = h.n.prestige || 0;
        bond(s, p, q, Math.min(14, 6 + Math.max(0, level)));
        q.needs.hunger = p.needs.hunger = 100;
        add(h, 'unity');
        add(h, 'prestige');
        h.n['guest.' + q.id] = v.day + 1;
        log(s, home.id, q.firstName, '♛ ' + p.firstName);
      },
      { minutes: 35, cost: 22, group: [q], why: h.n['guest.' + q.id] === v.day + 1 ? '✓' : '' },
    );
  }
}
export function succession(s: WorldState, h: Entry, home: Household) {
  if (!h.n.court) return;
  const entitled = (id: string) => !!id && home.memberIds.includes(id) && s.people[id];
  if (entitled(h.t.sovereign)) return;
  delete h.t.sovereign;
  const next = entitled(h.t.titled) ? s.people[h.t.titled] : undefined;
  const other = home.memberIds.map((id) => s.people[id]).find((o) => o && isAdult(o));
  if (h.t.scandal || (next && !isAdult(next))) {
    if (other) h.t.regent = other.id;
    return;
  }
  const monarch = next || other;
  if (!monarch) return;
  delete h.t.regent;
  h.t.sovereign = monarch.id;
  h.t.title = monarch.firstName;
  if (next) delete h.t.titled;
  log(s, home.id, monarch.firstName, '♛ ' + home.name);
}
