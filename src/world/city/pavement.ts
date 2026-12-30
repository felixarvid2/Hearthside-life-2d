// Every crossing has four corners. Long edges stay on the same side of
// the carriageway. Short edges are the only places a pedestrian crosses.
// Motors and cyclists use the same graph with directed right-hand lanes.
import { type City, BLOCK, WALK, LANE, streetOpen, QUAY, ISLAND, BANK } from './blocks';
import { point, project, mix, near, dist, sub, unit, add, mul, clamp, type Point } from '../free/math';
import { OpenHeap } from '../navgrid';

type Node = Point & { i: number; j: number; k: number };
type Link = { a: Node; b: Node; length: number; cross: boolean; axis: 'x' | 'z'; forward: boolean };
type Projection = { edge: Link; fraction: number; point: Point; gap: number };
const even = (x: number) => (x & 1) === 0;
const index = (x: number) => Math.ceil(x / 2);
const key = (x: number, z: number) => (x + 1024) * 2048 + z + 1024;
const axisPoint = (i: number, d: number) => index(i) * BLOCK + (even(i) ? d : -d);
const plain = (q: Point) => point(q.x, q.z);
const manhattan = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
const cache = new WeakMap<City, Map<number, StreetNet>>();
export function roads(c: City, motor = false) {
  let maps = cache.get(c);
  if (!maps) cache.set(c, (maps = new Map()));
  const pitch = motor ? LANE : WALK;
  let graph = maps.get(pitch);
  if (!graph) maps.set(pitch, (graph = new StreetNet(c, pitch, motor)));
  return graph;
}
export function side(q: Point) {
  return q.z < (QUAY + ISLAND) / 2 ? 0 : 1;
}
export function roadKind(c: City, q: Point) {
  const i = Math.round(q.x / BLOCK),
    j = Math.round(q.z / BLOCK);
  const x = Math.abs(q.x - i * BLOCK),
    z = Math.abs(q.z - j * BLOCK);
  const column = Math.floor(q.x / BLOCK),
    row = Math.floor(q.z / BLOCK);
  const h = streetOpen(c, column, j, 'x'),
    v = streetOpen(c, i, row, 'z');
  return { x: v ? x : Infinity, z: h ? z : Infinity, h, v };
}

class StreetNet {
  private points = new Map<number, Node>();
  private connections = new Map<number, Link[]>();
  constructor(
    readonly city: City,
    readonly d: number,
    readonly directed: boolean,
  ) {}
  private vertex(i: number, j: number): Node {
    const k = key(i, j);
    let node = this.points.get(k);
    if (!node) this.points.set(k, (node = { k, i, j, x: axisPoint(i, this.d), z: axisPoint(j, this.d) }));
    return node;
  }
  private joint(i: number, j: number) {
    const c = this.city;
    if (index(i) < c.west - 2 || index(i) > c.east + 2 || index(j) < c.north - 2 || index(j) > c.south + 2)
      return false;
    return streetOpen(c, Math.floor(i / 2), index(j), 'x') || streetOpen(c, index(i), Math.floor(j / 2), 'z');
  }
  private links(a: Node): Link[] {
    const previous = this.connections.get(a.k);
    if (previous) return previous;
    const { i, j } = a,
      out: Link[] = [];
    if (this.joint(i, j)) {
      for (const [x, z] of [
        [i - 1, j],
        [i + 1, j],
        [i, j - 1],
        [i, j + 1],
      ]) {
        const axis = x === i ? 'z' : 'x',
          horizontal = axis === 'x';
        const cross = !even(horizontal ? Math.min(i, x) : Math.min(j, z));
        if (
          !cross &&
          !streetOpen(
            this.city,
            horizontal ? Math.min(i, x) / 2 : index(i),
            horizontal ? index(j) : Math.min(j, z) / 2,
            axis,
          )
        )
          continue;
        if (!this.joint(x, z)) continue;
        const b = this.vertex(x, z);
        const forward = !this.directed || (horizontal ? x > i === even(j) : z > j !== even(i));
        out.push({ a, b, length: dist(a, b), axis, cross, forward });
      }
    }
    this.connections.set(a.k, out);
    return out;
  }
  project(q: Point) {
    if (!Number.isFinite(q.x) || !Number.isFinite(q.z)) return;
    const c = this.city;
    const cx = Math.round(q.x / BLOCK),
      cz = Math.round(q.z / BLOCK);
    if (cx < c.west - 3 || cx > c.east + 3 || cz < c.north - 3 || cz > c.south + 3) return;
    let best: Projection | undefined;
    for (let i = cx * 2 - 3; i <= cx * 2 + 2; i++)
      for (let j = cz * 2 - 3; j <= cz * 2 + 2; j++) {
        const v = this.vertex(i, j);
        for (const edge of this.links(v)) {
          if (!edge.forward || side(edge.a) !== side(q)) continue;
          const fraction = project(q, edge.a, edge.b);
          const pt = mix(edge.a, edge.b, fraction),
            gap = dist(pt, q);
          if (!best || gap < best.gap - 0.00001) best = { edge, fraction, point: pt, gap };
          if (gap < 0.000001) return best;
        }
      }
    return best;
  }
  path(a: Point, b: Point) {
    if (side(a) !== side(b)) return;
    const start = this.project(a),
      end = this.project(b);
    if (!start || !end) return;
    const l = start.edge,
      r = end.edge;
    if (
      (l.a === r.a && l.b === r.b && (!this.directed || start.fraction <= end.fraction)) ||
      (!this.directed && l.a === r.b && l.b === r.a)
    )
      return [start.point, end.point];
    const pending = new OpenHeap(),
      cost = new Map<number, number>(),
      came = new Map<number, Node>();
    const push = (u: Node, value: number, prev?: Node) => {
      if (value >= (cost.get(u.k) ?? Infinity) - 0.001) return;
      cost.set(u.k, value);
      if (prev) came.set(u.k, prev);
      const h = manhattan(u, end.point);
      pending.push(value + h, h, u.k, u.k);
    };
    if (!this.directed || start.fraction < 0.00001) push(l.a, l.length * start.fraction);
    push(l.b, l.length * (1 - start.fraction));
    let best = Infinity,
      last: Node | undefined;
    const visited = new Set<number>();
    while (pending.size && visited.size < 30000) {
      const n = pending.pop();
      if (visited.has(n)) continue;
      visited.add(n);
      const u = this.points.get(n)!,
        d = cost.get(n)!;
      if (d + manhattan(u, end.point) > best - 0.0001) break;
      if (u === r.a || (u === r.b && (!this.directed || end.fraction > 0.99999))) {
        const total = d + dist(u, end.point);
        if (total < best) {
          best = total;
          last = u;
        }
      }
      for (const edge of this.links(u))
        if (edge.forward && !visited.has(edge.b.k))
          push(edge.b, d + edge.length + (edge.cross && !this.directed ? 2.75 : 0), u);
    }
    if (!last) return;
    const out: Point[] = [end.point];
    while (last) {
      if (!near(last, out.at(-1)!)) out.push(plain(last));
      last = came.get(last.k);
    }
    if (!near(out.at(-1)!, start.point)) out.push(start.point);
    return out.reverse();
  }
}
export function curbAt(c: City, q: Point, reach = 6) {
  const hit = roads(c).project(q);
  return hit && hit.gap < reach ? hit.point : undefined;
}
/** Use arcs on real turns only. Sampling a straight road every few centimetres
 * would needlessly balloon a saved commute. */
export function turnCorners(route: Point[], bend: number) {
  if (route.length < 3) return route.slice();
  const out = [route[0]];
  for (let i = 1; i < route.length - 1; i++) {
    const q = route[i],
      before = route[i - 1],
      after = route[i + 1];
    const a = unit(sub(before, q)),
      b = unit(sub(after, q));
    if (Math.abs(a.x * b.z - a.z * b.x) < 0.001) {
      out.push(q);
      continue;
    }
    const r = Math.min(bend, dist(before, q) * 0.43, dist(after, q) * 0.43);
    const p = add(q, mul(a, r)),
      t = add(q, mul(b, r));
    out.push(p);
    for (let j = 1; j <= 4; j++) out.push(mix(mix(p, q, j / 4), mix(q, t, j / 4), j / 4));
  }
  out.push(route.at(-1)!);
  return out;
}
