import type { Person, Lot, PlacedObject } from '../../core/types';
import type { ContentDB } from '../../content/types';
import { type Boundary, boundaries } from '../../world/free/edges';
import { intersect, dist, distance2, type Point } from '../../world/free/math';
import { shapes, poseOf, position } from '../../world/free/pose';
import { stairLinks } from '../../world/levels';
import { type SimCtx } from '../context';
import { book, log } from '../../life/square/model';
import { type Alarm, type Burn, incident, createAlarm } from './records';
import { type LifeContext, note } from '../../life/shared';

export function kitchen(c: LifeContext, p: Person, oven: string) {
  const { s } = c,
    l = p.location;
  if (l.kind !== 'lot') return;
  const lot = s.lots[l.lotId],
    x = s.journal!.square;
  const h = book(x, p.householdId),
    target = lot?.objects[oven];
  if (
    !h.n.hazard ||
    x.books[lot.id]?.n.wardUntil>s.clock.minutes ||
    h.n.fire ||
    !target ||
    incident(s, lot.id) ||
    (lot.ownerHouseholdId !== p.householdId && s.households[p.householdId].homeLotId !== lot.id)
  )
    return;
  // An appliance that has been repaired no longer shares a risk counter with a worn hob in a different room.
  const key = 'cooks.' + oven;
  const uses = (h.n[key] = (h.n[key] ?? h.n.cooks ?? 0) + 1);
  h.n.cooks = 0;
  if (
    uses <
    Math.max(
      2,
      9 -
        Math.floor(4 * target.condition.dirt + 4 * (target.condition.wear || 0)) +
        (h.n['upgrade.' + oven] ? 4 : 0),
    )
  )
    return;
  h.n[key] = 0;
  return ignite(c, p, lot, oven);
}
export function ignite(c: LifeContext, p: Person, lot: Lot, id: string) {
  const { s } = c;
  if (!lot.objects[id] || incident(s, lot.id)) return;
  const h = book(s.journal!.square, p.householdId);
  const a = createAlarm(s, p.householdId, lot, id);
  h.t.kitchen = lot.id;
  h.t.fire = id;
  h.n.fire = Math.max(1, Math.floor(a.at));
  h.n.burn = 1;
  h.n.safeCount = 0;
  if (h.n.alarm) {
    a.call = a.at;
    a.automatic = true;
  }
  note(c, '🔥 ' + lot.name, p.id);
  log(s, p.householdId, p.firstName, '🔥 ' + lot.name + ' · ' + c.db.objects[lot.objects[id].defId].name);
  return a;
}
export function burning(a: Alarm) {
  return Object.keys(a.fires).filter((id) => a.fires[id].lit);
}
export function centre(db: ContentDB, o: PlacedObject) {
  return poseOf(o, db.objects[o.defId].footprint);
}
export function transmission(a: Point, b: Point, walls: Boundary[]) {
  let pass = 1;
  for (const w of walls) {
    if (!intersect(a, b, w.a, w.b)) continue;
    if (!w.door) return 0;
    pass *= 0.42;
  }
  return pass;
}
function heatRate(def: string) {
  if (/pool|fountain|stone|concrete|toilet|bathtub|shower|sink|sprinkler|stair|ramp|boulder/.test(def))
    return 0;
  if (/book|curtain|bed|couch|sofa|rug|plant|paper|cot|towel|canvas|cushion|toy/.test(def)) return 1.24;
  if (/counter|desk|chair|bench|table|shelf|chest|wardrobe|cabinet|basket|wood/.test(def)) return 1;
  return 0.62;
}
type Receiver = { obj: PlacedObject; at: Point; radius: number; polygons: Point[][]; material: number };
function geometry(ctx: SimCtx, lot: Lot) {
  const walls = Array.from({ length: lot.levels }, (_, i) => boundaries(lot, i, ctx.content));
  const stairs = stairLinks(lot, ctx.content);
  const objects: Record<string, Receiver> = {};
  for (const obj of Object.values(lot.objects)) {
    const def = ctx.content.objects[obj.defId],
      at = centre(ctx.content, obj);
    const polygons = shapes(obj, def);
    const radius = Math.max(0.35, ...polygons.flat().map((p) => dist(at, p)));
    objects[obj.id] = { obj, at, radius, polygons, material: heatRate(obj.defId) };
  }
  return { objects, walls, stairs };
}
type Building = ReturnType<typeof geometry>;
function radiation(geom: Building, b: Receiver, r: Receiver) {
  const z = b.obj.level,
    w = r.obj.level;
  if (w !== z) {
    if (Math.abs(w - z) !== 1) return 0;
    // The stairwell is an open shaft. A sealed ceiling between adjacent flats
    // or two counters at the same x,z on separate storeys is a barrier.
    for (const link of geom.stairs) {
      if (link.level !== Math.min(z, w)) continue;
      const near = position(w > z ? link.foot : link.head),
        far = position(w > z ? link.head : link.foot);
      const d1 = dist(near, b.at),
        d2 = dist(far, r.at);
      if (d1 > 2.65 || d2 > 2.65) continue;
      const open = transmission(b.at, near, geom.walls[z]) * transmission(far, r.at, geom.walls[w]);
      if (open) return open * (w > z ? 0.53 : 0.27);
    }
    return 0;
  }
  const away = dist(r.at, b.at);
  if (away > b.radius + r.radius + 1.23) return 0;
  const open = transmission(r.at, b.at, geom.walls[w]);
  if (!open) return 0;
  if (b.obj.supportId === r.obj.id || r.obj.supportId === b.obj.id) return open;
  let d = away * away;
  for (const left of b.polygons)
    for (const right of r.polygons) {
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++)
          d = Math.min(
            d,
            distance2(left[i], right[j], right[(j + 1) % 4]),
            distance2(right[j], left[i], left[(i + 1) % 4]),
          );
    }
  return d > 1.5 ? 0 : open / (1 + Math.sqrt(d) * 1.8);
}
// A pulse uses the preceding minute's flames. New ignitions never cascade in
// object insertion order. Each object has its own fuel and retained heat.
export function spreadFire(ctx: SimCtx, a: Alarm) {
  const s = ctx.state,
    lot = s.lots[a.lot],
    h = book(s.journal!.square, a.home);
  const geom = geometry(ctx, lot),
    flames = burning(a)
      .map((id) => geom.objects[id])
      .filter(Boolean);
  for (const id of Object.keys(a.fires)) if (!geom.objects[id]) delete a.fires[id];
  const incoming: Record<string, number> = {};
  for (const hot of flames) {
    const flame = a.fires[hot.obj.id];
    for (const other of Object.values(geom.objects)) {
      const id = other.obj.id;
      if (a.fires[id]?.lit || other.material === 0 || a.fires[id]?.fuel === 0) continue;
      const f = radiation(geom, hot, other);
      if (f > 0) incoming[id] = (incoming[id] || 0) + f * Math.min(95, flame.heat) * 0.095 * other.material;
    }
  }
  for (const id of Object.keys(incoming)) a.fires[id] ??= { heat: 0, fuel: 100, lit: false };
  for (const [id, b] of Object.entries(a.fires)) {
    const r = geom.objects[id];
    if (!r) continue;
    if (b.lit) {
      b.heat = Math.min(100, b.heat + 2.55);
      b.fuel = Math.max(0, b.fuel - (0.76 + Math.min(1.6, r.material) * 0.35));
      if (!b.scar && b.heat >= 64) damage(ctx, a, b, r.obj);
      if (!b.fuel) {
        b.heat = 0;
        b.lit = false;
      }
    } else if (b.fuel) {
      const heat = Math.max(0, (incoming[id] || 0) - (b.wet && b.wet > ctx.now ? 14 : 0));
      b.heat = Math.min(100, Math.max(0, b.heat + heat - 0.28));
      if (b.heat >= 48) {
        b.lit = true;
        h.n.burn++;
      }
    }
    if (!b.lit && b.heat <= 0 && !b.scar && (!b.wet || b.wet < ctx.now)) delete a.fires[id];
  }
  if (h.n.sprinklers && ctx.now >= a.at + 3) {
    // A fitted ceiling head only covers its own floor and room.
    const o = geom.objects[a.source];
    if (o)
      for (const hot of flames)
        if (
          o.obj.level === hot.obj.level &&
          dist(o.at, hot.at) < 4 &&
          transmission(o.at, hot.at, geom.walls[o.obj.level]) === 1
        ) {
          douse(ctx, a, hot.obj.id, 8.5);
          h.n.water = (h.n.water || 0) + 4;
          a.dampened = ctx.now;
        }
  }
}
function damage(ctx: SimCtx, a: Alarm, b: Burn, o: PlacedObject) {
  const h = book(ctx.state.journal!.square, a.home);
  b.scar = true;
  a.burnt++;
  h.n['char.' + o.id] = 1;
  h.t['damage.' + o.id] = a.lot;
  o.condition.dirt = 1;
  o.condition.broken = true;
  o.condition.wear = 1;
  ctx.events.emit({ type: 'object.changed', objectId: o.id, lotId: a.lot, what: 'condition' });
}
export function douse(ctx: SimCtx, a: Alarm, id: string, volume: number) {
  const b = a.fires[id];
  if (!b?.lit) return;
  b.heat = Math.max(0, b.heat - volume);
  if (!b.heat) {
    b.lit = false;
    b.wet = ctx.now + 45;
    // Cool nearby kindling in the same room.
    const lot = ctx.state.lots[a.lot],
      o = lot.objects[id];
    if (!o) return;
    const where = centre(ctx.content, o),
      walls = boundaries(lot, o.level, ctx.content);
    for (const [key, neighbor] of Object.entries(a.fires)) {
      const q = lot.objects[key];
      if (!q || q.level !== o.level || neighbor.lit) continue;
      const t = centre(ctx.content, q);
      if (dist(where, t) < 2.6 && transmission(where, t, walls) === 1) {
        neighbor.heat = 0;
        neighbor.wet = ctx.now + 20;
      }
    }
  }
}
