import type { Household } from '../../core/types';
import { isAdult } from '../../core/relations';
import { Rng, seedRng } from '../../core/rng';
import { randomPersonDraft } from '../../characters/names';
import { exportHouseholdTemplate } from '../../characters/creator';
import { changeForm } from '../../sim/heritage';
import { addMemory } from '../../sim/relationships';
import { inActiveEvent } from '../../sim/events';
import { localOrGuest } from '../../sim/city/residents';
import { scheduleVisit, isVisitPending } from '../../sim/visitors';
import { free } from '../chapter';
import { type LifeContext, fail } from '../shared';
import { book, add, bond, log, type View, type Option } from './model';
import { settleFamily } from './familyFile';

export const starlight = [
  ['Vela', '☀', 'sol', 'sun'],
  ['Tari', '⌂', 'hem', 'home'],
  ['Oru', '♥', 'vän', 'friend'],
  ['Yva', '☽', 'natt', 'night'],
  ['Eni', '♫', 'sång', 'song'],
  ['Rasa', '★', 'stjärna', 'star'],
  ['Tulu', '⚓', 'hav', 'sea'],
  ['Miri', '☘', 'frö', 'seed'],
  ['Koru', '✉', 'brev', 'letter'],
];
const phrases = [
  ['Eni Oru', '♫ ♥', 'En sång till en vän', 'A song for a friend'],
  ['Tari Yva', '⌂ ☽', 'En natt hemma', 'A night at home'],
  ['Tulu Rasa', '⚓ ★', 'En stjärna vid havet', 'A star by the sea'],
  ['Miri Vela', '☘ ☀', 'Ett frö i solen', 'A seed in the sun'],
  ['Koru Tari', '✉ ⌂', 'Ett brev hem', 'A letter home'],
  ['Oru Koru', '♥ ✉', 'En väns brev', 'A friend’s letter'],
];
export function starFamily(c: LifeContext, text: string, hue: number, count: number) {
  const { s, db } = c,
    x = s.journal!.square;
  const [lastName, ...all] = text.split(',').map((z) => z.trim());
  if (
    !lastName ||
    lastName.length > 22 ||
    !all.length ||
    all.length > 4 ||
    all.some((z) => !z || z.length > 22)
  )
    return fail('Choose a name for each person.');
  const rng = new Rng(seedRng(s.seed + 928 + count));
  const members = all.map((firstName, i) =>
    randomPersonDraft(rng, db, {
      lifeStage: i === 0 ? 'adult' : i === 1 ? 'teen' : 'child',
      firstName,
      lastName,
      hue: 60 * hue,
      careerChance: 0,
    }),
  );
  const data = exportHouseholdTemplate({
    name: lastName,
    members,
    ties: members.slice(1).map((_, i) => ({ a: 0, b: i + 1, tie: 'child' as const })),
  });
  const old = new Set(Object.keys(s.households));
  const result = settleFamily(c, { kind: 'settleFamily', text: data, lot: 'new.house' });
  if (!result.ok) return result;
  const home = Object.values(s.households).find((q) => !old.has(q.id))!;
  book(x, home.id).n.magic = 1;
  for (const [i, id] of home.memberIds.entries()) {
    const b = book(x, id);
    changeForm(b, 'alien');
    b.n.hue = hue;
    b.n.mark = (count + i) % 3;
    if (i > 0) {
      b.t.ancestor = members[0].firstName;
      b.t.inherited = 'alien';
      b.n.birthHue = hue;
    }
  }
  book(x, s.activeHouseholdId).t.starFriend = home.id;
  log(s, s.activeHouseholdId, lastName, s.lots[home.homeLotId!].address);
  return { ok: true as const };
}
export function phrasesPage(v: View, contact: Household, end = false) {
  const { s, u, p, x, h, show, act, work, train, day, now, lot, home } = v;
  const family = contact.memberIds.map((id) => s.people[id]).filter(Boolean);
  const learners = family.filter((q) => q !== p && q.lifeStage !== 'baby' && q.lifeStage !== 'toddler');
  const local = learners.filter((q) => q.location.kind === 'lot' && q.location.lotId === lot.id);
  if (!h.n.magic || !x.books[contact.id]?.n.magic) return;
  const score = Math.min(9, Math.max(3, 3 + (u.n.lessons || 0)));
  show('✦ ' + score + '/9 · ' + contact.name);
  for (const q of learners) {
    const b = x.books[q.id],
      name = s.lots[q.location.lotId || '']?.name || '…';
    show('☆ ' + q.firstName + ' · ' + name + ' · ' + (b?.n.dialogue || 0));
  }
  if (home.homeLotId === lot.id && v.adult) {
    const guests = learners.filter(
      (q) => isAdult(q) && localOrGuest(s, q) && q.location.lotId !== lot.id && !isVisitPending(s, q.id),
    );
    if (guests.length)
      act(
        'starsOver',
        'Bjud hem en stjärnvän|Invite a star friend',
        (_, id) => {
          scheduleVisit(s, id, now + 4, 'stars:' + id + ':' + now, {
            lotId: lot.id,
            invitedBy: p.id,
            curfew: now + 360,
          });
        },
        { options: v.people(guests) },
      );
  }
  if (!local.length && contact.homeLotId === lot.id)
    show('Kom tillbaka när familjen är hemma.|Come back when the family is home.');
  const word = starlight[Math.min(8, score)];
  for (const q of local) {
    const surname = ' · ' + q.firstName;
    const why =
      end || (free(s, p) && free(s, q)) ? '' : 'Vänta tills ni båda är lediga|Wait until both are free';
    if (score < 9)
      work(
        'word.' + q.id,
        'Lär dig ' + word[0] + surname + '|Learn ' + word[0] + surname,
        88,
        (c, __, ___, attendees) => {
          if (!attendees?.includes(q.id)) return;
          bond(s, p, q, 5);
          add(book(x, q.id), 'dialogue');
          train('lessons');
          addMemory(s, p, { kind: 'other', importance: 1, withId: q.id, text: word[0] + ' ' + word[1] });
        },
        { group: [q], minutes: 17, why },
      );
    const heard = phrases.filter((r) =>
      r[0].split(' ').every((w) => starlight.slice(0, score).some((k) => k[0] === w)),
    );
    if (!heard.length || u.n['translated.' + q.id] === day + 1) continue;
    const index = (day + (u.n.sentences || 0) + q.id.length) % heard.length;
    const [msg, glyph] = heard[index];
    const answers: Option[] = phrases.map((z) => [z[0], z[1] + ' ' + z[2] + '|' + z[1] + ' ' + z[3]]);
    work(
      'phrase.' + q.id,
      q.firstName + ' · ' + msg,
      88,
      (_, answer, __, attendees) => {
        if (!attendees?.includes(q.id)) return;
        if (answer !== msg) {
          bond(s, p, q, 1);
          u.t.retry = msg + ' · ' + glyph;
          log(s, home.id, q.firstName, u.t.retry);
          return;
        }
        delete u.t.retry;
        train('sentences');
        add(book(x, q.id), 'dialogue');
        u.n['translated.' + q.id] = day + 1;
        bond(s, p, q, 9);
        for (const [a, b] of [
          [p, q],
          [q, p],
        ])
          addMemory(s, a, { kind: 'other', importance: 2, withId: b.id, text: msg + ' · ' + glyph });
        if (msg === 'Tulu Rasa') add(h, 'seaCharts');
        if (msg === 'Miri Vela') add(u, 'rareSeed');
        if (msg === 'Eni Oru') add(u, 'music34.0');
      },
      { options: answers, group: [q], minutes: 12, why },
    );
  }
  if (u.t.retry) show('↺ ' + u.t.retry);
  if (v.adult) {
    const cousins = s.households[h.t.starFriend];
    if (cousins?.homeLotId && lot.id !== cousins.homeLotId)
      act('visitStars', 'Besök ' + cousins.name + '|Visit ' + cousins.name, (c) =>
        visitExchange(c, p, cousins),
      );
    if (!cousins && u.n.sentences)
      act(
        'starFamily',
        'Bjud in en ny familj|Welcome a new family',
        (c, text) => starFamily(c, text, u.n.hue ?? 2, day),
        { input: 'Efternamn, vuxen, tonåring, barn|Surname, adult, teen, child' },
      );
  }
}

export function visitExchange(c: LifeContext, p: import('../../core/types').Person, contact: Household) {
  if (!contact.homeLotId) return fail('That is not available.');
  const result = c.sim.travel([p.id], contact.homeLotId);
  if (!result.ok) return result;
  const desk = book(c.s.journal!.square, contact.id);
  desk.t.studyGuest = p.id;
  desk.n.studyUntil = Math.ceil(c.s.clock.minutes) + 480;
  return result;
}
export function exchangePulse(c: LifeContext) {
  const { s } = c,
    x = s.journal!.square;
  if (!x.books.town?.t.visitors) return;
  const now = s.clock.minutes;
  for (const home of Object.values(s.households)) {
    const b = x.books[home.id];
    if (!b?.t.studyGuest) continue;
    const guest = s.people[b.t.studyGuest];
    if (
      !b.n.magic ||
      !guest ||
      !x.books[guest.householdId]?.n.magic ||
      !home.homeLotId ||
      now >= b.n.studyUntil ||
      (guest.location.lotId !== home.homeLotId &&
        !s.schedule.some(
          (a) =>
            a.kind === 'travelArrive' &&
            (a.personId === guest.id || String(a.data?.personIds).split(',').includes(guest.id)),
        ))
    ) {
      delete b.t.studyGuest;
      delete b.n.studyUntil;
      continue;
    }
    for (const id of home.memberIds) {
      const q = s.people[id];
      if (
        !q ||
        !isAdult(q) ||
        q.householdId === s.activeHouseholdId ||
        q.cafeVisit ||
        q.career ||
        q.moveOrder ||
        inActiveEvent(s, id) ||
        isVisitPending(s, q.id)
      )
        continue;
      if (
        q.location.kind === 'lot' &&
        q.location.lotId !== home.homeLotId &&
        localOrGuest(s, q) &&
        q.queue.every((a) => a.source === 'autonomy')
      )
        c.sim.arrangeVisit(q, home.homeLotId, true);
    }
  }
}
