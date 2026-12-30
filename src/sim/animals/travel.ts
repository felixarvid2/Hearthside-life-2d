import { cityOf, worldPoint, localPoint } from '../../world/city/blocks';
import { dist } from '../../world/free/math';
import {
  timePlan,
  waypoint,
  streetPlan,
  WALKING,
  VAN,
  FERRY,
  passenger,
  type Passage,
} from '../../world/city/itinerary';
import { exitPath, gather } from '../city/assembly';
import { planPassage, attach, passageFor } from '../city/connections';
import { reserve } from '../city/rightOfWay';
import type { SimCtx } from '../context';
import type { Person } from '../../core/types';
import { setAnim } from '../context';
import { placeOnLot, takeOffLot } from '../places';
import { bodyOf } from '../../world/city/body';
import { type Creature, begin, petAt } from './body';
import { position } from '../../world/free/pose';
import { addFeed } from '../../core/state';
import { clamp } from '../context';

const tripKey = (a: Creature, t: number) => 'companion:' + a.id + ':' + t;
export function transfer(ctx: SimCtx, a: Creature, to: string) {
  if (a.bound || a.rise || to === a.lotId) return false;
  const s = ctx.state,
    city = cityOf(s),
    from = a.lotId;
  const across = city.plots.get(from)?.island !== city.plots.get(to)?.island;
  const r = planPassage(ctx, {
    id: tripKey(a, ctx.now),
    people: [a.id],
    start: ctx.now,
    from,
    to,
    exact: a,
    mode: across ? FERRY : VAN,
    fast: true,
    purpose: 'animal',
  });
  if (!r) return false;
  a.bound = r.id;
  a.route = [];
  delete a.destination;
  attach(s, r);
  return true;
}

// The route is shared, but every participant keeps a personal approach from
// their actual floor. Never use an unrelated household member as the pet.
export function escort(ctx: SimCtx, p: Person, a: Creature, to: string) {
  const s = ctx.state,
    city = cityOf(s),
    l = p.location;
  if (
    l.kind !== 'lot' ||
    l.lotId !== a.lotId ||
    l.rise ||
    a.rise ||
    a.bound ||
    to === l.lotId ||
    passageFor(s, p.id)
  )
    return;
  const from = l.lotId;
  const across = city.plots.get(from)?.island !== city.plots.get(to)?.island;
  const r = planPassage(ctx, {
    id: tripKey(a, ctx.now),
    people: [p.id, a.id],
    start: ctx.now,
    from,
    to,
    starts: { [p.id]: l, [a.id]: a },
    exact: l,
    mode: across ? FERRY : WALKING,
    purpose: 'animal',
  });
  if (!r || r.waitingExit || r.outside) return;
  a.route = [];
  a.bound = r.id;
  delete a.goal;
  delete a.destination;
  delete a.term;
  begin(a, 'walk', ctx.now, r.end - r.start);
  takeOffLot(ctx, p, { kind: 'offlot', place: 'errand', lotId: to, since: ctx.now, until: r.end });
  setAnim(p, 'walk', ctx.now);
  return attach(s, r);
}

export function walkTogether(ctx: SimCtx, p: Person, a: Creature) {
  const s = ctx.state,
    city = cityOf(s),
    l = bodyOf(p),
    site = city.plots.get(a.lotId);
  if (
    !site ||
    !l ||
    l.lotId !== site.id ||
    l.rise ||
    a.rise ||
    p.location.kind !== 'lot' ||
    passageFor(s, p.id) ||
    a.bound
  )
    return false;
  const people = [p.id, a.id];
  const plan = gather(ctx, site, site, { people, starts: { [a.id]: a } });
  if (!plan.lead || plan.blocked) return false;
  // Choose a reachable patch of grass in the closest park. The outward
  // journey, stop in the park and walk back all share one collision plan.
  const parks = [...city.plots.values()]
    .filter((q) => q.id !== site.id && q.island === site.island && q.lot.venueType === 'park')
    .sort((q, r) => dist(site.entry, q.entry) - dist(site.entry, r.entry));
  for (const park of parks) {
    const lane = exitPath(ctx, park);
    if (!lane.length) continue;
    const lot = park.lot,
      e = lot.entry;
    const meadow = [];
    for (let z = lot.depth - 10; z > lot.depth - 18; z--)
      for (let x = e.x - 4; x <= e.x + 4; x++) {
        if (ctx.nav.isWalkable(lot.id, e.level, x, z)) meadow.push({ x, z, level: e.level });
      }
    const stroll = ctx.nav.findPath(lot.id, e.level, e, meadow);
    if (!stroll?.length) continue;
    const tail = [...lane].reverse().concat(stroll.map((t) => worldPoint(park, position(t))));
    const outward = streetPlan(city, { from: site, to: park, lead: plan.lead, tail, mode: WALKING });
    const inward = streetPlan(city, {
      from: park,
      to: site,
      lead: [...tail].reverse(),
      tail: [...plan.lead].reverse(),
      mode: WALKING,
    });
    if (!outward || !inward) continue;
    const path = [...outward, waypoint(outward.at(-1)!, WALKING, 25, true), ...inward.slice(1)];
    const duration = Math.max(24, Math.ceil(path.reduce((sum, t) => sum + t.weight, 0) / 4.5));
    const id = tripKey(a, ctx.now);
    const start = ctx.now,
      end = ctx.now + duration;
    const r = plan.join(
      reserve(
        {
          id,
          people,
          from: site.id,
          to: site.id,
          start,
          end,
          mode: 0,
          stops: timePlan(path, start, end),
          purpose: 'animal',
        },
        Object.values(s.passages ?? {}),
      ),
    );
    if (!r.approaches?.[a.id]?.leave || !r.approaches[a.id].arrive) continue;
    const pet = petAt(s, a);
    if (pet) pet.last = r.end + 8;
    a.bound = id;
    a.route = [];
    a.goal = park.id;
    begin(a, 'walk', ctx.now, r.end - start);
    takeOffLot(ctx, p, { kind: 'offlot', place: 'errand', lotId: site.id, since: start, until: r.end });
    setAnim(p, 'walk', ctx.now);
    attach(s, r);
    return true;
  }
  return false;
}
// Returning starts at the sampled position of each walker, even if they
// haven't reached the street yet. Follow the actual route in reverse.
export function turnBack(ctx: SimCtx, a: Creature) {
  const s = ctx.state,
    old = a.bound ? s.passages?.[a.bound] : undefined,
    now = ctx.now;
  if (
    !old ||
    old.purpose !== 'animal' ||
    old.people.length !== 2 ||
    old.from !== old.to ||
    old.start >= now ||
    !a.goal ||
    now >= (old.start + old.end) / 2
  )
    return false;
  const here = passenger(old, now, 0);
  const prev = old.stops.filter((t) => t.at < now).reverse();
  if (!prev.length) return false;
  const end = now + (now - old.start);
  const turned: Passage = {
    ...old,
    start: now,
    end,
    stops: [{ ...here, by: WALKING, at: now }, ...prev.map((t) => ({ ...t, at: now + (now - t.at) }))],
  };
  delete turned.approaches;
  const back = reserve(turned, Object.values(s.passages ?? {}));
  back.approaches = {};
  for (const [i, id] of back.people.entries()) {
    const leave = old.approaches?.[id]?.leave;
    if (!leave) continue;
    const began = now < leave.at(-1)!.at;
    const at = back.end - Math.min(now, leave.at(-1)!.at) + old.start;
    const q = passenger(old, now, i);
    const src = leave
      .filter((t) => t.at < now)
      .reverse()
      .map((t) => ({ ...t, at: back.end - (t.at - old.start) }));
    if (began) src.unshift({ x: q.x, z: q.z, height: q.height, by: WALKING, at: now });
    if (src.length >= 2) back.approaches[id] = { arrive: src };
    if (!began && at > back.start && src.length >= 2) {
      const t = passenger(old, now, i);
      const total = Math.min(0.14, at - back.start);
      if (total > 0.01) {
        const g = passenger(back, back.start + total, i);
        (back.approaches[id] ??= {}).leave = [
          { x: t.x, z: t.z, height: t.height, by: WALKING, at: back.start },
          { x: g.x, z: g.z, height: g.height, by: WALKING, at: back.start + total },
        ];
      }
    }
  }
  const p = s.people[old.people[0]];
  if (p?.location.kind === 'offlot') p.location.until = back.end;
  const pet = petAt(s, a);
  if (pet) pet.last = back.end + 5;
  delete a.goal;
  attach(s, back);
  return true;
}
export function reachDoor(ctx: SimCtx, a: Creature) {
  const s = ctx.state,
    r = a.bound && s.passages?.[a.bound];
  if (!r) {
    delete a.bound;
    return;
  }
  if (r.end > ctx.now || r.waitingExit || r.outside) return;
  const plot = cityOf(s).plots.get(r.to);
  if (!plot) return;
  const at = (i: number) => {
    const t = passenger(r, r.end, i);
    const n = Math.round((t.height - (plot.lift ?? 0)) / 3);
    const level =
      n === -1 && plot.lot.basement ? 4 : n >= 0 && n < plot.lot.levels ? n : plot.lot.entry.level;
    return { ...localPoint(plot, t), level };
  };
  const q = at(r.people.indexOf(a.id));
  a.lotId = r.to;
  a.level = q.level;
  a.x = q.x;
  a.z = q.z;
  a.posture = 'standing';
  delete a.rise;
  delete a.bound;
  a.change = ctx.now;
  delete s.passages![r.id];
  if (r.people.length === 1) return;
  const p = s.people[r.people[0]],
    pet = petAt(s, a);
  if (p && p.location.kind === 'offlot' && p.location.place === 'errand') {
    const t = at(0);
    placeOnLot(ctx, p, plot.lot, { ...t, facing: Math.PI });
    const l = bodyOf(p);
    if (l) l.level = t.level;
    if (a.course||a.ride) {
      begin(a, 'wait', ctx.now, 1);
      ctx.events.emit({ type: 'travel', what: 'arrived', lotId: plot.id, personIds: [p.id] });
      return;
    }
    const full = !!a.goal;
    p.needs.fun = clamp(p.needs.fun + (full ? 14 : 3), 0, 100);
    p.needs.social = clamp(p.needs.social + (full ? 10 : 2), 0, 100);
    if (pet && full) {
      pet.health = Math.min(100, pet.health + 5);
      pet.bond = Math.min(100, pet.bond + 6);
    }
    if (p.householdId === s.activeHouseholdId)
      addFeed(s, ctx.events, 'info', p.firstName + ' & ' + a.name + ' · ' + plot.lot.name, p.id);
  }
  delete a.goal;
  begin(a, 'rest', ctx.now, 8);
}
