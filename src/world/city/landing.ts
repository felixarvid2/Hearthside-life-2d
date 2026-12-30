import type { Plot } from './blocks';
import type { StreetPoint } from './itinerary';

// Two opposing flights meet at a half landing. The drawing and the
// pedestrians use the same walks. Ground level also leads to the pavement.
export const RISERS = 8,
  RUN = 2.8;
export function landing(site: Plot, height: number, d = 0) {
  const at = site.steps ?? site.entry;
  return { x: at.x - 0.64 - RUN * d, z: at.z, height };
}
export function floorWalk(site: Plot, base: number) {
  const at = site.steps ?? site.entry;
  const nodes: StreetPoint[] = [{ ...at, height: base }];
  for (let turn = 0; turn < 2; turn++) {
    const step = turn ? 1 : -1;
    for (let i = 0; i <= RISERS; i++) {
      const t = i / RISERS;
      const a = landing(site, base + 1.5 * (turn + t), turn ? 1 - t : t);
      nodes.push({ ...a, z: a.z + 0.25 * step });
    }
  }
  nodes.push({ ...at, height: base + 3 });
  return nodes;
}
export function landings(site: Plot, from: number, to: number) {
  const low = Math.min(from, to),
    high = Math.max(from, to);
  const pts: StreetPoint[] = [];
  for (let h = low; h < high - 0.001; h += 3) pts.push(...floorWalk(site, h).slice(pts.length ? 1 : 0));
  return from > to ? pts.reverse() : pts;
}
