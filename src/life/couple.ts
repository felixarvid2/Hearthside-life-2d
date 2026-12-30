import type { WorldState, Person } from '../core/types';
import type { WorldSlot } from '../core/nav';
import { isAdult, mutualRomance } from '../core/relations';
import { MAX_HOUSEHOLD_SIZE } from '../sim/tuning';
import { applyRelDelta, commitmentOf } from '../sim/relationships';
import { passageFor } from '../sim/city/connections';
import { booked } from '../sim/city/commitments';
import { localOrGuest } from '../sim/city/residents';
import { privateSpace } from './square/privacy';
import { log, year } from './year';
import { kin } from './arc';
import { arcAction } from './arcLife';
import { atVenue } from './venueContext';
import { type LifeContext, member, fail, ok, ref, note } from './shared';
import { type Job, free, walkingStart, stop } from './chapter';

export type Invitation = {
  who: string;
  partner: string;
  bed: string;
  lot: string;
  at: number;
  visiting?: boolean;
  baby: boolean;
  names: string;
  phase: 'approach' | 'together';
};
export type CoupleAction = {
  kind: 'cosy';
  personId: string;
  action: 'cancel' | 'cuddle' | 'tryBaby';
  bed?: string;
  names?: string;
};
export const expectingTest = (s: WorldState, p: Person) =>
  Math.max(0, (s.journal?.arc?.people?.[p.id]?.score.test || 0) - s.clock.minutes);
const safeName = (n: string) => !!n.trim() && n.length <= 16 && !/[<>\x00-\x1f|]/.test(n);
export function familyNames(text: string) {
  const names = text.split(',').map((a) => a.trim());
  return names.every(safeName) && names.length <= 3 && new Set(names).size === names.length ? names : [];
}
export function readInvitation(s: WorldState, home: string, d?: Invitation) {
  if (
    !d ||
    !ref(d.who) ||
    !ref(d.partner) ||
    s.people[d.who]?.householdId !== home ||
    !s.people[d.partner] ||
    !isAdult(s.people[d.who]) ||
    !isAdult(s.people[d.partner]) ||
    !ref(d.bed) ||
    !ref(d.lot) ||
    !s.lots[d.lot]?.objects[d.bed] ||
    !Number.isFinite(d.at) ||
    typeof d.names !== 'string' ||
    typeof d.baby !== 'boolean' ||
    (d.baby && !familyNames(d.names).length) ||
    !['approach', 'together'].includes(d.phase)
  )
    return;
  return d;
}
export function partnerFor(s: WorldState, p: Person) {
  const link = commitmentOf(s, p.id);
  return link ? s.people[link.otherId] : undefined;
}
export function boundariesOf(s: WorldState, p: Person, q?: Person) {
  if (
    !q ||
    !isAdult(p) ||
    !isAdult(q) ||
    kin(s, p, q) ||
    partnerFor(s, p)?.id !== q.id ||
    partnerFor(s, q)?.id !== p.id
  )
    return 'Choose an adult partner.';
  if (
    !mutualRomance(p, q) ||
    [p, q].some((u) => {
      const f = s.journal?.arc?.people[u.id]?.score;
      return f?.bound0 || f?.bound1;
    })
  )
    return 'Respect their boundaries.';
  const link = Object.values(s.relationships).find((r) => r.from === q.id && r.to === p.id);
  if (link && (link.trust < 0 || link.romance < 0)) return 'Your partner would prefer a different plan.';
}
export function planningProblem(s: WorldState, p: Person, names: string[]) {
  const home = s.households[p.householdId];
  if (!names.length) return 'Choose 1–3 different names and check space.';
  if (p.lifeStage !== 'youngAdult' && p.lifeStage !== 'adult') return 'Choose a young adult or adult.';
  if (!home || home.memberIds.length + names.length > MAX_HOUSEHOLD_SIZE)
    return 'Choose 1–3 different names and check space.';
  if (s.journal?.years[p.householdId]?.expected) return 'A baby is already on the way.';
  if (expectingTest(s, p) > 0) return 'Wait until the next test.';
}
export function autoName(s: WorldState, p: Person) {
  const pool = [
    'Sam',
    'Alex',
    'Charlie',
    'Noa',
    'Mika',
    'Kim',
    'Elli',
    'Love',
    'Juni',
    'Robin',
    'Minou',
    'Billie',
  ];
  const used = new Set(Object.values(s.people).map((q) => q.firstName));
  const k = Math.floor(s.clock.minutes / 1440) + p.id.length;
  for (let i = 0; i < pool.length; i++)
    if (!used.has(pool[(i + k) % pool.length])) return pool[(i + k) % pool.length];
  return 'Lo ' + (1 + used.size);
}

function start(c: LifeContext, d: Invitation) {
  const { s, sim } = c,
    lot = s.lots[d.lot],
    p = s.people[d.who],
    q = s.people[d.partner];
  const who = [p, q],
    bed = lot?.objects[d.bed];
  if (!bed || bed.condition.broken || bed.foldedBed) return fail('Choose an accessible double bed.');
  if (!who.every((w) => free(s, w))) return fail('Someone is busy or away.');
  const slots = sim.nav.slotsOf(d.lot, d.bed).filter((a) => a.kind === 'sleep' && sim.cafeSeatFree(a, ''));
  const cost = (actor: Person, slot: WorldSlot) => {
    const loc = actor.location;
    if (loc.kind !== 'lot') return Infinity;
    const route = sim.nav.findPath(
      d.lot,
      loc.level,
      walkingStart(actor)!,
      [slot.approach],
      privateSpace(s, actor, lot, sim.nav),
    );
    return route?.length ?? Infinity;
  };
  const pairs = slots.flatMap((a) =>
    slots
      .filter((b) => a !== b && Math.hypot(a.x - b.x, a.z - b.z) > 0.38)
      .map((b) => ({ side: [a, b], length: cost(p, a) + cost(q, b) })),
  );
  const match = pairs.filter((r) => Number.isFinite(r.length)).sort((a, b) => a.length - b.length)[0];
  if (!match) return fail('Choose an accessible double bed.');
  const j: Job = {
    house: p.householdId,
    lot: d.lot,
    who: who.map((a) => a.id),
    pending: [],
    key: 'couple',
    id: d.bed,
    n: Number(d.baby),
    at: s.clock.minutes,
    duration: d.baby ? 32 : 22,
  };
  for (const [roleIndex, u] of who.entries()) {
    const slot = match.side[roleIndex];
    const result = sim.queue(u.id, {
      interactionId: 'chapterTask',
      target: { kind: 'tile', ...slot.approach, level: slot.level ?? 0 },
      source: u.isNpc ? 'schedule' : 'player',
      data: {
        chapter: 'couple',
        icon: 'heart',
        roleIndex,
        useObj: d.bed,
        useSlot: slot.slotId,
        minutes: j.duration,
        cosy: true,
      },
    });
    if (!result.ok) {
      j.pending.forEach((v, i) => sim.cancel(who[i].id, v));
      return result;
    }
    j.pending.push(result.actionId);
  }
  s.journal!.chapters.jobs.push(j);
  d.phase = 'together';
  return ok;
}

export function invite(c: LifeContext, a: CoupleAction) {
  const { s, sim } = c,
    p = member(s, a.personId);
  if (!p || !isAdult(p)) return fail('Choose an adult partner.');
  const host = year(s, p.householdId);
  if (a.action === 'cancel') {
    const own = Object.values(s.journal!.years).find(
      (y) => y.couple && (y.couple.who === p.id || y.couple.partner === p.id),
    );
    if (!own?.couple) return fail('Activity cancelled.');
    const task = s.journal!.chapters.jobs.find((t) => t.key === 'couple' && t.who[0] === own.couple!.who);
    if (task) stop(c, task);
    delete own.couple;
    return ok;
  }
  const q = partnerFor(s, p),
    problem = boundariesOf(s, p, q);
  if (!q || problem) return fail(problem || 'Choose an adult partner.');
  if (!['tryBaby', 'cuddle'].includes(a.action) || typeof (a.names ?? '') !== 'string')
    return fail('Choose an available option.');
  const baby = a.action === 'tryBaby';
  const names = baby ? familyNames(a.names?.trim() || autoName(s, p)) : [];
  const unavailable = baby && planningProblem(s, p, names);
  if (unavailable) return fail(unavailable);
  if (
    p.location.kind !== 'lot' ||
    p.location.lotId !== s.activeLotId ||
    !free(s, p) ||
    q.cafeVisit ||
    p.carriedBy ||
    q.carriedBy ||
    Object.values(s.journal!.years).some(
      (y) => y.couple && [p.id, q.id].some((id) => id === y.couple!.who || id === y.couple!.partner),
    )
  )
    return fail('Someone is busy or away.');
  const lot = s.lots[p.location.lotId];
  if (
    !a.bed ||
    !ref(a.bed) ||
    !lot.objects[a.bed] ||
    lot.objects[a.bed].condition.broken ||
    sim.nav.slotsOf(lot.id, a.bed).filter((slot) => slot.kind === 'sleep' && sim.cafeSeatFree(slot, ''))
      .length < 2
  )
    return fail('Choose an accessible double bed.');
  const d: Invitation = {
    who: p.id,
    partner: q.id,
    bed: a.bed,
    lot: lot.id,
    baby,
    at: s.clock.minutes,
    names: names.join(','),
    phase: 'approach',
  };
  if (q.location.kind === 'lot' && q.location.lotId === lot.id) {
    const r = start(c, d);
    if (!r.ok) return r;
  } else {
    if (
      q.location.kind !== 'lot' ||
      !localOrGuest(s, q) ||
      booked(s, q) ||
      q.queue.some((a) => a.source !== 'autonomy') ||
      !sim.arrangeVisit(q, lot.id)
    )
      return fail('Someone is busy or away.');
    d.visiting = true;
    note(c, q.firstName + ' → ' + lot.name, p.id);
  }
  host.couple = d;
  return ok;
}
export function coupleTick(c: LifeContext) {
  const { s } = c;
  for (const [home, y] of Object.entries(s.journal!.years)) {
    const d = y.couple;
    if (!d) continue;
    const p = s.people[d.who],
      q = s.people[d.partner];
    const task = s.journal!.chapters.jobs.find((job) => job.key === 'couple' && job.who[0] === d.who);
    const wait = d.phase === 'approach';
    const invalid =
      !p ||
      !q ||
      p.householdId !== home ||
      p.location.kind !== 'lot' ||
      p.location.lotId !== d.lot ||
      !s.lots[d.lot]?.objects[d.bed] ||
      s.lots[d.lot].objects[d.bed].condition.broken ||
      s.lots[d.lot].objects[d.bed].foldedBed ||
      boundariesOf(s, p, q) ||
      (d.baby && planningProblem(s, p, familyNames(d.names))) ||
      (wait ? s.clock.minutes - d.at > 175 : !task);
    if (!invalid) {
      if (!wait || passageFor(s, q.id)) continue;
      if (q.queue.some((a) => a.source === 'schedule' && a.interactionId === 'goHere')) continue;
      if (q.location.kind === 'lot' && q.location.lotId === d.lot) {
        const result = start(atVenue(c, home, d.lot), d);
        if (result.ok) continue;
      }
    }
    if (task) stop(c, task);
    if (p && home === s.activeHouseholdId) note(c, 'Activity cancelled.', p.id);
    delete y.couple;
  }
}

export function finishCouple(c: LifeContext, job: Job) {
  const { s } = c,
    host = year(s, job.house),
    d = host.couple;
  if (!d || d.phase !== 'together' || d.bed !== job.id || d.who !== job.who[0] || d.partner !== job.who[1])
    return;
  delete host.couple;
  const p = s.people[d.who],
    q = s.people[d.partner];
  if (
    !p ||
    !q ||
    job.started === undefined ||
    s.clock.minutes - job.started < job.duration ||
    boundariesOf(s, p, q)
  )
    return;
  for (const [person, other] of [
    [p, q],
    [q, p],
  ]) {
    applyRelDelta(s, person.id, other.id, { trust: 2, romance: 4, friendship: 1 }, s.clock.minutes);
    log(s, person, 'Myspys med ' + other.firstName, 'Cuddled with ' + other.firstName);
  }
  if (!d.baby || planningProblem(s, p, familyNames(d.names))) return;
  const result = arcAction(c, { kind: 'arc', action: 'expect', personId: p.id, value: d.names });
  if (!result.ok) {
    note(c, result.reason, p.id);
    return;
  }
  const positive = !!host.expected;
  if (host.expected) host.expected.other = q.id;
  if (!positive) log(s, p, 'Negativt test', 'Negative test');
  if (p.householdId === s.activeHouseholdId) note(c, positive ? 'Expecting a baby' : 'Negative test', p.id);
}
