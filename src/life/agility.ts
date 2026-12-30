import type { WorldState, Person, Lot, PlacedObject, TilePos } from '../core/types';
import { type LifeContext, fail, ok, note } from './shared';
import { type Job, task, stop, free, nearby, point } from './chapter';
import { atVenue } from './venueContext';
import { book, clamp, log, add, type View } from './square/model';
import type { Pet } from './year';
import { type Creature, companion, petAt } from '../sim/animals/body';
import { boarding } from '../sim/animals/tasks';
import { caller } from './callout';
import { tileKey } from '../core/ids';
import { cell, occupiedTiles } from '../sim/cafeTraffic';
import { poseOf } from '../world/free/pose';
import { dist } from '../world/free/math';

const obstacle = (o: PlacedObject) =>
  /bench|chair|stool|coffee|square-wall|pet-bed|rug|agility|ottoman|fence|beanbag|picnic/.test(o.defId) &&
  !/potty|machine|maker|workbench|work-bench|high-chair|weight-bench|potting|woodwork|coffee-cart/.test(
    o.defId,
  ) &&
  !o.condition.broken;
export function trick(o: PlacedObject) {
  return /rug|pet-bed|beanbag/.test(o.defId) ? 0 : /chair|stool|picnic/.test(o.defId) ? 2 : 1;
}
function locate(s: WorldState, where: string, id: string) {
  for (const lot of Object.values(s.lots)) {
    const o = lot.objects[id];
    if (o && obstacle(o) && (lot.id === where || lot.kind === 'venue')) return { lot, o };
  }
}
function begin(c: LifeContext, p: Person, a: Creature | undefined, stops: string[]) {
  const { s } = c,
    present = p.location;
  if (
    !a ||
    !free(s, p) ||
    present.kind !== 'lot' ||
    p.lifeStage === 'toddler' ||
    a.lotId !== present.lotId ||
    a.bound ||
    a.course ||
    a.term ||
    a.rise ||
    boarding(s, a) ||
    caller(s, a) ||
    a.energy < 17 ||
    a.hunger < 12 ||
    a.health < 20 ||
    Object.values(s.animals ?? {}).some((q) => q.course?.host === p.id) ||
    s.journal!.chapters.jobs.some((j) => j.who.includes(p.id))
  )
    return fail('Someone is busy or away.');
  a.course = { host: p.id, origin: a.lotId, began: s.clock.minutes, next: s.clock.minutes, stops, i: 0 };
  a.route = [];
  delete a.destination;
  progress(c, a);
  if (!a.course) return fail('No clear path.');
  return ok;
}
function cancel(c: LifeContext, a: Creature) {
  const r = a.course;
  if (!r) return;
  r.cancelled = true;
  const j = c.s.journal?.chapters.jobs.find((j) => j.pending.includes(r.wait ?? ''));
  if (j) stop(c, j);
  delete r.wait;
  r.next = c.s.clock.minutes;
}
function finish(c: LifeContext, a: Creature) {
  const r = a.course,
    pet = petAt(c.s, a);
  if (!r || !pet) return;
  const x = c.s.journal!.square,
    b = book(x, a.house),
    k = 'pet' + a.index;
  if (r.i === r.stops.length && !r.cancelled) {
    const elapsed = Math.max(1, Math.ceil(c.s.clock.minutes - r.began));
    add(b, k + 'rounds');
    b.n[k + 'best'] = Math.min(elapsed, b.n[k + 'best'] || elapsed);
    const p = c.s.people[r.host];
    if (p) {
      p.needs.fun = clamp(p.needs.fun + 15);
      log(c.s, a.house, p.firstName, '🏆 ' + pet.name + ' · ' + elapsed + ' min');
    }
  }
  if (r.i) pet.last = c.s.clock.minutes + (pet.trait === 'calm' ? 25 : 15);
  delete a.course;
  delete a.term;
  delete a.destination;
  delete a.goal;
  a.route = [];
  a.change = c.s.clock.minutes + 1;
}
function stations(c: LifeContext, p: Person, a: Creature, lot: Lot, o: PlacedObject) {
  const l = p.location,
    nav = c.sim.nav,
    level = o.level;
  if (l.kind !== 'lot') return;
  const centre = poseOf(o, c.db.objects[o.defId].footprint);
  const occupied = occupiedTiles(c.s, lot.id, a.id);
  const hazards = Object.values(lot.objects)
    .filter(
      (q) =>
        q.id !== o.id &&
        q.level === o.level &&
        /tree|wardrobe|fountain|bookcase|fridge|bush|plant/.test(q.defId),
    )
    .map((q) => poseOf(q, c.db.objects[q.defId].footprint));
  const choices: { target: TilePos; handler: TilePos; cost: number }[] = [];
  const spots = nav.standTilesNear(lot.id, o.id);
  for (const t of spots) {
    const target = point(t.x, t.z, level),
      to = { x: target.x + 0.5, z: target.z + 0.5 };
    if (occupied.has(cell(target)) || !nav.isWalkable(lot.id, level, t.x, t.z)) continue;
    for (const [x, z] of [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      const handler = { x: t.x + x, z: t.z + z, level },
        q = { x: handler.x + 0.5, z: handler.z + 0.5 };
      if (
        !nav.isWalkable(lot.id, level, handler.x, handler.z) ||
        (occupied.has(cell(handler)) && cell(l) !== cell(handler)) ||
        nav.isClear?.(lot.id, level, q, to) === false ||
        !nav.canStep(lot.id, level, target, handler)
      )
        continue;
      const hidden = hazards.reduce((m, h) => m + Math.max(0, 2.7 - Math.min(dist(h, q), dist(h, to))), 0);
      // A diagonal pair projects to the same column at two of four rotations.
      // Keep that as a fallback for tight spaces only.
      const cost = dist(a, to) + dist(l, q) + 2 * dist(centre, to) - dist(centre, q) + 8 * hidden + (x && z ? 18 : 0);
      choices.push({ handler, target, cost });
    }
  }
  for (const v of choices.sort((u, v) => u.cost - v.cost)) {
    const { target, handler } = v;
    if (!nearby(c, p, handler, [], true)) continue;
    const blocked = new Set([tileKey(level, handler.x, handler.z)]);
    const path = nav.findPath(
      lot.id,
      a.level,
      { ...point(a.x, a.z, a.level), at: { x: a.x, z: a.z } },
      [target],
      { blocked },
    );
    if (path) return v;
  }
}
// Each obstacle holds a place on the floor for the handler and the animal.
// The chapter task does not start its timer until both have arrived.
function progress(c: LifeContext, a: Creature) {
  const { s } = c,
    r = a.course,
    now = s.clock.minutes;
  if (!r || a.bound || a.rise || r.next > now) return;
  const p = s.people[r.host],
    house = s.households[a.house];
  if (!p || !house || p.location.kind !== 'lot' || p.location.lotId !== a.lotId) {
    r.cancelled = true;
    finish(c, a);
    return;
  }
  const here = atVenue(c, a.house, a.lotId);
  if (r.wait) {
    if (s.journal!.chapters.jobs.some((j) => j.pending.includes(r.wait!))) return;
    cancel(c, a);
  }
  const id = r.stops[r.i],
    dest = id && locate(s, house.homeLotId ?? '', id);
  if ((id && !dest) || a.energy < 5 || a.hunger < 5) r.cancelled = true;
  const goingBack = r.cancelled || !dest;
  const address = goingBack ? r.origin : dest.lot.id;
  if (!free(here.s, p)) {
    r.count = (r.count || 0) + 1;
    if (r.count > 6 || p.queue.some((q) => q.source === 'player')) {
      r.cancelled = true;
      finish(c, a);
    } else r.next = now + 1;
    return;
  }
  if (address !== a.lotId) {
    const move = c.sim.guidePet(p, a.index, address);
    if (move) {
      r.next = move.end;
      r.count = 0;
      return;
    }
  } else if (!dest || goingBack) {
    finish(c, a);
    return;
  } else {
    const pos = stations(here, p, a, dest.lot, dest.o);
    if (pos) {
      const exercise = trick(dest.o);
      const result = task(
        here,
        [p],
        'pet.agility',
        55,
        [5, 7, 9][exercise],
        pos.handler,
        a.id,
        a.index,
        'family',
      );
      if (result.ok) {
        r.wait = s.journal!.chapters.jobs.find((j) => j.key === 'pet.agility' && j.id === a.id)!.pending[0];
        r.target = pos.target;
        r.trick = exercise;
        r.count = 0;
        return;
      }
    }
  }
  // Reconsider moving crowds. A demolished obstacle or a closed gate
  // cancels the lap; it never scores an obstacle or teleports the team.
  r.count = (r.count || 0) + 1;
  r.next = now + 2;
  if (r.count <= 4) return;
  if (p.householdId === s.activeHouseholdId) note(c, '⌖ × ' + a.name, p.id);
  if (goingBack || a.lotId === r.origin) {
    r.cancelled = true;
    finish(c, a);
  } else {
    r.cancelled = true;
    r.count = 0;
  }
}
export function circuits(c: LifeContext) {
  const s = c.s;
  for (const a of Object.values(s.animals ?? {})) {
    const r = a.course;
    if (!r) continue;
    const p = s.people[r.host];
    if (
      p &&
      c.builder === r.host &&
      p.householdId === s.activeHouseholdId &&
      p.location.kind === 'lot' &&
      p.location.lotId === a.lotId &&
      s.activeLotId !== a.lotId
    ) {
      const fromLotId = s.activeLotId;
      s.activeLotId = a.lotId;
      c.events.emit({ type: 'lot.activated', lotId: a.lotId, fromLotId });
    }
    progress(c, a);
  }
}
export function completed(c: LifeContext, j: Job) {
  const s = c.s,
    a = companion(s, j.house, j.n),
    r = a?.course,
    p = s.people[j.who[0]];
  if (!a || !r || !p || a.id !== j.id || r.cancelled || r.host !== p.id || a.bound || j.lot !== a.lotId)
    return;
  const h = s.households[a.house],
    dest = locate(s, h.homeLotId ?? '', r.stops[r.i]);
  if (
    !dest ||
    dest.lot.id !== j.lot ||
    !r.target ||
    r.target.level !== dest.o.level ||
    !c.sim.nav.standTilesNear(j.lot, dest.o.id).some((t) => t.x === r.target?.x && t.z === r.target?.z)
  ) {
    r.cancelled = true;
    return;
  }
  const x = s.journal!.square,
    k = 'pet' + a.index,
    pet = petAt(s, a)!;
  add(book(x, a.house), k + 'lap');
  add(book(x, p.id), k + 'team');
  add(book(x, a.house), k + 'trick' + r.trick);
  pet.bond = clamp(pet.bond + 3);
  pet.skill = clamp(pet.skill + 1);
  pet.owner = p.id;
  a.energy = clamp(a.energy - 2);
  r.i++;
  r.next = s.clock.minutes + 1;
  delete r.wait;
  delete r.target;
}

export function training(v: View, pet: Pet, i: number) {
  const { s, p, h, home, act, show, now, db } = v,
    k = 'pet' + i,
    a = companion(s, home.id, i);
  const current = a?.course;
  show(
    pet.name +
      ' · ' +
      (pet.last > now ? '💤 ' + Math.ceil(pet.last - now) + ' min' : '♥ ' + pet.bond) +
      ' · ' +
      p.firstName +
      ' ★ ' +
      (v.u.n[k + 'team'] || 0),
  );
  const lots = Object.values(s.lots)
    .filter((l) => l.id === home.homeLotId || l.kind === 'venue')
    .sort((a, b) => (a.id === v.lot.id ? -1 : b.id === v.lot.id ? 1 : a.name.localeCompare(b.name)));
  const choices = lots.flatMap((l) =>
    Object.values(l.objects)
      .filter(obstacle)
      .map((o) => ({ o, lot: l })),
  );
  const all = choices.map(
    ({ o, lot }) =>
      [o.id, lot.name + ' · ' + db.objects[o.defId].name + ' ' + o.x + ',' + o.z] as [string, string],
  );
  const line = (id: string) => all.find((t) => t[0] === id)?.[1] || '—';
  const stops =
    current?.stops ??
    [
      ...new Set((h.t[k + 'course'] || '').split(',').filter((id) => choices.some((q) => q.o.id === id))),
    ].slice(0, 24);
  if (h.n[k + 'rounds']) show('🏆 ' + h.n[k + 'rounds'] + ' · ' + h.n[k + 'best'] + ' min');

  if (current && a) {
    act('endRound' + i, 'Avbryt och gå hem|Cancel and go home', (c) => cancel(c, a), {
      why: current.cancelled ? '…' : '',
    });
    return;
  }
  const set = (ids: string[]) => {
    const text = ids.join(',');
    if (text.length > 320 || ids.length > 24) return fail('Course full.');
    h.t[k + 'course'] = text;
    h.n[k + 'lap'] = 0;
    delete h.n[k + 'best'];
    delete h.n[k + 'rounds'];
  };
  if (stops.length < 24)
    act('obstacle' + i, '＋ ' + pet.name + ' · ' + stops.length + '/24', (_, id) => set([...stops, id]), {
      options: all.filter(([id]) => !stops.includes(id)),
    });
  if (stops.length)
    act(
      'removeObstacle' + i,
      'Ta bort hinder|Remove obstacle',
      (_, id) => set(stops.filter((d) => d !== id)),
      { options: stops.map((id) => [id, line(id)]) },
    );
  if (stops.length >= 2) {
    act(
      'earlierObstacle' + i,
      'Flytta upp|Move up',
      (_, id) => {
        const j = stops.indexOf(id);
        if (j <= 0) return fail('Choose an obstacle.');
        const ids = [...stops];
        ids.splice(j, 1);
        ids.splice(j - 1, 0, id);
        return set(ids);
      },
      { options: stops.slice(1).map((id) => [id, line(id)]) },
    );
    act(
      'leadObstacle' + i,
      'Flytta först|Move to start',
      (_, id) => set([id, ...stops.filter((t) => t !== id)]),
      { options: stops.slice(1).map((id) => [id, line(id)]) },
    );
    act(
      'agility' + i,
      'Starta banan · ' + pet.name + '|Start course · ' + pet.name,
      (c) => begin(c, p, a, stops),
      { why: pet.last>now ? '💤' : !a||a.bound||a.lotId!==v.lot.id||!free(s,p)?'…':a.energy<17||a.hunger<12||a.health<20?'♥':'' },
    );
  }
}
