// A room may use only part of a Bezier, share a party wall, straddle an
// old tile wall, or have a courtyard. Extract each interval exactly once.
import type { ContentDB } from '../content/types';
import type { Inset, Lot, Opening, Stroke, WorldState } from '../core/types';
import type { Room } from '../world/rooms';
import { newId } from '../core/ids';
import { openingEdgeKeys, openingsByWall } from '../world/walls';
import { boundaries, type Boundary } from '../world/free/edges';
import {
  flatten,
  lengthOf,
  splitBezier,
  along,
  closest,
  dist,
  EPS,
  near,
  type Point,
} from '../world/free/math';
import { lineSane, saneInsets } from './freeBuild';
import { structurePrice } from './buildPlans';
import { chargeFor, saleValue } from './plans';
import { fail } from '../life/shared';

export type Counter = Pick<WorldState, 'nextId'>;
export type Piece = { stroke: Stroke; shared: boolean; chosen: boolean };
type Source = { original: Stroke; keys: string[]; legacy: boolean; pieces: Piece[]; opening?: Opening };
type Span = { wallId: string; start: number; end: number };
export function sliceStroke(w: Stroke, start: number, end: number): Stroke {
  const path = flatten(w.points),
    len = lengthOf(path);
  if (start < EPS && end >= len - EPS) return { ...w };
  const a = along(path, start),
    b = along(path, end);
  const points = splitBezier(splitBezier(w.points, a.t)[1], (b.t - a.t) / (1 - a.t))[0];
  points[0] = a.p;
  points[points.length - 1] = b.p;
  const factor = lengthOf(flatten(points)) / (end - start);
  const portion = (s: number) => Math.round((w.purchasePrice * s) / len);
  return {
    ...w,
    points,
    purchasePrice: portion(end) - portion(start),
    insets: w.insets
      .filter((o) => o.at >= start && o.at < end)
      .map((o) => ({ ...o, at: (o.at - start) * factor })),
  };
}

// Legacy sections spanning a double door must be converted as one unit.
export function continuousWall(
  lot: Lot,
  id: string,
  edges: Map<string, Boundary>,
  byWall: Record<string, Opening>,
  db: ContentDB,
) {
  const free = lot.strokes?.[id];
  if (free) return { w: free, keys: [id], offsets: [0], opening: undefined, legacy: false };
  const opening = byWall[id],
    keys = opening ? openingEdgeKeys(opening) : [id];
  const first = edges.get(keys[0]);
  if (!first) return;
  const insets: Inset[] = [],
    offsets: number[] = [];
  let purchasePrice = 0,
    end = first.a,
    length = 0,
    boughtAt = 0;
  for (const k of keys) {
    const e = edges.get(k);
    if (!e || !near(end, e.a) || e.wall.height !== first.wall.height) return;
    offsets.push(length);
    purchasePrice += e.wall.purchasePrice ?? 0;
    boughtAt = Math.max(boughtAt, e.wall.boughtAt ?? 0);
    length += e.end;
    end = e.b;
  }
  if (Math.abs(length - dist(first.a, end)) > EPS) return;
  if (opening) {
    const { span, wallId, ...rest } = opening;
    insets.push({
      ...rest,
      flip: first.side === 'b' ? rest.flip : !rest.flip,
      boughtAt: opening.boughtAt ?? 0,
      width: Math.min(length, db.openings[opening.defId].width || length),
      at: length * 0.5,
    });
  }
  const { sideA, sideB, level, height } = first.wall;
  const w: Stroke = {
    id,
    level,
    height,
    points: [first.a, end],
    purchasePrice,
    boughtAt,
    sideA: first.side === 'b' ? sideA : sideB,
    sideB: first.side === 'b' ? sideB : sideA,
    insets,
  };
  return { w, keys, offsets, legacy: true, opening };
}
function intervals(spans: Span[], keys: string[], offsets: number[]) {
  return spans.flatMap((s) => {
    const i = keys.indexOf(s.wallId);
    return i < 0 ? [] : [{ start: s.start + offsets[i], end: s.end + offsets[i] }];
  });
}
export function splitShell(lot: Lot, room: Room, all: Room[], db: ContentDB) {
  const result: Source[] = [],
    seen = new Set<string>();
  const legacy = new Map(
    boundaries(lot, room.level)
      .filter((e) => !('points' in e.wall))
      .map((e) => [e.wall.id, e]),
  );
  const openings = openingsByWall(lot);
  const adjacent = all.filter((r) => !r.outdoor && r !== room).flatMap((r) => r.spans ?? []);
  const has = (spans: Span[] | { start: number; end: number }[], s: number) =>
    spans.some((t) => t.start <= s + EPS && t.end >= s - EPS);
  for (const side of room.sides) {
    if (seen.has(side.wallId)) continue;
    const source = continuousWall(lot, side.wallId, legacy, openings, db);
    if (!source) return fail('Separate the opening from the corner first.');
    const { w, keys, offsets, opening } = source;
    keys.forEach((id) => seen.add(id));
    const selected = intervals(room.spans ?? [], keys, offsets),
      others = intervals(adjacent, keys, offsets);
    const len = lengthOf(flatten(w.points));
    const marks = [0, len, ...[...selected, ...others].flatMap((a) => [a.start, a.end])].sort(
      (a, b) => a - b,
    );
    const ranges: { start: number; end: number; shared: boolean; chosen: boolean }[] = [];
    for (let i = 1; i < marks.length; i++) {
      const start = Math.max(marks[i - 1], 0),
        end = Math.min(marks[i], len);
      if (end - start < EPS) continue;
      const s = (start + end) / 2,
        chosen = has(selected, s),
        shared = chosen && has(others, s),
        last = ranges.at(-1);
      if (last && last.shared === shared && last.chosen === chosen) last.end = end;
      else ranges.push({ start, end, shared, chosen });
    }
    const pieces: Piece[] = [];
    for (const { start, end, chosen, shared } of ranges) {
      if (w.insets.some((o) => [start, end].some((t) => Math.abs(o.at - t) < o.width / 2 - EPS)))
        return fail('Keep the whole opening in one room.');
      const stroke = sliceStroke(w, start, end);
      pieces.push({ stroke, chosen, shared });
    }
    result.push({ original: w, keys, opening, legacy: source.legacy, pieces });
  }
  return { ok: true as const, sources: result };
}

export function remakeShell(
  s: WorldState,
  db: ContentDB,
  next: Lot,
  sources: Source[],
  counter: Counter,
  copy: boolean,
  reflect: boolean,
  scaleWidths: boolean,
  map: (p: Point) => Point,
) {
  const changed: Stroke[] = [],
    keep: Stroke[] = [],
    outputs: { w: Stroke; buy: boolean; old: Stroke }[] = [];
  const strokes = next.strokes ?? (next.strokes = {});
  const time = s.clock.minutes;

  let cost = 0;
  for (const source of sources) {
    const { original, keys, opening, pieces, legacy } = source;
    const keepAll = copy || pieces.every((r) => !r.chosen || r.shared);
    let reuse = !keepAll && !legacy;
    function id(retain: boolean) {
      if (retain && reuse) {
        reuse = false;
        return original.id;
      }
      return newId(counter, 'stroke');
    }
    if (!keepAll) {
      if (legacy) {
        for (const k of keys) delete next.walls[k];
        if (opening) delete next.openings[opening.id];
      } else delete strokes[original.id];
      for (const q of pieces) if (!q.chosen || q.shared) keep.push({ ...q.stroke, id: id(true) });
    }
    for (const { chosen, shared, stroke: old } of pieces) {
      if (!chosen) continue;
      const buy = copy || shared;
      const points = old.points.map(map),
        path = flatten(points),
        prev = flatten(old.points);
      if (!lineSane(points, next)) return fail('Keep the wall inside the lot.');
      // Project each jamb in curve space. A non-uniform stretch does not scale
      // the entire arc by one constant length.
      const here = (at: number) => closest(path, map(along(prev, at).p)).at;
      const insets = old.insets.map((o) => {
        const width = scaleWidths ? here(o.at + o.width / 2) - here(o.at - o.width / 2) : o.width;
        const at = scaleWidths ? (here(o.at + o.width / 2) + here(o.at - o.width / 2)) * 0.5 : here(o.at);
        return { ...o, id: buy ? newId(counter, 'opn') : o.id, at, width, flip: reflect ? !o.flip : o.flip };
      });
      const w = {
        ...old,
        id: id(!buy),
        points,
        insets,
        sideA: reflect ? old.sideB : old.sideA,
        sideB: reflect ? old.sideA : old.sideB,
      };
      outputs.push({ w, buy, old });
    }
  }
  for (const w of keep) {
    if (!lineSane(w.points, next) || !saneInsets(db, w))
      return fail('Move the corner away from the opening.');
    strokes[w.id] = w;
  }
  const edges = boundaries(next, sources[0].original.level);
  for (const { w, buy, old } of outputs) {
    if (!saneInsets(db, w)) return fail('Make space for the openings.');
    // Reusing a party wall in place must not bill or install a second wall.
    const oldMate = edges.find(
      (e) =>
        e.wall.height === w.height &&
        ('points' in e.wall
          ? e.wall.points.length === w.points.length &&
            e.start === 0 &&
            [e.wall.points, e.wall.points.slice().reverse()].some((l) =>
              l.every((p, i) => near(p, w.points[i], 0.00001)),
            )
          : w.points.length === 2 &&
            ((near(w.points[0], e.a) && near(w.points[1], e.b)) ||
              (near(w.points[0], e.b) && near(w.points[1], e.a)))),
    );
    if (oldMate) {
      if (!buy) return fail('A wall is already there.');
      if (
        w.insets.length &&
        !w.insets.every(
          (o) =>
            oldMate.wall.id === old.id ||
            ('points' in oldMate.wall
              ? oldMate.wall.insets.some((q) => q.defId === o.defId && Math.abs(q.at - o.at) < 0.01)
              : openingsByWall(next)[oldMate.wall.id]?.defId === o.defId),
        )
      )
        return fail('Align the openings in the shared wall.');
      continue;
    }
    const paid = (
      before: { purchasePrice: number; boughtAt: number },
      oldPrice: number,
      newPrice: number,
    ) => {
      const charge = buy
        ? chargeFor(s, newPrice)
        : newPrice >= oldPrice
          ? chargeFor(s, newPrice - oldPrice)
          : -Math.round((before.purchasePrice * (oldPrice - newPrice)) / Math.max(oldPrice, 1));
      cost += charge >= 0 ? charge : -saleValue(s, { purchasePrice: -charge, boughtAt: before.boughtAt });
      return {
        purchasePrice: (buy ? 0 : before.purchasePrice) + charge,
        boughtAt: buy ? time : before.boughtAt,
      };
    };
    const value = (n: Stroke) => Math.round(lengthOf(flatten(n.points)) * structurePrice(n.height));
    Object.assign(w, paid(old, value(old), value(w)));
    for (const [i, o] of w.insets.entries()) {
      const d = db.openings[o.defId],
        price = (n: number) => Math.round((n * d.price) / Math.max(1, d.width));
      Object.assign(o, paid(old.insets[i], price(old.insets[i].width), price(o.width)));
    }
    strokes[w.id] = w;
    changed.push(w);
  }
  return { ok: true as const, cost, changed };
}

// Offer the complete straight run under the pointer. A junction or a
// finish change ends a run, so bending a wall need not alter another room.
export function gridRuns(lot: Lot, level: number, db: ContentDB) {
  const edges = boundaries(lot, level),
    grid = new Map(edges.filter((e) => !('points' in e.wall)).map((e) => [e.wall.id, e]));
  const join = new Map<string, number>(),
    key = (p: Point) => Math.round(p.x * 1e6) + ',' + Math.round(p.z * 1e6);
  for (const e of edges) for (const p of [e.a, e.b]) join.set(key(p), (join.get(key(p)) ?? 0) + 1);
  const byWall = openingsByWall(lot),
    seen = new Set<string>();
  const runs: { w: Stroke; keys: string[] }[] = [];
  for (const id of grid.keys()) {
    if (seen.has(id)) continue;
    const source = continuousWall(lot, id, grid, byWall, db);
    if (!source) continue;
    source.keys.forEach((k) => seen.add(k));
    runs.push({ w: source.w, keys: source.keys });
  }
  const start = new Map(runs.map((r) => [key(r.w.points[0]), r])),
    end = new Map(runs.map((r) => [key(r.w.points[1]), r]));
  const match = (a: Stroke, b: Stroke) => {
    const [u, v] = a.points,
      q = b.points[1];
    return (
      join.get(key(v)) === 2 &&
      a.height === b.height &&
      JSON.stringify(a.sideA) === JSON.stringify(b.sideA) &&
      JSON.stringify(a.sideB) === JSON.stringify(b.sideB) &&
      Math.abs(dist(u, v) + dist(v, q) - dist(u, q)) < EPS
    );
  };
  const consumed = new Set<Stroke>(),
    result: typeof runs = [];
  for (const r of runs) {
    if (consumed.has(r.w)) continue;
    let first = r,
      t = end.get(key(r.w.points[0]));
    while (t && match(t.w, first.w) && !consumed.has(t.w)) {
      first = t;
      t = end.get(key(t.w.points[0]));
    }
    const w = { ...first.w },
      keys = first.keys.slice();
    consumed.add(first.w);
    let other = start.get(key(w.points[1]));
    while (other && !consumed.has(other.w) && match(w, other.w)) {
      const q = other.w,
        len = dist(w.points[0], w.points[1]);
      const prev = w.insets.at(-1),
        opening = q.insets[0];
      if (prev && opening && prev.at + prev.width * 0.5 + 0.06 > len + opening.at - opening.width * 0.5 + EPS)
        break;
      w.insets = [...w.insets, ...q.insets.map((o) => ({ ...o, at: o.at + len }))];
      w.purchasePrice += q.purchasePrice;
      w.boughtAt = Math.max(w.boughtAt, q.boughtAt);
      w.points = [w.points[0], q.points[1]];
      keys.push(...other.keys);
      consumed.add(other.w);
      other = start.get(key(w.points[1]));
    }
    result.push({ w, keys });
  }
  return result;
}
export function adoptRuns(lot: Lot, db: ContentDB, id: string, weld: boolean, counter: Counter) {
  const level = (lot.walls[id] ?? lot.strokes?.[id])?.level;
  if (level === undefined) return;
  const list = gridRuns(lot, level, db),
    found = list.find((r) => r.keys.includes(id));
  const w = lot.strokes?.[id] ?? found?.w;
  if (!w) return;
  const chosen = list.filter(
    (r) =>
      r === found ||
      (weld &&
        [r.w.points[0], r.w.points.at(-1)!].some((q) => near(q, w.points[0]) || near(q, w.points.at(-1)!))),
  );
  if (!chosen.length) return;
  const walls = { ...lot.walls },
    openings = { ...lot.openings },
    strokes = { ...lot.strokes };
  let selected = id;
  const names = new Map<string, { name: string; swap: boolean }>();
  for (const run of chosen) {
    const name = newId(counter, 'stroke');
    if (found === run) selected = name;
    strokes[name] = { ...run.w, id: name };
    for (const key of run.keys) {
      names.set(key, { name, swap: walls[key].dir === 'v' });
      delete walls[key];
    }
    for (const o of run.w.insets) delete openings[o.id];
  }
  const patches = lot.patches?.map((p) => {
    if (!p.walls || p.level !== level) return p;
    const mapped = p.walls.map((s) => {
      const [key, side] = s.split('|'),
        q = names.get(key);
      return q ? q.name + '|' + (q.swap ? (side === 'a' ? 'b' : 'a') : side) : s;
    });
    return { ...p, walls: Array.from(new Set(mapped)).sort() };
  });
  return { copy: { ...lot, walls, openings, strokes, patches }, selected };
}
