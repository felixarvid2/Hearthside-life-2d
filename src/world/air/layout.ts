import type { ContentDB } from '../../content/types';
import type { Lot, WorldState } from '../../core/types';
import { computeRooms, roomAddress, type Room } from '../rooms';
import { boundaries, type Boundary } from '../free/edges';
import { add, sub, mul, point, unit, dist, left, mix, contains, intersect, type Point } from '../free/math';
import { coveredBy } from '../free/canopy';
import { floorAt } from '../free/surfaces';
import { splitHeight } from '../free/steps';
import { position } from '../free/pose';
import { stairLinks } from '../levels';
import { roomCells } from './cells';

export type Cell = Point & {
  id: number;
  key: string;
  level: number;
  floor: string;
  height: number;
  area: number;
  zone: string;
  room: Room;
  roof: boolean;
  ceiling: boolean;
  fabric: number;
};
export type Link = {
  a: number;
  b: number;
  kind: 'air' | 'stair' | 'wall' | 'window' | 'door' | 'floor';
  distance: number;
  span: number;
  loss: number;
  conductance: number;
  point: Point;
  portal?: string;
  edge?: Boundary;
};
export type Envelope = {
  lot: Lot;
  nodes: Cell[];
  rooms: Map<string, Cell[]>;
  portals: Map<string, Link[]>;
  walls: Map<number, Boundary[]>;
  edges: Link[];
  at: (level: number, q: Point) => Cell | undefined;
};
const cache = new WeakMap<Lot, { revision: number; plan: Envelope }>();
export function layout(s: WorldState, db: ContentDB, lot: Lot) {
  const revision = s.journal?.square?.books[lot.id]?.n.revision || 0;
  const known = cache.get(lot);
  if (known && known.revision === revision) return known.plan;
  const plan = build(lot, db);
  cache.set(lot, { revision, plan });
  return plan;
}
export const refresh = (lot: Lot) => cache.delete(lot);
export function fabric(description: string) {
  return /brick|stone|slate|concrete|masonry|granite/i.test(description)
    ? 1.5
    : /tile|marble|plaster/i.test(description)
      ? 1.16
      : /glass|screen/i.test(description)
        ? 0.44
        : /wood|panel|plank|pine|oak/i.test(description)
          ? 1.2
          : 1;
}
export function partition(b: Boundary) {
  const w = b.wall;
  const shell =
    (fabric(w.sideA.designId + ' ' + w.sideA.pattern) + fabric(w.sideB.designId + ' ' + w.sideB.pattern)) / 2;
  const kind = b.door ? 'door' : b.opening ? 'window' : 'wall';
  const gap = Math.min(1, Math.max(0, 1 - w.height / 2.75));
  const loss = kind === 'wall' ? 29 * shell * (1 - gap) ** 2 : kind === 'door' ? 13 : 18;
  // Conductance per metre over five in-game minutes.
  const conductance = gap * 0.165 + (kind === 'wall' ? 0.0034 / shell : kind === 'door' ? 0.009 : 0.013);
  return { kind, loss, conductance } as const;
}
function build(lot: Lot, db: ContentDB): Envelope {
  const byCell = new Map<string, Cell[]>(),
    rooms = new Map<string, Cell[]>(),
    nodes: Cell[] = [],
    edges: Link[] = [];
  const portals = new Map<string, Link[]>(),
    walls = new Map<number, Boundary[]>();
  const roofs = Object.values(lot.roofs ?? {});
  const grid = (level: number, x: number, z: number) => level + ':' + x + ':' + z;
  const find = (level: number, x: number, z: number, r: Room) =>
    byCell.get(grid(level, x, z))?.find((a) => a.room === r);
  const at = (level: number, p: Point) =>
    byCell
      .get(grid(level, Math.floor(p.x), Math.floor(p.z)))
      ?.find((a) => !a.room.rings || contains(a.room.rings, p));
  for (let level = 0; level < lot.levels; level++) {
    const sides = boundaries(lot, level, db);
    walls.set(level, sides);
    for (const r of computeRooms(lot, level)) {
      if (r.outdoor) continue;
      const zone = roomAddress(r),
        all: Cell[] = [];
      rooms.set(zone, all);
      roomCells(r, (x, z, q, area) => {
        const floor = grid(level, x, z),
          height = splitHeight(lot, level, q);
        const finish = floorAt(lot, level, q);
        const key = floor + '.' + (byCell.get(floor)?.length ?? 0);
        const a: Cell = {
          ...q,
          id: nodes.length,
          key,
          level,
          floor,
          height,
          area,
          zone,
          room: r,
          roof: roofs.some((roof) => roof.level === level && coveredBy(roof, q)),
          ceiling: !!(
            lot.ceilings?.[floor] ||
            lot.patches?.some((t) => t.ceiling && t.level === level && contains(t.rings, q))
          ),
          fabric: fabric(finish?.designId ?? ''),
        };
        nodes.push(a);
        all.push(a);
        let bucket = byCell.get(floor);
        if (!bucket) {
          bucket = [];
          byCell.set(floor, bucket);
        }
        bucket.push(a);
      });
    }
  }
  function link(a: Cell, b: Cell | undefined, more: Omit<Link, 'a' | 'b' | 'distance'>) {
    const edge = {
      ...more,
      a: a.id,
      b: b?.id ?? -1,
      distance: b
        ? Math.max(0.18, Math.hypot(dist(a, b), (a.level - b.level) * 3 + a.height - b.height))
        : 0.5,
    };
    edges.push(edge);
    if (edge.portal) {
      const arr = portals.get(edge.portal) ?? [];
      arr.push(edge);
      portals.set(edge.portal, arr);
    }
  }
  for (const a of nodes) {
    const x = Math.floor(a.x),
      z = Math.floor(a.z);
    for (const [dx, dz] of [
      [1, 0],
      [0, 1],
    ]) {
      const b = find(a.level, x + dx, z + dz, a.room);
      if (!b) continue;
      if (a.room.rings && walls.get(a.level)!.some((s) => intersect(a, b, s.a, s.b))) continue;
      const span = Math.sqrt(Math.min(a.area, b.area));
      link(a, b, { kind: 'air', span, point: mix(a, b, 0.5), loss: 0.24, conductance: 0.125 });
    }
    const below = a.level ? at(a.level - 1, a) : undefined;
    if (below) {
      below.ceiling = true;
      link(a, below, {
        kind: 'floor',
        span: a.area,
        point: point(a.x, a.z),
        loss: 22 * a.fabric,
        conductance: 0.002 / a.fabric,
      });
    }
  }
  for (const t of stairLinks(lot, db)) {
    const a = at(t.level, position(t.foot)),
      b = at(t.head.level ?? t.level + 1, position(t.head));
    if (a && b && a !== b)
      link(a, b, { kind: 'stair', point: position(t.foot), span: 1, loss: 3, conductance: 0.112 });
  }
  for (const [level, sides] of walls)
    for (const e of sides) {
      const dir = unit(sub(e.b, e.a)),
        offset = mul(left(dir), 0.001),
        length = dist(e.b, e.a);
      // Split exactly where an opening, wall or curve changes cell. A wide
      // window can connect several pairs of nodes while retaining one latch.
      const marks = [0, 1];
      for (const k of ['x', 'z'] as const) {
        const lo = Math.min(e.a[k], e.b[k]),
          hi = Math.max(e.a[k], e.b[k]);
        for (let i = Math.floor(lo) + 1; i < hi; i++) marks.push((i - e.a[k]) / (e.b[k] - e.a[k]));
      }
      marks.sort((a, b) => a - b);
      const material = partition(e);
      for (let i = 1; i < marks.length; i++) {
        const span = length * (marks[i] - marks[i - 1]);
        if (span < 0.000001) continue;
        const here = mix(e.a, e.b, (marks[i] + marks[i - 1]) * 0.5);
        const plus = at(level, add(here, offset)),
          minus = at(level, sub(here, offset));
        if (plus === minus) continue;
        link((plus ?? minus)!, plus ? minus : undefined, {
          ...material,
          span,
          point: here,
          portal: e.opening?.id,
          edge: e,
        });
      }
    }
  return { lot, nodes, rooms, portals, walls, edges, at };
}
