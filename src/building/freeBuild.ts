import type { ContentDB } from '../content/types';
import type { LifeContext } from '../life/shared';
import { ok, fail } from '../life/shared';
import type { UndoableCommand, CommandContext } from '../core/commands';
import { newId, tileKey } from '../core/ids';
import { transact } from '../core/state';
import type { Lot, WorldState, Stroke, Inset, FinishRef, FinishPatch } from '../core/types';
import { chargeFor, saleValue } from './plans';
import { emit } from './commands';
import { defaultWallFinish, structurePrice, isValidWallHeight } from './buildPlans';
import { adoptRuns } from './roomShell';
import { faces } from '../world/free/faces';
import { computeRooms, roomArea, roomAtPoint, type Room } from '../world/rooms';
import { validLevel, syncLevels, levelSeeds, newLevelProblems, stairHoles } from '../world/levels';
import { buildNavGrid, findPathGrid } from '../world/navgrid';
import { accessPoints } from '../world/placement';
import { slopeObstacles } from '../world/free/steps';
import { wallMount } from '../world/free/fit';
import { shapes, position, exact } from '../world/free/pose';
import { BODY, SKIN } from '../world/free/space';
import { boundaries, type Boundary } from '../world/free/edges';
import {
  dist,
  dot,
  cross,
  sub,
  add,
  mix,
  near,
  distance2,
  inside,
  cuts,
  contains,
  intersect,
  flatten,
  lengthOf,
  closest,
  along,
  splitBezier,
  point,
  unit,
  left,
  mul,
  clamp,
  EPS,
  type Point,
} from '../world/free/math';

type Edit =
  | { op: 'draw'; paths: Point[][]; height?: number; finish?: FinishRef }
  | { op: 'reshape'; id: string; points: Point[]; height?: number; weld?: boolean }
  | { op: 'divide'; id: string; at: number }
  | { op: 'remove'; id: string; opening?: string }
  | {
      op: 'inset';
      id: string;
      at: number;
      defId: string;
      width: number;
      opening?: string;
      flip?: boolean;
      access?: number;
      guestKey?: string;
    }
  | { op: 'coat'; id: string; side: 'a' | 'b' | 'both'; finish: FinishRef }
  | { op: 'slab'; points: Point[]; finish?: FinishRef }
  | { op: 'floor'; at: Point; finish?: FinishRef; ceiling?: string };
export type FreeBuild = { kind: 'freeBuild'; level: number } & Edit;
type RecordSet = Pick<Lot, 'strokes' | 'patches' | 'walls' | 'openings' | 'roofs'>;
interface Draft {
  ok: true;
  cost: number;
  metres: number;
  area: number;
  nextId: number;
  next: RecordSet;
  changed: Stroke[];
}
export type Estimate = Draft | { ok: false; reason: string };

export function allowedFinish(db: ContentDB, f: FinishRef, kind: 'floor' | 'wall') {
  const d = (kind === 'wall' ? db.wallDesigns : db.floorDesigns)[f?.designId];
  return (
    !!d &&
    Array.isArray(d.palettes) &&
    d.palettes.some((p) => p.id === f.paletteId) &&
    (f.tint === undefined || /^#[a-f0-9]{6}$/i.test(f.tint)) &&
    (f.pattern === undefined || ['wood', 'plain', 'tile', 'stripe', 'brick', 'panel'].includes(f.pattern))
  );
}
export function lineSane(points: Point[], lot: Pick<Lot, 'width' | 'depth'>) {
  const limit = Math.max(lot.width, lot.depth) * 3;
  if (
    !Array.isArray(points) ||
    points.length < 2 ||
    points.length > 4 ||
    points.some((p) => !p || ![p.x, p.z].every((n) => Number.isFinite(n) && Math.abs(n) <= limit))
  )
    return false;
  if (dist(points[0], points.at(-1)!) < 0.1) return false;
  const path = flatten(points);
  return (
    path.length > 0 &&
    path.every((e) =>
      [e.a, e.b].every((v) => v.x >= -EPS && v.z >= -EPS && v.x <= lot.width + EPS && v.z <= lot.depth + EPS),
    )
  );
}
export function saneInsets(db: ContentDB, w: Stroke) {
  const length = lengthOf(flatten(w.points));
  let end = 0;
  if (!Array.isArray(w.insets) || w.insets.length > 128) return false;
  for (const o of [...w.insets].sort((a, b) => a.at - b.at)) {
    const d = db.openings[o.defId];
    if (
      !d ||
      !Number.isFinite(o.width) ||
      !Number.isFinite(o.at) ||
      o.width < (d.kind === 'door' ? 0.55 : 0.25) ||
      o.width > 6 ||
      o.at - o.width / 2 < end - EPS ||
      o.at + o.width / 2 > length + EPS ||
      d.height + d.sill > w.height + EPS ||
      (o.access !== undefined && ![0, 1, 2, 3].includes(o.access))
    )
      return false;
    end = o.at + o.width / 2 + 0.06;
  }
  return true;
}
export { roomKey, patchFor } from '../world/free/surfaces';
import { refitCovers } from './roofPieces';
import { paintSurface, rebind, without, holeShapes } from '../world/free/surfaces';
/** Returns the nearest endpoint, intersection or point on an existing line.
 * Snapping is to the same adaptive path used to build the topology. */
export function snapPoint(lot: Lot, level: number, p: Point, r: number, exclude?: string) {
  let best = r,
    target = p,
    priority = 0;
  const edges = boundaries(lot, level).filter(
    (e) => e.wall.id !== exclude && distance2(p, e.a, e.b) <= r * r,
  );
  function consider(q: Point, k: number) {
    const d = dist(q, p);
    if (d <= r && (k > priority || (k === priority && d < best))) {
      target = q;
      priority = k;
      best = d;
    }
  }
  for (const [i, e] of edges.entries()) {
    const v = sub(e.b, e.a);
    consider(mix(e.a, e.b, clamp(dot(sub(p, e.a), v) / (dot(v, v) || 1))), 1);
    if ('points' in e.wall) {
      consider(e.wall.points[0], 3);
      consider(e.wall.points.at(-1)!, 3);
    } else {
      consider(e.a, 3);
      consider(e.b, 3);
    }
    for (let j = 0; j < i; j++) {
      const other = edges[j];
      if (other.wall === e.wall) continue;
      const hit = intersect(e.a, e.b, other.a, other.b);
      if (hit) consider(hit.p, 3);
    }
  }
  return point(target.x, target.z);
}

function price(w: Stroke) {
  return Math.round(structurePrice(w.height) * lengthOf(flatten(w.points)));
}
const total = (s: WorldState, w: Stroke) =>
  saleValue(s, w) + w.insets.reduce((n, o) => n + saleValue(s, o), 0);
const pt = (p: Point) => point(p.x, p.z);
function moved(w: Stroke, points: Point[], height = w.height) {
  const ratio = lengthOf(flatten(points)) / lengthOf(flatten(w.points));
  return { ...w, height, points: points.map(pt), insets: w.insets.map((o) => ({ ...o, at: o.at * ratio })) };
}

export function estimate(s: WorldState, db: ContentDB, a: FreeBuild, thorough = false): Estimate {
  let lot = s.lots[s.activeLotId];
  const level = a.level,
    hh = s.households[s.activeHouseholdId];
  if (!lot || !hh || !validLevel(level)) return fail('Invalid level.');
  const counter = { nextId: s.nextId };
  if (
    'id' in a &&
    Object.keys(lot.walls).length &&
    (lot.walls[a.id] || (a.op === 'reshape' && a.weld !== false))
  ) {
    const adopted = adoptRuns(lot, db, a.id, a.op === 'reshape' && a.weld !== false, counter);
    if (adopted) {
      lot = adopted.copy;
      a = { ...a, id: adopted.selected };
    }
  }
  const strokes = { ...lot.strokes };
  let patches = lot.patches ?? [];
  const changed: Stroke[] = [];
  const put = (w: Stroke) => {
    strokes[w.id] = w;
    changed.push(w);
  };
  let cost = 0,
    area = 0,
    metres = 0;
  const invalid = () => fail('Choose a wall on this floor.');
  const now = s.clock.minutes;
  const replacement = (w: Stroke, n: Stroke) => {
    const delta = price(n) - price(w);
    // Refund only the paid proportion of a shortened wall. A sandbox edit
    // can neither mint money now nor increase the later demolition value.
    const change =
      delta >= 0
        ? chargeFor(s, delta)
        : -Math.min(w.purchasePrice, Math.round((-delta * w.purchasePrice) / Math.max(1, price(w))));
    cost += change >= 0 ? change : -saleValue(s, { purchasePrice: -change, boughtAt: w.boughtAt });
    n.purchasePrice = w.purchasePrice + change;
    put(n);
  };
  if (a.op === 'draw') {
    const finish = a.finish ?? defaultWallFinish(db),
      height = a.height ?? 2.8;
    if (!finish || !allowedFinish(db, finish, 'wall') || !isValidWallHeight(height))
      return fail('Invalid wall finish or height.');
    if (!Array.isArray(a.paths) || !a.paths.length || a.paths.length > 256) return fail('Draw a wall first.');
    for (const path of a.paths) {
      if (!lineSane(path, lot)) return fail('Keep the wall inside the lot.');
      const w: Stroke = {
        id: newId(counter, 'stroke'),
        level,
        points: path.map(pt),
        height,
        sideA: { ...finish },
        sideB: { ...finish },
        insets: [],
        purchasePrice: 0,
        boughtAt: now,
      };
      w.purchasePrice = chargeFor(s, price(w));
      cost += w.purchasePrice;
      put(w);
    }
  } else if (a.op === 'slab') {
    const path = a.points;
    if (!Array.isArray(path) || path.length < 3 || path.length > 256)
      return fail('Choose at least three corners.');
    if (a.finish && !allowedFinish(db, a.finish, 'floor')) return fail('Invalid floor finish.');
    for (const [i, p] of path.entries()) {
      const b = path[(i + 1) % path.length];
      if (!lineSane([p, b], lot)) return fail('Keep the outline inside the lot.');
      for (let j = 0; j < i - 1; j++) {
        if (i === path.length - 1 && !j) continue;
        if (intersect(p, b, path[j], path[j + 1])) return fail('The outline crosses itself.');
      }
    }
    const region = level > 0 ? without([[path]], holeShapes(stairHoles(lot, db, level))) : [[path]];
    const result = paintSurface(lot, level, region, 'finish', a.finish);
    area = result.area;
    if (area < 0.002) return fail('Choose a larger area.');
    patches = result.patches;
    if (a.finish)
      cost = chargeFor(s, Math.round(db.floorDesigns[a.finish.designId].price * result.chargedArea));
  } else if (a.op === 'floor') {
    const room = roomAtPoint(faces(lot, level), a.at);
    if (!room || room.outdoor || !room.rings) return fail('Select a closed room.');
    if (a.finish && !allowedFinish(db, a.finish, 'floor')) return fail('Invalid floor finish.');
    if (a.ceiling !== undefined && a.ceiling !== '' && !/^#[a-f0-9]{6}$/i.test(a.ceiling))
      return fail('Choose a ceiling colour.');
    if (!a.finish && a.ceiling === undefined && level > 0) return fail('Keep the upper floor supported.');
    const region = level > 0 ? without([room.rings], holeShapes(stairHoles(lot, db, level))) : [room.rings];
    const result = paintSurface(
      lot,
      level,
      region,
      a.ceiling !== undefined ? 'ceiling' : 'finish',
      a.ceiling ?? a.finish,
      room,
    );
    area = result.area;
    patches = result.patches;
    if (a.finish)
      cost = chargeFor(s, Math.round(db.floorDesigns[a.finish.designId].price * result.chargedArea));
  } else {
    const w = strokes[a.id];
    if (!w || w.level !== level) return invalid();
    if (a.op === 'remove') {
      if (a.opening) {
        const op = w.insets.find((o) => o.id === a.opening);
        if (!op) return invalid();
        cost = -saleValue(s, op);
        put({ ...w, insets: w.insets.filter((o) => o !== op) });
      } else {
        cost = -total(s, w);
        delete strokes[w.id];
        metres = lengthOf(flatten(w.points));
      }
    } else if (a.op === 'coat') {
      if (!allowedFinish(db, a.finish, 'wall')) return fail('Invalid wall finish.');
      const patch = { ...w };
      for (const side of ['a', 'b'] as const)
        if (a.side === 'both' || a.side === side) {
          const key = side === 'a' ? 'sideA' : 'sideB';
          if (JSON.stringify(w[key]) !== JSON.stringify(a.finish)) {
            patch[key] = { ...a.finish };
            cost += chargeFor(
              s,
              Math.round(db.wallDesigns[a.finish.designId].price * lengthOf(flatten(w.points))),
            );
          }
        }
      put(patch);
    } else if (a.op === 'reshape') {
      if (!lineSane(a.points, lot) || !isValidWallHeight(a.height ?? w.height))
        return fail('Keep the wall inside the lot.');
      replacement(w, moved(w, a.points, a.height));
      if (a.weld !== false)
        for (const other of Object.values(lot.strokes ?? {})) {
          if (other.level !== level || other === w) continue;
          let update = false;
          const points = other.points.map((p, i) => {
            if (i && i !== other.points.length - 1) return p;
            for (const j of [0, -1])
              if (near(p, w.points.at(j)!) && !near(p, a.points.at(j)!)) {
                update = true;
                return a.points.at(j)!;
              }
            return p;
          });
          if (update) {
            if (!lineSane(points, lot)) return fail('The connected wall would be too short.');
            replacement(other, moved(other, points));
          }
        }
    } else if (a.op === 'divide') {
      const path = flatten(w.points),
        length = lengthOf(path),
        at = a.at;
      if (
        !Number.isFinite(at) ||
        at < 0.1 ||
        at > length - 0.1 ||
        w.insets.some((o) => Math.abs(o.at - at) < o.width / 2)
      )
        return fail('Split beside the opening.');
      const { t } = along(path, at),
        [left, right] = splitBezier(w.points, t);
      const paid = Math.round((w.purchasePrice * at) / length);
      put({ ...w, points: left, purchasePrice: paid, insets: w.insets.filter((o) => o.at < at) });
      put({
        ...w,
        id: newId(counter, 'stroke'),
        points: right,
        purchasePrice: w.purchasePrice - paid,
        insets: w.insets.filter((o) => o.at > at).map((o) => ({ ...o, at: o.at - at })),
      });
    } else if (a.op === 'inset') {
      const d = db.openings[a.defId],
        old = w.insets.find((o) => o.id === a.opening);
      if (!d || (a.opening && !old)) return invalid();
      const reusing = old && old.defId === a.defId;
      const paid = reusing
        ? old.purchasePrice
        : chargeFor(s, Math.round((d.price * a.width) / Math.max(1, d.width)));
      const op: Inset = {
        id: old?.id ?? newId(counter, 'opn'),
        defId: a.defId,
        at: a.at,
        width: a.width,
        flip: !!a.flip,
        access: a.access ?? 0,
        purchasePrice: paid,
        boughtAt: reusing ? old.boughtAt : now,
        ...(a.guestKey ? { guestKey: a.guestKey } : {}),
      };
      if (!reusing) cost = paid - (old ? saleValue(s, old) : 0);
      else if (Math.abs(old.width - a.width) > EPS) {
        const diff = chargeFor(s, Math.round((d.price * (a.width - old.width)) / Math.max(1, d.width)));
        cost = diff > 0 ? diff : -Math.min(old.purchasePrice, -diff);
        op.purchasePrice += cost;
      }
      put({ ...w, insets: [...w.insets.filter((o) => o !== old), op].sort((a, b) => a.at - b.at) });
    } else return invalid();
  }
  if (!Number.isSafeInteger(cost) || (cost > hh.funds && cost > 0))
    return fail('Not enough household funds.');
  for (const w of changed) {
    if (!lineSane(w.points, lot)) return fail('Keep the wall inside the lot.');
    if (!saneInsets(db, w)) return fail('The opening does not fit.');
    metres += lengthOf(flatten(w.points));
  }
  const next: Lot = { ...lot, strokes, patches };
  syncLevels(next);
  if (thorough && ['reshape', 'divide', 'draw', 'remove'].includes(a.op) && patches.length) {
    patches = next.patches = rebind(patches, computeRooms(next, level), level);
  }
  if (a.op === 'reshape' && Object.values(lot.roofs ?? {}).some((r) => r.level === level)) {
    const job = { s, db, lot, next, cost };
    const issue = refitCovers(job, level, faces(lot, level), faces(next, level));
    if (issue) return fail(issue);
    cost = job.cost;
    if (!Number.isSafeInteger(cost) || cost > Math.max(0, hh.funds))
      return fail('Not enough household funds.');
  }
  if (a.op !== 'coat') {
    const reason = conflict(s, db, lot, next, level, changed, thorough);
    if (reason) return fail(reason);
  }
  return {
    ok: true,
    cost,
    metres,
    area,
    changed,
    nextId: counter.nextId,
    next: { strokes, patches, walls: lot.walls, openings: lot.openings, roofs: next.roofs },
  };
}

function coincident(a: Boundary, b: Boundary) {
  const v = unit(sub(a.b, a.a));
  if (Math.abs(cross(v, sub(b.a, a.a))) > EPS || Math.abs(cross(v, sub(b.b, a.a))) > EPS) return false;
  const s = dot(v, sub(b.a, a.a)),
    t = dot(v, sub(b.b, a.a));
  return Math.max(0, Math.min(s, t)) < Math.min(dist(a.a, a.b), Math.max(s, t)) - EPS;
}
export function conflict(
  s: WorldState,
  db: ContentDB,
  lot: Lot,
  next: Lot,
  level: number,
  changed: Stroke[],
  thorough: boolean,
) {
  const ids = new Set(changed.map((w) => w.id)),
    edges = boundaries(next, level, db);
  const fresh = edges.filter((e) => ids.has(e.wall.id));
  const objects = Object.values(next.objects).filter((o) => o.level === level && db.objects[o.defId]);
  const people = Object.values(s.people).filter(
    (p) => p.location.kind === 'lot' && p.location.lotId === lot.id && p.location.level === level,
  );
  const stairwell = level > 0 ? stairHoles(next, db, level) : new Set();
  for (const w of changed) {
    const path = flatten(w.points);
    for (let i = 0; i < path.length; i++) {
      const a = path[i];
      for (let j = 0; j < i - 1; j++)
        if (intersect(a.a, a.b, path[j].a, path[j].b)) return 'The curve crosses itself.';
    }
  }
  for (const edge of fresh) {
    const { a, b } = edge;
    for (const other of edges) {
      if (edge === other || edge.wall === other.wall) continue;
      if (coincident(edge, other)) return 'A wall is already there.';
      if (!edge.opening && !other.opening) continue;
      const hit = intersect(a, b, other.a, other.b);
      if (
        hit &&
        [edge, other].some((e) => {
          if (!e.opening) return false;
          if ('at' in e.opening) {
            const s = e.start + dist(e.a, hit.p);
            return Math.abs(s - e.opening.at) < e.opening.width * 0.5 - EPS;
          }
          return !near(hit.p, e.a) && !near(hit.p, e.b);
        })
      )
        return 'Keep the opening clear.';
    }
    for (const p of people) {
      const q = p.location;
      if (q.kind === 'lot' && !edge.door && distance2(q, a, b) < (BODY + SKIN) ** 2)
        return p.firstName + ' is standing there.';
    }
    if (level === lot.entry.level && !edge.door && distance2(position(lot.entry), a, b) < (BODY + SKIN) ** 2)
      return 'Keep the lot entry clear.';
    if (level > 0) {
      const n = left(unit(sub(b, a)));
      for (let j = 0, k = Math.ceil(dist(a, b) / 0.12); j <= k; j++) {
        const p = mix(a, b, j / k);
        if (
          ![1, -1].some((sign) => {
            const q = add(p, mul(n, 0.025 * sign)),
              x = Math.floor(q.x),
              z = Math.floor(q.z);
            return (
              !stairwell.has(x + ',' + z) &&
              (next.floors[tileKey(level, x, z)] ||
                next.patches?.some((f) => f.level === level && f.finish && contains(f.rings, q)))
            );
          })
        )
          return 'It needs floor under it.';
      }
    }
  }
  for (const o of objects) {
    const d = db.objects[o.defId];
    if (d.layer === 'wall' || d.needsWall) {
      if (!wallMount(next, db, o, d) && (!lot.objects[o.id] || wallMount(lot, db, lot.objects[o.id], d)))
        return 'Move the ' + d.name + ' off this wall first.';
      if (d.layer === 'wall') continue;
    }
    for (const poly of shapes(o, d))
      if (fresh.some((e) => cuts(poly, e.a, e.b))) return 'A wall would cross the ' + d.name + '.';
  }
  if (!thorough) return;
  if (fresh.some((e) => !e.door && slopeObstacles(next, level).some((poly) => cuts(poly, e.a, e.b))))
    return 'Keep the stairs clear.';
  const issues = newLevelProblems(lot, next, db);
  if (issues.length) return issues[0].text;
  const after = buildNavGrid(next, db, level),
    seeds = levelSeeds(next, db, level);
  if (after.space) {
    for (const w of changed)
      for (const o of w.insets)
        if (db.openings[o.defId]?.kind === 'door') {
          const { p, dir } = along(flatten(w.points), o.at);
          const normal = mul(left(dir), 0.38);
          if (!after.space.clear(add(p, normal), sub(p, normal))) return 'Keep doorways clear.';
        }
  }
  if (level > 0)
    for (const p of people) {
      const q = p.location;
      if (
        q.kind === 'lot' &&
        !q.rise &&
        q.posture !== 'seated' &&
        q.posture !== 'lying' &&
        after.space?.hit(q) === '__void__'
      )
        return p.firstName + ' needs a floor.';
    }
  if (!seeds.length) return;
  const before = buildNavGrid(lot, db, level);
  const reachable = (g: typeof before, targets: ReturnType<typeof exact>[]) =>
    seeds.some((start) => !!findPathGrid(g, start, targets));
  for (const p of people) {
    const q = p.location;
    if (q.kind !== 'lot' || q.rise || q.posture === 'seated' || q.posture === 'lying') continue;
    if (!reachable(after, [exact(q)]) && reachable(before, [exact(q)]))
      return p.firstName + ' needs a way out.';
  }
  for (const o of objects) {
    const points = (g: typeof before, l: Lot) =>
      accessPoints(
        { grid: g, content: db, objectById: (id) => l.objects[id] },
        l.objects[o.id],
        db.objects[o.defId],
      );
    const now = points(after, next);
    if (!now || reachable(after, now.tiles)) continue;
    const old = lot.objects[o.id] && points(before, lot);
    if (!old || reachable(before, old.tiles))
      return 'Add a door to reach the ' + db.objects[o.defId].name + '.';
  }
}

export function freeBuild(c: LifeContext, a: FreeBuild) {
  const s = c.s,
    hh = s.activeHouseholdId,
    lot = s.lots[s.activeLotId];
  if (
    !c.build ||
    !(
      s.households[hh].homeLotId === lot.id ||
      lot.buildSiteFor === hh ||
      s.journal?.arc.cafes[hh]?.some((v) => v.lot === lot.id)
    )
  )
    return fail('Choose your home or building site.');
  const result = estimate(s, c.db, a, true);
  if (!result.ok) return result;
  const before: RecordSet = {
    strokes: lot.strokes,
    patches: lot.patches,
    walls: lot.walls,
    openings: lot.openings,
    roofs: lot.roofs,
  };
  const set = (ctx: CommandContext, r: RecordSet) => {
    const l = ctx.state.lots[lot.id];
    l.walls = r.walls;
    l.openings = r.openings;
    if (r.roofs) l.roofs = r.roofs;
    else delete l.roofs;
    if (r.strokes && (r === before || Object.keys(r.strokes).length)) l.strokes = r.strokes;
    else delete l.strokes;
    if (r.patches && (r === before || r.patches.length)) l.patches = r.patches;
    else delete l.patches;
    syncLevels(l);
    emit(ctx, l.id, 'all');
  };
  let charged = 0;
  const apply: UndoableCommand['apply'] = (ctx) => {
    const world = ctx.state,
      prior = world.households[hh].funds;
    if (!world.lots[lot.id]) return fail('Unknown lot.');
    if (result.cost) {
      const pay = transact(
        world,
        ctx.events,
        hh,
        -result.cost,
        result.cost < 0 ? 'sale' : 'build',
        'Free building',
      );
      if (!pay.ok) return pay;
    }
    charged = prior - world.households[hh].funds;
    world.nextId = Math.max(world.nextId, result.nextId);
    set(ctx, result.next);
    return ok;
  };
  return c.build({
    label: 'Free building',
    apply,
    reapply: apply,
    revert(ctx) {
      set(ctx, before);
      if (charged)
        transact(ctx.state, ctx.events, hh, charged, charged > 0 ? 'refund' : 'sale', 'Undo construction', {
          allowDebt: true,
        });
      charged = 0;
    },
  });
}
