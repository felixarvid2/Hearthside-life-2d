import { type Ride, validRide } from './track';
import type { WorldState, Lot, Person } from '../../core/types';
import type { Tile } from '../../core/nav';
import type { LotLocation, SimCtx } from '../context';
import type { Pet } from '../../life/year';
import { cell, occupiedTiles } from '../cafeTraffic';
import { hashString } from '../context';
import { position } from '../../world/free/pose';
import { restricted } from '../../life/square/model';
import { bodyOf } from '../../world/city/body';
import { placeOnLot, entrySpots } from '../places';

export const herd = ['hen', 'cow', 'llama', 'goat', 'sheep', 'horse'] as const;
export type Stock = (typeof herd)[number];
export type Kind = Stock | 'dog' | 'cat';
export type Drive =
  | 'wander'
  | 'follow'
  | 'sleep'
  | 'graze'
  | 'drink'
  | 'play'
  | 'train'
  | 'walk'
  | 'exam'
  | 'eat'
  | 'hide'
  | 'agility'
  | 'rest'
  | 'ride'
  | 'race'
  | 'care'
  | 'come'
  | 'wash'
  | 'wait';
export type Course = {
  host: string;
  began: number;
  stops: string[];
  i: number;
  origin: string;
  next: number;
  cancelled?: boolean;
  wait?: string;
  count?: number;
  target?: { x: number; z: number; level: number };
  trick?: number;
};
export type Creature = LotLocation & {
  id: string;
  house: string;
  species: Kind;
  index: number;
  born: number;
  name: string;
  task: Drive;
  since: number;
  change: number;
  energy: number;
  hunger: number;
  mood: number;
  route: Tile[];
  waiting: number;
  blocked?: boolean;
  destination?: Tile;
  step: number;
  care?: number;
  health: number;
  fatigue?: number;
  term?: string;
  bound?: string;
  course?: Course;
  ride?: Ride;
  goal?: string;
  touch?: number;
};
export const animalId = (house: string, species: Kind, index: number) =>
  'animal:' + house + ':' + species + ':' + index;
export function petAt(s: WorldState, a: Creature) {
  return a.species === 'dog' || a.species === 'cat' ? s.journal?.years[a.house]?.pets[a.index] : undefined;
}
export function companion(s: WorldState, house: string, index: number) {
  const pet = s.journal?.years[house]?.pets[index];
  return pet ? s.animals?.[animalId(house, pet.species, index)] : undefined;
}
export function family(s: WorldState, a: Creature): Person | undefined {
  const people = s.households[a.house]?.memberIds ?? [],
    pet = petAt(s, a);
  if (pet && people.includes(pet.owner)) return s.people[pet.owner];
  return (
    people
      .map((id) => s.people[id])
      .find((p) => p && ['youngAdult', 'adult', 'elder'].includes(p.lifeStage)) ?? s.people[people[0]]
  );
}
export const randomFor = (a: Creature, k: string) => hashString(a.id + ':' + a.step + ':' + k);
export function begin(a: Creature, task: Drive, now: number, minutes: number) {
  if (task !== a.task) a.since = now;
  a.change = now + minutes;
  a.task = task;
  a.step++;
}
export function occupied(ctx: SimCtx, a: Creature) {
  const b = occupiedTiles(ctx.state, a.lotId, a.id);
  b.delete(cell(a));
  return b;
}
export function validBody(s: WorldState, a: Creature) {
  if (!a || typeof a !== 'object' || !s.lots[a.lotId] || !s.households[a.house]) return false;
  if (a.ride && !validRide(s, a, a.ride)) delete a.ride;
  const run = a.course;
  if (
    run &&
    (!s.people[run.host] ||
      s.people[run.host].householdId !== a.house ||
      !s.lots[run.origin] ||
      !Array.isArray(run.stops) ||
      run.stops.length < 2 ||
      run.stops.length > 24 ||
      !run.stops.every((id) => typeof id === 'string' && id.length <= 120) ||
      !Number.isInteger(run.i) ||
      run.i < 0 ||
      run.i > run.stops.length ||
      ![run.began, run.next].every(Number.isFinite) ||
      (run.target && ![run.target.x, run.target.z, run.target.level].every(Number.isInteger)))
  )
    delete a.course;
  const l = s.lots[a.lotId];
  const inBounds = (t: Tile) =>
    t &&
    Number.isFinite(t.x) &&
    Number.isFinite(t.z) &&
    t.x >= 0 &&
    t.z >= 0 &&
    t.x < l.width &&
    t.z < l.depth &&
    Number.isInteger(t.level ?? 0) &&
    (t.level ?? 0) >= 0 &&
    (t.level ?? 0) <= 4 &&
    (t.rise === undefined || (Number.isFinite(t.rise) && Math.abs(t.rise) < 8));
  return (
    a.id === animalId(a.house, a.species, a.index) &&
    Array.isArray(a.route) &&
    a.route.length <= 4096 &&
    a.route.every(inBounds) &&
    inBounds(a) &&
    (!a.destination || inBounds(a.destination)) &&
    [a.born, a.waiting, a.since, a.change, a.facing, a.energy, a.hunger, a.health, a.mood, a.step].every(
      Number.isFinite,
    ) &&
    (a.fatigue === undefined || (Number.isFinite(a.fatigue) && a.fatigue <= 100)) &&
    typeof a.name === 'string' &&
    a.name.length <= 48 &&
    a.kind === 'lot'
  );
}
function firstSpace(ctx: SimCtx, lot: Lot, house: string, id: string, owner?: Person) {
  const here = bodyOf(owner);
  const initial = here?.lotId === lot.id ? here : undefined;
  const level = initial?.level ?? lot.entry.level;
  const used = occupiedTiles(ctx.state, lot.id, id);
  for (const u of Object.values(ctx.state.animals ?? {}))
    if (u.lotId === lot.id && !u.bound) used.add(cell(u));
  const who = owner ?? ctx.state.people[ctx.state.households[house].memberIds[0]];
  const offLimits = who && restricted(ctx.state, who, lot.id);
  const seed = hashString(id);
  for (let r = 1; r < Math.max(lot.depth, lot.width); r++) {
    for (let k = 0; k < 8 * r; k++) {
      const j = (seed + k) % (8 * r);
      const dx = j < 2 * r ? -r + j : j < 4 * r ? r : j < 6 * r ? 5 * r - j : -r;
      const dz = j < 2 * r ? -r : j < 4 * r ? j - 3 * r : j < 6 * r ? r : 7 * r - j;
      const t = {
        x: Math.floor(initial?.x ?? lot.entry.x) + dx,
        z: Math.floor(initial?.z ?? lot.depth - 3) + dz,
        level,
      };
      if (used.has(cell(t)) || offLimits?.has(cell(t)) || !ctx.nav.isWalkable(lot.id, level, t.x, t.z))
        continue;
      if (initial) {
        const x = Math.floor(initial.x),
          z = Math.floor(initial.z);
        const start = { x, z, level };
        const path = ctx.nav.findPath(lot.id, level, start, [t]);
        if (!path || path.length > r * 3 + 2) continue;
      }
      return { ...position(t), level };
    }
  }
  const q = entrySpots(ctx, lot, 1)[0];
  return { x: q.x, z: q.z, level: lot.entry.level };
}
function populate(
  ctx: SimCtx,
  lot: Lot,
  house: string,
  species: Kind,
  index: number,
  name: string,
  born: number,
  pet?: Pet,
) {
  const all = (ctx.state.animals ??= {});
  const id = animalId(house, species, index);
  if (all[id]) return all[id];
  const q = firstSpace(ctx, lot, house, id, pet && ctx.state.people[pet.owner]);
  const o: Creature = {
    id,
    house,
    species,
    index,
    born,
    name: name.slice(0, 48),
    lotId: lot.id,
    kind: 'lot',
    ...q,
    posture: 'standing',
    facing: 0,
    waiting: 0,
    route: [],
    task: pet ? 'follow' : 'graze',
    since: ctx.now,
    change: ctx.now + (hashString(id) % 12) / 4,
    step: 0,
    health: pet?.health ?? 90,
    energy: 85,
    hunger: 80,
    mood: 70,
  };
  all[id] = o;
  return o;
}
export function restoreAnimals(ctx: SimCtx, loading = false) {
  const s = ctx.state,
    j = s.journal;
  if (!j) return;
  const used = new Set<string>();
  if (loading && s.animals) {
    s.animals = Object.fromEntries(
      Object.entries(s.animals).filter(([id, a]) => validBody(s, a) && a.id === id),
    );
  }
  for (const h of Object.values(s.households)) {
    const lot = h.homeLotId && s.lots[h.homeLotId];
    if (!lot) continue;
    const y = j.years[h.id];
    if (y)
      for (const [i, p] of y.pets.entries()) {
        const a = populate(ctx, lot, h.id, p.species, i, p.name, p.day, p);
        a.name = p.name;
        a.health = p.health;
        used.add(a.id);
      }
    const b = j.square?.books[h.id];
    if (!b) continue;
    for (const species of herd)
      if (b.t[species]) {
        const count = Math.max(1, Math.min(8, b.n[species] || 1));
        for (let i = 0; i < count; i++) {
          const born = i
            ? (b.n[species + 'born' + i] ?? Math.floor(ctx.now / 1440))
            : b.n[species + 'born'] || 0;
          const name = b.t[species + 'name' + i] ?? b.t[species] + (i ? ' ' + (i + 1) : '');
          const fresh = !s.animals?.[animalId(h.id, species, i)];
          const a = populate(ctx, lot, h.id, species, i, name, born);
          a.name = name;
          if (fresh) a.health = b.n[species + 'health'] ?? 90;
          used.add(a.id);
        }
      }
  }
  for (const [id, a] of Object.entries(s.animals ?? {})) {
    if (!used.has(id)) {
      if (a.bound && s.passages?.[a.bound]?.purpose === 'animal') delete s.passages[a.bound];
      delete s.animals![id];
    } else if (a.bound && !s.passages?.[a.bound]?.people.includes(id)) delete a.bound;
  }
  // Recover a rider in place if a damaged or old archive has lost its horse.
  if(loading)for(const p of Object.values(s.people)){
    const d=p.location.kind==='offlot'&&p.location.post
    if(!d||!d.key.startsWith('mount:'))continue
    const a=s.animals?.[d.key.slice(6)]
    if(a?.ride?.host===p.id&&a.ride.state==='course'&&a.lotId===d.lotId)continue
    const lot=s.lots[d.lotId]
    if(lot)placeOnLot(ctx,p,lot,d)
  }
}
