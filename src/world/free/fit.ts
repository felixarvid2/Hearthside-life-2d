import { stairGeometry, MAX_LEVELS } from '../levels';
import { crossesTier, slopeObstacles, wellShapes } from './steps';
import type { ContentDB, ObjectDef } from '../../content/types';
import type { Lot, PlacedObject, FurniturePose, WorldState } from '../../core/types';
import type { PlacementRequest, PlacementResult } from '../placement';
import { accessPoints } from '../placement';
import { tileKey } from '../../core/ids';
import { buildNavGrid, findPathGrid, blocksMovement, type NavGrid } from '../navgrid';
import { poolsOf, poolTiles } from '../pools';
import { levelSeeds, stairHoles, stairLinks } from '../levels';
import {
  bounds,
  clamp,
  contains,
  corners,
  cuts,
  dist,
  distance2,
  EPS,
  inside,
  intersect,
  mix,
  overlaps,
  point,
  sub,
  unit,
  dot,
  type Point,
} from './math';
import { boundaries } from './edges';
import { BODY, SKIN } from './space';
import { footprint, follows, localToWorld, place, poseOf, position, shapes, worldToLocal } from './pose';
import type { Tile } from '../../core/nav';

export function validPose(p: FurniturePose) {
  return (
    !!p &&
    [p.x, p.z, p.angle, p.sx, p.sz, p.sy, p.lift].every(Number.isFinite) &&
    typeof p.flip === 'boolean' &&
    Math.abs(p.angle) <= 3600 &&
    p.lift >= 0 &&
    p.lift <= 2.8 &&
    [p.sx, p.sz, p.sy].every((s) => s >= 0.25 - EPS && s <= 3 + EPS)
  );
}
export function covered(shape: Point[]) {
  const b = bounds(shape),
    out: Tile[] = [];
  for (let z = Math.floor(b.z0); z < Math.ceil(b.z1); z++)
    for (let x = Math.floor(b.x0); x < Math.ceil(b.x1); x++)
      if (overlaps(shape, corners(x, z, 1, 1))) out.push({ x, z });
  return out;
}
/** Moving furniture carries every item on the surface in parent space,
 * including its mirror transform. The command keeps a snapshot for undo. */
export function carried(lot: Lot, db: ContentDB, parent: PlacedObject, target: PlacedObject) {
  const fp = db.objects[parent.defId].footprint;
  const moved: PlacedObject[] = [];
  for (const o of Object.values(lot.objects))
    if (o.supportId === parent.id) {
      const d = db.objects[o.defId];
      if (!d) continue;
      const next = follows(poseOf(parent, fp), poseOf(target, fp), poseOf(o, d.footprint), fp);
      moved.push({ ...o, level: target.level, ...place(next, d.footprint, lot.width, lot.depth) });
    }
  return moved;
}
export function wallMount(lot: Lot, db: ContentDB, obj: PlacedObject, def: ObjectDef) {
  const p = poseOf(obj, def.footprint);
  const edges = boundaries(lot, obj.level, db);
  const steps = Math.max(2, Math.ceil((def.footprint.w * p.sx) / 0.08));
  for (let i = 0; i <= steps; i++) {
    const a = localToWorld(p, def.footprint, (def.footprint.w * i) / steps, 0);
    const hit = edges.find((e) => distance2(a, e.a, e.b) < 0.08 ** 2 && !e.opening && p.lift < e.wall.height);
    if (!hit) return false;
  }
  return true;
}
export function supported(q: Point[], o: PlacedObject, d: ObjectDef) {
  if (d.layer !== 'floor' || !d.surfaceHeight) return false;
  const fp = d.footprint,
    p = poseOf(o, fp);
  return q.every((v) => {
    const local = worldToLocal(p, fp, v);
    return local.x >= -EPS && local.z >= -EPS && local.x <= fp.w + EPS && local.z <= fp.d + EPS;
  });
}

function sweepOverlap(shape: Point[], p: Point, gap: number) {
  return (
    inside(p, shape) || shape.some((v, i) => distance2(p, v, shape[(i + 1) % shape.length]) < gap ** 2 - EPS)
  );
}
import { without, measured, floorShapes } from './surfaces';
export function fits(
  state: WorldState,
  db: ContentDB,
  lot: Lot,
  req: PlacementRequest,
  preview = false,
): PlacementResult {
  const def = db.objects[req.defId];
  const moving = req.ignoreObjectId ? lot.objects[req.ignoreObjectId] : undefined;
  const obj: PlacedObject = {
    id: moving?.id ?? '__placing__',
    defId: req.defId,
    level: req.level,
    x: req.x,
    z: req.z,
    rot: req.rot,
    pose: req.pose,
    ...(moving?.trim ? { trim: moving.trim } : {}),
    finishes: {},
    ownerHouseholdId: null,
    purchasePrice: 0,
    boughtAt: 0,
    condition: { dirt: 0, broken: false },
  };
  const tiles: Tile[] = [],
    warnings: string[] = [];
  const fail = (reason: string) => ({ ok: false, tiles, warnings, reasons: [reason] });
  if (!def || (req.pose && !validPose(req.pose))) return fail('Invalid furniture dimensions.');
  const level = req.level,
    fp = def.footprint;
  if (def.stair && obj.pose) {
    if (level + 1 >= MAX_LEVELS || (lot.basement && level + 2 >= MAX_LEVELS))
      return fail('There is no floor above for the stairs to reach.');
    if (obj.pose.lift !== 0 || obj.pose.sy !== 1 || Math.min(obj.pose.sx, obj.pose.sz) < 0.7)
      return fail('Keep a walkable stair width and the full storey height.');
    const well = footprint(obj, fp),
      geo = stairGeometry(obj, def)!;
    for (const o of Object.values(lot.objects)) {
      const d = db.objects[o.defId];
      if (o.level === level + 1 && o.id !== obj.id && d && shapes(o, d).some((q) => overlaps(well, q)))
        return fail('Clear the ' + d.name + ' on the floor above first.');
    }
    const upper = boundaries(lot, level + 1, db),
      lower = boundaries(lot, level, db);
    if (upper.some((e) => cuts(well, e.a, e.b)))
      return fail('A wall on the floor above runs through the stairwell.');
    if (wellShapes(lot, level + 1).some((q) => overlaps(well, q[0])) && !moving?.pose)
      return fail('There is already a stairwell here.');
    for (const u of Object.values(state.people)) {
      const q = u.location;
      if (q.kind === 'lot' && q.lotId === lot.id && q.level === level + 1 && sweepOverlap(well, q, BODY))
        return fail(u.firstName + ' is standing there.');
    }
    const test = { ...lot, objects: { ...lot.objects, [obj.id]: obj } };
    const bottom = buildNavGrid(test, db, level),
      top = buildNavGrid(test, db, level + 1);
    let usable = false;
    for (const h of geo.links) {
      const a = position(h.foot),
        b = position(h.head);
      if ([a, b].some((q) => q.x < BODY || q.z < BODY || q.x > lot.width - BODY || q.z > lot.depth - BODY))
        return fail('The stairs need space for both landings.');
      if (!bottom.space?.clear(a)) continue;
      if (lower.some((e) => !e.door && intersect(e.a, e.b, a, position(h.cells[0])))) continue;
      if (upper.some((e) => !e.door && intersect(e.a, e.b, b, position(h.cells.at(-1)!)))) continue;
      if (!top.space?.clear(b)) {
        if (top.space?.hit(b) !== '__void__') continue;
        warnings.push('The top of the stairs needs a floor above.');
      }
      usable = true;
    }
    if (!usable) return fail('Keep the stairs clear.');
  }
  const group = [obj, ...(moving ? carried(lot, db, moving, obj) : [])];
  const other = Object.values(lot.objects).filter(
    (o) => o.level === level && !group.some((x) => x.id === o.id),
  );
  const edges = boundaries(lot, level, db),
    holes = level > 0 ? stairHoles(lot, db, level) : new Set<string>();
  for (const o of group) {
    const d = db.objects[o.defId],
      q = footprint(o, d.footprint),
      polys = shapes(o, d);
    if (
      ['floor', 'rug'].includes(d.layer) &&
      polys.some((q) => crossesTier(lot, level, q) || slopeObstacles(lot, level).some((a) => overlaps(a, q)))
    )
      return fail('Keep the stairs clear.');
    if (o.pose && !validPose(o.pose)) return fail('Invalid furniture dimensions.');
    if (level > 0 && wellShapes(lot, level).some((cut) => polys.some((shape) => overlaps(shape, cut[0]))))
      return fail('The stairs open up there.');
    const cells = covered(q);
    if (o === obj) tiles.push(...cells);
    if (q.some((v) => v.x < -EPS || v.z < -EPS || v.x > lot.width + EPS || v.z > lot.depth + EPS))
      return fail('It does not fit on the lot.');
    if (
      !level &&
      poolsOf(lot).some((pool) => poolTiles(pool).some((t) => overlaps(q, corners(t.x, t.z, 1, 1))))
    )
      return fail('It would stand in the pool.');
    if (level > 0 && ['rug', 'floor'].includes(d.layer)) {
      if (cells.some((t) => holes.has(t.x + ',' + t.z))) return fail('The stairs open up there.');
      if (
        cells.some((t) => !lot.floors[tileKey(level, t.x, t.z)]) &&
        measured(
          without(
            polys.map((p) => [p]),
            floorShapes(lot, level, holes),
          ),
        ) > 1e-6
      )
        return fail('It needs floor under it.');
    }
    if (d.layer === 'wall' || d.needsWall) {
      if (!wallMount(lot, db, o, d)) return fail('It needs a wall behind it.');
    } else if (edges.some((e) => polys.some((poly) => cuts(poly, e.a, e.b))))
      return fail('A wall runs through it.');
    if (d.layer === 'surface') {
      const support = [...other, ...group].find(
        (base) => base !== o && db.objects[base.defId] && supported(q, base, db.objects[base.defId]),
      );
      if (!support) return fail('It needs a table, counter or other surface to stand on.');
      o.supportId = support.id;
    }
    for (const v of other) {
      const od = db.objects[v.defId];
      if (!od) {
        if (d.layer === 'floor' && overlaps(q, corners(v.x, v.z, 1, 1))) return fail('Occupied.');
        continue;
      }
      if (od.layer !== d.layer) continue;
      if (
        d.layer === 'wall' &&
        Math.abs(poseOf(v, od.footprint).angle - poseOf(o, d.footprint).angle) % 360 > 0.1
      )
        continue;
      if (shapes(v, od).some((a) => polys.some((b) => overlaps(a, b))))
        return fail('It overlaps the ' + od.name + '.');
    }
    if (!blocksMovement(d)) continue;
    const overlapsPoint = (p: Point, r = BODY) => polys.some((a) => sweepOverlap(a, p, r));
    if (lot.entry.level === level && overlapsPoint(position(lot.entry)))
      return fail('Keep the lot entry clear.');
    if (edges.some((e) => e.door && overlapsPoint(mix(e.a, e.b, 0.5), 0.36)))
      return fail('Keep doorways clear.');
    if (
      stairLinks(lot, db).some(
        (s) =>
          s.objectId !== o.id &&
          ((s.level === level && overlapsPoint(position(s.foot))) ||
            ((s.head.level ?? s.level + 1) === level && overlapsPoint(position(s.head)))),
      )
    )
      return fail('Keep the stairs clear.');
    for (const person of Object.values(state.people)) {
      const loc = person.location;
      if (loc.kind === 'lot' && loc.lotId === lot.id && loc.level === level && overlapsPoint(loc))
        return fail(person.firstName + ' is standing there.');
    }
  }
  const pass = {
    ok: true,
    tiles,
    warnings,
    reasons: [],
    ...(obj.supportId ? { supportId: obj.supportId } : {}),
  };
  if (preview) return pass;
  const next = { ...lot, objects: { ...lot.objects, ...Object.fromEntries(group.map((o) => [o.id, o])) } };
  const grid = buildNavGrid(next, db, level),
    seeds = levelSeeds(next, db, level);
  let before: NavGrid | undefined;
  function accessible(l: Lot, g: NavGrid, o: PlacedObject, report = false) {
    const d = db.objects[o.defId];
    if (!d) return true;
    const access = accessPoints({ grid: g, content: db, objectById: (id) => l.objects[id] }, o, d);
    if (!access) return true;
    if (report && access.tiles.length < access.total) warnings.push('Some of its sides cannot be used.');
    return (
      access.tiles.length > 0 &&
      (!seeds.length || seeds.some((start) => !!findPathGrid(g, start, access.tiles)))
    );
  }
  for (const o of group)
    if (!accessible(next, grid, o, true)) return fail('It cannot be reached from the lot entry.');
  if (blocksMovement(def)) {
    const test = (tiles: Tile[]) => seeds.some((start) => !!findPathGrid(grid, start, tiles));
    for (const landing of stairLinks(lot, db)) {
      if (landing.level !== level || !seeds.length || landing.objectId === obj.id) continue;
      if (
        !test([landing.foot]) &&
        seeds.some(
          (start) => !!findPathGrid((before ??= buildNavGrid(lot, db, level)), start, [landing.foot]),
        )
      )
        return fail('Keep the stairs clear.');
    }
    for (const v of other) {
      if (accessible(next, grid, v)) continue;
      if (accessible(lot, (before ??= buildNavGrid(lot, db, level)), v))
        return fail('It would block access to the ' + db.objects[v.defId].name + '.');
    }
  }
  return pass;
}
