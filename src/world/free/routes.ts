// A metric roadmap. The lattice only proposes candidate waypoints. The exact
// sweep is authoritative on EVERY edge, including the shortcut pass. Extra
// samples along offset contours and through portals handle narrow bends.
import type { Tile } from '../../core/nav';
import { type FreeFn, type NavGrid, OpenHeap } from '../navgrid';
import { EPS, point, near, mix, dist, type Point } from './math';
import { exact, position } from './pose';
import type { Space } from './space';

const DENSITY = 4;
const graphs = new WeakMap<Space, Roadmap>();
class Roadmap {
  w: number;
  d: number;
  n: number;
  links: (number[] | undefined)[] = [];
  pts: (Point | undefined)[] = [];
  valid: Int8Array;
  extras = new Map<number, number[]>();
  constructor(readonly space: Space) {
    this.w = space.width * DENSITY;
    this.d = space.depth * DENSITY;
    this.n = this.w * this.d;
    for (const p of space.nodes)
      if (space.clear(p)) {
        const id = this.n++;
        this.pts[id] = p;
        const k = Math.floor(p.z) * space.width + Math.floor(p.x),
          entry = this.extras.get(k) ?? [];
        entry.push(id);
        this.extras.set(k, entry);
      }
    this.valid = new Int8Array(this.n);
  }
  at(i: number) {
    return (this.pts[i] ??= point((i % this.w) / DENSITY, Math.floor(i / this.w) / DENSITY));
  }
  possible(i: number) {
    if (i < 0 || i >= this.n) return false;
    if (!this.valid[i]) this.valid[i] = this.space.clear(this.at(i)) ? 1 : -1;
    return this.valid[i] > 0;
  }
  nearby(a: Point, r = 0.62, id = -1) {
    const ids: number[] = [];
    const consider = (j: number) => {
      if (j === id || !this.possible(j)) return;
      const b = this.at(j);
      if (dist(a, b) <= r && this.space.clear(a, b)) ids.push(j);
    };
    const grid = id >= 0 && id < this.w * this.d;
    if (grid) {
      for (const k of [-1, 1, -this.w, this.w, -this.w - 1, -this.w + 1, this.w - 1, this.w + 1])
        consider(id + k);
    } else {
      const x0 = Math.max(0, Math.ceil((a.x - r) * DENSITY)),
        x1 = Math.min(this.w - 1, Math.floor((a.x + r) * DENSITY));
      const z0 = Math.max(0, Math.ceil((a.z - r) * DENSITY)),
        z1 = Math.min(this.d - 1, Math.floor((a.z + r) * DENSITY));
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) consider(z * this.w + x);
    }
    if (this.extras.size)
      for (let z = Math.max(0, Math.floor(a.z - r)); z <= Math.min(this.space.depth - 1, a.z + r); z++)
        for (let x = Math.max(0, Math.floor(a.x - r)); x <= Math.min(this.space.width - 1, a.x + r); x++) {
          const list = this.extras.get(z * this.space.width + x);
          if (list) for (const j of list) consider(j);
        }
    return ids;
  }
  adjacent(i: number) {
    if (this.links[i]) return this.links[i]!;
    const a = this.at(i),
      list = this.nearby(a, 0.44, i);
    this.links[i] = list;
    return list;
  }
}
function graph(space: Space) {
  let map = graphs.get(space);
  if (!map) {
    map = new Roadmap(space);
    graphs.set(space, map);
  }
  return map;
}

/** Dynamic exclusions (private flats, queued guests) stay separate from the
 * static mesh. Traverse exact cell boundaries even on a long shortcut. */
function permits(g: NavGrid, free?: FreeFn) {
  const allowed =
    free?.permit ?? ((x: number, z: number) => !free || g.occupant[z * g.width + x] >= 0 || free(x, z));
  return (a: Point, b: Point) => {
    if(free?.pass&&!free.pass(a,b))return false;
    let x = Math.floor(a.x),
      z = Math.floor(a.z);
    const gx = Math.floor(b.x),
      gz = Math.floor(b.z);
    const dx = b.x - a.x,
      dz = b.z - a.z,
      u = Math.sign(dx),
      v = Math.sign(dz);
    while (x !== gx || z !== gz) {
      const tx = x === gx ? Infinity : (x + Number(u > 0) - a.x) / dx,
        tz = z === gz ? Infinity : (z + Number(v > 0) - a.z) / dz;
      if (tx <= tz) x += u;
      if (tz <= tx) z += v;
      if (!allowed(x, z)) return false;
    }
    return allowed(gx, gz);
  };
}

export function metricMask(g: NavGrid, starts: readonly Tile[], free?: FreeFn) {
  const space = g.space!,
    map = graph(space);
  const allow = permits(g, free);
  const mask = new Uint8Array(g.width * g.depth),
    seen = new Uint8Array(map.n),
    queue: number[] = [];
  const add = (i: number) => {
    if (!seen[i]) {
      seen[i] = 1;
      queue.push(i);
    }
  };
  for (const s of starts) {
    const p = position(s);
    if (!space.inBounds(p)) continue;
    mask[s.z * g.width + s.x] = 1;
    for (const j of map.nearby(p)) if (allow(p, map.at(j))) add(j);
  }
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k],
      p = map.at(i);
    if (
      i < map.w * map.d &&
      (i % map.w) % DENSITY === DENSITY / 2 &&
      Math.floor(i / map.w) % DENSITY === DENSITY / 2
    )
      mask[Math.floor(p.z) * g.width + Math.floor(p.x)] = 1;
    for (const j of map.adjacent(i)) if (!seen[j] && allow(p, map.at(j))) add(j);
  }
  return mask;
}

export function metricPath(g: NavGrid, from: Tile, goals: readonly Tile[], free?: FreeFn): Tile[] | null {
  const space = g.space!,
    a = position(from),
    allow = permits(g, free);
  if (!space.clear(a)) return null;
  const targets = goals
    .map(position)
    .filter((b) => space.clear(b) && allow(b, b))
    .sort((b, c) => dist(a, b) - dist(a, c));
  if (!targets.length) return null;
  if (near(a, targets[0])) return [];
  const can = (a: Point, b: Point) => allow(a, b) && space.clear(a, b);
  if (can(a, targets[0])) return march(a, [targets[0]]);
  const map = graph(space),
    score = new Float64Array(map.n).fill(Infinity),
    prev = new Int32Array(map.n).fill(-1);
  const heap = new OpenHeap(),
    closed = new Uint8Array(map.n);
  let seq = 0;
  function offer(i: number, cost: number, parent: number) {
    if (cost >= score[i] - EPS) return;
    const q = map.at(i);
    let h = Infinity;
    for (const b of targets) h = Math.min(h, dist(q, b));
    score[i] = cost;
    prev[i] = parent;
    heap.push(cost + h, h, seq++, i);
  }
  for (const i of map.nearby(a)) if (allow(a, map.at(i))) offer(i, dist(a, map.at(i)), -1);
  while (heap.size) {
    const i = heap.pop();
    if (closed[i]) continue;
    closed[i] = 1;
    const q = map.at(i);
    for (const b of targets)
      if (dist(q, b) < 0.65 && can(q, b)) {
        const chain = [b];
        for (let j = i; j >= 0; j = prev[j]) chain.push(map.at(j));
        chain.reverse();
        let last = a;
        const simple: Point[] = [];
        for (let j = 0; j < chain.length; ) {
          let k = chain.length - 1;
          while (k > j && !can(last, chain[k])) k--;
          if (!near(last, chain[k])) simple.push(chain[k]);
          last = chain[k];
          j = k + 1;
        }
        return march(a, simple);
      }
    for (const j of map.adjacent(i)) {
      if (closed[j]) continue;
      const b = map.at(j),
        cost = score[i] + dist(q, b);
      if (cost < score[j] - EPS && allow(q, b)) offer(j, cost, i);
    }
  }
  return null;
}

// Keep steps short even on a long straight path, so reservations and
// newly occupied tiles can be reconsidered before reaching the next corner.
function march(a: Point, points: Point[]) {
  const out: Tile[] = [];
  for (const q of points) {
    const n = Math.ceil(dist(a, q) / 0.68);
    for (let i = 1; i <= n; i++) out.push(exact(i === n ? q : mix(a, q, i / n)));
    a = q;
  }
  return out;
}
