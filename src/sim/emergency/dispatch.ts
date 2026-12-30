import type { WorldState, Person } from '../../core/types';
import { addFeed, addHousehold } from '../../core/state';
import { isAdult } from '../../core/relations';
import { cityOf } from '../../world/city/blocks';
import { VAN } from '../../world/city/itinerary';
import { workplace } from '../../world/city/employers';
import { randomPersonDraft } from '../../characters/names';
import { createPerson } from '../people';
import { book, log } from '../../life/square/model';
import { dist } from '../../world/free/math';
import { lotLoc, type SimCtx } from '../context';
import { takeOffLot, entrySpots } from '../places';
import { nextShift } from '../careers';
import { booked } from '../city/commitments';
import { passageFor, travelFor, attach, planPassage } from '../city/connections';
import { climbOut } from './access';
import type { Alarm } from './records';

// Existing firefighters and local volunteers take the call at their
// current address. If none are available the district mans its depot.
function engine(ctx: SimCtx, p: Person, to: string, home = false) {
  const l = lotLoc(p);
  if (!l || l.lotId === to) return false;
  let route = planPassage(ctx, {
    id: 'brigade:' + p.id + ':' + ctx.now,
    people: [p.id],
    from: l.lotId,
    to,
    purpose: 'neighbour',
    mode: VAN,
    start: ctx.now,
    exact: l,
    fast: true,
  });
  if (home && (!route || route.waitingExit)) route = climbOut(ctx, p, to);
  if (!route || route.waitingExit) return false;
  route.arrival = home ? 'home' : 'visiting';
  takeOffLot(ctx, p, { kind: 'offlot', place: 'errand', lotId: to, since: ctx.now, until: route.end });
  attach(ctx.state, route);
  return true;
}
function standBy(ctx: SimCtx) {
  const s = ctx.state,
    base = workplace(s, ctx.content, 'rescue');
  let h = Object.values(s.households).find((q) => q.homeLotId === base.id && !q.isPlayable);
  if (!h) {
    h = addHousehold(s, base.name, 1000000, base.id, false);
    s.neighbourhood?.npcHouseholdIds.push(h.id);
  }
  if (h.memberIds.length >= 4) return;
  const draft = randomPersonDraft(ctx.rng, ctx.content, { lifeStage: 'adult', careerChance: 0 });
  draft.careerId = null;
  const entry = entrySpots(ctx, base, 6)[h.memberIds.length] ?? base.entry;
  const p = createPerson(s, ctx.content, draft, h.id, {
    kind: 'lot',
    lotId: base.id,
    x: Math.floor(entry.x) + 0.5,
    z: Math.floor(entry.z) + 0.5,
    level: 0,
    facing: 0,
    posture: 'standing',
  });
  book(s.journal!.square, p.id).n.responder = 1;
  ctx.events.emit({ type: 'person.added', personId: p.id });
  return p;
}
function available(ctx: SimCtx, p: Person, a: Alarm) {
  const s = ctx.state,
    l = lotLoc(p);
  if (
    !l ||
    !p.isNpc ||
    !isAdult(p) ||
    p.householdId === a.home ||
    p.moveOrder ||
    p.cafeVisit ||
    l.lotId === a.lot ||
    p.queue.some((x) => x.source === 'player') ||
    p.carriedBy ||
    booked(s, p, 60) ||
    s.journal!.chapters.jobs.some((j) => j.who.includes(p.id)) ||
    travelFor(s, p.id) ||
    passageFor(s, p.id) ||
    !s.households[p.householdId]?.homeLotId
  )
    return false;
  const shift = nextShift(s, ctx.content, p, ctx.now);
  return !shift || shift.start > ctx.now + 75;
}
function send(ctx: SimCtx, a: Alarm, p: Person) {
  const s = ctx.state,
    back = s.households[p.householdId]?.homeLotId!;
  if (!back || !engine(ctx, p, a.lot)) return false;
  a.team = p.id;
  const x = s.journal!.square;
  (x.responders ??= {})[p.id] = { lot: a.lot, back, since: ctx.now };
  book(x, p.id).n.responder = 1;
  log(s, a.home, p.firstName, '🚒 → ' + s.lots[a.lot].name);
  if (a.home === s.activeHouseholdId)
    addFeed(s, ctx.events, 'family', '🚒 ' + p.firstName + ' → ' + s.lots[a.lot].name, p.id);
  return true;
}
export function dispatch(ctx: SimCtx, a: Alarm) {
  const s = ctx.state;
  if (a.drill || a.team || a.call === undefined) return;
  const plots = cityOf(s).plots,
    where = plots.get(a.lot);
  const rank = (p: Person) => {
    const l = lotLoc(p),
      site = l && plots.get(l.lotId);
    const score = site && where ? dist(site.curb, where.curb) : 1e5;
    return (
      score - (p.career?.careerId === 'rescue' ? 240 : s.journal!.square.books[p.id]?.n.responder ? 80 : 0)
    );
  };
  if (
    Object.values(s.people)
      .filter((p) => available(ctx, p, a))
      .sort((p, q) => rank(p) - rank(q))
      .some((p) => send(ctx, a, p))
  )
    return;
  if (ctx.now - a.call >= 3 && Math.floor(ctx.now - a.call) % 6 === 3) {
    const p = standBy(ctx);
    if (p) send(ctx, a, p);
  }
}
export function clearDuty(ctx: SimCtx) {
  const s = ctx.state,
    x = s.journal?.square;
  if (!x?.responders) return;
  for (const [id, b] of Object.entries(x.responders)) {
    const p = s.people[id];
    if (!p) {
      delete x.responders[id];
      continue;
    }
    const a = x.alarms?.[b.lot];
    const l = lotLoc(p);
    if (a?.team === id) {
      if (l?.lotId === a.lot) a.response ??= ctx.now;
      continue;
    }
    if (passageFor(s, id)) continue;
    if (!l || l.lotId !== b.lot || !s.lots[b.back] || b.back === b.lot) {
      delete x.responders[id];
      continue;
    }
    if (engine(ctx, p, b.back, true)) b.returning = true;
  }
}
