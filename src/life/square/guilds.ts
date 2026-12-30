import type { WorldState } from '../../core/types';
import { isAdult } from '../../core/relations';
import { Rng, seedRng } from '../../core/rng';
import { keepAddresses } from '../../world/city/blocks';
import { randomPersonDraft } from '../../characters/names';
import { exportHouseholdTemplate } from '../../characters/creator';
import { settleFamily } from './familyFile';
import { type LifeContext } from '../shared';
import { book, add, log, pay, bond, type View } from './model';
import { nearby, point } from '../chapter';
import { addMemory, peekRel } from '../../sim/relationships';
import { isVisitPending } from '../../sim/visitors';
import { localOrGuest } from '../../sim/city/residents';
import { inActiveEvent } from '../../sim/events';
import { atVenue } from '../venueContext';
import { storeCrop, ingredients } from '../produce';
import { blooms } from '../../world/woodland';

const names = ['Siri', 'Mika', 'Bo'];
const roles = ['Solgillet|Sun guild', 'Månförbundet|Moon guild', 'Fiskaren|The fisher'];
export const signs = ['☀', '☽', '⚓'];
export const dockside = (i: number) => [point(7, 11), point(23, 11), point(23, 19)][i];
export function guild(s: WorldState, i: number) {
  const town = s.journal?.square.books.town?.t;
  return town && s.people[town['guild' + i]];
}

// Residents have their own address. They remain ordinary, playable people
// with memories even if the player leaves or pauses the story.
export function settlePort(c: LifeContext) {
  const { s, db } = c,
    t = book(s.journal!.square, 'town').t;
  if (!t.harbour || !s.lots[t.harbour] || t.portHome || Object.keys(s.lots).length >= 256) return;
  const rng = new Rng(seedRng(s.seed + 718)),
    members = names.map((firstName, i) =>
      randomPersonDraft(rng, db, {
        lifeStage: i === 2 ? 'elder' : 'adult',
        firstName,
        lastName: 'Sund',
        hue: [28, 224, 166][i],
        careerChance: 0,
      }),
    );
  const text = exportHouseholdTemplate({ name: 'Sund', members, ties: [] });
  const res = settleFamily(c, { kind: 'settleFamily', text, lot: 'new.house' });
  if (!res.ok) return;
  const house = Object.values(s.households).at(-1);
  if (!house?.homeLotId || house.name !== 'Sund' || house.memberIds.length !== 3) return;
  t.portHome = house.homeLotId;
  const home = s.lots[t.portHome];
  home.name = 'Sjöboden';
  home.address = 'Skärgården · 5';
  home.map = { x: 92, y: 36 };
  for (const [i, id] of house.memberIds.entries()) t['guild' + i] = id;
  keepAddresses(s);
}
export function portPulse(c: LifeContext) {
  const { s } = c,
    x = s.journal!.square,
    t = x.books.town?.t;
  if (!t?.harbour || !s.lots[t.harbour]) return;
  const now = s.clock.minutes,
    m = now % 1440;
  if (!t.portHome) {
    if (s.activeLotId === t.harbour && x.books[s.activeHouseholdId]?.n.magic && m % 10 === 0) settlePort(c);
    return;
  }
  const guests = Object.values(s.people).filter(
    (p) =>
      p.householdId !== s.lots[t.portHome]?.ownerHouseholdId &&
      p.location.lotId === t.harbour &&
      x.books[p.householdId]?.n.magic,
  );
  const open = (m >= 360 && m < 1290) || guests.length > 0;
  for (let i = 0; i < 3; i++) {
    const q = guild(s, i);
    if (!q || !isAdult(q)) continue;
    const b = book(x, q.id),
      l = q.location,
      home = s.households[q.householdId]?.homeLotId;
    if (
      !home ||
      q.householdId === s.activeHouseholdId ||
      q.career ||
      q.moveOrder ||
      q.cafeVisit ||
      inActiveEvent(s, q.id) ||
      isVisitPending(s, q.id) ||
      q.householdId !== s.lots[t.portHome]?.ownerHouseholdId
    ) {
      delete b.n.portUntil;
      continue;
    }
    if (l.kind !== 'lot') continue;
    if (q.queue.some((a) => a.source !== 'autonomy')) continue;
    if (!open) {
      delete b.n.portUntil;
      if (l.lotId === t.harbour && now % 3 === i) c.sim.arrangeVisit(q, home, true);
      continue;
    }
    if (l.lotId !== t.harbour) {
      if (!localOrGuest(s, q) || l.lotId !== home || now % 3 !== i) continue;
      if (c.sim.arrangeVisit(q, t.harbour)) b.n.portUntil = now + 120;
      continue;
    }
    b.n.portUntil = now + 45;
    if (q.queue.some((a) => a.data.portDuty || a.target.kind === 'person')) continue;
    const desk = dockside(i);
    const phase = Math.floor((m + i * 17) / 55) % 4;
    const place =
      phase === 2
        ? [point(7, 21), point(23, 21), point(16, 28)][i]
        : phase === 3 && i === 2
          ? point(17, 10)
          : desk;
    const target = nearby(atVenue(c, q.householdId, t.harbour), q, place, []);
    if (!target) continue;
    c.sim.queue(q.id, {
      source: 'autonomy',
      interactionId: 'chapterTask',
      target: { kind: 'tile', ...target },
      data: {
        chapter: 'square.guild' + i,
        scene: [43, 83, 67][i],
        minutes: 17,
        ready: true,
        icon: 'work',
        roleIndex: 0,
        portDuty: true,
        propIndex: 58,
      },
    });
  }
}
export function introduce(v: View, i: number) {
  const q = guild(v.s, i);
  if (!q) return;
  const { s, lot, show, u, p, h, work } = v;
  const onSite = q.location.kind === 'lot' && q.location.lotId === lot.id;
  const friend = Math.round(peekRel(s, p.id, q.id)?.friendship ?? 0);
  const where = s.lots[q.location.lotId || '']?.name || '…';
  show(
    roles[i]
      .split('|')
      .map(
        (z) =>
          signs[i] +
          ' ' +
          z +
          ' · ' +
          q.firstName +
          ' ' +
          q.lastName +
          ' · ' +
          (onSite ? '♥ ' + friend : where),
      )
      .join('|'),
  );
  if (!onSite || q === p) return;
  const gossip = v.day + 1 !== u.n['gossip' + i];
  const group = [q];
  const goal = dockside(i);
  const title = [
    'Hör om kustleden|Ask about the coast',
    'Hör om nattens fyr|Ask about the night beacon',
    'Lyssna på fiskaren|Listen to the fisher',
  ][i];
  if (gossip)
    work(
      'tale.' + i,
      title,
      88,
      (_, __, ___, attended) => {
        if (!attended?.includes(q.id)) return;
        bond(s, p, q, 8);
        u.n['gossip' + i] = v.day + 1;
        add(h, 'witness.' + i);
        addMemory(s, p, {
          kind: 'other',
          importance: 2,
          withId: q.id,
          text: 'Solsund · ' + signs[i] + ' · ' + q.firstName,
        });
      },
      { group, goal, minutes: 16 },
    );
  if (i === 2 && friend >= 10 && v.step === 58) {
    work(
      'fishChart',
      'Rita av sjökortet|Copy the sea chart',
      17,
      () => {
        u.t.chart = q.id;
        bond(s, p, q, 2);
        add(u, 'astro', 1);
        add(h, 'seaCharts');
      },
      { group, goal, why: u.t.chart === q.id ? '✓' : '' },
    );
  }
}
export function trading(v: View, east: boolean) {
  const { u, h, s, lot, p, work, home, show, day } = v;
  const key = east ? 'moon' : 'sun',
    i = east ? 1 : 0,
    peer = guild(s, i);
  const here = peer?.location.kind === 'lot' && peer.location.lotId === lot.id;
  const key2 = east ? 'sun' : 'moon';
  const trade = h.n[key] || 0,
    rival = h.n[key2] || 0;
  if (trade < 3) return;
  const rate = Math.max(2, 8 + Math.min(10, Math.floor((trade - rival) / 3)));
  const stock = s.journal!.trades[home.id]?.produce || 0;
  const supplier = here && peer !== p ? [peer] : [];
  const spot = { goal: dockside(i), group: supplier, minutes: 18 };
  show(east ? '☽ Nattleden · örter|☽ Night route · herbs' : '☀ Solleden · frukt|☀ Sun route · fruit');
  if (h.n['supply.' + i] !== day + 1)
    work(
      'crate.' + i,
      'Köp en varukorg|Buy a basket',
      83,
      () => {
        if (east) {
          const index = (day + (u.n.quest || 0)) % blooms.length;
          add(h, 'herb', 2);
          add(h, 'flower.' + index, 2);
        } else storeCrop(s, home.id, 'tomato', 3, trade >= 6 ? 3 : 2, lot.name);
        h.n['supply.' + i] = day + 1;
        if (supplier.length) bond(s, p, peer!, 4);
      },
      { ...spot, cost: Math.max(3, 14 - rate) },
    );
  if (stock > 0)
    work(
      'market.' + i,
      'Sälj en skörd|Sell one harvest',
      83,
      (c) => {
        const crop = ingredients(s, home.id, 1);
        if (!crop) return;
        const paid = rate + Math.floor(crop.quality * 3);
        pay(c, home.id, paid, 'Solsund');
        add(h, 'cargo.' + i);
        if (peer && supplier.length) bond(s, p, peer, 3);
      },
      { ...spot },
    );
  if (trade >= 6 && rival >= 3 && supplier.length && !h.n.accord)
    work(
      'pact',
      'Öppna båda handelslederna|Join both trade routes',
      88,
      () => {
        h.n.accord = day + 1;
        for (const j of [0, 1]) {
          const q = guild(s, j);
          if (q) bond(s, p, q, 12);
        }
        add(h, 'prestige', 4);
        log(s, home.id, p.firstName, 'Solsund · ☀ ↔ ☽');
      },
      { ...spot },
    );
  if (h.n.accord) show('☀ + ☽ · ✓');
}
