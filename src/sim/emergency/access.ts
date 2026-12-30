import type { Person, TilePos } from '../../core/types';
import { cityOf, worldPoint, type Plot } from '../../world/city/blocks';
import { VAN, type Passage, type StreetPoint } from '../../world/city/itinerary';
import { position } from '../../world/free/pose';
import { levelY } from '../../world/levels';
import { lotLoc, type SimCtx } from '../context';
import { occupiedTiles, cell } from '../cafeTraffic';
import { planFrom } from '../movement';
import { timed } from '../city/assembly';
import { planPassage } from '../city/connections';

function crossing(site: Plot, gate: TilePos, from: StreetPoint) {
  const q = worldPoint(site, position(gate));
  const h = site.lift || 0;
  const edge = site.bottom + 0.43;
  const elevation = h + levelY(gate.level) + 3.35;
  return [
    from,
    { x: site.curb.x, z: edge, height: h },
    { x: q.x, z: edge, height: h },
    { x: q.x, z: edge, height: elevation },
    { x: q.x, z: q.z, height: elevation },
    { ...q, height: h + levelY(gate.level) },
  ];
}
// Extend the same inbound trip once the responder has reached a sealed
// frontage. Nobody else can use the ladder as a regular gate.
export function climbIn(ctx: SimCtx, r: Passage) {
  const s = ctx.state,
    pid = r.people[0],
    job = s.journal?.square?.responders?.[pid];
  if (!job || job.lot !== r.to || !r.id.startsWith('brigade:')) return false;
  const a = s.journal?.square?.alarms?.[r.to];
  if (a?.team !== pid) return false;
  const site = cityOf(s).plots.get(job.lot);
  if (!site) return false;
  const l = site.lot,
    mask = occupiedTiles(s, job.lot);
  const columns = Array.from({ length: l.width }, (_, i) => i).sort(
    (a, b) => Math.abs(a - l.entry.x) - Math.abs(b - l.entry.x),
  );
  for (let z = l.depth - 1; z >= 0; z--)
    for (const x of columns) {
      const gate = { x, z, level: l.entry.level };
      if (!ctx.nav.isWalkable(l.id, gate.level, x, z) || mask.has(cell(gate))) continue;
      job.gate = gate;
      const path = crossing(site, gate, r.stops.at(-1)!);
      delete r.approaches;
      delete r.outside;
      const time = 4 + (l.depth - 1 - z) * 0.5;
      const steps = timed(path, ctx.now, ctx.now + time);
      r.stops.push(...steps.slice(1));
      r.end = ctx.now + time;
      const b = s.people[pid]?.location;
      if (b?.kind === 'offlot') b.until = r.end;
      a.cones = [];
      return true;
    }
  return false;
}
export function climbOut(ctx: SimCtx, p: Person, to: string) {
  const s = ctx.state,
    job = s.journal?.square?.responders?.[p.id],
    l = lotLoc(p);
  if (!l || !job?.gate) return;
  const site = cityOf(s).plots.get(job.lot);
  if (!site || site.lot.id !== l.lotId) return;
  const path = planFrom(ctx, p, l, [job.gate]);
  if (!path) return;
  const foot = crossing(site, job.gate, site.curb).reverse();
  const back = [
    { ...worldPoint(site, l), height: (site.lift ?? 0) + levelY(l.level) + (l.rise || 0) },
    ...path.map((q) => ({
      ...worldPoint(site, position(q)),
      height: (site.lift ?? 0) + levelY(q.level ?? l.level) + (q.rise || 0),
    })),
    ...foot.slice(1),
  ];
  const ready = ctx.now + 4 + path.length * 0.5;
  const r = planPassage(ctx, {
    id: 'brigade:' + p.id + ':' + ctx.now,
    people: [p.id],
    from: l.lotId,
    to,
    purpose: 'neighbour',
    mode: VAN,
    start: ready,
    origin: site.curb,
    fast: true,
  });
  if (!r) return;
  r.stops.unshift(...timed(back, ctx.now, r.start).slice(0, -1));
  r.start = ctx.now;
  delete r.approaches;
  return r;
}
