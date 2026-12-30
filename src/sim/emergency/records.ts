import { bodyOf } from '../../world/city/body';
import type { WorldState, Person, Lot, TilePos, ActionInstance } from '../../core/types';
import { ref } from '../../life/shared';
import type { Square } from '../../life/square/model';
import type { Point } from '../../world/free/math';

export type Burn = { heat: number; fuel: number; lit: boolean; scar?: boolean; wet?: number };
export type Ladder = {
  from: Point & { level: number };
  to: Point & { level: number };
  began: number;
  arrival: number;
};
export type Escape = {
  mode: 'leave' | 'wait' | 'shelter' | 'escort' | 'attend' | 'fight' | 'descend';
  enrolled?: boolean;
  goal?: TilePos;
  help?: string;
  lifted?: string;
  guard?: string;
  source?: string;
  since?: number;
  last?: number;
  arrived?: number;
  stuck?: number;
  ladder?: Ladder;
  // Only walking progress is serialised. An emergency never imports a runnable command.
  route?: ActionInstance['route'];
};
export type Alarm = {
  lot: string;
  home: string;
  source: string;
  at: number;
  drill?: boolean;
  team?: string;
  call?: number;
  response?: number;
  over?: number;
  people: Record<string, Escape>;
  fires: Record<string, Burn>;
  pets: Record<string, boolean>;
  cones: TilePos[];
  dampened?: number;
  burnt: number;
  rescued: number;
  automatic?: boolean;
};
export type IncidentLog = {
  alarms?: Record<string, Alarm>;
  responders?: Record<
    string,
    { lot: string; back: string; since: number; returning?: boolean; gate?: TilePos }
  >;
};
export const incident = (s: WorldState, lot: string) => s.journal?.square?.alarms?.[lot];
export function escapeOf(s: WorldState, p: Person) {
  const l = p.location;
  if (l.kind !== 'lot' && !l.post) return;
  const lot = l.lotId;
  return lot ? incident(s, lot)?.people[p.id] : undefined;
}
export function alert(s: WorldState, p: Person) {
  return !!s.journal?.square?.responders?.[p.id] || !!escapeOf(s, p);
}
export function createAlarm(
  s: WorldState,
  home: string,
  lot: Lot,
  source: string,
  drill = false,
  at = s.clock.minutes,
) {
  const square = s.journal!.square;
  const a: Alarm = {
    lot: lot.id,
    home,
    at,
    source,
    drill,
    people: {},
    fires: {},
    pets: {},
    burnt: 0,
    rescued: 0,
    cones: [],
  };
  if (!drill) a.fires[source] = { heat: 44, fuel: 100, lit: true };
  for (const p of Object.values(s.people)) {
    if (bodyOf(p)?.lotId === lot.id) a.people[p.id] = { mode: 'leave' };
  }
  (square.alarms ??= {})[lot.id] = a;
  return a;
}
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e10;
function at(lot: Lot, q?: { x: number; z: number; level?: number; rise?: number }): boolean {
  return (
    !!q &&
    finite(q.x) &&
    finite(q.z) &&
    q.x >= 0 &&
    q.z >= 0 &&
    q.x < lot.width &&
    q.z < lot.depth &&
    (q.level === undefined || (Number.isInteger(q.level) && q.level >= 0 && q.level < lot.levels)) &&
    (q.rise === undefined || (finite(q.rise) && q.rise >= 0 && q.rise <= 4))
  );
}
function restorePerson(s: WorldState, l: Lot, v: Escape): Escape {
  const a: Escape = { mode: 'leave' };
  if (!v || !['leave', 'wait', 'escort', 'attend', 'fight', 'shelter', 'descend'].includes(v.mode)) return a;
  a.mode = v.mode;
  a.enrolled = !!v.enrolled;
  for (const k of ['since', 'arrived', 'last', 'stuck'] as const) if (finite(v[k])) a[k] = v[k];
  for (const k of ['guard', 'help', 'lifted'] as const) if (ref(v[k]) && s.people[v[k]!]) a[k] = v[k];
  if (ref(v.source) && l.objects[v.source]) a.source = v.source;
  if (v.goal && at(l, v.goal) && Number.isInteger(v.goal.level)) a.goal = v.goal;
  if (Array.isArray(v.route) && v.route.length < 20000 && v.route.every((t) => at(l, t))) a.route = v.route;
  const d = v.ladder;
  if (
    d &&
    at(l, d.from) &&
    at(l, d.to) &&
    Number.isInteger(d.from.level) &&
    Number.isInteger(d.to.level) &&
    finite(d.began) &&
    finite(d.arrival) &&
    d.began < d.arrival &&
    d.arrival - d.began < 120
  )
    a.ladder = d;
  else if (a.mode === 'descend') a.mode = 'leave';
  return a;
}
export function restoreAlerts(s: WorldState, x: Square, raw?: Square) {
  for (const [id, q] of Object.entries(raw?.alarms || {})) {
    const lot = s.lots[id];
    if (
      !ref(id) ||
      !lot ||
      !q ||
      !ref(q.home) ||
      !s.households[q.home] ||
      !finite(q.at) ||
      typeof q.source !== 'string'
    )
      continue;
    const a: Alarm = {
      lot: id,
      home: q.home,
      at: q.at,
      source: q.source,
      drill: !!q.drill,
      people: {},
      fires: {},
      pets: {},
      burnt: 0,
      rescued: 0,
      cones: [],
    };
    for (const k of ['response', 'call', 'over', 'dampened', 'burnt', 'rescued'] as const)
      if (finite(q[k])) a[k] = q[k]!;
    if (q.automatic) a.automatic = true;
    if (ref(q.team) && s.people[q.team]) a.team = q.team;
    for (const [key, item] of Object.entries(q.fires || {})) {
      if (!ref(key) || !lot.objects[key] || !item || !finite(item.heat) || !finite(item.fuel)) continue;
      a.fires[key] = {
        heat: Math.max(0, Math.min(120, item.heat)),
        fuel: Math.max(0, Math.min(100, item.fuel)),
        lit: !!item.lit,
        scar: !!item.scar,
        wet: finite(item.wet) ? item.wet : 0,
      };
    }
    for (const [who, v] of Object.entries(q.people || {}))
      if (ref(who) && s.people[who]) a.people[who] = restorePerson(s, lot, v);
    for (const [pet, v] of Object.entries(q.pets || {})) if (ref(pet)) a.pets[pet] = !!v;
    if (Array.isArray(q.cones) && q.cones.every((t) => at(lot, t))) a.cones = q.cones;
    (x.alarms ??= {})[id] = a;
  }
  for (const [id, r] of Object.entries(raw?.responders || {})) {
    if (
      !ref(id) ||
      !s.people[id] ||
      !r ||
      !ref(r.lot) ||
      !ref(r.back) ||
      !s.lots[r.back] ||
      !s.lots[r.lot] ||
      !finite(r.since)
    )
      continue;
    (x.responders ??= {})[id] = {
      lot: r.lot,
      back: r.back,
      since: r.since,
      returning: !!r.returning,
      gate: r.gate && at(s.lots[r.lot], r.gate) && Number.isInteger(r.gate.level) ? r.gate : undefined,
    };
  }
  // Import legacy fires as active cases, including all previously scorched furniture.
  for (const h of Object.values(s.households)) {
    const b = x.books[h.id],
      id = b?.t.kitchen,
      lot = id && s.lots[id];
    if (!b?.n.fire || !lot || x.alarms?.[id]) continue;
    if (!lot.objects[b.t.fire]) {
      b.n.fire = 0;
      continue;
    }
    const a: Alarm = {
      lot: id,
      home: h.id,
      at: b.n.fire,
      source: b.t.fire,
      people: {},
      fires: {},
      pets: {},
      burnt: 0,
      rescued: 0,
      cones: [],
    };
    for (const o of Object.values(lot.objects))
      if (o.id === a.source || b.n['char.' + o.id])
        a.fires[o.id] = { heat: 70, fuel: 90, lit: true, scar: !!b.n['char.' + o.id] };
    (x.alarms ??= {})[id] = a;
  }
}
