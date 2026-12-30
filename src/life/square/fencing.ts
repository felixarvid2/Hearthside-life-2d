import { Rng } from '../../core/rng';
import { isAdult } from '../../core/relations';
import type { WorldState, Person, TilePos } from '../../core/types';
import { type LifeContext, fail, ok } from '../shared';
import { free, nearby, point, spot, task, stop, type Job } from '../chapter';
import { type View, add, book, log, bond, clamp } from './model';
import {
  moves,
  score,
  canUse,
  interval,
  phrases,
  readyBout,
  resolvePhrase,
  boutLength,
} from '../../world/fencing';
export const facingJob = (s: WorldState, id: string) =>
  s.journal?.chapters.jobs.find((j) => j.bout && j.who.includes(id));
const clear = (s: WorldState, q: Person) =>
  free(s, q) && isAdult(q) && !q.cafeVisit && !s.journal!.chapters.jobs.some((j) => j.who.includes(q.id));
// Look for an empty, straight three-tile piste, with a reachable end for each fencer.
function piste(c: LifeContext, p: Person, q: Person) {
  const at = spot(c, p)!;
  const spots: TilePos[] = [];
  const l = q.location;
  if (l.kind !== 'lot') return;
  for (let r = 0; r <= 5; r++)
    for (let dx = -r; dx <= r; dx++)
      for (let dz = -r; dz <= r; dz++)
        if (Math.abs(dx) + Math.abs(dz) === r) spots.push(point(at.x + dx, at.z + dz, at.level));
  const other = Object.values(c.s.people)
    .filter((z) => z !== p && z !== q)
    .map((z) => z.location);
  for (const a of spots) {
    if (!c.sim.nav.isWalkable(l.lotId, a.level, a.x, a.z)) continue;
    for (const [x, z] of [
      [1, 0],
      [0, 1],
      [0, -1],
      [-1, 0],
    ]) {
      const mid = point(a.x + x, a.z + z, a.level),
        b = point(mid.x + x, mid.z + z, a.level);
      if (
        ![a, mid, b].every(
          (t) =>
            c.sim.nav.isWalkable(l.lotId, t.level, t.x, t.z) &&
            !other.some(
              (z) =>
                z.kind === 'lot' &&
                z.lotId === l.lotId &&
                z.level === a.level &&
                Math.hypot(z.x - t.x - 0.5, z.z - t.z - 0.5) < 0.63,
            ),
        )
      )
        continue;
      const route = c.sim.nav.findPath(l.lotId, a.level, a, [b]);
      if (!route || route.length > 3 || route.some((o) => o.x !== mid.x && o.z !== mid.z)) continue;
      if (nearby(c, p, a, [], true) && nearby(c, q, b, [a], true)) return [a, b];
    }
  }
}
export function fencing(v: View) {
  const { s, p, h, act, show, u } = v;
  const rivals = Object.values(s.people).filter((q) => q !== p && clear(s, q));
  show(
    ['♟', '♞', '♜', '♛'][Math.min(3, Math.floor((u.n.duel || 0) / 2))] +
      ' · ' +
      (u.n.duel || 0) +
      ' · 🏆 ' +
      (u.n.wins || 0),
  );
  if (u.t.scorecard) show('⚔ ' + u.t.scorecard);
  act(
    'duel',
    'Fäktduell|Fencing duel',
    (c, id) => {
      const q = s.people[id];
      if (!q || !rivals.includes(q) || !clear(s, p)) return fail('Someone is busy or away.');
      const ends = piste(c, p, q);
      if (!ends) return fail('Three clear tiles in a row are needed.');
      const r = task(
        c,
        [p, q],
        'court.foil',
        55,
        boutLength,
        ends[0],
        id,
        50,
        'star',
        undefined,
        undefined,
        ends,
      );
      if (!r.ok) return r;
      const j = s.journal!.chapters.jobs.at(-1)!;
      const skill = (who: Person) =>
        Math.min(
          50,
          (who.skills.fitness?.level || 1) * 2 +
            Math.min(20, v.x.books[who.id]?.n.duel || 0) +
            Math.floor(who.needs.energy / 10),
        );
      const rng = new Rng(s.rng);
      j.bout = readyBout(
        [skill(p), skill(q)],
        Array.from({ length: phrases * 2 }, () => rng.int(0, 99)),
      );
    },
    {
      options: v.people(rivals),
      why: !rivals.length ? 'Två lediga vuxna|Two available adults' : !clear(s, p) ? '⏳' : '',
    },
  );
}
export function thrust(s: WorldState, p: Person, key: string) {
  const j = facingJob(s, p.id),
    b = j?.bout,
    i = j?.who.indexOf(p.id) ?? -1;
  const n = moves.findIndex((m) => m === key);
  if (
    !j ||
    !b ||
    i < 0 ||
    !isAdult(p) ||
    b.rounds.length >= phrases ||
    (n !== -1 && !canUse(b, i, n)) ||
    (n === -1 && key !== 'auto')
  )
    return fail('Choose an available option.');
  b.choose[i] = n;
  return ok;
}
function count(s: WorldState, j: Job) {
  const b = j.bout!,
    now = s.clock.minutes;
  if (j.started === undefined) return;
  while (b.rounds.length < phrases && now - j.started >= (b.rounds.length + 1) * interval) resolvePhrase(b);
}
export function fencingTick(c: LifeContext) {
  const { s } = c;
  for (const j of [...s.journal!.chapters.jobs]) {
    if (!j.bout) continue;
    const h = s.journal!.square.books[j.house];
    if ((!h?.n.court && !h?.n.magic) || j.who.some((id) => !s.people[id] || !isAdult(s.people[id]))) {
      stop(c, j);
      continue;
    }
    count(s, j);
  }
}
export function scoreBout(c: LifeContext, j: Job) {
  const b = j.bout!,
    { s } = c,
    x = s.journal!.square,
    h = book(x, j.house);
  if ((!h.n.court && !h.n.magic) || j.who.some((id) => !s.people[id] || !isAdult(s.people[id]))) return;
  count(s, j);
  if (b.rounds.length !== phrases) return;
  const [p, q] = j.who.map((id) => s.people[id]);
  for (const [i, who] of [p, q].entries()) {
    const me = score(b, i),
      them = score(b, 1 - i),
      u = book(x, who.id),
      other = i ? p : q;
    add(u, 'duel');
    who.needs.fun = clamp(who.needs.fun + (me >= them ? 16 : 9));
    who.needs.energy = clamp(who.needs.energy - 4);
    c.sim.practice(who, 'fitness', 18 + 4 * me);
    u.t.scorecard = who.firstName + ' ' + me + '–' + them + ' ' + other.firstName;
    u.n.scoreTime = Math.ceil(s.clock.minutes);
    u.t.phrases = b.rounds.join('.');
    if (me > them) {
      add(u, 'wins');
      const today = Math.floor(s.clock.minutes / 1440) + 1;
      if (u.n.honourDay !== today) {
        add(book(x, who.householdId), 'prestige');
        u.n.honourDay = today;
      }
    }
    log(s, who.householdId, who.firstName, (me > them ? '🏆 ' : '⚔ ') + u.t.scorecard);
  }
  bond(s, p, q, 4);
  h.n.chapter50 = 1;
}
