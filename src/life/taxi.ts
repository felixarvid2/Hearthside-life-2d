import type { WorldState } from '../core/types';
import { isAdult } from '../core/relations';
import { formatClock } from '../core/clock';
import { cityOf, sameBuilding } from '../world/city/blocks';
import { travelFor } from '../sim/city/connections';
import { cabFare, approachCab, dismissCab, stopBoarding } from '../sim/city/cabs';
import { active, fail, member, natural, ref, note, ok, type LifeContext } from './shared';
import { coastAction, fare, rent, type Coast } from './coast';
import { free, task, stop, type Job } from './chapter';
import { atVenue } from './venueContext';

export type TaxiAction = {
  kind: 'taxi';
  action: 'call' | 'cancel';
  personId: string;
  people?: string[];
  lot?: string;
  cottage?: number;
  nights?: number;
  sitter?: boolean;
};
export type Taxi = {
  id: string;
  code: string;
  owner: string;
  caller: string;
  people: string[];
  from: string;
  to: string;
  fare: number;
  at: number;
  ready: number;
  stage: 'call' | 'reserved' | 'pickup' | 'boarding';
  occurrence?: string;
  lodging?: 'new' | 'existing' | 'home';
};
export function readTaxis(s: WorldState, raw?: Record<string, Taxi>) {
  const out: Record<string, Taxi> = {};
  for (const [house, v] of Object.entries(raw || {})) {
    if (
      !v ||
      !ref(house) ||
      !s.households[house] ||
      house !== v.owner ||
      !ref(v.id) ||
      v.id !== cabId(v.owner, v.at) ||
      !/^T[0-9]{2}$/.test(v.code) ||
      !Number.isFinite(v.at) ||
      !Number.isFinite(v.ready) ||
      !natural(v.fare) ||
      v.fare > 900 ||
      !ref(v.to) ||
      !ref(v.from) ||
      !s.lots[v.to] ||
      !s.lots[v.from] ||
      v.from === v.to ||
      !['call', 'reserved', 'pickup', 'boarding'].includes(v.stage) ||
      (v.stage === 'boarding' && !ref(v.occurrence)) ||
      (v.lodging !== undefined && !['new', 'existing', 'home'].includes(v.lodging)) ||
      !Array.isArray(v.people) ||
      v.people.length > 8 ||
      !ref(v.caller) ||
      !v.people.includes(v.caller) ||
      v.people.some((p) => !ref(p) || s.people[p]?.householdId !== house) ||
      new Set(v.people).size !== v.people.length
    )
      continue;
    out[house] = v;
  }
  return out;
}
const cabId = (owner: string, at: number) => 'cab:' + owner + ':' + at;
export function cabinQuote(
  k: Coast,
  owner: string,
  now: number,
  count: number,
  index: number,
  nights: number,
  sitter: boolean,
) {
  const start = Math.ceil(now);
  const day = Math.floor(start / 1440);
  // A short evening visit which would end after midnight uses one night.
  const back = nights ? (day + nights) * 1440 + 960 : start + 360;
  const stays = Math.floor(back / 1440) - day;
  return { start, back, stays, paid: fare(count, stays, false, sitter, rent(k, owner, index)) };
}

function release(c: LifeContext, ride: Taxi, reason?: string) {
  const { s } = c,
    j = s.journal!;
  if (j.taxis[ride.owner] !== ride) return;
  delete j.taxis[ride.owner];
  const call = j.chapters.jobs.find((t) => t.key === 'taxi.call' && t.id === ride.id);
  if (call) stop(c, call);
  if (ride.stage === 'boarding') {
    const event = s.schedule.find((e) => e.occurrence === ride.occurrence && e.data?.pickup === ride.id);
    if (event) stopBoarding(s, event);
  }
  if (ride.stage === 'pickup' || ride.stage === 'boarding') dismissCab(s, ride.id);
  const trip = j.coast.trips[ride.owner];
  if (ride.lodging === 'new' && trip && !trip.aboard && trip.lot === ride.to)
    coastAction(atVenue(c, ride.owner, ride.from), {
      kind: 'coast',
      action: 'cancel',
      personId: ride.caller,
    });
  if (reason && ride.owner === s.activeHouseholdId) note(c, reason, ride.caller);
}
export function taxi(c: LifeContext, a: TaxiAction) {
  const { s } = c,
    j = s.journal!,
    h = active(s),
    who = member(s, a.personId);
  if (!who) return fail('Choose a person.');
  const current = j.taxis[h.id];
  if (a.action === 'cancel') {
    if (!current) return fail('There is no taxi on order.');
    release(c, current);
    return ok;
  }
  if (a.action !== 'call' || current) return fail('A taxi is already on order.');
  const coast = j.coast,
    trip = coast.trips[h.id],
    now = s.clock.minutes;
  if (!isAdult(who) && who.lifeStage !== 'teen') return fail('Ask a teen or adult to call.');
  const people = a.people ?? [a.personId];
  if (
    !Array.isArray(people) ||
    !people.length ||
    people.length > 8 ||
    !people.includes(who.id) ||
    new Set(people).size !== people.length ||
    people.some((x) => !ref(x) || !member(s, x))
  )
    return fail('Choose who goes.');
  if (who.location.kind !== 'lot' || !free(s, who)) return fail('Finish your current action first.');
  const from = who.location.lotId;
  if (
    people.some((id) => {
      const u = s.people[id];
      return (
        u.location.kind !== 'lot' ||
        u.location.lotId !== from ||
        travelFor(s, id) ||
        u.cafeVisit ||
        u.carriedBy ||
        u.queue.some((x) => x.source !== 'autonomy' && !x.cancelRequested && x.interactionId !== 'goHere')
      );
    })
  )
    return fail('Meet at the same address before calling.');
  const cabin = a.cottage,
    book = typeof cabin === 'number';
  if (book && (!natural(cabin) || cabin > 1 || a.lot !== undefined)) return fail('Choose a cottage.');
  let lodging: Taxi['lodging'];
  let dest = a.lot;
  if (book) {
    if (trip) {
      if (trip.aboard || coast.lots[cabin] !== trip.lot)
        return fail('Check the island, dates and household.');
      dest = trip.lot;
    } else {
      const nights = a.nights ?? 0;
      if (!natural(nights) || nights > 3 || !people.some((id) => isAdult(s.people[id])))
        return fail('Choose an adult to travel with you.');
      const quote = cabinQuote(coast, h.id, now, people.length, cabin, nights, !!a.sitter);
      if (quote.stays && people.length > (cabin ? 4 : 2)) return fail('Not enough beds.');
      if ((quote.paid + cabFare(s, from, '', people.length, true)) * 100 > h.funds)
        return fail('Not enough funds.');
      const create = !coast.lots.length;
      const nextId = s.nextId;
      if (create) {
        const result = coastAction(c, { kind: 'coast', personId: who.id, action: 'create' });
        if (!result.ok) return result;
      }
      const result = coastAction(
        c,
        {
          kind: 'coast',
          personId: who.id,
          action: 'reserve',
          choice: cabin,
          people: [...people],
          start: quote.start,
          back: quote.back,
          sitter: !!a.sitter,
        },
        true,
      );
      if (!result.ok) {
        if (create) {
          for (const id of coast.lots) delete s.lots[id];
          coast.lots = [];
          s.nextId = nextId;
        }
        return result;
      }
      dest = coast.lots[cabin];
      lodging = 'new';
    }
  }
  const rollback = (why: string) => {
    if (lodging === 'new') coastAction(c, { kind: 'coast', action: 'cancel', personId: who.id });
    return fail(why);
  };
  if (
    !dest ||
    !ref(dest) ||
    !s.lots[dest] ||
    s.lots[dest].buildSiteFor ||
    dest === from ||
    (j.chapters.island && dest === j.chapters.island)
  )
    return rollback('Choose a different destination.');
  let ready = now;
  const same = trip && trip.people.length === people.length && trip.people.every((id) => people.includes(id));
  if (!lodging && coast.lots.includes(dest)) {
    if (!trip || trip.aboard || !same || trip.lot !== dest || now >= trip.back - 25)
      return rollback('Book the ferry first.');
    lodging = 'existing';
    ready = Math.max(ready, trip.start);
  }
  if (trip?.aboard && from === trip.lot && dest === h.homeLotId) {
    if (!same) return rollback('Go home with the whole holiday party.');
    lodging = 'home';
  }
  const city = cityOf(s),
    start = city.plots.get(from),
    end = city.plots.get(dest);
  if (!start || !end || sameBuilding(start, end)) return rollback('Choose a different destination.');
  const price = cabFare(s, from, dest, people.length, !!lodging);
  if (h.funds < price * 100) return rollback('Not enough funds.');
  const activeCabs = new Set([
    ...Object.values(j.taxis).map((a) => a.code),
    ...Object.values(s.passages || {}).map((r) => r.taxi),
  ]);
  const code = Array.from(
    { length: 99 },
    (_, i) => 'T' + String(1 + ((Math.floor(now * 4) + i) % 99)).padStart(2, '0'),
  ).find((id) => !activeCabs.has(id));
  if (!code) return rollback('No driver is available.');
  const id = cabId(h.id, now);
  const r = task(atVenue(c, h.id, from), [who], 'taxi.call', 0, 2, undefined, id, 0, 'phone');
  if (!r.ok) return rollback(r.reason);
  j.taxis[h.id] = {
    id,
    code,
    owner: h.id,
    caller: who.id,
    people: [...people],
    from,
    to: dest,
    at: now,
    ready,
    fare: price,
    stage: 'call',
    lodging,
  };
  return ok;
}
export function calledTaxi(c: LifeContext, job: Job) {
  const ride = c.s.journal?.taxis[job.house];
  if (ride && ride.id === job.id && ride.stage === 'call') ride.stage = 'reserved';
}
export function taxiTick(c: LifeContext) {
  const { s } = c,
    j = s.journal!,
    now = s.clock.minutes;
  for (const ride of Object.values(j.taxis)) {
    const { people, owner, from, to, caller, fare, id, lodging } = ride;
    const party = s.households[owner],
      trip = j.coast.trips[owner];
    if (
      !party ||
      !s.lots[from] ||
      !s.lots[to] ||
      people.some((pid) => s.people[pid]?.householdId !== owner) ||
      (lodging &&
        (!trip || trip.lot !== (lodging === 'home' ? from : to) || trip.aboard !== (lodging === 'home')))
    ) {
      release(c, ride, 'The booking has expired.');
      continue;
    }
    if (ride.stage === 'call') {
      if (now > ride.at + 35 || !j.chapters.jobs.some((job) => job.key === 'taxi.call' && job.id === id))
        release(c, ride, 'Activity cancelled.');
      continue;
    }
    if (ride.stage === 'boarding') {
      const event = s.schedule.find((e) => e.occurrence === ride.occurrence && e.data?.pickup === id);
      if (!event || event.data?.taxiRejected)
        release(
          c,
          ride,
          party.funds < fare * 100
            ? 'Not enough funds.'
            : 'The taxi was cancelled because someone left or is busy.',
        );
      continue;
    }
    if (ride.stage === 'reserved' && now < ride.ready - 9) continue;
    if (
      people.some((pid) => {
        const u = s.people[pid];
        return (
          u.location.kind !== 'lot' ||
          u.location.lotId !== from ||
          travelFor(s, pid) ||
          u.cafeVisit ||
          u.carriedBy ||
          u.queue.some((q) => !q.cancelRequested && q.source === 'player' && q.interactionId !== 'goHere')
        );
      })
    ) {
      release(c, ride, 'The taxi was cancelled because someone left or is busy.');
      continue;
    }
    if (ride.stage === 'reserved') {
      const taxi = approachCab(s, id, ride.code, from, people.length);
      if (!taxi) {
        release(c, ride, 'No driver is available.');
        continue;
      }
      ride.ready = Math.max(ride.ready, taxi.stops.at(-2)!.at);
      ride.stage = 'pickup';
      if (owner === s.activeHouseholdId)
        note(c, ride.code + ' · ' + formatClock(Math.ceil(ride.ready)) + ' → ' + s.lots[to].name, caller);
    }
    if (ride.stage !== 'pickup' || now < ride.ready) continue;
    if (!s.passages?.[id]?.taxi) {
      release(c, ride, 'No driver is available.');
      continue;
    }
    if (party.funds < fare * 100) {
      release(c, ride, 'Not enough funds.');
      continue;
    }
    const here = atVenue(c, owner, from);
    const result = c.sim.excursion(here.s, people, to, ride.code);
    if (!result.ok) {
      release(c, ride, result.reason);
      continue;
    }
    const event = s.schedule.find((e) => e.occurrence === result.occurrence)!;
    Object.assign(event.data!, { mode: 3, taxi: ride.code, pickup: id, taxiOwner: owner });
    ride.occurrence = result.occurrence;
    ride.stage = 'boarding';
  }
}
