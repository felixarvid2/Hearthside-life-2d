// Route through a graph of landings. Each horizontal leg is solved in the
// appropriate geometry. Stairs, including the basement link, keep their exact
// rise waypoints. This also permits a detour via another storey.
import type { Tile } from '../../core/nav';
import type { LevelGraph, MultiGoal } from '../levelNav';
import { linkNodes } from '../levels';
import { findPathGrid, reachableMask, type FreeFn } from '../navgrid';
import { dist } from './math';
import { position } from './pose';

function exits(graph: LevelGraph) {
  return graph.links.flatMap((link) => {
    const bottom = { ...link.foot, level: link.level };
    const top = { ...link.head, level: link.head.level ?? link.level + 1 };
    return [
      { link, from: bottom, to: top, up: true },
      { link, from: top, to: bottom, up: false },
    ];
  });
}
export function reachStoreys(
  graph: LevelGraph,
  starts: readonly MultiGoal[],
  free?: (level: number) => FreeFn,
) {
  const masks = graph.grids.map((g) => new Uint8Array(g.width * g.depth));
  const seen=new Set<string>();
  const queue = [...starts],
    stairs = exits(graph);
  for (let i = 0; i < queue.length; i++) {
    const a = queue[i],
      g = graph.grids[a.level];
    const key=[a.level,position(a).x,position(a).z].join(',');
    if(!g||seen.has(key)||(!a.at&&masks[a.level][a.z*g.width+a.x]))continue;
    seen.add(key);
    const m = reachableMask(g, a, free?.(a.level));
    for (let j = 0; j < m.length; j++) masks[a.level][j] |= m[j];
    for (const s of stairs)
      if (
        s.from.level === a.level &&
        (s.from.at?findPathGrid(g,a,[s.from],free?.(a.level))!==null:m[s.from.z*g.width+s.from.x]) &&
        (!free || permitLanding(free(s.to.level),s.to))
      )
        queue.push(s.to);
  }
  return masks;
}
function permitLanding(free:FreeFn,p:Tile){return p.at?(free.permit?.(p.x,p.z)??true):free(p.x,p.z)}
export function routeStoreys(
  graph: LevelGraph,
  from: MultiGoal,
  goals: readonly MultiGoal[],
  free: (level: number) => FreeFn,
) {
  const stairs = exits(graph);
  const active = [{ from, cost: 0, path: [] as Tile[] }],
    done = new Set<string>();
  let best: Tile[] | null = null,
    limit = Infinity;
  while (active.length) {
    active.sort((x, y) => y.cost - x.cost);
    const a = active.pop()!,
      level = a.from.level,
      g = graph.grids[level];
    if (!g || a.cost >= limit) continue;
    const key = [level, position(a.from).x, position(a.from).z].join(',');
    if (done.has(key)) continue;
    done.add(key);
    function leg(to: Tile[]) {
      if (!to.length) return;
      const path = findPathGrid(g, a.from, to, free(level));
      if (path === null) return;
      let last = position(a.from),
        cost = a.cost;
      for (const t of path) {
        cost += dist(last, position(t));
        last = position(t);
      }
      return { path: [...a.path, ...path.map((t) => ({ ...t, level }))], cost };
    }
    const finish = leg(goals.filter((t) => t.level === level));
    if (finish && finish.cost < limit) {
      best = finish.path;
      limit = finish.cost;
    }
    for (const s of stairs) {
      if (s.from.level !== level || !permitLanding(free(s.to.level),s.to) || !permitLanding(free(level),s.from))
        continue;
      const next = leg([s.from]);
      if (!next) continue;
      const cost = next.cost + s.link.cost;
      if (cost < limit) active.push({ from: s.to, cost, path: [...next.path, ...linkNodes(s.link, s.up)] });
    }
  }
  return best;
}
