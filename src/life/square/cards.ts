import type { WorldState, Person } from '../../core/types';
import { type Square, type Entry, type View, type Option, book, add, clamp, log, bond } from './model';
import { type LifeContext, ref, fail } from '../shared';
import { cardNumber, fieldGuide, traits, tally, owned, packFor, localDeck } from '../../world/wildcards';
import { profile } from '../arc';
import { addMemory } from '../../sim/relationships';
import { free } from '../chapter';

export type Round = { mine: number; theirs: number; home: number; away: number };
export type CardTable = {
  id: string;
  lot: string;
  at: number;
  other?: string;
  hand: number[];
  rival: number[];
  turns: Round[];
  skill: number;
  place: number;
  done?: boolean;
};
export type Club = { cards?: Record<string, CardTable> };
const validList = (a: number[]) =>
  Array.isArray(a) && a.length <= 30 && a.every(cardNumber) && new Set(a).size === a.length;
export function recoverClub(s: WorldState, x: Square, raw?: Club) {
  const busy = new Set<string>();
  for (const [id, g] of Object.entries(raw?.cards || {})) {
    if (
      !g ||
      id !== g.id ||
      !ref(id) ||
      !s.people[id] ||
      !ref(g.lot) ||
      !s.lots[g.lot] ||
      (g.other !== undefined && (!ref(g.other) || g.other === id || !s.people[g.other])) ||
      !validList(g.hand) ||
      g.hand.length < 3 ||
      !validList(g.rival) ||
      g.rival.length < 3 ||
      !Number.isInteger(g.skill) ||
      !traits[g.skill] ||
      !Number.isInteger(g.place) ||
      g.place < 0 ||
      g.place > 4 ||
      !Number.isInteger(g.at) ||
      g.at < 0 ||
      g.at > Math.ceil(s.clock.minutes) ||
      !Array.isArray(g.turns) ||
      g.turns.length > 3 ||
      !!g.done !== (g.turns.length === 3)
    )
      continue;
    const plays = g.turns;
    if (
      plays.some(
        (t, i) =>
          !t ||
          !g.hand.includes(t.mine) ||
          !g.rival.includes(t.theirs) ||
          !Number.isInteger(t.home) ||
          !Number.isInteger(t.away) ||
          plays.slice(0, i).some((q) => q.mine === t.mine || q.theirs === t.theirs),
      )
    )
      continue;
    if (
      plays.some(
        (t, i) =>
          t.home !== tally(t.mine, roundStat(g, i), roundHabitat(g, i)) ||
          t.away !== tally(t.theirs, roundStat(g, i), roundHabitat(g, i)),
      )
    )
      continue;
    if (!g.done) {
      const ids = g.other ? [id, g.other] : [id];
      if (
        ids.some((pid) => busy.has(pid) || !isHere(s, pid, g.lot)) ||
        s.clock.minutes - g.at > 180 ||
        !g.hand.every((i) => (x.books[id]?.n['card' + i] || 0) > 0)
      )
        continue;
      for (const pid of ids) busy.add(pid);
    }
    (x.cards ??= {})[id] = g;
  }
}
const canPlay = (q?: Person) => !!q && q.lifeStage !== 'baby' && q.lifeStage !== 'toddler';
export function currentTable(s: WorldState, id: string) {
  const tables = s.journal?.square.cards;
  if (!tables) return;
  return Object.values(tables).find((g) => !g.done && (g.id === id || g.other === id));
}
const isHere = (s: WorldState, id: string, site: string) => {
  const p = s.people[id];
  return canPlay(p) && p.location.kind === 'lot' && p.location.lotId === site;
};
export function breakUpTables(s: WorldState) {
  const tables = s.journal?.square.cards;
  if (!tables) return;
  for (const [id, g] of Object.entries(tables)) {
    if (g.done) {
      if (!s.people[g.id]) delete tables[id];
      continue;
    }
    if (!isHere(s, id, g.lot) || (g.other && !isHere(s, g.other, g.lot)) || s.clock.minutes - g.at > 180)
      delete tables[id];
  }
}
export function tallyRounds(g: CardTable) {
  const won = g.turns.filter((r) => r.home > r.away).length;
  const lost = g.turns.filter((r) => r.home < r.away).length;
  return { won, lost };
}
export const roundStat = (g: CardTable, round = g.turns.length) => (g.skill + round) % 3;
export const roundHabitat = (g: CardTable, round = g.turns.length) => (g.place + round * 2) % 5;
export function starters(u?: Entry) {
  const deck = owned(u);
  const picks = (u?.t.starters || '').split(',').filter(Boolean).map(Number);
  return [...new Set(picks.filter((k) => deck.includes(k)))].slice(0, 5);
}
export const openingHand = (u?: Entry, extras: number[] = []) =>
  [...new Set([...starters(u), ...owned(u), ...extras])].slice(0, 5);
function rewardSet(s: WorldState, p: Person, u: Entry) {
  if (owned(u).length === fieldGuide.length && !u.n.collector) {
    u.n.collector = 1;
    addMemory(s, p, {
      kind: 'other',
      importance: 3,
      text: '🎴 ★ ' + fieldGuide.length + '/' + fieldGuide.length,
    });
  }
}
function bonus(v: View, id: string, k: number) {
  const rec = book(v.x, id);
  const missing = fieldGuide.flatMap((_, i) => (rec.n['card' + i] ? [] : [i]));
  const gift = missing[k % missing.length] ?? k % fieldGuide.length;
  add(rec, 'card' + gift);
  rec.n.lastCard = gift;
  rewardSet(v.s, v.s.people[id], rec);
}
function match(v: View, c: LifeContext, g: CardTable, card: number) {
  const { s, p, u, x, home } = v;
  const index = g.turns.length,
    rival = s.people[g.other || ''];
  if (
    index >= 3 ||
    p.id !== g.id ||
    g.done ||
    !g.hand.includes(card) ||
    g.turns.some((q) => q.mine === card) ||
    !u.n['card' + card] ||
    g.lot !== v.lot.id ||
    !isHere(s, p.id, g.lot) ||
    (g.other && !isHere(s, g.other, g.lot))
  )
    return fail('The opponent has left.');
  const stat = roundStat(g),
    biome = roundHabitat(g);
  const choices = g.rival.filter((a) => !g.turns.some((r) => r.theirs === a));
  // Save the strongest card for a later suit when there is a payoff.
  const value = (k: number) =>
    tally(k, stat, biome) -
    (index < 2 ? tally(k, roundStat(g, index + 1), roundHabitat(g, index + 1)) * 0.42 : 0);
  const other = choices.sort((a, b) => value(b) - value(a))[0];
  if (!cardNumber(other)) return fail('The opponent has left.');
  g.turns.push({
    mine: card,
    theirs: other,
    home: tally(card, stat, biome),
    away: tally(other, stat, biome),
  });
  g.at = Math.floor(s.clock.minutes);
  if (g.turns.length < 3) return;
  g.done = true;
  const { won, lost } = tallyRounds(g);
  const name = rival?.firstName || '🎴';
  const text = '🎴 ' + p.firstName + ' ' + won + ' – ' + lost + ' ' + name;
  for (const peer of [p, rival].filter(Boolean)) {
    const mine = peer === p;
    const a = book(x, peer.id);
    const victory = mine ? won > lost : lost > won;
    add(a, 'matches');
    if (victory) {
      add(a, 'wins');
      bonus(v, peer.id, g.at + card + other);
    }
    peer.needs.fun = clamp(peer.needs.fun + (victory ? 20 : 11));
    if (rival) peer.needs.social = clamp(peer.needs.social + 14);
    c.sim.practice(peer, peer.lifeStage === 'child' ? 'creativity' : 'logic', 12 + 5 * Number(victory));
    addMemory(s, peer, {
      kind: 'other',
      importance: 1,
      text,
      ...(rival ? { withId: mine ? rival.id : p.id } : {}),
    });
  }
  if (rival) bond(s, p, rival, 4);
  log(s, home.id, p.firstName, text);
}
export function club(v: View) {
  const { s, p, x, lot, u, people, day, now, show, local, work, act, train } = v;
  if (!canPlay(p)) return;
  const deck = owned(u);
  const names = (list: number[]) =>
    list.map((i) => {
      const a = fieldGuide[i],
        count = ' × ' + u.n['card' + i];
      return [String(i), a[0] + count + '|' + a[1] + count] as Option;
    });
  const guests = Object.values(s.people).filter(
    (q) => p !== q && canPlay(q) && q.location.kind === 'lot' && q.location.lotId === lot.id && !q.cafeVisit,
  );
  const table = currentTable(s, p.id);
  const other = s.people[table?.other || ''];
  const occupied = (i: number) =>
    (table && table.id === p.id && table.hand.includes(i)) ||
    (table?.other === p.id && table.rival.includes(i));
  const available = deck.filter((i) => u.n['card' + i] > 1 || !occupied(i));
  act(
    'pack',
    'Fem samlarkort|Five collectible cards',
    () => {
      const draw = add(u, 'draw');
      const next = packFor(draw);
      for (const i of next) add(u, 'card' + i);
      u.t.justOpened = next.join(',');
      rewardSet(s, p, u);
    },
    { cost: 2 },
  );
  if (available.length)
    act(
      'trade',
      'Byt med klubben|Swap at the club',
      (_, id) => {
        const i = +id,
          missing = fieldGuide.flatMap((_, k) => (u.n['card' + k] ? [] : [k]));
        const next = missing[(day + i) % missing.length] ?? (i + 1) % fieldGuide.length;
        add(u, 'card' + i, -1);
        add(u, 'card' + next);
        u.n.lastCard = next;
        rewardSet(s, p, u);
      },
      { options: names(available) },
    );
  for (const i of available) {
    const a = fieldGuide[i];
    act(
      'card.' + i,
      'Ge bort ' + a[0] + '|Give ' + a[1],
      (_, id) => {
        const q = s.people[id],
          r = book(x, id);
        add(u, 'card' + i, -1);
        add(r, 'card' + i);
        r.t.previous = p.id;
        r.n.lastCard = i;
        rewardSet(s, q, r);
        bond(s, p, q, 4);
      },
      { options: people(guests), piece: 'card' + i },
    );
    const swaps = guests
      .filter((q) => !currentTable(s, q.id))
      .flatMap((q) =>
        owned(x.books[q.id]).flatMap((k) => {
          if (k === i || (q.isNpc && (x.books[q.id].n['card' + k] < 2 || x.books[q.id].n['card' + i])))
            return [];
          const card = fieldGuide[k];
          return [
            [q.id + ':' + k, q.firstName + ' · ' + card[0] + '|' + q.firstName + ' · ' + card[1]] as Option,
          ];
        }),
      );
    if (swaps.length)
      act(
        'swap.' + i,
        'Byt ' + a[0] + '|Swap ' + a[1],
        (_, id) => {
          const [pid, k] = id.split(':'),
            q = s.people[pid],
            r = book(x, pid);
          if (!q || !r.n['card' + k]) return fail('No card available.');
          add(r, 'card' + k, -1);
          add(u, 'card' + i, -1);
          add(r, 'card' + i);
          add(u, 'card' + k);
          u.t.previous = pid;
          r.t.previous = p.id;
          u.n.lastCard = Number(k);
          r.n.lastCard = i;
          rewardSet(s, p, u);
          rewardSet(s, q, r);
          bond(s, p, q, 2);
        },
        { options: swaps, piece: 'card' + i },
      );
  }
  if (!table) {
    const prefs = starters(u);
    for (const i of deck) {
      const include = prefs.includes(i);
      act(
        'startCard.' + i,
        include ? 'Ta ur starthanden|Unpin from hand' : 'Välj till starthanden|Pin to hand',
        () => {
          const list = include ? prefs.filter((a) => a !== i) : [...prefs, i];
          if (list.length > 5) return fail('Choose at most five cards.');
          u.t.starters = list.join(',');
        },
        { why: !include && prefs.length >= 5 ? 'Välj bort ett kort|Unpin a card first' : '' },
      );
    }
    if (deck.length)
      work(
        'match',
        'Öva med ett kort|One-card practice',
        10,
        (c, id) => {
          const i = +id;
          const opponent = (day + (u.n.rounds || 0) * 13) % fieldGuide.length;
          const trait = (day + (u.n.rounds || 0)) % 3;
          train('rounds');
          if (tally(i, trait, day % 5) > tally(opponent, trait, day % 5)) bonus(v, p.id, opponent + 1);
          c.sim.practice(p, p.lifeStage === 'child' ? 'creativity' : 'logic', 5);
        },
        { options: names(deck), minutes: 8 },
      );
    if (deck.length >= 3)
      act(
        'beginCards',
        'Tre omgångar|Three rounds',
        (_, opponent) => {
          const q = s.people[opponent];
          if (!free(s, p) || (q && (!free(s, q) || currentTable(s, q.id))))
            return fail('Someone is busy or away.');
          const seed = day + (u.n.matches || 0) + p.firstName.length;
          const rival = openingHand(x.books[opponent], localDeck(seed));
          const g: CardTable = {
            id: p.id,
            lot: lot.id,
            other: q?.id,
            at: Math.floor(now),
            hand: openingHand(u),
            rival,
            skill: seed % 3,
            place: seed % 5,
            turns: [],
          };
          (x.cards ??= {})[p.id] = g;
        },
        {
          options: [
            ['club', 'Mot klubben|Play the club'],
            ...people(guests.filter((q) => free(s, q) && !currentTable(s, q.id))),
          ],
        },
      );
  } else {
    act(
      'endCards',
      'Lämna matchen|Leave game',
      () => {
        delete x.cards![table.id];
      },
      {
        why: s.journal!.chapters.jobs.some((j) => j.key === 'square.playCard' && j.who.includes(p.id))
          ? 'Pågår|Playing'
          : '',
      },
    );
    if (table.id === p.id && table.lot === lot.id) {
      const left = table.hand.filter((a) => u.n['card' + a] && !table.turns.some((t) => t.mine === a));
      work('playCard', 'Spela kort|Play card', 10, (c, id) => match(v, c, table, +id), {
        options: names(left),
        minutes: 6,
        group: other ? [other] : [],
      });
    }
  }
  const prev = s.people[u.t.previous];
  if (prev) show('🎴 ' + prev.firstName);
  if (p.lifeStage === 'child' || p.lifeStage === 'teen') {
    const a = profile(s, p);
    if (u.t.imaginary && !a.choice.friend) a.choice.friend = u.t.imaginary;
    if (a.choice.friend && p.lifeStage === 'child') {
      act(
        'cast',
        'Välj kompisens utseende|Choose a companion',
        (_, id) => {
          u.n.friendCard = +id;
        },
        { options: names(deck) },
      );
      act(
        'hideFriend',
        u.n.follow ? 'Låt vännen vila|Let your friend rest' : 'Ta med vännen|Bring your friend along',
        () => {
          if (!cardNumber(u.n.friendCard) && deck.length) u.n.friendCard = deck[0];
          u.n.follow = +!u.n.follow;
        },
      );
    }
  }
}
