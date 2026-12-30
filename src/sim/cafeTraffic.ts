import { bodyOf, postOf } from '../world/city/body';
import type { WorldState, Person } from '../core/types';
import type { Tile } from '../core/nav';
import { tileKey } from '../core/ids';

// Object slots and waypoints are in metres, nav nodes in whole tiles.
// Untagged saved café destinations predate upper floors and mean ground.
export const cell = (p: Tile, level = 0) => tileKey(p.level ?? level, Math.floor(p.x), Math.floor(p.z));
export const floorNode = (t: Tile, level = 0): Tile => ({
  x: Math.floor(t.x),
  z: Math.floor(t.z),
  level: t.level ?? level,
  ...(t.rise ? { rise: t.rise } : {}),
  ...(t.at ? {at:{...t.at}}:{}),
});
export const sameCell = (a: Tile, b?: Tile) => !!b && cell(a) === cell(b);

export function reached(a:Tile,b?:Tile) {
  if(!b||!sameCell(a,b))return false
  if(!b.at)return true
  return Math.hypot((a.at?.x??a.x+.5)-b.at.x,(a.at?.z??a.z+.5)-b.at.z)<.025
}

// Only populated between the action and final event phases of one simulation tick.
// The view reads actual positions, so moving within a lot never requires invalidation.
type Roster = Map<string, Set<Person>>;
const byAddress = new WeakMap<WorldState['people'], Roster>();
export function beginTraffic(s: WorldState, people: Person[]) {
  const plots: Roster = new Map();
  byAddress.set(s.people, plots);
  for (const p of people) registerBody(s, p);
}
export function registerBody(s: WorldState, p: Person) {
  const plots = byAddress.get(s.people);
  if (!plots) return;
  const lot = bodyOf(p)?.lotId;
  if (!lot) return;
  let block = plots.get(lot);
  if (!block) {
    block = new Set();
    plots.set(lot, block);
  }
  block.add(p);
}
export function endTraffic(s: WorldState) {
  byAddress.delete(s.people);
}
function present(s: WorldState, lot: string) {
  const plots = byAddress.get(s.people);
  return plots ? (plots.get(lot) ?? []) : Object.values(s.people);
}
export function obstacle(s: WorldState, lot: string, step: Tile, level: number, except: string) {
  const key = cell(step, level);
  for (const p of present(s, lot)) {
    if (p.carriedBy || p.id === except) continue;
    const other = bodyOf(p);
    if (other?.lotId === lot && cell(other) === key) return p;
  }
}
type Frame = { tick: number; lot: string; claims: Map<string, string> };
const frames = new WeakMap<WorldState['people'], Map<string, Frame>>();
function frame(s: WorldState, lot: string) {
  // The resident roster is shared by every concurrent venue context.
  let plots = frames.get(s.people);
  if (!plots) {
    plots = new Map();
    frames.set(s.people, plots);
  }
  let f = plots.get(lot);
  if (!f || f.tick !== s.clock.ticks || f.lot !== lot) {
    f = { tick: s.clock.ticks, lot, claims: new Map() };
    plots.set(lot, f);
  }
  return f;
}
export function cafeTraffic(s: WorldState, lot: string) {
  if (s.cleaners && Object.values(s.cleaners).some((r) => r.lotId === lot && !r.docked)) return true;
  for (const p of present(s, lot)) if (!p.carriedBy && bodyOf(p)?.lotId === lot) return true;
  return false;
}
export function occupiedTiles(s: WorldState, lot: string, except?: string) {
  const blocked = new Set<string>();
  for (const p of present(s, lot)) {
    const loc = bodyOf(p);
    if (p.id === except || !loc || loc.lotId !== lot || p.carriedBy) continue;
    blocked.add(cell(loc));
    // A staircase is a single lane. Keep the exit clear until the last tread.
    if (p.cafeVisit?.crossing) for (const step of p.cafeVisit.crossing) blocked.add(cell(step));
    const post = postOf(p);
    if (post?.slot) blocked.add(cell(post.slot));
    const route = post?.route ?? p.queue[0]?.route;
    if (!route?.length || loc.posture !== 'walking') continue;
    if (loc.rise) {
      for (const step of route) {
        blocked.add(cell(step, loc.level));
        if (!step.rise) break;
      }
    } else if (Math.abs((loc.x % 1) - 0.5) > 0.00001 || Math.abs((loc.z % 1) - 0.5) > 0.00001)
      blocked.add(cell(route[0], loc.level));
  }
  if(s.animals)for(const a of Object.values(s.animals)){
    if(a.id===except||a.bound||a.lotId!==lot)continue
    blocked.add(cell(a))
    if(a.route.length&&a.posture==='walking'){
      blocked.add(cell(a.route[0],a.level))
      if(a.rise)for(const q of stairRun(a.route))blocked.add(cell(q,a.level))
    }
  }
  if (s.cleaners)
    for (const r of Object.values(s.cleaners)) {
      if (r.lotId !== lot || r.docked || r.id === except) continue;
      blocked.add(cell(r));
      if (r.route[0]) blocked.add(cell(r.route[0], r.level));
      if (r.rise)
        for (const t of r.route) {
          blocked.add(cell(t, r.level));
          if (!t.rise) break;
        }
    }
  for (const [k, id] of frame(s, lot).claims) if (id !== except) blocked.add(k);
  return blocked;
}
function diagonal(a: Tile, b: Tile) {
  return a.level === b.level && a.x !== b.x && a.z !== b.z
    ? 'cross:' + cell({ x: Math.min(a.x, b.x), z: Math.min(a.z, b.z), level: a.level })
    : '';
}
export function claimStep(
  s: WorldState,
  p: Person,
  to: Tile,
  blocked: Set<string>,
  crossing: readonly Tile[] = [],
) {
  const loc = bodyOf(p);
  if (!loc) return false;
  return claimBody(s, p.id, loc, to, blocked, crossing);
}
export function claimBody(
  s: WorldState,
  id: string,
  loc: Tile & { lotId: string; level: number },
  to: Tile,
  blocked: Set<string>,
  crossing: readonly Tile[] = [],
) {
  const from = floorNode(loc),
    next = floorNode(to, loc.level),
    edge = diagonal(from, next);
  if (blocked.has(cell(next)) || blocked.has(edge) || crossing.some((t) => blocked.has(cell(t, loc.level))))
    return false;
  const claims = frame(s, loc.lotId).claims;
  claims.set(cell(from), id);
  claims.set(cell(next), id);
  if (edge) claims.set(edge, id);
  return true;
}
// Include the landing even when it is on another level. A cellar hatch has
// no intermediate cells and is handled as an ordinary cross-level stride.
export function stairRun(path: readonly Tile[]) {
  if (!path[0]?.rise) return [];
  const end = path.findIndex((t) => !t.rise);
  return path.slice(0, end < 0 ? path.length : end + 1);
}
