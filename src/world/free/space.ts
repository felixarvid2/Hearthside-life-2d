import { edgesOfTier, hasSteps, staircase, wellShapes } from './steps';
import type { ContentDB } from '../../content/types';
import type { Lot } from '../../core/types';
import type { NavGrid, GridOverrides } from '../navgrid';
import { tileKey } from '../../core/ids';
import { segment } from '../chamfer';
import { fenceEdgeState } from '../fences';
import { boundaries, hasContours } from './edges';
import {
  EPS,
  bounds,
  corners,
  dist,
  gap2,
  inside,
  intersect,
  point,
  mix,
  sub,
  unit,
  left,
  add,
  mul,
  contains,
  type Point,
} from './math';
import { floorShapes } from './surfaces';
import { stairHoles } from '../levels';
import {roofProfile,coveredBy} from './canopy';
import { shapes } from './pose';

// Disc radius includes a shoulder allowance. A wall centreline has thickness,
// a furniture boundary already describes the outside surface of the model.
export const BODY = 0.18;
export const SKIN = 0.035;
interface Barrier {
  id: string;
  a: Point;
  b: Point;
  door?: boolean;
  wall?: boolean;
  shape?: Point[];
  stamp: number;
}
export class Space {
  private bins: Barrier[][];
  readonly attics:{roof:import('../../core/types').Roof;rise:(p:Point,loft?:boolean)=>number}[]=[];
  private slab?: Point[][][];
  floor(shapes: Point[][][]) {
    this.slab = shapes;
    for (const shape of shapes)
      for (const ring of shape)
        ring.forEach((v, i) => this.edge('__void__', v, ring[(i + 1) % ring.length], false, false));
  }
  private stamp = 0;
  readonly portals: Point[] = [];
  readonly nodes: Point[] = [];
  constructor(
    readonly width: number,
    readonly depth: number,
  ) {
    this.bins = Array.from({ length: width * depth }, () => []);
  }
  edge(id: string, a: Point, b: Point, door = false, wall = true, shape?: Point[]) {
    const bar: Barrier = { id, a, b, door, wall, shape, stamp: 0 };
    const { x0, z0, x1, z1 } = bounds(shape ?? [a, b]);
    for (let z = Math.max(0, Math.floor(z0)); z <= Math.min(this.depth - 1, Math.floor(z1)); z++)
      for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(this.width - 1, Math.floor(x1)); x++)
        this.bins[z * this.width + x].push(bar);
  }
  block(id: string, shape: Point[]) {
    this.edge(id, shape[0], shape[1], false, false, shape);
  }
  private query(a: Point, b: Point, margin: number, test: (e: Barrier) => boolean) {
    const token = ++this.stamp;
    const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x) - margin)),
      x1 = Math.min(this.width - 1, Math.floor(Math.max(a.x, b.x) + margin));
    const z0 = Math.max(0, Math.floor(Math.min(a.z, b.z) - margin)),
      z1 = Math.min(this.depth - 1, Math.floor(Math.max(a.z, b.z) + margin));
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const cell = this.bins[z * this.width + x];
        for (let k = 0; k < cell.length; k++) {
          const e = cell[k];
          if (e.stamp === token) continue;
          e.stamp = token;
          if (test(e)) return e.id;
        }
      }
  }
  inBounds(a: Point, r = BODY) {
    return a.x >= r - EPS && a.z >= r - EPS && a.x <= this.width - r + EPS && a.z <= this.depth - r + EPS;
  }
  /** Sweep the whole path, not just its end. Standing and path queries use
   * the same test. Optional ignore is for stepping into one's own seat. */
  hit(a: Point, b = a, r = BODY, ignore?: string, also?: string, leaving = false): string | undefined {
    if (!this.inBounds(a, r) || (!leaving && !this.inBounds(b, r))) return '__void__';
    if (
      this.slab &&
      (!this.slab.some((s) => contains(s, a)) || (a !== b && !this.slab.some((s) => contains(s, b))))
    )
      return '__void__';
    if(this.attics.length)for(const {roof,rise} of this.attics){
       if(Math.max(a.x,b.x)<roof.x0||Math.min(a.x,b.x)>roof.x1||Math.max(a.z,b.z)<roof.z0||Math.min(a.z,b.z)>roof.z1)continue;
       for(let i=0,n=a===b?0:Math.ceil(dist(a,b)/.08);i<=n;i++){
          const q=n?mix(a,b,i/n):a;
          if(coveredBy(roof,q)&&rise(q,true)<1.8)return roof.id;
       }
    }
    return this.query(a, b, r + SKIN, (e) => {
      if (e.door || e.id === ignore || e.id === also) return false;
      const limit = (r + (e.wall ? SKIN : 0)) ** 2;
      const shape = e.shape;
      if (!shape) return gap2(a, b, e.a, e.b) < limit - EPS;
      if (inside(a, shape) || inside(b, shape)) return true;
      for (let i = 0; i < shape.length; i++)
        if (gap2(a, b, shape[i], shape[(i + 1) % shape.length]) < limit - EPS) return true;
      return false;
    });
  }
  clear(a: Point, b = a) {
    return this.hit(a, b) === undefined;
  }
  wall(a: Point, b: Point) {
    let door = false;
    const solid = this.query(a, b, EPS, (e) => {
      if (!e.wall || !intersect(a, b, e.a, e.b)) return false;
      if (e.door) {
        door = true;
        return false;
      }
      return true;
    });
    return solid ? 1 : door ? 2 : 0;
  }
  /** A corner can be approached from many bearings. Exact jamb and tangent
   * samples keep narrow, off-axis passages navigable without rasterising them. */
  passage(a: Point, b: Point) {
    const dir = unit(sub(b, a)),
      normal = left(dir),
      m = mix(a, b, 0.5);
    this.portals.push(m);
    this.nodes.push(m, add(m, mul(normal, 0.32)), add(m, mul(normal, -0.32)));
  }
}

export function needsSpace(lot: Lot, level: number) {
  return (
    hasSteps(lot, level) || Object.values(lot.roofs??{}).some(r=>r.level===level&&r.rings&&r.attic)||
    Object.keys(lot.elevations ?? {}).some((k) => k.startsWith(level + ':')) ||
    hasContours(lot, level) ||
    Object.values(lot.objects).some((o) => o.level === level && (o.pose || o.trim)) ||
    !!lot.patches?.some((p) => p.level === level && p.finish)
  );
}

/** Build only on levels with non-grid geometry. Standard levels retain the
 * small integer navigation cache, including old authored starter lots. */
export function buildSpace(g: NavGrid, lot: Lot, db: ContentDB, opts: GridOverrides) {
  const { width: W, depth: D, level } = g;
  const space = new Space(W, D);
  if(level>0)for(const roof of Object.values(lot.roofs??{}))if(roof.rings&&roof.attic&&roof.level===level)
    space.attics.push({roof,rise:roofProfile(roof).rise});
  const guides = new Map<string, Point>();
  const guide = (p: Point) => guides.set(Math.round(p.x * 24) + ',' + Math.round(p.z * 24), p);
  const portals = new Map<string, { a: Point; b: Point }>();
  for (const e of boundaries(lot, level, db)) {
    space.edge(e.wall.id, e.a, e.b, e.door);
    if (!e.door && ('points' in e.wall || e.wall.corner !== undefined || e.wall.path)) {
      const n = left(unit(sub(e.b, e.a))),
        length = dist(e.a, e.b);
      for (let i = 0, k = Math.ceil(length / 0.32); i <= k; i++) {
        const q = mix(e.a, e.b, i / k);
        for (const side of [-1, 1]) guide(add(q, mul(n, side * (BODY + SKIN + 0.004))));
      }
    }
    if (e.door && e.opening) {
      const p = portals.get(e.opening.id);
      if (!p) portals.set(e.opening.id, { a: e.a, b: e.b });
      else p.b = e.b;
    }
  }
  for (const p of portals.values()) space.passage(p.a, p.b);
  for (const fence of Object.values(lot.fences ?? {})) {
    if (fence.level !== level) continue;
    const kind = fenceEdgeState(lot, level, fence.dir, fence.x, fence.z);
    if (kind === 'open') continue;
    const [a, b] = segment(fence);
    space.edge(fence.id, point(a[0], a[1]), point(b[0], b[1]), kind === 'gate');
  }
  const known = new Set<string>();
  for (const obj of Object.values(lot.objects)) {
    if (obj.level !== level || obj.id === opts.ignoreObjectId) continue;
    const def = db.objects[obj.defId];
    if (!def || def.layer !== 'floor' || !def.blocksMovement) continue;
    known.add(obj.id);
    for (const shape of shapes(obj, def)) {
      space.block(obj.id, shape);
      if (!obj.pose && !obj.trim) continue;
      for (let i = 0; i < shape.length; i++) {
        const a = shape[i],
          b = shape[(i + 1) % shape.length],
          n = left(unit(sub(b, a)));
        for (let j = 0, k = Math.ceil(dist(a, b) / 0.32); j <= k; j++) {
          const q = mix(a, b, j / k);
          for (const side of [-1, 1]) guide(add(q, mul(n, side * (BODY + 0.004))));
        }
      }
    }
  }
  // Outdoor earth handles interpolate to a slope. Do not route a walker
  // over a sharp bank higher than two increments without a landing.
  if (lot.elevations) {
    const high = (x: number, z: number) => lot.elevations![level + ':' + x + ':' + z] ?? 0;
    for (let i = 0; i < W; i++)
      for (let j = 0; j < D; j++)
        for (const [x, z] of [
          [1, 0],
          [0, 1],
        ]) {
          if (Math.abs(high(i, j) - high(i + x, j + z)) <= 2) continue;
          if (lot.floors[tileKey(level, i, j)] && lot.floors[tileKey(level, i + x, j + z)]) continue;
          space.edge('__bank__', point(i + x, j + z), point(i + 1, j + 1), false, false);
        }
  }
  for (const platform of lot.platforms ?? [])
    if (platform.level === level) {
      for (const edge of edgesOfTier(platform)) space.edge(platform.id, edge.a, edge.b, false, false);
      for (const run of platform.stairs) {
        const step = staircase(run);
        guide(step.foot);
        guide(step.head);
        for (let i = 0, k = Math.ceil(step.length / 0.3); i <= k; i++) guide(step.vertex(i / k, 0));
      }
    }
  for (const flight of lot.flights ?? [])
    if (flight.level === level || flight.level + 1 === level) {
      const step = staircase(flight);
      if (flight.level === level) space.block(flight.id, step.shape);
      guide(flight.level === level ? step.foot : step.head);
    }
  const slab =
    level > 0 &&
    (lot.patches?.some((p) => p.level === level && p.finish) || wellShapes(lot, level).length > 0);
  if (slab) space.floor(floorShapes(lot, level, stairHoles(lot, db, level)));
  // The grid already knows about water, voids, roof headroom, stairs and hypothetical placements.
  for (let i = 0; i < W * D; i++) {
    const index = g.occupant[i];
    if (index < 0) continue;
    const id = g.occupantIds[index];
    if (known.has(id)) continue;
    const x = i % W,
      z = Math.floor(i / W);
    if (id === '__void__' && slab) continue;
    space.block(id, corners(x, z, 1, 1));
  }
  for (const p of guides.values()) if (space.clear(p)) space.nodes.push(p);
  return space;
}

export function indexSpace(g: NavGrid, space: Space, ids: string[]) {
  const indices = new Map(ids.map((id, i) => [id, i]));
  for (let i = 0; i < g.occupant.length; i++) {
    const p = point((i % g.width) + 0.5, Math.floor(i / g.width) + 0.5);
    const id = space.hit(p);
    if (id === undefined) g.occupant[i] = -1;
    else {
      if (!indices.has(id)) {
        indices.set(id, ids.length);
        ids.push(id);
      }
      g.occupant[i] = indices.get(id)!;
    }
  }
}
