import type { WorldState, Person } from '../core/types';
import { peer, cleanPairs, pairFor, like, profile, type ArcAction } from './arc';
import { task, stop, local, type Job } from './chapter';
import { type LifeContext, fail, ok } from './shared';
import { addMemory, applyRelDelta } from '../sim/relationships';
import { log, year } from './year';
export const dates = ['steady', 'fika', 'hands', 'embrace', 'peck', 'dance'] as const;
const labels: Record<string, string[]> = {
  steady: ['Blev ihop', 'Going steady'],
  fika: ['Första fikan', 'Café date'],
  hands: ['Hand i hand', 'Holding hands'],
  embrace: ['En kram', 'Hug'],
  peck: ['En puss', 'A kiss'],
  dance: ['Baldans', 'Prom dance'],
  friends: ['Bal med vänner', 'Prom with friends'],
  prom: ['Skolbal', 'Prom'],
};
export function checkAges(c: LifeContext) {
  const s = c.s;
  cleanPairs(s);
  for (const j of [...s.journal!.chapters.jobs])
    if (j.key.startsWith('first.')) {
      const [a, b] = j.who.map((id) => s.people[id]);
      if (!a || !b || !peer(s, a, b)) stop(c, j);
    }
}
export function firstLove(c: LifeContext, p: Person, q: Person | undefined, a: ArcAction) {
  const s = c.s,
    m = s.journal!.arc,
    act = a.action;
  if (act === 'toggleLove') {
    m.disabled = !m.disabled;
    checkAges(c);
    return ok;
  }
  if (p.lifeStage !== 'teen') return fail('Choose a teen.');
  if (act === 'optout') {
    const b = profile(s, p);
    b.score.optout = +!b.score.optout;
    checkAges(c);
    return ok;
  }
  if (act === 'prom') return task(c, [p], 'ball', 49, 24);
  if (act === 'friends' && q && q.lifeStage === 'teen' && p !== q) return task(c, [p, q], 'friends', 49, 24);
  if (!q || !peer(s, p, q)) return fail('Choose a teen of a similar age outside the family.');
  const old = pairFor(s, p.id, q.id);
  if (!old && m.pairs.length >= 500) return fail('Too many connections.');
  const x = old ?? {
    a: p.id,
    b: q.id,
    interest: [] as string[],
    ask: '',
    verb: '',
    no: '',
    past: false,
    together: false,
    visits: 0,
  };
  if (!old) m.pairs.push(x);
  const cancel = () => {
    for (const j of [...s.journal!.chapters.jobs])
      if (j.key.startsWith('first.') && j.who.includes(p.id) && j.who.includes(q.id)) stop(c, j);
    x.ask = x.verb = '';
  };
  if (act === 'crush') {
    if (x.interest.includes(p.id)) x.interest = x.interest.filter((i) => i !== p.id);
    else x.interest.push(p.id);
    return ok;
  }
  if (act === 'split' && x.together) {
    cancel();
    x.together = false;
    x.past = true;
    x.no = p.id;
    for (const u of [p, q]) {
      profile(s, u).score.sad = s.clock.minutes + 480;
      log(s, u, 'Vi gjorde slut', 'We broke up');
    }
    return ok;
  }
  if (act === 'reopen' && x.no === p.id) {
    x.no = '';
    return ok;
  }
  if (act === 'withdraw') {
    cancel();
    return ok;
  }
  if (act === 'decline' && x.ask === q.id) {
    x.no = p.id;
    cancel();
    profile(s, q).score.sad = s.clock.minutes + 120;
    return ok;
  }
  if (x.no) return fail('Respect their answer.');
  const responding = act === 'yes' && x.ask === q.id;
  const verb = responding ? x.verb : act;
  if (!dates.some((t) => t === verb) || (!responding && x.ask)) return fail('No open invitation.');
  const partnered = (id: string) => m.pairs.some((y) => y.together && (y.a === id || y.b === id) && y !== x);
  if (partnered(p.id) || partnered(q.id) || (verb === 'steady' && x.together))
    return fail('Already in a relationship.');
  if (!x.together && !['steady', 'fika'].includes(verb)) return fail('Ask to go steady first.');
  if (!responding) {
    if (!local(s, p) || !local(s, q)) return fail('Meet on the same lot first.');
    if (!x.interest.includes(p.id) && !x.together) return fail('Choose a crush first.');
    if (!q.isNpc || q.householdId === s.activeHouseholdId) {
      x.ask = p.id;
      x.verb = verb;
      return ok;
    }
    // NPCs answer for themselves. A refusal cannot be retried by the asker.
    if (like(s, p, q) < (verb === 'fika' ? 10 : 25) || q.needs.energy < 12) {
      x.no = q.id;
      profile(s, p).score.sad = s.clock.minutes + 120;
      return ok;
    }
  }
  if (!local(s, p) || !local(s, q)) return fail('Meet on the same lot first.');
  const r = task(
    c,
    [p, q],
    'first.' + verb,
    verb === 'fika' ? 6 : verb === 'dance' ? 49 : 88,
    verb === 'fika' ? 18 : 5,
  );
  if (r.ok) {
    x.ask = x.verb = '';
  }
  return r;
}
export function firstDone(c: LifeContext, j: Job) {
  const s = c.s,
    [p, q] = j.who.map((id) => s.people[id]),
    rom = j.key.startsWith('first.');
  const verb = rom ? j.key.slice(6) : j.key === 'ball' ? 'prom' : 'friends';
  if (!labels[verb] || !p || p.lifeStage !== 'teen' || (q && q.lifeStage !== 'teen')) return;
  if (rom) {
    const x = q && pairFor(s, p.id, q.id);
    if (!x || !peer(s, p, q) || x.no || (!x.together && !['steady', 'fika'].includes(verb))) return;
    if (verb === 'steady') {
      if (s.journal!.arc.pairs.some((y) => y.together && [y.a, y.b].some((id) => j.who.includes(id)))) return;
      x.together = true;
      x.interest = j.who.slice();
    }
    x.visits++;
  }
  for (const id of j.who) {
    const a = s.people[id],
      other = a === p ? q : p;
    if (other) applyRelDelta(s, a.id, other.id, { friendship: 3, trust: 1 }, s.clock.minutes);
    a.needs.social = Math.min(100, a.needs.social + 16);
    if (['prom', 'friends', 'dance'].includes(verb)) {
      year(s, a.householdId).partyUntil = s.clock.minutes + 90;
      profile(s, a).choice.prom = other?.firstName || a.firstName;
      profile(s, a).choice.promId = other?.id || a.id;
      addMemory(s, a, {
        kind: 'party',
        text: '♬ ' + a.firstName + (other ? ' + ' + other.firstName : ''),
        importance: 3,
        ...(other ? { withId: other.id } : {}),
      });
    }
    const tail = other ? ' · ' + other.firstName : '';
    log(s, a, labels[verb][0] + tail, labels[verb][1] + tail);
  }
}
