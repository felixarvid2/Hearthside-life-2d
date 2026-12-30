import {booked} from './commitments'
import type { Person, ScheduledEvent } from '../../core/types';
import type { SimCtx } from '../context';
import { localOrGuest, streetMode } from './residents';
import { takeOffLot } from '../places';
import { attach, passageFor, planPassage } from './connections';
import { lotLoc } from '../context';

// Guests leave their real room in time for a booked visit. A delayed arrival
// is still the original occurrence and cannot fire twice across a save.
export function leaveForVisit(ctx: SimCtx, p: Person, e: ScheduledEvent, whenDue = false) {
  const s = ctx.state,
    loc = lotLoc(p);
  if (
    booked(s,p)||
    s.journal?.chapters?.jobs.some((j) => j.who.includes(p.id)) ||
    s.journal?.family?.stays.some((g) => g.child === p.id && g.here)
  )
    return false;
  if (!loc || !localOrGuest(s, p) || p.cafeVisit || passageFor(s, p.id)) return false;
  const invited = typeof e.data?.invitedBy === 'string' || typeof e.data?.eventId === 'string';
  const prefs = s.journal?.village;
  if (
    !invited &&
    (!s.settings.visitors || prefs?.visits === 0 || (prefs?.quiet[e.householdId??s.activeHouseholdId] ?? 0) > ctx.now)
  )
    return false;
  const host = s.households[e.householdId ?? s.activeHouseholdId];
  const lot = typeof e.data?.lotId === 'string' ? e.data.lotId : host?.homeLotId;
  if (!lot || lot === loc.lotId || !s.lots[lot] || !host) return false;
  const coming = host.memberIds.some((id) => {
    const current = s.people[id]?.location;
    if (current?.kind === 'lot' && current.lotId === lot) return true;
    const r = passageFor(s, id);
    return r?.to === lot && r.end <= e.at;
  });
  if (!coming && !e.data?.eventId) return false;
  const at = whenDue ? undefined : e.at;
  if (at !== undefined && at - ctx.now < 0.25) return false;
  const r = planPassage(ctx, {
    id: 'visit:' + e.occurrence,
    from: loc.lotId,
    to: lot,
    start: ctx.now,
    end: at,
    strict: true,
    people: [p.id],
    purpose: 'visit',
    mode: streetMode(s, p, loc.lotId, lot),
    exact: loc,
  });
  if (!r) return false;
  takeOffLot(ctx, p, { kind: 'offlot', place: 'visiting', lotId: lot, since: ctx.now, until: r.end });
  r.appointment = e.occurrence;
  attach(s, r);
  e.at = r.end;
  e.householdId = host.id;
  e.data = { ...e.data, lotId: lot };
  return true;
}
export function approachAppointments(ctx: SimCtx) {
  if (!Number.isInteger(ctx.now)) return;
  for (const e of ctx.state.schedule) {
    if (e.kind !== 'visitArrive' || !e.personId || e.at <= ctx.now || e.at > ctx.now + 24) continue;
    const p = ctx.state.people[e.personId];
    if (p) leaveForVisit(ctx, p, e);
  }
}
