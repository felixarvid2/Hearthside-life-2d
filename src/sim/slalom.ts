import type { SimCtx } from './context';
import type { ActionInstance, Person } from '../core/types';
import { TICK_MINUTES } from '../core/clock';
import { downhill, onSnow, terrain, runX, skiMinutes } from '../world/downhill';
import { bodyOf } from '../world/city/body';

export function glide(ctx: SimCtx, p: Person, a: ActionInstance) {
  const s = ctx.state,
    l = p.location;
  const j = s.journal?.chapters.jobs.find((j) => j.descent && j.pending.includes(a.id));
  if (!j?.descent || l.kind !== 'lot' || l.lotId !== j.lot) return 'This lift has stopped.';
  const d = j.descent;
  if (d.phase === 'lift' && !d.time && Math.hypot(l.x - runX(d.grade), l.z - 12.5) > 0.74)
    return 'This lift is occupied.';
  if (p.needs.energy < 12) {
    d.crouch = false;
    d.auto = d.assisted = true;
  }
  const before = { ...d, gates: d.gates.map((g) => ({ ...g })) };
  downhill(d, TICK_MINUTES);
  const pos = onSnow(d);
  if (!ctx.nav.isWalkable(j.lot, 0, Math.floor(pos.x), Math.floor(pos.z))) return 'The course is blocked.';
  // Pass outside a walker's collision circle. Wait for room if nobody can
  // pass on either side. The cable seats are above the walking surface.
  if (d.phase !== 'lift' && d.air < 0.5) {
    const people = Object.values(s.people)
      .filter((q) => q !== p)
      .map((q) => bodyOf(q))
      .filter((q) => q && q.lotId === j.lot && q.level === 0 && Math.abs(q.z - pos.z) < 0.5);
    let x: number | undefined;
    for (const dx of [0, 0.16, -0.16, 0.33, -0.33, 0.55, -0.55, 0.76, -0.76]) {
      if (Math.abs(pos.x + dx - runX(d.grade)) > 1.08 || Math.abs(pos.x + dx - l.x) > 0.43) continue;
      if (
        ctx.nav.isWalkable(j.lot, 0, Math.floor(pos.x + dx), Math.floor(pos.z)) &&
        people.every((q) => !q || Math.hypot(q.x - pos.x - dx, q.z - pos.z) > 0.44)
      ) {
        x = pos.x + dx;
        break;
      }
    }
    if (x === undefined) {
      j.descent = before;
      a.data.slopeWait = Number(a.data.slopeWait || 0) + 1;
      if (Number(a.data.slopeWait) > 80) return 'The course is blocked.';
      return null;
    }
    a.data.slopeWait = 0;
    d.position += x - pos.x;
    pos.x = x;
  }
  a.duration = a.elapsed + skiMinutes(d);
  l.x = pos.x;
  l.z = pos.z;
  l.facing = pos.facing;
  l.rise = terrain(l.x, l.z) + pos.air;
  if (d.phase === 'end') {
    delete l.rise;
    return 'done';
  }
  return null;
}
