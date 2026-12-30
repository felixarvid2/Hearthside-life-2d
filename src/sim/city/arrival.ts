import {climbIn} from '../emergency/access'
import { planPassage } from './connections';
import type { SimCtx } from '../context';
import { addFeed } from '../../core/state';
import { cityOf } from '../../world/city/blocks';
import { distance, sample, passenger, type Passage, WALKING } from '../../world/city/itinerary';
import { exitPath, timed, rendezvous, approachSpots } from './assembly';

function changeTime(ctx: SimCtx, r: Passage, at: number) {
  const s = ctx.state;
  if (r.end === at) return;
  for (const entry of s.schedule) {
    if (entry.occurrence === r.id || (entry.kind === 'visitArrive' && entry.occurrence === r.appointment))
      entry.at = at;
  }
  for (const entry of s.journal?.chapters?.rides || []) if (entry.occurrence === r.id) entry.at = at;
  for (const id of r.people) {
    const l = s.people[id]?.location;
    if (l?.kind === 'offlot' && (l.transit || l.until === r.end)) l.until = at;
  }
  r.end = at;
}
// Preserve all elapsed motion and every booked service. Replace only the
// walk from the footpath. The route and its due event change together.
export function reviseEntrance(ctx: SimCtx, id: string) {
  const s = ctx.state,
    site = cityOf(s).plots.get(id);
  if (!site) return;
  for (const r of Object.values(s.passages ?? {})) {
    if (r.waitingExit) {
      if (r.from === id || r.to === id) r.waitingExit.checkAt = ctx.now;
      continue;
    }
    if (r.to !== id || r.end <= ctx.now || r.stand || !r.people.length || r.helm || r.purpose === 'paddle')
      continue;
    if (r.mode === 5 && r.from !== r.to && site.steps && cityOf(s).plots.get(r.from)?.steps === site.steps)
      continue;
    const cross = r.outside ? r.stops.at(-2)?.at : rendezvous(r, site, false);
    if (!cross && !r.outside) continue;
    const leave = Math.max(...r.people.map((id) => r.approaches?.[id]?.leave?.at(-1)?.at ?? r.start));
    const at = Math.max(cross ?? ctx.now, ctx.now, leave);
    const start = sample(r.stops, at);
    // A traveller already past the fence is inside, as on a normal walk.
    if (start.z < site.bottom - 0.001 || at >= r.end || start.by !== WALKING) continue;
    const last = exitPath(ctx, site).reverse();
    const waiting = !last.length;
    if (waiting && r.outside) continue;

    const far = [start, ...last],
      distanceToDoor = distance(far);
    const end = Math.max(r.outside ? at + 0.25 : r.end, Math.ceil((at + distanceToDoor * 0.19) * 4) / 4);
    if (r.people.length > 1) {
      const spots = approachSpots(ctx, site, r.people.length, r.people);
      r.approaches ??= {};
      for (const [i, pid] of r.people.entries()) {
        const here = passenger(r, at, i),
          q = spots[i];
        const tail =
          !waiting &&
          q &&
          exitPath(ctx, site, { ...q, level: site.lot.entry.level }, s.people[pid]).reverse();
        const path = waiting ? [here, here] : [here, ...(tail && tail.length ? tail : last)];
        (r.approaches[pid] ??= {}).arrive = timed(path, at, end);
      }
    }
    const next = waiting ? [start, start] : far;
    r.stops = [...r.stops.filter((c) => c.at < at), ...timed(next, at, end)];
    changeTime(ctx, r, end);
    if (waiting) {
      r.outside = true;
      if (r.people.some((id) => s.people[id]?.householdId === s.activeHouseholdId))
        addFeed(
          s,
          ctx.events,
          'warning',
          'Waiting outside ' + site.lot.name + ' until a path opens.',
          r.people[0],
        );
    } else delete r.outside;
  }
}
export function waitAtGate(ctx: SimCtx) {
  for (const r of Object.values(ctx.state.passages ?? {})) {
    if (r.waitingExit) {
      const w = r.waitingExit;
      if (w.checkAt <= ctx.now || r.end <= ctx.now) {
        const { id, people, from, to, mode, purpose } = r;
        const next = planPassage(ctx, {
          id,
          people,
          from,
          to,
          mode,
          purpose,
          start: ctx.now,
          starts: w.marks,
          end: w.minutes ? ctx.now + w.minutes : undefined,
          fast: true,
        });
        if (next && !next.waitingExit) {
          changeTime(ctx, r, next.end);
          next.arrival = r.arrival;
          ctx.state.passages![id] = next;
          continue;
        }
        w.checkAt = ctx.now + 2;
        changeTime(ctx, r, w.checkAt);
        r.stops.at(-1)!.at = w.checkAt;
        for (const a of Object.values(r.approaches ?? {})) if (a.leave) a.leave.at(-1)!.at = w.checkAt;
      }
      continue;
    }
    if (!r.outside || r.end > ctx.now) continue;
    if (climbIn(ctx,r)) continue;
    const at = ctx.now + 2;
    changeTime(ctx, r, at);
    r.stops.at(-1)!.at = at;
    for (const entry of Object.values(r.approaches ?? {})) if (entry.arrive) entry.arrive.at(-1)!.at = at;
  }
}
