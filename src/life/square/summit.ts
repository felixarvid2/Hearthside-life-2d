import type { WorldState, Person } from '../../core/types';
import { isAdult } from '../../core/relations';
import { type LifeContext, fail, ok } from '../shared';
import { climate } from '../../sim/air/records';
import { paths, trek, type Trek } from '../../world/ridge';
import { task, type Job, point } from '../chapter';
import { type View, book, add, clamp, log, bond, type Option } from './model';
import { planTrip, reserved, outingPanel } from './resort';
import { addMemory } from '../../sim/relationships';

export function expedition(s: WorldState, id: string) {
  return s.journal?.chapters.jobs.find((j) => j.ascent && j.who.includes(id));
}
export function risk(s: WorldState) {
  const sky = climate(s)[1];
  if (sky === '⛈' || sky === '❄❄') return 3;
  if (sky === '☀☀' || sky === '☂' || sky === '❄') return 1;
  return 0;
}
function team(v: View, passengers?: string[]) {
  const { p, local, u } = v;
  const list = u.t.footParty?.split(',') || [];
  return [
    p,
    ...local.filter(
      (g) =>
        g !== p &&
        g.lifeStage !== 'toddler' &&
        (passengers ? passengers.includes(g.id) : !list.includes(g.id)),
    ),
  ];
}
function strength(v: View, members: Person[]) {
  return (
    members.reduce((n, q) => n + Math.min(10, book(v.x, q.id).n.climb || 0), 0) +
    Math.min(2, members.length - 1) +
    (v.h.n.med ? 1 : 0) +
    (v.h.n.spikes ? 2 : 0)
  );
}
const enough = (v: View, m: Person[], i: number) => {
  const route = paths[i];
  return (
    !!route &&
    strength(v, m) >= route.skill &&
    m.every((q) => q.needs.energy >= route.energy + 3 * risk(v.s)) &&
    (i !== 2 || (!!v.h.n.spikes && m.every((q) => q.lifeStage !== 'child')))
  );
};
export function mountainPanel(v: View) {
  const { s, p, h, u, local, act, show, town, lot, work } = v;
  outingPanel(v);
  const group = team(v);
  if (!h.n.gear)
    act(
      'kit',
      'Köp rep och hjälmar|Buy ropes and helmets',
      () => {
        h.n.gear = 1;
      },
      { cost: 45 },
    );
  else if (!h.n.spikes)
    act(
      'spikes',
      'Stegjärn och vindskydd|Crampons and windbreak',
      () => {
        h.n.spikes = 1;
      },
      { cost: 32 },
    );
  const weather = risk(s);
  show(
    climate(s)[1] + ' · ' + group.map((q) => q.firstName + ' ⚡' + Math.floor(q.needs.energy)).join(' · '),
  );
  show('☗ ★ ' + strength(v, group) + '  ·  ☘ ' + (h.n.med || 0) + '  ·  ⛰ ' + (u.n.peaks || 0));
  const options: Option[] = local
    .filter((q) => q !== p && q.lifeStage !== 'toddler')
    .map((q) => [q.id, (group.includes(q) ? '− ' : '+ ') + q.firstName]);
  if (options.length)
    act(
      'summitTeam',
      'Ändra replaget|Change climbing team',
      (_, id) => {
        const skip = new Set((u.t.footParty || '').split(',').filter(Boolean));
        if (skip.has(id)) skip.delete(id);
        else skip.add(id);
        u.t.footParty = Array.from(skip)
          .filter((w) => v.home.memberIds.includes(w))
          .join(',');
      },
      { options, why: expedition(s, p.id) || reserved(u) ? '…' : '' },
    );
  const levels: Option[] = [];
  for (const [i, t] of paths.entries()) {
    if (enough(v, group, i))
      levels.push([
        String(i),
        t.name.map((n) => n + ' ★ ' + t.skill + ' · ⚡ ' + (t.energy + weather * 3)).join('|'),
      ]);
    else if (i > 0)
      show(
        t.name
          .map(
            (n) =>
              '🔒 ' +
              n +
              ' · ★ ' +
              t.skill +
              ' · ⚡ ' +
              (t.energy + weather * 3) +
              (i === 2 ? ' · ⛏ 13+' : ''),
          )
          .join('|'),
      );
  }
  const why =
    p.lifeStage === 'toddler' || (group.some((q) => q.lifeStage === 'child') && !group.some(isAdult))
      ? 'Med en vuxen från skolålder|School age with an adult'
      : reserved(u) || expedition(s, p.id)
        ? '…'
        : weather > 1
          ? climate(s)[1]
          : !h.n.gear
            ? 'Köp rep och hjälmar|Buy ropes and helmets'
            : !levels.length
              ? '⚡ ' + (26 + 3 * weather)
              : '';
  const title = town.t.site1 === lot.id ? 'Topptur|Summit' : '→ Lindvallen · Topptur|→ Lindvallen · Summit';
  work('peak', title, 68, () => {}, { options: levels, why, minutes: 60 });
  if (h.t.lastSummit) show(h.t.lastSummit);
}
function schedule(c: LifeContext, members: Person[], r: Trek) {
  const route = paths[r.path],
    pt = route.stations[r.at];
  const duration = r.shelter
    ? 12
    : r.descending
      ? r.at
        ? 3
        : 1
      : r.at === route.stations.length - 1
        ? 9
        : r.at
          ? 6 + r.path
          : 4;
  const run = task(
    c,
    members,
    'mountain.team',
    r.shelter ? 26 : 68,
    duration,
    point(pt[0], pt[1]),
    '',
    39,
    'terrain',
  );
  if (!run.ok) return run;
  const j = c.s.journal!.chapters.jobs.find((j) => j.key === 'mountain.team' && j.who[0] === members[0].id)!;
  j.ascent = r;
  for (const q of members) {
    const a = q.queue.find((a) => j.pending.includes(a.id));
    if (a) {
      a.data.pitch = r.at;
      a.data.ledge = r.shelter;
      a.data.descentTeam = r.descending;
    }
  }
  return ok;
}
export function setOut(c: LifeContext, v: View, value: string, passengers?: string[]) {
  const members = team(v, passengers);
  if (!enough(v, members, +value) || risk(v.s) > 1 || !v.h.n.gear) return fail('Check equipment and energy.');
  if (v.lot.id !== v.town.t.site1) return planTrip(c, v, 1, 'peak', value, members);
  return schedule(c, members, trek(+value));
}
export function trailControl(s: WorldState, p: Person, input: string) {
  const j = expedition(s, p.id),
    r = j?.ascent;
  if (!r || !j) return fail('Start an expedition.');
  const h = book(s.journal!.square, j.house);
  if (input === 'back' && !r.descending) {
    r.turning = true;
    r.rest = false;
    return ok;
  }
  if (input === 'rest' && !(r.descending && r.at === 0) && r.breaks < 3 && !r.shelter && !r.turning) {
    r.rest = !r.rest;
    return ok;
  }
  if (input === 'tea' && h.n.med > 0) {
    add(h, 'med', -1);
    for (const id of j.who) {
      const q = s.people[id];
      q.needs.energy = clamp(q.needs.energy + 12);
      book(s.journal!.square, id).n.trailUntil = Math.ceil(s.clock.minutes) + 120;
    }
    return ok;
  }
  return fail('Wait for a safe ledge.');
}
export function nextPitch(c: LifeContext, j: Job) {
  const s = c.s,
    r = j.ascent;
  if (!r || j.lot !== s.journal!.square.books.town?.t.site1) return;
  const x = s.journal!.square,
    h = book(x, j.house);
  const members = j.who.map((id) => s.people[id]);
  const trail = paths[r.path];
  const weather = risk(s);
  const leader = members[0];
  if (!members.every(Boolean)) return;
  if (r.shelter) {
    for (const q of members) {
      q.needs.energy = clamp(q.needs.energy + (h.n.spikes ? 17 : 11));
      q.needs.fun = clamp(q.needs.fun + 3);
    }
    r.shelter = false;
  } else if (!r.descending && r.at > 0) {
    for (const q of members) {
      const u = book(x, q.id);
      const weary =
        trail.cost +
        weather +
        (q.lifeStage === 'child' ? 1 : 0) -
        (h.n.spikes ? 1 : 0) -
        (u.n.trailUntil > s.clock.minutes ? 2 : 0);
      q.needs.energy = clamp(q.needs.energy - Math.max(1, weary));
      c.sim.practice(q, q.lifeStage === 'child' ? 'creativity' : 'fitness', 4 + r.path * 2);
      if (r.at === 2) add(u, 'climb');
    }
  }
  const tired = members.find((q) => q.needs.energy < 18 || q.needs.hunger < 8);
  if (!r.descending) {
    if (weather > 1 || r.turning || (tired && !r.rest)) {
      r.reason = weather > 1 ? 'storm' : r.turning ? 'turn' : 'tired';
      r.descending = true;
      r.rest = false;
      log(
        s,
        j.house,
        tired?.firstName || leader.firstName,
        '↩ ' + (weather > 1 ? climate(s)[1] : r.turning ? '⛰' : '⚡'),
      );
    } else if (r.at === trail.stations.length - 1 && !r.rest) {
      r.summit = true;
      r.descending = true;
      for (const q of members) {
        add(book(x, q.id), 'peaks');
        add(book(x, q.id), 'peak');
        addMemory(s, q, {
          kind: 'other',
          importance: 3,
          text: '⛰ ' + trail.name[0] + ' · ' + members.map((p) => p.firstName).join(' · '),
        });
        for (const o of members) if (q.id < o.id) bond(s, q, o, 5);
      }
      log(s, j.house, leader.firstName, '⚑ ' + trail.name[0]);
    }
  }
  if (r.descending && r.at === 0) {
    h.t.lastSummit =
      (r.summit ? '⚑ ' : '↩ ') + trail.name[0] + ' · ' + members.map((p) => p.firstName).join(' · ');
    h.n.lastSummit = Math.floor(s.clock.minutes);
    h.n.chapter39 = 1;
    h.n.trailSuccess = +r.summit;
    if (r.summit) add(h, 'prestige');
    for (const q of members) {
      add(book(x, q.id), 'homeSafe');
      q.needs.fun = clamp(q.needs.fun + (r.summit ? 17 : 4));
    }
    log(s, j.house, leader.firstName, h.t.lastSummit);
    return;
  }
  if (r.rest && r.breaks < 3 && weather < 2) {
    r.rest = false;
    r.shelter = true;
    r.breaks++;
  } else r.at += r.descending ? -1 : 1;
  const result = schedule(c, members, r);
  if (!result.ok) log(s, j.house, leader.firstName, result.reason);
}
