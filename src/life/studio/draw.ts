import {geometry} from './contours';
import type { ContentDB } from '../../content/types';
import type { EdgeDir, FinishRef, Rot, TilePos } from '../../core/types';
import { edgeKey, tileKey } from '../../core/ids';
import { rotatedSize } from '../../core/geometry';
import { objectTiles } from '../../world/placement';
import { defaultFinishes } from '../../world/objects';
import { edgeOnSide, type TileSide } from '../../world/walls';
import { fail, ok } from '../shared';
import { type Blueprint, type Aperture, type Line, type XY, copy, edge, key } from './model';
import { moved } from './build';
import type { Scheme } from './palettes';

export function emptyPlan(name: string, side = 16): Blueprint {
  return { kind: 'house', name, width: side, depth: side, cells: [], walls: [], openings: [], objects: [] };
}
export function translate(a: Blueprint, d: XY, width: number, depth: number): Blueprint {
  return {
    ...a,
    width,
    depth,
    ...geometry(a,p=>moved(p,d)),
    ...(a.basement ? { basement: moved(a.basement, d) } : {}),
    ...(a.fences ? { fences: a.fences.map((f) => moved(f, d)) } : {}),
    ...(a.pools
      ? {
          pools: a.pools.map((r) => ({
            ...r,
            x0: r.x0 + d.x,
            z0: r.z0 + d.z,
            x1: r.x1 + d.x,
            z1: r.z1 + d.z,
            ladders: r.ladders.map((l) => moved(l, d)),
          })),
        }
      : {}),
    ...(a.roofs
      ? {
          roofs: a.roofs.map((r) => ({
            ...r,
            ...(r.rings?{rings:r.rings.map(ring=>ring.map(p=>moved(p,d)))}:{}),
            x0: r.x0 + d.x,
            z0: r.z0 + d.z,
            x1: r.x1 + d.x,
            z1: r.z1 + d.z,
          })),
        }
      : {}),
    cells: a.cells.map((v) => moved(v, d)),
    walls: a.walls.map((v) => ({ ...moved(v, d), path: v.path?.map((n, i) => n + (i % 2 ? d.z : d.x)) })),
    openings: a.openings.map((v) => moved(v, d)),
    objects:a.objects.map(v=>({...moved(v,d),...(v.pose?{pose:moved(v.pose,d)}:{})})),
  };
}
export function trim(a: Blueprint): Blueprint {
  if (!a.cells.length) return copy(a);
  const x = a.cells.map((t) => t.x),
    z = a.cells.map((t) => t.z);
  const left = Math.min(...x),
    top = Math.min(...z);
  return translate(a, { x: -left, z: -top }, Math.max(...x) + 1 - left, Math.max(...z) + 1 - top);
}
export function rotatePlan(db: ContentDB, a: Blueprint): Blueprint {
  const cw = <T extends XY>(v: T, d = 1) => ({ ...v, x: a.depth - v.z - d, z: v.x });
  const turn = <T extends { dir: EdgeDir } & XY>(w: T, len = 1) => ({
    ...cw(w, w.dir === 'h' ? 0 : len),
    dir: (w.dir === 'h' ? 'v' : 'h') as EdgeDir,
  });
  return {
    ...a,
    width: a.depth,
    depth: a.width,
    ...(a.basement ? { basement: { ...cw(a.basement), dx: -a.basement.dz || 0, dz: a.basement.dx } } : {}),
    cells: a.cells.map((t) => cw(t)),
    ...(a.fences ? { fences: a.fences.map((f) => turn(f)) } : {}),
    ...(a.pools
      ? {
          pools: a.pools.map((r) => ({
            ...r,
            x0: a.depth - 1 - r.z1,
            x1: a.depth - 1 - r.z0,
            z0: r.x0,
            z1: r.x1,
            ladders: r.ladders.map((l) => ({
              ...cw(l),
              side: ({ n: 'e', e: 's', s: 'w', w: 'n' } as const)[l.side],
            })),
          })),
        }
      : {}),
    ...(a.roofs
      ? {
          roofs: a.roofs.map((r) => ({
            ...r,
            ...(r.rings?{rings:r.rings.map(ring=>ring.map(p=>cw(p,0))),bearing:((r.bearing??(r.ridge==='h'?0:90))+270)%360}:{}),
            x0: a.depth - r.z1,
            x1: a.depth - r.z0,
            z0: r.x0,
            z1: r.x1,
            ridge: (r.ridge === 'v' ? 'h' : 'v') as EdgeDir,
          })),
        }
      : {}),
    ...geometry(a,p=>cw(p,0)),
    walls: a.walls.map((w) => ({
      ...turn(w),
      ...(w.path ? { path: [a.depth - w.path[1], w.path[0], a.depth - w.path[3], w.path[2]] } : {}),
      ...(w.corner === undefined ? {} : { corner: (w.corner + 1) % 4 }),
      sideA: w.dir === 'h' ? w.sideB : w.sideA,
      sideB: w.dir === 'h' ? w.sideA : w.sideB,
    })),
    openings: a.openings.map((o) => ({
      ...turn(o, db.openings[o.defId]!.width),
      flip: o.dir === 'h' ? !o.flip : o.flip,
    })),
    objects: a.objects.map((o) => ({
      ...cw(o, rotatedSize(db.objects[o.defId]!.footprint, o.rot).d),
      rot: ((o.rot + 3) % 4) as Rot,
      ...(o.pose?{pose:{...cw(o.pose,0),angle:(o.pose.angle+270)%360}}:{}),
      ...(o.trim?{trim:{...o.trim,dx:-o.trim.dz,dz:o.trim.dx}}:{}),
    })),
  };
}
export const rect = (p: XY, q: XY) => ({
  x: Math.min(p.x, q.x),
  z: Math.min(p.z, q.z),
  w: Math.abs(p.x - q.x) + 1,
  d: Math.abs(p.z - q.z) + 1,
});
export const baseWall = (p?: Scheme): FinishRef => ({
  designId: 'plain-paint',
  paletteId: 'warm-linen',
  ...(p ? { tint: p.wall, pattern: p.wallPattern } : {}),
});
export const baseFloor = (p?: Scheme): FinishRef => ({
  designId: 'oak-planks',
  paletteId: 'natural-oak',
  ...(p ? { tint: p.floor, pattern: p.floorPattern } : {}),
});
export function roomShape(width: number, depth: number, p?: Scheme): Blueprint {
  const a = { ...emptyPlan('Room'), width, depth };
  for (let x = 0; x < width; x++)
    for (let z = 0; z < depth; z++) a.cells.push({ x, z, level: 0, finish: baseFloor(p) });
  const line = (dir: EdgeDir, x: number, z: number): Line => ({
    dir,
    x,
    z,
    level: 0,
    height: 2.8,
    sideA: baseWall(p),
    sideB: baseWall(p),
  });
  for (let x = 0; x < width; x++) a.walls.push(line('h', x, 0), line('h', x, depth));
  for (let z = 0; z < depth; z++) a.walls.push(line('v', 0, z), line('v', width, z));
  return a;
}
const aperture = (p: TilePos, dir: EdgeDir, defId: string): Aperture => ({
  dir,
  level: p.level,
  x: p.x,
  z: p.z,
  defId,
  flip: false,
});
export function joinPlan(a: Blueprint, source: Blueprint, at: XY, level: number, auto = false) {
  const map = <T extends TilePos>(t: T) => ({ ...moved(t, at), level: t.level + level });
  const cells = source.cells.map(map);
  const used = new Set(a.cells.map(key));
  if (cells.some((t) => t.level > 4 || t.x < 0 || t.z < 0 || t.x >= a.width || t.z >= a.depth))
    return fail('Choose a spot inside the grid.');
  if (cells.some((t) => used.has(key(t)))) return fail('Rooms may touch but cannot overlap.');
  const lines = new Map(a.walls.map((l) => [edge(l), l]));
  const existing = new Map(a.openings.map((o) => [edge(o), o]));
  const shared: Line[] = [];
  for (const raw of source.walls) {
    const w = map(raw),
      id = edge(w),
      old = lines.get(id);
    if (old) {
      shared.push(w);
      const onB = used.has(key(w));
      lines.set(id, { ...old, ...(onB ? { sideA: w.sideA } : { sideB: w.sideB }) });
    } else lines.set(id, w);
  }
  for (const o of source.openings.map(map)) existing.set(edge(o), o);
  if (auto) {
    const mid = at.x + Math.floor(source.width / 2);
    const inner = shared.sort((v, w) => v.dir.localeCompare(w.dir) || v.x - w.x || v.z - w.z);
    const join = inner[Math.floor(inner.length / 2)];
    if (join) {
      if (!inner.some((w) => existing.get(edge(w))?.defId.startsWith('door')))
        existing.set(edge(join), aperture(join, join.dir, 'door-panel'));
    } else if (!level) {
      const d = aperture({ x: mid, z: at.z + source.depth, level }, 'h', 'door-panel');
      existing.set(edge(d), d);
    }
    if (source.width >= 3) {
      const window = aperture({ x: mid, z: at.z, level }, 'h', 'window-sash');
      if (!a.walls.some((w) => edge(w) === edge(window))) existing.set(edge(window), window);
    }
  }
  a.cells.push(...cells);
  a.walls = [...lines.values()];
  a.openings = [...existing.values()];
  a.objects.push(...source.objects.map(o=>({...map(o),...(o.pose?{pose:moved(o.pose,at)}:{})})));
  const free=geometry(source,p=>moved(p,at));
  for(const f of free.platforms??[])(a.platforms??=[]).push({...f,level});
  for(const w of free.strokes??[])(a.strokes??=[]).push({...w,level});
  for(const f of free.patches??[])(a.patches??=[]).push({...f,level});
  return ok;
}
export function drawRoom(a: Blueprint, p: XY, q: XY, level: number, palette?: Scheme) {
  const { x, z, w, d } = rect(p, q);
  if (w < 2 || d < 2) return fail('Choose two corners at least two tiles apart.');
  return joinPlan(a, roomShape(w, d, palette), { x, z }, level, true);
}
export function changeOpening(a: Blueprint, p: XY, level: number, side: TileSide, defId?: string) {
  const wall = edgeOnSide(level, p, side);
  if (a.walls.some((w) => edge(w) === wall.key && w.corner !== undefined))
    return fail('Straighten the corner first.');
  if (!a.walls.some((w) => edge(w) === wall.key)) return fail('Choose an edge with a wall.');
  a.openings = a.openings.filter((o) => edge(o) !== wall.key);
  if (defId) a.openings.push(aperture(wall, wall.dir, defId));
  return ok;
}
export function furnish(
  db: ContentDB,
  a: Blueprint,
  p: XY,
  level: number,
  defId: string,
  rot: Rot,
  scheme?: Scheme,
) {
  const def = db.objects[defId];
  if (!def || def.status !== 'ready') return fail('Choose a piece of furniture.');
  const item = {
    x: p.x,
    z: p.z,
    defId,
    rot,
    level,
    finishes: defaultFinishes(def),
    ...(scheme ? { dyes: { body: scheme.body, detail: scheme.detail } } : {}),
  };
  const floor = new Set(a.cells.filter((t) => t.level === level).map(key));
  const occupied = new Set(
    a.objects
      .filter((o) => o.level === level && db.objects[o.defId]!.layer === def.layer)
      .flatMap((o) => objectTiles(o, db.objects[o.defId]))
      .map((t) => tileKey(level, t.x, t.z)),
  );
  for (const t of objectTiles(item, def)) {
    const id = tileKey(level, t.x, t.z);
    if (!floor.has(id)) return fail('Draw a floor under the whole object first.');
    if (occupied.has(id)) return fail('There is something in the way.');
  }
  a.objects.push(item);
  return ok;
}
export function erasePiece(db: ContentDB, a: Blueprint, p: XY, level: number) {
  const item = a.objects
    .slice()
    .reverse()
    .find(
      (o) => o.level === level && objectTiles(o, db.objects[o.defId]).some((t) => t.x === p.x && t.z === p.z),
    );
  if (!item) return fail('Choose an object to remove.');
  a.objects = a.objects.filter((o) => o !== item);
  return ok;
}

export function chamfer(a: Blueprint, p: XY, level: number) {
  const sides = (['n', 'e', 's', 'w'] as const).map((s) =>
    a.walls.find((w) => edge(w) === edgeOnSide(level, p, s).key),
  );
  for (let i = 0; i < 4; i++) {
    const u = sides[(i + 3) % 4],
      v = sides[i];
    if (!u || !v || a.openings.some((o) => edge(o) === edge(u) || edge(o) === edge(v))) continue;
    if (u.corner === i && v.corner === i) {
      delete u.corner;
      delete v.corner;
      return ok;
    }
    if (u.corner !== undefined || v.corner !== undefined) continue;
    u.corner = v.corner = i;
    return ok;
  }
  return fail('Pick an empty corner with two walls.');
}

// Grow the floor on one side of a straight wall, retaining both end caps.
// The editor calls this on its working copy so the complete edit is one undo.
export function alcove(a: Blueprint, p: XY, q: XY, level: number, palette?: Scheme) {
  const { x, z, w, d } = rect(p, q);
  const extension = roomShape(w, d, palette);
  const keys = new Set(a.walls.map(edge));
  const joins = new Set(
    extension.walls.map((t) => edge({ ...t, level, x: t.x + x, z: t.z + z })).filter((k) => keys.has(k)),
  );
  if (
    !joins.size ||
    a.openings.some((o) => joins.has(edge(o))) ||
    a.walls.some((w) => joins.has(edge(w)) && w.corner !== undefined)
  )
    return fail('Pick an empty stretch of wall.');
  const result = joinPlan(a, extension, { x, z }, level, false);
  if (!result.ok) return result;
  a.walls = a.walls.filter((w) => !joins.has(edge(w)));
  return ok;
}
