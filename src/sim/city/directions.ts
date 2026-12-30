import { connectionsFrom } from './interchange';
import { sharedLine } from '../../world/city/lines';
import type { LineChoice } from './boarding';
import type { SimCtx } from '../context';
import type { Point } from '../../world/free/math';
import { dist } from '../../world/free/math';
import { type Target, sample, approach, WALKING } from '../../world/city/itinerary';
import { cityOf, type Plot } from '../../world/city/blocks';
import { side } from '../../world/city/pavement';
import { startTrip } from '../lotTravel';
import { lotIsOpen } from '../../world/neighbourhood';
import { ensureLotBuilt } from '../../world/lotBuilders';
import {
  setEventGoal,
  travelFor,
  passageFor,
  planPassage,
  attach,
  travellers,
  syncDeparture,
  onStreet,
} from './connections';
import { ok, fail } from '../../life/shared';

export type StreetMove = {
  kind: 'streetMove';
  personId: string;
  lotId?: string;
  stop?: Point;
  target?: Target;
  walk?: boolean;
  transit?: LineChoice;
  together?: string[];
};
export function direct(ctx: SimCtx, action: StreetMove) {
  const s = ctx.state,
    now = ctx.now,
    who = s.people[action.personId],
    city = cityOf(s);
  if (!who || who.householdId !== s.activeHouseholdId) return fail('Choose who goes.');
  const trip = travelFor(s, who.id),
    d = trip?.data,
    old = passageFor(s, who.id);
  if(d?.taxi)return fail('A trip is already under way.')
  const where =
    typeof d?.fromLotId === 'string'
      ? d.fromLotId
      : (who.location.lotId ?? s.households[who.householdId].homeLotId);
  const source = where && city.plots.get(where);
  if (!source) return fail('There is no such place.');
  const finish = action.stop && approach(action.stop, city);
  if (action.stop && !finish) return fail('Choose a street address.');
  const plot = finish
    ? [...city.plots.values()]
        .filter((q) => !q.lot.buildSiteFor && q.island === source.island)
        .sort((a, b) => dist(finish, a.curb) - dist(finish, b.curb))[0]
    : city.plots.get(action.lotId ?? '');
  if (!plot || plot.lot.buildSiteFor || (finish && side(finish) !== side(source.entry)))
    return fail('Choose a street address.');
  const id = plot.id,
    goal = action.target;
  if (
    goal &&
    (!Number.isInteger(goal.level) ||
      goal.level < 0 ||
      (goal.level >= plot.lot.levels && !(goal.level === 4 && !!plot.lot.basement)) ||
      !Number.isInteger(goal.x) ||
      !Number.isInteger(goal.z) ||
      goal.x < 0 ||
      goal.z < 0 ||
      goal.x >= plot.lot.width ||
      goal.z >= plot.lot.depth ||
      (goal.at && !(Math.floor(goal.at.x) === goal.x && Math.floor(goal.at.z) === goal.z)) ||
      (goal.objectId && !plot.lot.objects[goal.objectId]) ||
      (goal.itemId && s.items[goal.itemId]?.lotId !== id) ||
      (goal.actor && goal.actor !== who.id) ||
      (goal.personId && !s.people[goal.personId]))
  )
    return fail('Choose a street address.');
  const next = action.transit?.network
    ? connectionsFrom(s, action.transit.board, now, action.transit.line).get(plot.root ?? id)?.legs[0]?.exit
    : id;
  const transit = action.transit && next && sharedLine(s, action.transit.board, next, action.transit.line);
  if (action.transit && (!transit || !!finish || !!trip || transit.origin.plot.island !== source.island))
    return fail('Choose a street address.');
  if (!trip || !d) {
    const members = [...new Set([who.id, ...(action.together ?? [])])];
    if (
      members.length > 1 &&
      (!!finish ||
        !members.every((k) => {
          const p = s.people[k],
            l = p?.location;
          return p?.householdId === who.householdId && l?.kind === 'lot' && l.lotId === where;
        }))
    )
      return fail('Choose who goes.');
    const cottage = s.journal?.coast.trips[s.activeHouseholdId];
    if (
      cottage &&
      !cottage.aboard &&
      cottage.lot === id &&
      cottage.people.some((id) => s.people[id] && !members.includes(id))
    )
      return fail('Choose who goes.');
    const res = startTrip(ctx, members, id, { street: !!finish, walking: !!finish || action.walk });
    if (!res.ok) return res;
    if (cottage && cottage.lot === id) cottage.aboard = true;
    const event = travelFor(s, who.id)!;
    if (transit && event.data) {
      event.data.mode = transit.line.mode;
      event.data.network = !!action.transit?.network;
      event.data.board = transit.origin.id;
      event.data.line = transit.line.code;
    }
    setEventGoal(event, goal, finish);
    syncDeparture(ctx, event);
    return ok;
  }
  // Free steering is pedestrian. Bookings for a boat or a car stay intact
  // until the selected travel party can walk from a landing or exit stop.
  if (d.mode !== WALKING || source.island !== plot.island || plot.lot.venueType === "school")
    return fail('Choose a street address.');
  const people = travellers(trip),
    loc = who.location;
  const walk = who.queue.find((a) => a.data?.trip === trip.occurrence && !a.cancelRequested);
  if (!walk && !(loc.kind === 'offlot' && loc.transit && loc.lotId === d.lotId))
    return fail('Trip finished.');
  const origin = old && sample(old.stops, now);
  const basis = {
    id: trip.occurrence,
    people,
    from: source.id,
    to: id,
    origin,
    finish,
    start: now,
    mode: 0,
    purpose: 'journey' as const,
    target: goal,
  };
  const ready = planPassage(ctx, basis);
  if (!ready) return fail('Choose a street address.');
  if (!finish && !lotIsOpen(plot.lot, ready.end % 1440)) return fail('Closed');
  const built = ensureLotBuilt(s, ctx.content, id);
  if (!built.ok) return fail(built.reason);
  if (built.built) ctx.nav.invalidate(id);
  if (old) attach(s, ready);
  for (const personId of people) {
    const person = s.people[personId];
    if (!person) continue;
    const loc = person.location;
    if (loc.kind === 'offlot' && loc.transit) {
      loc.lotId = id;
      loc.until = ready.end;
    }
    const q = person.queue.find((a) => a.data.trip === trip.occurrence);
    if (q) {
      q.data.lotId = id;
      q.data.arriveAt = ready.end;
    }
  }
  if (origin) {
    d.originX = origin.x;
    d.originZ = origin.z;
  }
  d.start = now;
  d.walk = true;
  d.lotId = id;
  setEventGoal(trip, goal, finish);
  trip.at = ready.end;
  s.schedule.sort((a, b) => a.at - b.at);
  return ok;
}
