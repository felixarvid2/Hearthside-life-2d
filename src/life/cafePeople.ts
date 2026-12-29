import type { Person, WorldState } from '../core/types';
import type { Tile } from '../core/nav';
import type { Cafe, Tab, ServiceRoute } from './arc';
import type { LifeContext } from './shared';
import { tileKey } from '../core/ids';
import { setAnim } from '../sim/context';
import { isVisitPending } from '../sim/visitors';
import { applyRelDelta } from '../sim/relationships';

const key = (t: Tile) => tileKey(0, Math.floor(t.x), Math.floor(t.z));
export const cafePosition = (p: Person) =>
  p?.location.kind === 'lot'
    ? (p.cafeVisit?.approach ?? { x: Math.floor(p.location.x), z: Math.floor(p.location.z) })
    : undefined;
export function available(s: WorldState, p: Person) {
  return (
    p.householdId !== s.activeHouseholdId &&
    (p.location.kind === 'offlot'
      ? (p.location.place === 'home' || p.location.place === 'visiting') &&
        !p.location.transit &&
        !isVisitPending(s, p.id)
      : p.location.lotId === s.activeLotId && !p.location.level && (!!p.cafeVisit || !p.queue.length))
  );
}
export function arrived(p: Person, path?: Tile[]) {
  const at = cafePosition(p),
    end = path?.at(-1);
  return !!p?.cafeVisit && !p.cafeVisit.leaving && !!at && !!end && key(at) === key(end) && !p.queue.length;
}
export function dining(c: LifeContext, id: string, blocked: Set<string>) {
  const lot = c.s.lots[c.s.activeLotId];
  return Object.values(lot.objects)
    .filter(
      (o) =>
        !o.level && !blocked.has(key(o)) && c.db.objects[o.defId]?.slots.some((slot) => slot.kind === 'sit'),
    )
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
function activity(c: LifeContext, v: Cafe, p: Person, t?: Tab, r?: ServiceRoute) {
  const now = c.s.clock.minutes,
    loc = p.location;
  if (loc.kind !== 'lot') return;
  const visit = p.cafeVisit!;
  if (t?.table && !visit.seatObj) {
    const seat = dining(c, p.id, new Set()).find(
      (d) => d.table === t.table && key(d.slot.approach) === key(loc),
    )?.slot;
    if (seat && c.sim.cafeSeat(p, seat)) Object.assign(loc, { x: seat.x, z: seat.z, facing: seat.facing });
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
export function moveCafePeople(c: LifeContext) {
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
  const occupied = new Set(
    all.flatMap((p) =>
      p.location.kind === 'lot' && p.location.lotId === lot.id && !p.location.level ? [key(p.location)] : [],
    ),
  );
  for (const p of all) {
    const role = roles.get(p.id),
      visit = p.cafeVisit;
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
        sim.sendCamperHome(p);
      continue;
    }
    if ((!role && !visit) || sim.cafeBusy(p)) continue;
    if (!visit) {
      if (!available(s, p)) continue;
      if (p.location.kind === 'offlot') {
        const gate = [
          [0, 0],
          [1, 0],
          [-1, 0],
          [0, -1],
          [0, 1],
        ]
          .map(([x, z]) => ({ x: x + lot.entry.x, z: z + lot.entry.z }))
          .find(
            (a) =>
              !occupied.has(key(a)) &&
              (key(a) === key(lot.entry) || sim.nav.canStep(lot.id, 0, lot.entry, a)) &&
              (!role?.v.zones?.[key(a)] || role.v.zones[key(a)] === 'open'),
          );
        if (!gate) continue;
        p.location = {
          kind: 'lot',
          lotId: lot.id,
          level: 0,
          x: gate.x + 0.5,
          z: gate.z + 0.5,
          posture: 'standing',
          facing: 0,
        };
        occupied.add(key(gate));
        c.events.emit({ type: 'person.changed', personId: p.id, what: 'location' });
      }
      p.cafeVisit = { lot: lot.id, owner };
    }
    const loc = p.location,
      active = p.cafeVisit!;
    if (loc.kind !== 'lot') continue;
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
          sim.sendCamperHome(p);
          occupied.delete(key(loc));
          continue;
        }
        role.v.reroute = true;
        continue;
      }
      occupied.delete(key(loc));
      if (at) {
        loc.x = at.x + 0.5;
        loc.z = at.z + 0.5;
      }
      occupied.add(key(loc));
      sim.cafeSeat(p);
      loc.posture = 'standing';
    }
    if (role && arrived(p, path)) {
      active.waiting = 0;
      const before = key(loc);
      activity(c, role.v, p, role.t, role.r);
      if (before !== key(loc)) {
        occupied.delete(before);
        occupied.add(key(loc));
      }
      continue;
    }
    const from = cafePosition(p)!,
      goal = path?.at(-1) || lot.entry;
    if (!role && (key(from) === key(goal) || (active.waiting || 0) > 48)) {
      occupied.delete(key(loc));
      delete p.cafeVisit;
      sim.sendCamperHome(p);
      continue;
    }
    if (Number.isInteger(now)) continue;
    const blocked = new Set(occupied);
    blocked.delete(key(from));
    for (const [k, zone] of Object.entries(role?.v.zones || {}))
      if (zone === 'private' || (!role?.r && zone === 'staff')) blocked.add(k);
    // If a former guest is in a newly private room, let them walk out first.
    let target = goal;
    if (blocked.has(key(from)) && role) {
      active.leaving = true;
      blocked.clear();
      for (const k of occupied) if (k !== key(from)) blocked.add(k);
      if (key(from) === key(lot.entry)) continue;
      target = lot.entry;
    }
    const steps = blocked.has(key(target)) ? null : sim.nav.findPath(lot.id, 0, from, [target], { blocked });
    const next = steps?.[0];
    if (!next || steps?.some((a) => a.level || blocked.has(key(a)))) {
      loc.posture = 'standing';
      setAnim(p, 'idle', now);
      active.waiting = (active.waiting || 0) + 1;
      if (active.waiting > 24 && role?.t) {
        role.v.reroute = true;
        active.waiting = 0;
      }
      continue;
    }
    active.waiting = 0;
    occupied.delete(key(loc));
    occupied.add(key(next));
    loc.facing = Math.atan2(next.z - from.z, next.x - from.x);
    loc.x = next.x + 0.5;
    loc.z = next.z + 0.5;
    loc.posture = 'walking';
    setAnim(p, 'walk', now);
  }
}
