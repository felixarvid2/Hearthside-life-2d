import type { WorldState, Person } from '../../core/types';
import type { ContentDB } from '../../content/types';
import { indoor, type Indoor } from './records';
import { layout, partition, type Envelope, type Link } from '../../world/air/layout';
import { bodyOf } from '../../world/city/body';
import { cityOf, worldPoint, localPoint, sameBuilding } from '../../world/city/blocks';
import { dist, intersect, type Point } from '../../world/free/math';
import { poseOf } from '../../world/free/pose';
import { OpenHeap } from '../../world/navgrid';
import { linedAt, unlocked } from './exchange';

export type Source = Point & { lotId: string; level: number; power: number };
export type Receiver = Point & { lotId: string; level: number };
function spreading(distance: number) {
  return 20 * Math.log10(1 + distance) + 0.18 * distance;
}
function listeners(s: WorldState, lot: string) {
  const around = new Map<number, Point[]>();
  for (const p of Object.values(s.people)) {
    const q = bodyOf(p);
    if (q?.lotId !== lot) continue;
    let row = around.get(q.level);
    if (!row) {
      row = [];
      around.set(q.level, row);
    }
    row.push(q);
  }
  return around;
}
function loss(plan: Envelope, data: Indoor, near: Map<number, Point[]>, e: Link) {
  if (unlocked(data, e, near.get(plan.nodes[e.a].level))) return 1;
  const insulation = linedAt(plan, data, e);
  const damping = !insulation
    ? 0
    : e.kind === 'air'
      ? 0.6
      : e.kind === 'stair'
        ? 2
        : e.kind === 'door'
          ? 6
          : e.kind === 'window'
            ? 7
            : 15;
  return e.loss + damping;
}
// Trace sound that goes around a partition through a door, window or
// stairwell. This path can be much louder than a direct line through stone.
function diffract(plan: Envelope, data: Indoor, near: Map<number, Point[]>, source: Source) {
  const begin = plan.at(source.level, source);
  const costs = new Float64Array(plan.nodes.length).fill(Infinity);
  if (!begin) return costs;
  const adjacency: { to: number; length: number; wall: number }[][] = plan.nodes.map(() => []);
  for (const e of plan.edges) {
    if (e.b < 0) continue;
    const length = e.distance,
      wall = loss(plan, data, near, e);
    adjacency[e.a].push({ to: e.b, length, wall });
    adjacency[e.b].push({ to: e.a, length, wall });
  }
  const lengths = new Float64Array(costs.length),
    walls = new Float64Array(costs.length);
  const done = new Uint8Array(costs.length);
  const heap = new OpenHeap();
  costs[begin.id] = 0;
  heap.push(0, 0, 0, begin.id);
  let n = 1;
  while (heap.size) {
    const i = heap.pop();
    if (done[i]) continue;
    done[i] = 1;
    for (const { to, length, wall } of adjacency[i]) {
      if (done[to]) continue;
      const d = lengths[i] + length,
        w = walls[i] + wall,
        cost = spreading(d) + w;
      if (cost >= costs[to] || cost > source.power) continue;
      costs[to] = cost;
      lengths[to] = d;
      walls[to] = w;
      heap.push(cost, 0, n++, to);
    }
  }
  return costs;
}
function lineLoss(
  plan: Envelope,
  data: Indoor,
  near: Map<number, Point[]>,
  level: number,
  a: Point,
  b: Point,
) {
  const hits = new Map<number, number>();
  for (const e of plan.walls.get(level) ?? []) {
    const cross = intersect(a, b, e.a, e.b);
    if (!cross) continue;
    const t = Math.round(cross.t * 1e5);
    const wall = partition(e);
    const door = e.door && near.get(level)?.some((q) => dist(cross.p, q) < 0.58);
    const open = door || (e.opening && data.open[e.opening.id]);
    const insulated = plan.at(level, a)?.zone,
      arrival = plan.at(level, b)?.zone;
    const damp = (insulated && data.lined[insulated]) || (arrival && data.lined[arrival]);
    const reduction = open ? 1 : wall.loss + (damp ? (e.opening ? 6 : 15) : 0);
    hits.set(t, Math.min(hits.get(t) ?? Infinity, reduction));
  }
  let sum = 0;
  for (const x of hits.values()) sum += x;
  return sum;
}
export function soundField(s: WorldState, db: ContentDB, source: Source) {
  const plan = layout(s, db, s.lots[source.lotId]),
    data = indoor(s, source.lotId);
  const city = cityOf(s),
    a = city.plots.get(source.lotId);
  const nearby = listeners(s, source.lotId);
  const costs = diffract(plan, data, nearby, source);
  return (q: Receiver) => {
    const b = city.plots.get(q.lotId);
    if (!a || !b) return 0;
    const from = worldPoint(a, source),
      to = worldPoint(b, q);
    const floors = Math.abs((a.lift ?? 0) + source.level * 3 - ((b.lift ?? 0) + q.level * 3)) / 3;
    const d = Math.hypot(dist(from, to), 3 * floors);
    let loss = spreading(d);
    if (a === b) {
      if (q.level === source.level) loss += lineLoss(plan, data, nearby, q.level, source, q);
      else loss += floors * 22 + lineLoss(plan, data, nearby, q.level, source, q);
      const r = plan.at(q.level, q);
      if (r) loss = Math.min(loss, Math.max(spreading(d), costs[r.id]));
    } else if (sameBuilding(a, b)) {
      const other = layout(s, db, s.lots[q.lotId]),
        target = other.at(q.level, q);
      const lined = target && indoor(s, q.lotId).lined[target.zone];
      loss += Math.max(1, floors) * (lined ? 34 : 20);
      loss += lineLoss(plan, data, nearby, source.level, source, localPoint(a, to));
    } else {
      if (d > 240 || loss >= source.power) return 0;
      loss += lineLoss(plan, data, nearby, source.level, source, localPoint(a, to));
      loss += lineLoss(
        layout(s, db, s.lots[q.lotId]),
        indoor(s, q.lotId),
        listeners(s, q.lotId),
        q.level,
        localPoint(b, from),
        q,
      );
    }
    return Math.max(0, Math.round(source.power - loss));
  };
}

export function intensity(key: string) {
  return /concert|practice.dj|disco|rock/i.test(key)
    ? 98
    : /party|dance|drum|karaoke|piano/i.test(key)
      ? 89
      : /guitar|listenToMusic|radio|stereo|rehears|music/i.test(key)
        ? 79
        : /watchTv|tvShow|filmNight/i.test(key)
          ? 67
          : 0;
}
export function soundOf(s: WorldState, db: ContentDB, p: Person, key?: string): Source | undefined {
  const here = bodyOf(p),
    current = p.queue[0];
  if (!here || (!key && current?.phase !== 'perform')) return;
  let power = intensity(key || current.interactionId);
  if (!power) return;
  const h = s.journal?.square.books[p.householdId]?.n;
  if (h) {
    power += Math.max(-24, Math.min(10, h.volume || 0));
    if (h.hush > s.clock.minutes) power -= 24;
  }
  const object =
    current?.target.kind === 'object' ? s.lots[here.lotId]?.objects[current.target.objectId] : undefined;
  const point =
    object && db.objects[object.defId] ? poseOf(object, db.objects[object.defId].footprint) : here;
  return { x: point.x, z: point.z, level: object?.level ?? here.level, lotId: here.lotId, power };
}
