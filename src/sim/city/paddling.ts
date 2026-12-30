import type { Person, ScheduledEvent, WorldState } from '../../core/types';
import type { SimCtx } from '../context';
import { takeOffLot, placeOnLot, entrySpots } from '../places';
import { cityOf, localPoint } from '../../world/city/blocks';
import { near } from '../../world/free/math';
import {
  type Passage,
  type Stop,
  CANOE,
  WALKING,
  streetPlan,
  timePlan,
  sample,
} from '../../world/city/itinerary';
import {gather,retrace} from './assembly';
import { attach, passageFor } from './connections';
import { reserve, conflict } from './rightOfWay';
import { cell, occupiedTiles } from '../cafeTraffic';

export type Circuit = 'shelter' | 'headland' | 'tour';
// A chapter action gathers the group and fits life jackets. Once launched,
// the party occupies one reserved track. No second copy remains at the pier.
export function launch(ctx: SimCtx, owner: string, people: Person[], course: Circuit, minutes: number) {
  const s = ctx.state,
    city = cityOf(s);
  const lot = s.journal?.chapters?.island,
    plot = lot && city.plots.get(lot);
  if (
    !plot ||
    !people.length ||
    people.some((p) => !p || p.location.kind !== 'lot' || p.location.lotId !== lot || passageFor(s, p.id))
  )
    return;
  const source = people[0].location;
  if (source.kind !== 'lot') return;
  const party=gather(ctx,plot,plot,{people:people.map(p=>p.id),exact:source})
  const lead=party.lead!
  if(party.blocked||!lead?.length)return
  const path = streetPlan(city, {
    from: plot,
    to: plot,
    mode: CANOE,
    lead,
    tail: [...lead].reverse(),
    returnTo: lead[0],
    canoe: true,
    circuit: course,
  });
  if (!path) return;
  // Match a measured walking speed to the path. Most of the time on a
  // paddling trip is spent on the water even if the campsite is inland.
  let land = 0,
    sea = 0;
  for (const p of path)
    if (p.by === CANOE) sea += p.weight;
    else land += p.weight;
  if (!sea) return;
  const portion = Math.min(minutes * 0.43, land / 9.3);
  for (const p of path) p.weight *= p.by === CANOE ? (minutes - portion) / sea : portion / (land || 1);
  const start = ctx.now,
    end = ctx.now + minutes,
    id = 'paddle:' + owner + ':' + start;
  const route = reserve(
    {
      id,
      start,
      end,
      people: people.map((p) => p.id),
      purpose: 'paddle',
      from: plot.id,
      to: plot.id,
      mode: CANOE,
      stops: timePlan(path, start, end),
    },
    Object.values(s.passages ?? {}),
  );
  const e: ScheduledEvent = {
    kind: 'custom',
    occurrence: id,
    at: route.end,
    householdId: owner,
    personId: people[0].id,
    data: {
      canoe: true,
      course,
      fromLotId: plot.id,
      lotId: plot.id,
      personIds: route.people.join(','),
      start,
      mode: CANOE,
    },
  };
  for (const p of people) {
    takeOffLot(ctx, p, { kind: 'offlot', place: 'errand', lotId: plot.id, since: start, until: route.end });
  }
  attach(s, party.join(route));
  return e;
}
// If the family turns around, retrace an already navigable path to shore
// from the *current* point. Never jump between two quays.
export function turnBack(s: WorldState, event: ScheduledEvent) {
  const r = s.passages?.[event.occurrence],
    now = s.clock.minutes;
  if (!r || !event.data || r.purpose !== 'paddle' || event.data.turning) return;
  event.data.turning = true;
  const pos = sample(r.stops, now);
  const reverse: Stop[] = [{ x: pos.x, z: pos.z, at: now, by: pos.by, height: pos.height }];
  for (let i = pos.leg - 1; i >= 0; i--) {
    const q = r.stops[i];
    if (near(q, reverse.at(-1)!)) continue;
    reverse.push({ ...q, by: r.stops[i + 1]?.by ?? WALKING, at: now + Math.max(0, now - q.at) });
  }
  if (reverse.length < 2) reverse.push({ ...reverse[0], at: now + 0.25 });
  const end = reverse.at(-1)!.at;
  if (end >= r.end || end <= now) return;
  const other = Object.values(s.passages ?? {}).filter((v) => v !== r);
  const back = reserve({ ...r, approaches:undefined,start: now, end, stops: reverse }, other);
  if (back.end >= r.end) return;
  if (back.start > now) {
    back.start = now;
    back.stops.unshift({ ...reverse[0] });
    if (other.some((q) => conflict(q, back))) return;
  }
  event.at = back.end;
  event.data.start = now;
  for (const id of r.people) {
    const l = s.people[id]?.location;
    if (l?.kind === 'offlot') l.until = back.end;
  }
  const plot=cityOf(s).plots.get(back.to)
  if(plot)retrace(plot,r,back)
  attach(s, back);
}
export function disembark(ctx: SimCtx, r: Passage) {
  const s = ctx.state,
    plot = cityOf(s).plots.get(r.to);
  if (!plot) return;
  const entry = plot.lot.entry;
  const spots = entrySpots(ctx, plot.lot, r.people.length + 4);
  for (const id of r.people) {
    const p = s.people[id],
      loc = p?.location;
    if (loc?.kind !== 'offlot' || loc.lotId !== r.to) continue;
    const at=localPoint(plot,r.approaches?.[id]?.arrive?.at(-1)??r.stops.at(-1)!);
    const busy = occupiedTiles(s, plot.id, id);
    let landed = false;
    for (let d = 0; d <= 4 && !landed; d++)
      for (let dx = -d; dx <= d && !landed; dx++)
        for (let dz = -d; dz <= d; dz++) {
          const x = Math.floor(at.x) + dx,
            z = Math.floor(at.z) + dz;
          if (
            Math.abs(dx) + Math.abs(dz) !== d ||
            busy.has(cell({ x, z })) ||
            !ctx.nav.isWalkable(plot.id, 0, x, z)
          )
            continue;
          if (!ctx.nav.findPath(plot.id, 0, entry, [{ x, z }])) continue;
          placeOnLot(ctx, p, plot.lot, { x: x + 0.5, z: z + 0.5, facing: Math.PI });
          landed = true;
          break;
        }
    if (!landed) placeOnLot(ctx, p, plot.lot, spots.shift()!);
  }
}
