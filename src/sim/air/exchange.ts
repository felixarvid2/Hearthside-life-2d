import type { WorldState, Person, Lot } from '../../core/types';
import type { ContentDB } from '../../content/types';
import { book, clamp, type Entry } from '../../life/square/model';
import { layout, type Cell, type Envelope, type Link } from '../../world/air/layout';
import { bodyOf } from '../../world/city/body';
import { cityOf, worldPoint, localPoint } from '../../world/city/blocks';
import { dist, type Point } from '../../world/free/math';
import { poseOf } from '../../world/free/pose';
import { hasWinterOutfit } from '../weather';
import { indoor, type Indoor, weatherNow } from './records';

export const temperature = (data: Indoor, node: Cell) => (data.temperatures[node.key] ?? 1900) / 100;
export const costOf = (e: Entry) => Math.ceil(((e.n.heatWh || 0) * 0.19) / 1000);
export function temperatureAt(s: WorldState, db: ContentDB, lot: Lot, level: number, q: Point) {
  const node = layout(s, db, lot).at(level, q);
  return node ? temperature(indoor(s, lot.id), node) : weatherNow(s).outside;
}
export function heatOwner(s: WorldState, plan: Envelope, zone: string) {
  const x = s.journal!.square;
  const suite = x.leases.find(
    (a) =>
      a.lot === plan.lot.id &&
      a.tenant &&
      !a.waived &&
      (a.rooms?.includes(zone) ||
        a.room === zone ||
        plan.rooms.get(zone)?.some((b) => a.tiles.includes(b.floor))),
  );
  return (
    suite?.tenant ||
    plan.lot.ownerHouseholdId ||
    Object.values(s.households).find((h) => h.homeLotId === plan.lot.id)?.id
  );
}
export const linedAt = (plan: Envelope, data: Indoor, e: Link) =>
  data.lined[plan.nodes[e.a].zone] || (e.b >= 0 && data.lined[plan.nodes[e.b].zone]);
export function unlocked(data: Indoor, e: Link, crowd: Point[] | undefined) {
  return (
    !!e.portal &&
    (data.open[e.portal] || (e.kind === 'door' && !!crowd?.some((p) => dist(p, e.point) < 0.59)))
  );
}
type Frame = {
  plan: Envelope;
  data: Indoor;
  people: Map<number, Point[]>;
  heat: Float64Array;
  temp: Float64Array;
  conduct: Float64Array;
  covered: Uint8Array;
};
function prepare(s: WorldState, db: ContentDB, lot: Lot): Frame {
  const plan = layout(s, db, lot),
    data = indoor(s, lot.id);
  const count = plan.nodes.length;
  const heat = new Float64Array(count),
    temp = new Float64Array(count),
    conduct = new Float64Array(count);
  const covered = new Uint8Array(count);
  for (const a of plan.nodes) temp[a.id] = temperature(data, a);
  const people = new Map<number, Point[]>();
  for (const p of Object.values(s.people)) {
    const here = bodyOf(p);
    if (here?.lotId !== lot.id) continue;
    let crowd = people.get(here.level);
    if (!crowd) {
      crowd = [];
      people.set(here.level, crowd);
    }
    crowd.push(here);
    const a = plan.at(here.level, here);
    if (a) {
      heat[a.id] += /cook|bake/.test(p.anim.id)
        ? 0.42
        : /dance|exercise|jog/.test(p.anim.id)
          ? 0.102
          : p.lifeStage === 'baby'
            ? 0.022
            : 0.043;
    }
  }
  const alarm = s.journal?.square.alarms?.[lot.id];
  if (alarm && !alarm.drill && !alarm.over) {
    for (const [id, b] of Object.entries(alarm.fires)) {
      const o = lot.objects[id];
      if (!o || !db.objects[o.defId]) continue;
      const a = plan.at(o.level, poseOf(o, db.objects[o.defId].footprint));
      if (a) heat[a.id] += b.lit ? 13 : b.wet ? -0.19 : 0;
    }
  }
  return { heat, temp, conduct, covered, data, plan, people };
}
// Accumulate a flux at each end before advancing either. A cascade through
// the whole house in one tick would depend on the order in which walls were drawn.
function couple(a: Frame, i: number, b: Frame | undefined, j: number, rate: number, outside: number) {
  const flux = rate * ((b ? b.temp[j] : outside) - a.temp[i]);
  a.heat[i] += flux;
  a.conduct[i] += rate;
  if (b) {
    b.heat[j] -= flux;
    b.conduct[j] += rate;
  }
}
function connectFloors(s: WorldState, frames: Map<string, Frame>) {
  const city = cityOf(s);
  for (const [id, b] of frames) {
    const plot = city.plots.get(id);
    if (!plot) continue;
    const group = city.plots.get(plot.root ?? plot.id)?.levels;
    if (!group) continue;
    const prev = group[group.indexOf(id) - 1];
    if (!prev) continue;
    const a = frames.get(prev),
      origin = city.plots.get(prev);
    if (!a || !origin) continue;
    for (const t of b.plan.nodes) {
      if (t.level !== 0) continue;
      const below = a.plan.at(a.plan.lot.levels - 1, localPoint(origin, worldPoint(plot, t)));
      if (!below) continue;
      a.covered[below.id] = 1;
      couple(a, below.id, b, t.id, 0.0023 * Math.min(t.area, below.area), 0);
    }
  }
}
function exchange(f: Frame, outside: number, sun: number) {
  const { plan, data, heat, people } = f;
  for (const e of plan.edges) {
    const node = plan.nodes[e.a];
    const open = unlocked(data, e, people.get(node.level)),
      lined = linedAt(plan, data, e);
    const insulation =
      lined && !open
        ? e.kind === 'wall'
          ? 0.29
          : e.kind === 'floor'
            ? 0.47
            : e.kind === 'window'
              ? 0.64
              : 1
        : 1;
    const rate = (open ? 0.16 : e.conductance) * e.span * insulation;
    couple(f, e.a, e.b >= 0 ? f : undefined, e.b, rate, outside);
    if (e.kind === 'window' && e.b < 0 && e.edge) {
      const shade = lined ? 0.31 : 1;
      heat[e.a] += sun * e.span * 0.165 * shade;
    }
  }
}
const limit = (v: number, cap: number) => Math.max(-cap, Math.min(cap, v));
function resolve(s: WorldState, f: Frame, outside: number, sun: number, usage: Map<string, number>) {
  const { plan, data } = f,
    now: Record<string, number> = {};
  for (const [zone, nodes] of plan.rooms) {
    const payer = heatOwner(s, plan, zone);
    const controls = payer && s.journal?.square.books[payer]?.n;
    const enabled = payer && s.households[payer] && !s.households[payer].powerOff;
    const override = controls && controls['zone.' + zone];
    const set = enabled && controls ? (override === -1 ? 0 : override || controls.heat || 0) : 0;
    for (const a of nodes) {
      const i = a.id,
        area = a.area;
      const top = f.covered[i] || a.ceiling ? 0.00047 : a.roof ? 0.00114 : 0.0039;
      couple(f, i, undefined, 0, top * area * (data.lined[zone] ? 0.43 : 1), outside);
      if (!a.level) couple(f, i, undefined, 0, (0.00115 * area) / a.fabric, 12 + 0.22 * outside);
      if (!a.ceiling && !a.roof && !f.covered[i]) f.heat[i] += 0.02 * sun * area;
      // A very small crescent along a curve has less thermal mass. Limit
      // its explicit step by total conductance to keep the solver stable.
      const mass = Math.max(0.075, area, f.conduct[i] * 1.18);
      const passive = f.temp[i] + f.heat[i] / mass;
      const portable = data.heaters[a.key];
      const boost = portable && portable.owner === payer && enabled ? portable.set : 0;
      const change = boost
        ? limit((boost - passive) * 0.51, 2.1)
        : set
          ? limit((set - passive) * 0.22, 0.31)
          : 0;
      if (change && payer)
        usage.set(payer, (usage.get(payer) ?? 0) + Math.abs(change) * mass * (change < 0 ? 8 : 6));
      now[a.key] = Math.round(100 * Math.max(-50, Math.min(90, passive + change)));
    }
  }
  data.temperatures = now;
  for (const k in data.heaters) if (now[k] === undefined) delete data.heaters[k];
  for (const k in data.open) if (!plan.portals.has(k)) delete data.open[k];
  for (const k in data.lined) if (!plan.rooms.has(k)) delete data.lined[k];
}
export function comfort(s: WorldState, db: ContentDB, p: Person) {
  const at = bodyOf(p);
  if (!at) return;
  const lot = s.lots[at.lotId],
    temp = temperatureAt(s, db, lot, at.level, at);
  const b = book(s.journal!.square, p.id);
  const dressed = hasWinterOutfit(p, db),
    swim = p.outfits.current.category === 'swim';
  const coat = (b.n.warm ? 4 : 0) + (dressed ? 7 : 0);
  const air = temp + coat - (swim ? 6 : 0) + (p.anim.id === 'sleep' ? 3 : 0);
  const actual = s.journal!.square.books[p.householdId]?.n.magic&&b.n.hearthUntil>s.clock.minutes?Math.max(air,15):air;
  const extreme = actual < 5 || actual > 34;
  const rate = extreme ? 3 : actual < 11 || actual > 30 ? 1 : -3;
  b.n.exposure = clamp((b.n.exposure || 0) + rate);
  b.n.feelsLike = Math.round(actual * 10);
  if (rate > 0 && b.n.exposure > 50 && s.clock.minutes % 60 === 0) {
    p.needs.energy = clamp(p.needs.energy - (extreme ? 6 : 2));
    if (actual > 30) p.needs.hygiene = clamp(p.needs.hygiene - 4);
  }
}
/** Five-minute step, in the background too. Temperatures and meter readings
 * survive save/load. Rounding is identical at every step. */
export function heatStep(s: WorldState, db: ContentDB) {
  if (!s.journal?.square) return;
  const frames = new Map<string, Frame>();
  const { outside, sun } = weatherNow(s);
  for (const lot of Object.values(s.lots)) {
    if (
      !lot.levels ||
      (!lot.ownerHouseholdId &&
        !s.journal.square.indoor?.[lot.id] &&
        !s.journal.square.alarms?.[lot.id] &&
        lot.kind !== 'residential')
    )
      continue;
    if (
      !s.journal.square.indoor?.[lot.id] &&
      !Object.keys(lot.walls).length &&
      !Object.keys(lot.strokes ?? {}).length
    )
      continue;
    const f = prepare(s, db, lot);
    if (f.plan.nodes.length) frames.set(lot.id, f);
    else {
      f.data.temperatures = {};
      f.data.heaters = {};
    }
  }
  const use = new Map<string, number>();
  connectFloors(s, frames);
  for (const f of frames.values()) exchange(f, outside, sun);
  for (const f of frames.values()) resolve(s, f, outside, sun, use);
  for (const h of Object.values(s.households)) {
    const b = s.journal.square.books[h.id],
      energy = Math.round(use.get(h.id) ?? 0);
    if (b && (energy || b.n.heatW)) {
      b.n.heatW = energy * 12;
      b.n.heatWh = Math.min(999999999, (b.n.heatWh || 0) + energy);
    }
  }
  for (const p of Object.values(s.people))
    if (s.journal.square.books[p.householdId]?.n.chapter23) comfort(s, db, p);
}
