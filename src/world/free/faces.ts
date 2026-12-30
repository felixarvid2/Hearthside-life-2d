// Planar subdivision for arbitrary contours. Split crossings (including the
// lot outline and T junctions), order half edges around each shared vertex,
// then walk with the face on the left. Detached courtyards are holes in
// their parent face. Dangling wall ends contribute two sides but zero area.
import type { Lot } from '../../core/types';
import type { Room } from '../rooms';
import { boundaries } from './edges';
import {
  EPS,
  add,
  sub,
  mul,
  left,
  unit,
  mix,
  dist,
  intersect,
  signedArea,
  inside,
  contains,
  project,
  distance2,
  corners,
  point,
  bounds,
  type Point,
} from './math';
interface Edge {
  a: Point;
  b: Point;
  id?: string;
  side?: 'a' | 'b';
  start?: number;
}
interface Vertex {
  p: Point;
  out: Half[];
  id: number;
}
interface Half {
  from: Vertex;
  to: Vertex;
  twin: Half;
  angle: number;
  wallId?: string;
  side?: 'a' | 'b';
  seen: boolean;
  offset?: number;
}
interface Loop {
  ring: Point[];
  edges: Half[];
  area: number;
  perimeter: number;
  sample: Point;
}
function subdivision(chords: Edge[]) {
  const edges = chords
    .filter((e) => dist(e.a, e.b) > EPS)
    .map((e) => ({ ...e, ...bounds([e.a, e.b]), cuts: [0, 1] }))
    .sort((a, b) => a.x0 - b.x0);
  for (let i = 0; i < edges.length; i++) {
    const a = edges[i];
    for (let j = i + 1; j < edges.length; j++) {
      const b = edges[j];
      if (b.x0 > a.x1 + EPS) break;
      if (b.z0 > a.z1 + EPS || b.z1 < a.z0 - EPS) continue;
      const hit = intersect(a.a, a.b, b.a, b.b);
      if (hit) {
        a.cuts.push(hit.t);
        b.cuts.push(hit.u);
      } else {
        // Shared endpoints and a real wall coinciding with a piece of the plot outline.
        for (const p of [b.a, b.b]) if (distance2(p, a.a, a.b) < EPS ** 2) a.cuts.push(project(p, a.a, a.b));
        for (const p of [a.a, a.b]) if (distance2(p, b.a, b.b) < EPS ** 2) b.cuts.push(project(p, b.a, b.b));
      }
    }
  }
  const vertices = new Map<string, Vertex>();
  const pairs = new Set<string>();
  const all: Half[] = [];
  const vertex = (p: Point): Vertex => {
    const key = Math.round(p.x / EPS) + ',' + Math.round(p.z / EPS);
    let v = vertices.get(key);
    if (!v) {
      v = { p, id: vertices.size, out: [] };
      vertices.set(key, v);
    }
    return v;
  };
  function half(from: Vertex, to: Vertex, id?: string, side?: 'a' | 'b') {
    const dir = sub(to.p, from.p);
    const h: Half = { from, to, wallId: id, side, angle: Math.atan2(dir.z, dir.x), twin: null!, seen: false };
    from.out.push(h);
    all.push(h);
    return h;
  }
  // Resolve coincidences in favour of real walls before adding the plot outline.
  for (const e of edges.sort((a, b) => Number(!a.id) - Number(!b.id))) {
    e.cuts.sort((a, b) => a - b);
    let from = vertex(e.a);
    for (const t of e.cuts) {
      const p = mix(e.a, e.b, t);
      if (dist(from.p, p) < EPS) continue;
      const to = vertex(p);
      if (from === to) continue;
      const key = Math.min(from.id, to.id) + ':' + Math.max(from.id, to.id);
      if (!pairs.has(key)) {
        const h = half(from, to, e.id, e.side),
          k = half(to, from, e.id, e.side === 'a' ? 'b' : 'a');
        h.twin = k;
        k.twin = h;
        h.offset = k.offset = (e.start ?? 0) + dist(e.a, from.p);
        pairs.add(key);
      }
      from = to;
    }
  }
  for (const v of vertices.values()) v.out.sort((a, b) => a.angle - b.angle);
  const loops: Loop[] = [];
  for (const start of all) {
    if (start.seen) continue;
    let h = start;
    const ring: Point[] = [],
      loop: Half[] = [];
    let perimeter = 0,
      max = -1,
      sample = start.from.p;
    do {
      const a = h.from.p,
        b = h.to.p,
        d = dist(a, b);
      perimeter += d;
      if (d > max) {
        sample = add(mix(a, b, 0.5), mul(left(unit(sub(b, a))), Math.min(d * 0.001, EPS * 10)));
        max = d;
      }
      h.seen = true;
      ring.push(a);
      loop.push(h);
      const choices = h.to.out;
      h = choices[(choices.indexOf(h.twin) + choices.length - 1) % choices.length];
    } while (!h.seen);
    loops.push({ ring, edges: loop, area: signedArea(ring), perimeter, sample });
  }
  return loops;
}

export function faces(lot: Lot, level: number): Room[] {
  const chords: Edge[] = boundaries(lot, level).map(({ a, b, wall, side, start }) => ({
    a,
    b,
    id: wall.id,
    side,
    start,
  }));
  const outline = corners(0, 0, lot.width, lot.depth);
  for (let i = 0; i < 4; i++) chords.push({ a: outline[i], b: outline[(i + 1) % 4] });
  const loops = subdivision(chords);
  const positive = loops.filter((l) => l.area > EPS).sort((a, b) => a.area - b.area);
  const children = new Map<Loop, Loop[]>();
  for (const hole of loops) {
    if (hole.area > EPS) continue;
    const parent = positive.find((l) => inside(hole.sample, l.ring));
    if (parent) {
      const list = children.get(parent) ?? [];
      list.push(hole);
      children.set(parent, list);
    }
  }
  const labels = new Int32Array(lot.width * lot.depth).fill(-1);
  const rooms = positive.map((outer, id): Room => {
    const pieces = [outer, ...(children.get(outer) ?? [])];
    const rings = pieces.filter((p) => Math.abs(p.area) > EPS).map((l) => l.ring);
    let area = 0,
      perimeter = 0,
      outdoor = false;
    const sides: Room['sides'] = [],
      keys = new Set<string>();
    const spans: NonNullable<Room['spans']> = [];
    for (const l of pieces) {
      area += l.area;
      perimeter += l.perimeter;
      for (const { wallId, side, offset, from, to } of l.edges) {
        if (!wallId || !side) {
          outdoor = true;
          continue;
        }
        if (lot.strokes?.[wallId] && offset != null)
          spans.push({ wallId, side, start: offset, end: offset + dist(from.p, to.p) });
        if (keys.has(wallId + side)) continue;
        keys.add(wallId + side);
        sides.push({ wallId, side });
      }
    }
    sides.sort((a, b) => (a.wallId < b.wallId ? -1 : a.wallId > b.wallId ? 1 : a.side < b.side ? -1 : 1));
    const box = bounds(outer.ring);
    const tiles: Room['tiles'] = [];
    for (let z = Math.max(0, Math.floor(box.z0)); z < Math.min(lot.depth, box.z1); z++)
      for (let x = Math.max(0, Math.floor(box.x0)); x < Math.min(lot.width, box.x1); x++) {
        if (labels[z * lot.width + x] === -1 && contains(rings, point(x + 0.5, z + 0.5))) {
          labels[z * lot.width + x] = id;
          tiles.push({ x, z });
        }
      }
    const intervals: typeof spans = [];
    for (const a of spans.sort(
      (a, b) => a.wallId.localeCompare(b.wallId) || a.side.localeCompare(b.side) || a.start - b.start,
    )) {
      const prev = intervals.at(-1);
      if (prev && prev.wallId === a.wallId && prev.side === a.side && Math.abs(prev.end - a.start) < EPS)
        prev.end = a.end;
      else intervals.push(a);
    }
    return { id, tiles, level, rings, area, perimeter, sides, spans: intervals, outdoor };
  });
  const order = (r: Room) => (r.tiles.length ? r.tiles[0].z * lot.width + r.tiles[0].x : Infinity);
  return rooms.sort((a, b) => order(a) - order(b)).map((r, id) => ({ ...r, id }));
}
