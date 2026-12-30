import {exact,position} from '../world/free/pose'
import {premises} from './venueContext';
import {passageFor} from '../sim/city/connections';
import {localOrGuest} from '../sim/city/residents';
import {privateSpace} from './square/privacy'
import type { Person, WorldState } from '../core/types';
import type { Tile } from '../core/nav';
import type { Cafe, Tab, ServiceRoute } from './arc';
import type { LifeContext } from './shared';
import { cell as key, reached,floorNode, occupiedTiles, claimStep, stairRun } from '../sim/cafeTraffic';
import { arriveHeight } from '../sim/stairs';
import { facingTo } from '../core/geometry';
import { stairLinks } from '../world/levels';
import { setAnim } from '../sim/context';
import { isVisitPending } from '../sim/visitors';
import { applyRelDelta } from '../sim/relationships';

function actual(loc:Tile){
 return {...floorNode(loc),...exact(loc)}
}
export const cafePosition = (p: Person,lot?:string) =>
  p?.location.kind === 'lot'&&(!lot||p.location.lotId===lot) ? (p.cafeVisit?.approach ?? actual(p.location)) : undefined;
export function available(s: WorldState, p: Person) {
 if(p.householdId===s.activeHouseholdId)return false;
 const route=passageFor(s,p.id);
 if(route)return route.purpose==='cafe'&&route.to===s.activeLotId||
    route.purpose==='neighbour'&&!p.moveOrder&&!isVisitPending(s,p.id)&&!route.outside&&!route.waitingExit;
 if(p.cafeVisit)return p.cafeVisit.owner===s.activeHouseholdId&&p.cafeVisit.lot===s.activeLotId;
 if(isVisitPending(s,p.id)||p.queue.some(a=>a.source==='player'||a.data.social||a.data.role==='listen'))return false;
 return p.location.kind==='lot'&&p.location.lotId===s.activeLotId?!p.queue.length:localOrGuest(s,p);
}
export function arrived(p: Person, path?: Tile[]) {
  const at = cafePosition(p),
    end = path?.at(-1);
  return (
    !!p?.cafeVisit &&
    !p.cafeVisit.leaving &&
    !p.cafeVisit.crossing &&
    !!at &&
    !!end &&
    reached(at,end) &&
    !p.queue.length
  );
}
export function dining(c: LifeContext, id: string, blocked: Set<string>) {
  const lot = c.s.lots[c.s.activeLotId];
  return Object.values(lot.objects)
    .filter((o) => !blocked.has(key(o)) && c.db.objects[o.defId]?.slots.some((slot) => slot.kind === 'sit'))
    .flatMap((o) => c.sim.nav.slotsOf(lot.id, o.id))
    .filter((slot) => slot.kind === 'sit' && !blocked.has(key(slot.approach)) && c.sim.cafeSeatFree(slot, id))
    .map((slot) => ({ slot, table: c.sim.cafeTable(lot.id, slot) }))
    .filter(
      ({ table }) =>
        table && lot.objects[table].defId.startsWith('table-dining') && !blocked.has(key(lot.objects[table])),
    );
}

function socialize(c: LifeContext, v: Cafe, t: Tab, p: Person) {
  const { s } = c;
  const other = v.tabs.find(
    (q) =>
      q !== t &&
      q.paused === undefined &&
      arrived(s.people[q.guest], q.walk) &&
      (q.walk?.at(-1)?.level ?? 0) === (t.walk?.at(-1)?.level ?? 0) &&
      ((q.table && q.table === t.table) ||
        Math.hypot(q.walk!.at(-1)!.x - t.walk!.at(-1)!.x, q.walk!.at(-1)!.z - t.walk!.at(-1)!.z) <= 2),
  );
  if (!other) return false;
  if (s.clock.minutes % 10 === 0) {
    p.needs.social = Math.min(100, p.needs.social + 4);
    if (t.guest < other.guest) applyRelDelta(s, t.guest, other.guest, { friendship: 1 }, s.clock.minutes);
  }
  return (Math.floor(s.clock.minutes / 2) + Number(t.guest > other.guest)) % 2 === 0;
}
function activity(c: LifeContext, v: Cafe, p: Person, occupied: Set<string>, t?: Tab, r?: ServiceRoute) {
  const now = c.s.clock.minutes,
    loc = p.location;
  if (loc.kind !== 'lot') return;
  const visit = p.cafeVisit!;
  if (t?.table && !visit.seatObj) {
    const seat = dining(c, p.id, new Set()).find(
      (d) => d.table === t.table && reached(actual(loc),d.slot.approach),
    )?.slot;
    if (seat && !occupied.has(key(seat)) && c.sim.cafeSeat(p, seat))
      Object.assign(loc, { x: seat.x, z: seat.z, facing: seat.facing });
  }
  const sitting = !!visit.seatObj;
  loc.posture = sitting ? 'seated' : 'standing';
  const eating = t && (t.portions || 0) > (t.eaten || 0);
  if (eating && Number.isInteger(now)) {
    t.bites = (t.bites || 0) + 1;
    p.needs.hunger = Math.min(100, p.needs.hunger + 7);
    if (t.bites >= 6) {
      p.needs.hunger = 100;
      t.bites = 0;
      t.eaten = (t.eaten || 0) + 1;
    }
  }
  const talk = t && !eating && t.lesson === undefined && socialize(c, v, t, p);
  setAnim(
    p,
    eating
      ? 'eat'
      : t?.lesson !== undefined
        ? 'read'
        : r?.job === 1
          ? 'cook'
          : r?.job === 2
            ? 'clean'
            : r?.job === 0
              ? 'carry'
              : r?.job === 3 || talk
                ? sitting
                  ? 'sitTalk'
                  : 'talk'
                : sitting
                  ? 'sitIdle'
                  : 'idle',
    now,
  );
}

// All movement, including the walk back to the gate, runs on simulation ticks.
// The renderer only interpolates the last completed step.
export function moveCafePeople(c:LifeContext){
  const venues=premises(c);
  if(!venues.length&&!Object.values(c.s.people).some(q=>q.cafeVisit))return;
  for(const p of Object.values(c.s.people)){
    const visit=p.cafeVisit;
    if(!visit||venues.some(v=>visit.lot===v.s.activeLotId&&visit.owner===v.s.activeHouseholdId))continue;
    c.sim.cafeSeat(p);delete p.cafeVisit;
    if(p.location.kind==='lot'&&p.location.lotId===visit.lot)c.sim.sendCamperHome(p);
  }
  for(const v of venues)moveInRoom(v);
}
function moveInRoom(c: LifeContext) {
  const { s, sim } = c,
    now = s.clock.minutes,
    lot = s.lots[s.activeLotId],
    owner = s.activeHouseholdId;
  const roles = new Map<string, { v: Cafe; t?: Tab; r?: ServiceRoute }>();
  for (const v of s.journal!.arc.cafes[owner] || []) {
    if ((v.lot || s.households[owner].homeLotId) !== lot.id) continue;
    for (const t of v.tabs) if (t.paused === undefined) roles.set(t.guest, { v, t });
    for (const [id, r] of Object.entries(v.routes || {})) roles.set(id, { v, r });
  }
  const all = Object.values(s.people);
  if (!roles.size && !all.some((p) => p.cafeVisit)) return;
  const shops = s.journal!.arc.cafes[owner] || [];
  const leave = (p: Person) => sim.sendCamperHome(
    p, shops.some(cafe=>cafe.tabs.some(t=>t.guest===p.id && t.paused!==undefined))
  );
  const stairs = stairLinks(lot, c.db);
  const landings = new Set(stairs.flatMap((l) => [key(l.foot), key(l.head)]));
  for (const p of all) {
    const role = roles.get(p.id),
      visit = p.cafeVisit;
    if(visit&&(visit.owner!==owner||visit.lot!==lot.id))continue;
    const transfer=passageFor(s,p.id);
    // A guest can accept an invitation on a bus or in a car. Finish
    // that leg before leaving for the café. Time in transit is never billed.
    if(!visit&&role?.t&&(transfer||p.location.lotId!==lot.id))
      role.t.away=Math.max(role.t.away??0,now-role.t.start);
    if(transfer)continue;
    if(role&&!visit&&p.location.lotId!==lot.id&&available(s,p)){
      sim.inviteTo([p],lot.id,'cafe');
      continue;
    }
    if (
      visit &&
      (visit.owner !== owner ||
        visit.lot !== lot.id ||
        p.location.kind !== 'lot' ||
        p.location.lotId !== visit.lot ||
        p.householdId === owner)
    ) {
      sim.cafeSeat(p);
      delete p.cafeVisit;
      if (p.householdId !== owner && p.location.kind === 'lot' && p.location.lotId === visit.lot)
        leave(p);
      continue;
    }
    if ((!role && !visit) || sim.cafeBusy(p)) continue;
    const occupied = occupiedTiles(s, lot.id, p.id);
    if (!visit) {
      if (!available(s, p)) continue;
      if (p.location.kind === 'lot'&&p.location.lotId!==lot.id)continue;
      if (p.location.kind === 'offlot') {
        const gate = [
          [0, 0],
          [1, 0],
          [-1, 0],
          [0, -1],
          [0, 1],
        ]
          .map(([x, z]) => ({ x: x + lot.entry.x, z: z + lot.entry.z, level: lot.entry.level }))
          .find(
            (a) =>
              !occupied.has(key(a)) &&
              (key(a) === key(lot.entry) || sim.nav.canStep(lot.id, lot.entry.level, lot.entry, a)) &&
              (!role?.v.zones?.[key(a)] || role.v.zones[key(a)] === 'open'),
          );
        if (!gate) continue;
        p.location = {
          kind: 'lot',
          lotId: lot.id,
          level: gate.level,
          x: gate.x + 0.5,
          z: gate.z + 0.5,
          posture: 'standing',
          facing: 0,
        };

        c.events.emit({ type: 'person.changed', personId: p.id, what: 'location' });
      }
      p.cafeVisit = { lot: lot.id, owner };
    }
    const loc = p.location,
      active = p.cafeVisit!;
    if (loc.kind !== 'lot') continue;
    if (role) {
      active.shop = shops.indexOf(role.v);
      active.staff = !!role.r;
    }
    active.leaving = !role;
    const path = role?.t?.walk || role?.r?.path;
    if (active.seatObj && (!role || role.v.reroute || !lot.objects[active.seatObj] || !arrived(p, path))) {
      const at = active.approach!;
      if (at && key(loc) !== key(at) && occupied.has(key(at))) {
        active.waiting = (active.waiting || 0) + 1;
        if (active.waiting <= 48) continue;
        // A person staying at the approach must not trap a seated guest forever.
        if (!role) {
          sim.cafeSeat(p);
          delete p.cafeVisit;
          leave(p);

          continue;
        }
        role.v.reroute = true;
        continue;
      }

      if (at) {
        Object.assign(loc,position(at));
      }

      sim.cafeSeat(p);
      loc.posture = 'standing';
    }
    if (role && arrived(p, path)) {
      active.waiting = 0;
      activity(c, role.v, p, occupied, role.t, role.r);
      continue;
    }
    const from = actual(loc),
      goal = path?.at(-1) || lot.entry;
    if (!role && !active.crossing && (reached(from,goal) || (active.waiting || 0) > 48)) {
      delete p.cafeVisit;
      leave(p);
      continue;
    }
    if (Number.isInteger(now)) continue;
    const privacy=privateSpace(s,p,lot,sim.nav)
    const blocked = new Set([...occupied,...(privacy?.blocked||[])]);
    const v = role?.v ?? shops[active.shop ?? -1];
    for (const [k, zone] of Object.entries(v?.zones || {})) {
      if (zone === 'private' || (!active.staff && zone === 'staff')) blocked.add(k);
    }
    // A changed zone may enclose somebody already on the way out.
    if (blocked.has(key(from)) && !occupied.has(key(from))) {
      for (const k of Object.keys(v?.zones || {})) if (!occupied.has(k)) blocked.delete(k);
    }
    const target = floorNode(goal);
    const steps =
      active.crossing ??
      (blocked.has(key(target)) ? null : sim.nav.findPath(lot.id, loc.level, from, [target], { blocked,access:privacy?.access }));
    let next = steps?.[0] ? floorNode(steps[0], loc.level) : undefined;
    const flight = steps ? stairRun(steps) : [];
    // If two walkers meet at a landing, give the one coming off the
    // stairs priority. Also back out of a one-tile doorway when needed.
    if (!next && !loc.rise && (landings.has(key(from)) || (active.waiting || 0) >= 3)) {
      const neighbors = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ].map(([x, z]) => ({ x: x + from.x, z: z + from.z, level: loc.level }));
      const passing = neighbors.some((k) => occupied.has(key(k)));
      if (landings.has(key(from)) || passing)
        next = neighbors.find(
          (k) => !blocked.has(key(k)) && !landings.has(key(k)) && sim.nav.canStep(lot.id, loc.level, from, k) &&
          (sim.nav.isClear?.(lot.id,loc.level,loc,position(k))??true) && (!privacy?.access||privacy.access(loc.level,loc,position(k))),
        );
    }
    if (!next || !claimStep(s, p, next, occupied, flight)) {
      loc.posture = 'standing';
      setAnim(p, 'idle', now);
      active.waiting = (active.waiting || 0) + 1;
      if (active.waiting > 24 && role?.t && !loc.rise) {
        role.v.reroute = true;
        active.waiting = 0;
      }
      continue;
    }
    if (active.crossing) {
      active.crossing.shift();
      if (!active.crossing.length) delete active.crossing;
    } else if (flight.length > 1) active.crossing = flight.slice(1);
    active.waiting = 0;
    const aim=position(next)
    loc.facing = facingTo(loc.x, loc.z, aim.x, aim.z);
    Object.assign(loc,aim);
    arriveHeight(loc, next);
    loc.posture = 'walking';
    setAnim(p, 'walk', now);
  }
  for (const [id, role] of roles) {
    const it = role.r?.plate && s.items[role.r.plate],
      loc = s.people[id]?.location;
    if (
      it &&
      loc?.kind === 'lot' &&
      !loc.rise &&
      it.recipeId === 'cafe' &&
      it.kind === 'dishes' &&
      it.lotId === loc.lotId
    )
      it.position = { x: loc.x, z: loc.z, level: loc.level };
  }
}
