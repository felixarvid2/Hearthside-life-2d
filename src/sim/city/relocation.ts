// A deed changes hands at once. The people who signed it still have to
// get there from their own locations, after any work or school commitment.
import type { WorldState, Person, Id } from '../../core/types';
import type { SimCtx } from '../context';
import { scopedWorld } from '../../life/venueContext';
import { booked } from './commitments';
import { travelFor, passageFor } from './connections';
import { startTrip, duration, type TripResult } from '../lotTravel';
import { inActiveEvent } from '../events';
import { addFeed } from '../../core/state';

export function relocate(ctx: SimCtx, ids: Id[]) {
  const s = ctx.state;
  const list: Person[] = [];
  for (const id of ids) {
    const p = s.people[id];
    if (!p) continue;
    const dest = s.households[p.householdId]?.homeLotId;
    if (!dest || !s.lots[dest]) continue;
    p.moveOrder = { dest, since: ctx.now };
    list.push(p);
  }
  relocationTick(ctx, list);
}
// Asking to visit a parent the moment a child moves out means a visit
// after moving in. This second trip can be changed until the keys arrive.
export function afterMoving(s: WorldState, ids: Id[], to: Id): TripResult | undefined {
  if (!ids.length || !s.lots[to] || s.lots[to].kind !== 'residential' || s.lots[to].buildSiteFor) return;
  if (
    !ids.every((id) => {
      const p = s.people[id];
      return (
        p?.householdId === s.activeHouseholdId &&
        p.moveOrder &&
        p.moveOrder.dest !== to &&
        travelFor(s, id)?.data?.lotId === p.moveOrder.dest
      );
    })
  )
    return;
  let at = s.clock.minutes;
  for (const id of ids) {
    const p = s.people[id];
    p.moveOrder!.after = to;
    at = Math.max(at, travelFor(s, id)!.at);
  }
  at += duration(s, s.lots[s.people[ids[0]].moveOrder!.dest], s.lots[to]);
  return {
    ok: true,
    arriveAt: at,
    minutes: at - s.clock.minutes,
    occurrence: travelFor(s, ids[0])!.occurrence,
  };
}
export function relocationTick(ctx: SimCtx, people = Object.values(ctx.state.people)) {
  const s = ctx.state;
  const parties = new Map<string, Person[]>();
  for (const p of people) {
    const o = p.moveOrder;
    if (!o) continue;
    if (s.households[p.householdId]?.homeLotId !== o.dest || !s.lots[o.dest] || !Number.isFinite(o.since)) {
      delete p.moveOrder;
      continue;
    }
    if ((o.retry ?? 0) > ctx.now || p.cafeVisit || travelFor(s, p.id) || passageFor(s, p.id)) continue;
    if (p.location.kind !== 'lot') continue;
    if (p.location.lotId === o.dest && !o.after) {
      if (p.queue.some((a) => a.data?.moveKeys)) continue;
      delete p.moveOrder;
      continue;
    }
    if (p.location.lotId !== o.dest && (booked(s, p) || inActiveEvent(s, p.id))) continue;
    const ref = [p.householdId, p.location.lotId, p.location.lotId === o.dest ? o.after : o.dest].join('/');
    const row = parties.get(ref) || [];
    row.push(p);
    parties.set(ref, row);
  }
  for (const group of parties.values()) {
    const first = group[0],
      order = first.moveOrder!;
    const home = first.location.lotId === order.dest;
    const dest = home ? order.after! : order.dest;
    const owner = first.householdId;
    const background = owner !== s.activeHouseholdId;
    const state = scopedWorld(s, owner, first.location.lotId!);
    const r = startTrip(
      { ...ctx, state },
      group.map((p) => p.id),
      dest,
      { background, allowHosting: true },
    );
    if (!r.ok) {
      // A blocked exit or a blocked door delays a move. Never bypass it
      // by restoring the resident at their new address on the next tick.
      if (!order.retry && !background) addFeed(s, ctx.events, 'warning', r.reason, first.id);
      for (const p of group) {
        if (!s.lots[dest] || s.lots[dest].buildSiteFor) delete p.moveOrder;
        else p.moveOrder!.retry = ctx.now + 4;
      }
      continue;
    }
    if (home) for (const p of group) delete p.moveOrder;
    const event = travelFor(s, first.id);
    if (event?.data && !home) event.data.moving = true;
  }
}
