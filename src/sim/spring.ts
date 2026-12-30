import type { ActionInstance, Person } from '../core/types';
import type { SimCtx } from './context';
import { towels, inSpring } from '../world/baths';

export function leaveWater(ctx: SimCtx, p: Person, a: ActionInstance, cancel = false) {
  if (a.data.chapter !== 'square.spa0') return false;
  if (a.data.exitSpring) return cancel;
  const l = p.location;
  if (
    l.kind !== 'lot' ||
    l.level ||
    l.lotId !== ctx.state.journal?.square.books.town?.t.site1 ||
    !inSpring(l.x, l.z)
  )
    return false;
  const i = Number(a.data.roleIndex) || 0;
  const dry = towels.slice(i).concat(towels.slice(0, i));
  for (const [x, z] of dry) {
    if (!ctx.nav.isWalkable(l.lotId, 0, x, z)) continue;
    const goal = { x, z, level: 0 };
    const start = { x: Math.floor(l.x), z: Math.floor(l.z), level: 0 };
    const path = ctx.nav.findPath(l.lotId, 0, start, [goal]);
    if (!path) continue;
    a.target = { kind: 'tile', ...goal };
    a.data.exitSpring = true;
    a.data.ready = true;
    a.data.minutes = 1;
    a.route = [];
    if (cancel) {
      a.data.result = 'cancelled';
      a.phase = 'route';
      a.phaseSince = ctx.now;
      a.elapsed = 0;
      a.replans = 0;
    }
    return true;
  }
  return false;
}
