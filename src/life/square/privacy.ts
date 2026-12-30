import {blocks} from '../../world/ruins'
import type { WorldState, Person, Lot } from '../../core/types';
import type { NavProvider, PassageTest } from '../../core/nav';
import { bounds, contains, intersect, type Point } from '../../world/free/math';
import { computeRooms, roomAddress } from '../../world/rooms';
import { hasContours } from '../../world/free/edges';
import { bodyOf } from '../../world/city/body';
import { cell } from '../../sim/cafeTraffic';

type Outline = { rings: Point[][]; box: ReturnType<typeof bounds>; tiles: string[]; room: string };
const known = new WeakMap<object, Outline[]>();
function outlines(lot: Lot, level: number, nav: NavProvider) {
  const revision = nav.geometryStamp?.(lot.id, level);
  if (revision && known.has(revision)) return known.get(revision)!;
  const found: Outline[] = [];
  if (hasContours(lot, level))
    for (const r of computeRooms(lot, level)) {
      if (r.outdoor || !r.rings?.length) continue;
      found.push({
        rings: r.rings,
        box: bounds(r.rings[0]),
        tiles: r.tiles.map((t) => cell(t, level)),
        room: roomAddress(r),
      });
    }
  if (revision) known.set(revision, found);
  return found;
}
function crosses(r: Outline, a: Point, b: Point) {
  const { x0, z0, x1, z1 } = r.box;
  if ((a.x < x0 && b.x < x0) || (a.x > x1 && b.x > x1) || (a.z < z0 && b.z < z0) || (a.z > z1 && b.z > z1))
    return false;
  if (contains(r.rings, b)) return true;
  if (a.x === b.x && a.z === b.z) return false;
  for (const ring of r.rings)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
      if (intersect(a, b, ring[j], ring[i])) return true;
  return false;
}
/** A curved wall can cross one cell twice. The tenant owns the enclosed
 * region, not all the neighbouring floor inside those same square metres.
 * A visitor whose key expired indoors must still be able to leave. */
export function privateSpace(s: WorldState, p: Person | undefined, lot: Lot, nav: NavProvider) {
  const leases = s.journal?.square?.leases.filter(
    (a) =>
      a.lot === lot.id &&
      a.tenant &&
      a.tenant !== p?.householdId &&
      (!p || (a.key !== p.id && !s.journal?.square.books[a.tenant]?.n['key.' + p.id])),
  );
  const ruin=blocks(s,p,lot)
  if (!leases?.length) return ruin?.size?{blocked:ruin,access:undefined}:undefined;
  const here = bodyOf(p);
  const blocked = ruin??new Set<string>(),
    floors = new Map<number, Outline[]>();
  for (const a of leases) {
    const tiles = new Set(a.tiles);
    for (let i = 0; i < lot.levels; i++) {
      const rooms = outlines(lot, i, nav);
      for (const r of rooms) {
        if (!r.tiles.length ? !a.rooms?.includes(r.room) : !r.tiles.every((t) => tiles.has(t))) continue;
        for (const k of r.tiles) tiles.delete(k);
        if (here?.lotId === lot.id && here.level === i && contains(r.rings, here)) continue;
        const zones = floors.get(i) ?? [];
        zones.push(r);
        floors.set(i, zones);
      }
    }
    if (!here || here.lotId !== lot.id || !tiles.has(cell(here))) for (const k of tiles) blocked.add(k);
  }
  const access: PassageTest | undefined = floors.size
    ? (level, a, b) => !floors.get(level)?.some((r) => crosses(r, a, b))
    : undefined;
  return { blocked, access };
}
