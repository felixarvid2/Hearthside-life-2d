import { planFrom } from '../movement';
import type { Tile } from '../../core/nav';
import { gatherAtVenue } from '../events';
import { approachSpots } from './assembly';
import { disembark } from './paddling';
// Every resident is a real Person. Do not copy a character into a separate
// street roster. A location, shift, passenger list and queue always share ids.
import type { WorldState, Person, Lot, PersonLocation } from '../../core/types';
import type { SimCtx } from '../context';
import { makePlacedObject } from '../../world/objects';
import { validatePlacement } from '../../world/placement';
import { ensureLotBuilt } from '../../world/lotBuilders';
import { placeOnLot, entrySpots, takeOffLot, scatterSpots, homeLocation } from '../places';
import { keepAddresses, cityOf } from '../../world/city/blocks';
import { type Passage, WALKING, BUS, CYCLE, CAR, FERRY } from '../../world/city/itinerary';
import { passageFor, attach, clearJourney, planPassage, onStreet, travelFor } from './connections';
import { insertAction, makeAction } from '../queue';
import { hashString } from '../context';
import { walkInTile } from '../travel';
import { beginPost } from './duty';
import { reachHome } from './commutes';
import { bodyOf } from '../../world/city/body';

export function livesHere(s: WorldState, p: Person, id?: string) {
  const home = s.households[p.householdId]?.homeLotId;
  if (!home || (id && id !== home) || p.cafeVisit || passageFor(s, p.id)) return false;
  const l = p.location;
  return l.kind === 'lot'
    ? l.lotId === home
    : l.place === 'home' && !l.transit && (!l.lotId || l.lotId === home);
}
export function localOrGuest(s: WorldState, p: Person) {
  const l = p.location;
  if (p.cafeVisit || passageFor(s, p.id) || travelFor(s, p.id)) return false;
  return l.kind === 'lot'
    ? s.lots[l.lotId]?.kind === 'venue' || s.households[p.householdId]?.homeLotId === l.lotId
    : !l.transit && (l.place === 'home' || l.place === 'visiting');
}
export function placeResidents(ctx: SimCtx, lot: Lot, people: Person[], throughGate = false) {
  if (!people.length) return;
  const s = ctx.state,
    leases = s.journal?.square?.leases.filter((a) => a.lot === lot.id && a.tenant) || [];
  const used = new Set(
    Object.values(s.people).flatMap((p) => {
      const loc = bodyOf(p);
      return loc && loc.lotId === lot.id
        ? [loc.level + ':' + Math.floor(loc.x) + ':' + Math.floor(loc.z)]
        : [];
    }),
  );
  const gate = throughGate && cityOf(s).plots.get(lot.id);
  const spots = throughGate
    ? gate
      ? approachSpots(
          ctx,
          gate,
          people.length,
          people.map((p) => p.id),
        )
      : entrySpots(ctx, lot, people.length + 6)
    : scatterSpots(
        ctx,
        lot,
        people.map((p) => p.id),
      );
  for (let i = 0; i < people.length; i++) {
    const p = people[i];
    let level = lot.entry.level,
      pos = spots[i] || entrySpots(ctx, lot, 1)[0];
    const inside = throughGate
      ? undefined
      : leases
          .find((a) => a.tenant === p.householdId)
          ?.tiles.find((k) => {
            const [l, x, z] = k.split(':').map(Number);
            return !used.has(k) && ctx.nav.isWalkable(lot.id, l, x, z);
          });
    if (inside) {
      const [l, x, z] = inside.split(':').map(Number);
      pos = { ...pos, x: x + 0.5, z: z + 0.5 };
      level = l;
    } else {
      const allowed = (q: typeof pos) => {
        const k = level + ':' + Math.floor(q.x) + ':' + Math.floor(q.z);
        return !used.has(k) && !leases.some((a) => a.tiles.includes(k));
      };
      if (!allowed(pos)) pos = spots.find(allowed) ?? entrySpots(ctx, lot, 12).find(allowed) ?? pos;
    }
    used.add(level + ':' + Math.floor(pos.x) + ':' + Math.floor(pos.z));
    placeOnLot(ctx, p, lot, pos);
    if (p.location.kind === 'lot') p.location.level = level;
    if (throughGate && (p.isNpc || p.moveOrder) && !p.cafeVisit) {
      // Tenants approach a tile inside their own flat instead of stopping
      // in front of a neighbour's door on the ground floor.
      const unit = leases.find((a) => a.tenant === p.householdId);
      let goal: Tile | undefined;
      if (unit && p.location.kind === 'lot') {
        const targets = unit.tiles
          .filter((k) => !used.has(k))
          .map((k) => {
            const [level, x, z] = k.split(':').map(Number);
            return { x, z, level };
          })
          .filter((t) => ctx.nav.isWalkable(lot.id, t.level, t.x, t.z));
        if (targets.length) goal = planFrom(ctx, p, p.location, targets)?.at(-1);
        if (goal) used.add([goal.level ?? level, goal.x, goal.z].join(':'));
      }
      const t = goal ?? walkInTile(ctx, p);
      if (t)
        insertAction(
          ctx,
          p,
          makeAction(
            ctx,
            p,
            {
              interactionId: 'goHere',
              ...(p.moveOrder ? { data: { moveKeys: true } } : {}),
              target: { kind: 'tile', x: t.x, z: t.z, level: t.level ?? level, at: t.at },
            },
            'schedule',
          ),
        );
    }
  }
}
function missing(ctx: SimCtx) {
  const s = ctx.state;
  const groups = new Map<string, Person[]>();
  for (const p of Object.values(s.people)) {
    const l = p.location;
    if (
      l.kind !== 'offlot' ||
      l.transit ||
      (l.place !== 'home' && l.place !== 'visiting') ||
      passageFor(s, p.id) ||
      p.cafeVisit
    )
      continue;
    if (
      l.place === 'visiting' &&
      Object.values(s.journal?.arc.cafes ?? {}).some((list) =>
        list.some((v) => v.routes?.[p.id] || v.tabs.some((t) => t.guest === p.id && t.paused === undefined)),
      )
    )
      continue;
    const id = l.lotId ?? s.households[p.householdId]?.homeLotId;
    if (!id || !s.lots[id] || s.lots[id].built === false) continue;
    const group = groups.get(id) ?? [];
    group.push(p);
    groups.set(id, group);
  }
  return groups;
}
const known = new WeakMap<WorldState, { lots: number; people: number }>();
export function furnishCity(ctx: SimCtx, init = false) {
  const s = ctx.state,
    n = Object.keys(s.lots).length,
    m = Object.keys(s.people).length;
  const prior = known.get(s);
  if (!init && prior && prior.lots === n && prior.people === m) return;
  // Prepare each actual layout once. Furniture, dishes, repairs and lighting
  // thereafter belong to the same lot visible from the street.
  for (const l of Object.values(s.lots))
    if (l.built === false) {
      const built = ensureLotBuilt(s, ctx.content, l.id);
      if (built.ok && built.built) ctx.nav.invalidate(l.id);
    }
  // Upgrade the original public park once, including pre-30.2 worlds.
  // Leave privately owned parks, rebuilt lots and occupied ground alone.
  for (const l of Object.values(s.lots)) {
    if (l.kind !== 'venue' || l.venueType !== 'park' || l.name !== 'Lakeside Park' || l.ownerHouseholdId ||
        l.width !== 32 || l.depth !== 32 || l.pondChecked || s.journal?.square?.books[l.id]?.n.revision) continue;
    const items = Object.values(l.objects);
    if (!items.some(o=>o.defId==='fountain-park' && o.x===15 && o.z===15)) continue;
    const at = {defId:'garden-pond-fishing',level:0,x:18,z:23,rot:0 as const};
    if (items.some(o=>o.defId===at.defId)) { l.pondChecked = true; continue; }
    if (!ctx.content.objects[at.defId] || !validatePlacement(s,ctx.content,l.id,at).ok) continue;
    const pond = makePlacedObject(s,ctx.content.objects[at.defId],at,{ownerHouseholdId:null});
    l.objects[pond.id] = pond;
    l.pondChecked = true;
    ctx.nav.invalidate(l.id);
  }
  keepAddresses(s);
  for (const [id, people] of missing(ctx)) placeResidents(ctx, s.lots[id], people);
  known.set(s, { lots: n, people: m });
}
export function streetMode(s: WorldState, p: Person, from: string, to: string) {
  const city = cityOf(s);
  if (city.plots.get(from)?.island !== city.plots.get(to)?.island) return FERRY;
  if (p.isNpc) {
    const id = hashString(p.id + ' mode ' + Math.floor(s.clock.minutes / 1440));
    return p.school ? [WALKING, CYCLE, BUS][id % 3] : [WALKING, WALKING, CYCLE, BUS, CAR][id % 5];
  }
  return s.journal?.city?.vehicles[p.householdId] ?? WALKING;
}
export function neighbourTrip(
  ctx: SimCtx,
  p: Person,
  from: string,
  to: string,
  arrival: 'home' | 'visiting',
  exact?: { x: number; z: number },
  dueBack = false,
) {
  const s = ctx.state,
    start = ctx.now;
  if (!from || !to || from === to || !s.lots[from] || !s.lots[to] || p.cafeVisit) return;
  const r = planPassage(ctx, {
    id: 'street:' + p.id + ':' + start,
    people: [p.id],
    from,
    to,
    start,
    exact,
    mode: streetMode(s, p, from, to),
    fast: true,
    purpose: 'neighbour',
    publicUntil: start + (dueBack ? 12 : arrival === 'home' ? 43 : 32),
  });
  if (!r) return;
  r.arrival = arrival;
  takeOffLot(ctx, p, { kind: 'offlot', place: 'errand', lotId: to, since: start, until: r.end });
  return attach(s, r);
}
export function doorstep(ctx: SimCtx) {
  const s = ctx.state;
  for (const r of Object.values(s.passages ?? {})) {
    if (r.stand || r.end > ctx.now || r.purpose === 'journey'||r.purpose==='animal') continue;
    delete s.passages![r.id];
    const lot = s.lots[r.to];
    if (r.purpose === 'paddle' || r.purpose === 'sailing') {
      disembark(ctx, r);
      continue;
    }
    for (const id of r.people) {
      const person = s.people[id];
      if (!person || person.location.kind !== 'offlot') continue;
      if (
        r.purpose === 'job' &&
        person.career?.shift?.status === 'commuting' &&
        person.location.lotId === r.to
      )
        person.career.shift.status = 'atWork';
      if (r.purpose === 'return' && lot && person.location.lotId === r.to) {
        reachHome(ctx, person, lot);
        continue;
      }
      if (r.purpose === 'retail' && lot && person.location.lotId === r.to) {
        beginPost(ctx, person, lot, r.appointment === 'shop' ? 'shop' : 'customer');
      }
      if (r.purpose === 'tour' && lot && person.location.lotId === r.to) {
        placeResidents(ctx, lot, [person], true);
      }
      if (r.purpose === 'neighbour') {
        if (lot && person.location.lotId === r.to) {
          const team=s.journal?.square?.responders?.[id]
          if(team?.gate&&team.lot===lot.id&&r.id.startsWith('brigade:')){
            const gate=team.gate
            placeOnLot(ctx,person,lot,{x:gate.x+.5,z:gate.z+.5,facing:Math.PI})
          }else placeResidents(ctx, lot, [person], true);
          if (r.arrival === 'visiting') gatherAtVenue(ctx, lot.id);
        } else person.location = homeLocation(s, person, ctx.now);
      }
    }
  }
}
export function fillVacancies(ctx: SimCtx) {
  for (const [id, people] of missing(ctx)) placeResidents(ctx, ctx.state.lots[id], people, true);
}

// A booking dispatched by a café, camp or household. People in the same
// party ride together when they set out from the same home.
export function inviteTo(
  ctx: SimCtx,
  people: Person[],
  to: string,
  purpose: 'cafe' | 'tour' | 'event',
  at?: number,
) {
  const s = ctx.state,
    groups = new Map<string, Person[]>();
  for (const p of people) {
    const loc = p.location,
      from = loc.lotId ?? s.households[p.householdId]?.homeLotId;
    if (!from || to === from || !s.lots[from] || passageFor(s, p.id)) continue;
    const group = groups.get(from) ?? [];
    group.push(p);
    groups.set(from, group);
  }
  let arrival = ctx.now;
  for (const [from, group] of groups) {
    const p = group[0],
      loc = p.location;
    const r = planPassage(ctx, {
      id: purpose + ':' + p.id + ':' + ctx.now,
      from,
      to,
      start: ctx.now,
      people: group.map((q) => q.id),
      end: at,
      strict: at !== undefined,
      purpose,
      mode: streetMode(s, p, from, to),
      exact: loc.kind === 'lot' ? loc : undefined,
      fast: true,
    });
    if (!r) continue;
    for (const q of group)
      takeOffLot(ctx, q, { kind: 'offlot', place: 'visiting', lotId: to, since: ctx.now, until: r.end });
    attach(s, r);
    arrival = Math.max(arrival, r.end);
  }
  return arrival;
}
