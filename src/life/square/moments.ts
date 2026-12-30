import type { WorldState, Person } from '../../core/types';
import type { GameEvent } from '../../core/events';
import { isAdult } from '../../core/relations';
import { type LifeContext, fail } from '../shared';
import { free, task, type Job } from '../chapter';
import { currentWeather, isOutdoors } from '../../sim/weather';
import { familyTie, peekRel } from '../../sim/relationships';
import { type Pack, type Moment, meets, reason, parsePack, muted } from './addons';
import { type Entry, type View, add, clamp, log, book } from './model';

// Only completed, ordinary game events can trigger a rule. No scripts, injected
// interactions or player-provided regular expressions are ever evaluated.
const tested = new WeakMap<Entry, Map<string, { raw: string; pack?: Pack }>>();
function installed(h: Entry, k: string) {
  let saved = tested.get(h);
  if (!saved) tested.set(h, (saved = new Map()));
  if (saved.get(k)?.raw !== h.t[k]) saved.set(k, { raw: h.t[k], pack: parsePack(h.t[k]) });
  return saved.get(k)?.pack;
}
function match(s: WorldState, p: Person, m: Moment, when: number) {
  const where = p.location;
  if (where.kind !== 'lot' || !m.days.includes(String(Math.floor(when / 1440) % 7))) return false;
  if (m.weather !== 'all' && currentWeather(s) !== m.weather) return false;
  if (m.place === 'home') return where.lotId === s.households[p.householdId]?.homeLotId;
  return (
    m.place === 'here' ||
    m.place === s.lots[where.lotId]?.venueType ||
    (m.place === 'arts' && where.lotId === s.journal?.square.books.town?.t.site3)
  );
}
function ready(s: WorldState, p: Person, k: string, a: Pack) {
  const u = s.journal!.square.books[p.id],
    m = a.moment!,
    now = s.clock.minutes;
  return (
    meets(p, a) &&
    !u?.n['pause.' + k] &&
    !(u?.n['until.' + k] > now) &&
    p.needs[m.need] <= m.below &&
    match(s, p, m, now)
  );
}
function award(s: WorldState, p: Person, k: string, a: Pack) {
  const x = s.journal!.square,
    u = book(x, p.id),
    m = a.moment!;
  u.n['until.' + k] = Math.ceil(s.clock.minutes) + m.cooldown;
  u.n['won.' + k] = Math.ceil(s.clock.minutes);
  add(u, 'score.' + k);
  p.needs[m.need] = clamp(p.needs[m.need] + m.gain);
  log(s, p.householdId, p.firstName, '✓ ' + a.name + (m.success ? ' · ' + m.success : ''));
}
type When = Moment['when'];
function trigger(c: LifeContext, p: Person, events: When[]) {
  const s = c.s,
    h = s.journal?.square.books[p.householdId];
  if (!h || muted(h)) return;
  for (const k in h.t) {
    if (!/^pack\d+$/.test(k) || h.n[k]) continue;
    const a = installed(h, k),
      m = a?.moment;
    if (
      !a ||
      !m ||
      a.type === 'social' ||
      !events.includes(m.when) ||
      (m.when === 'clock' && m.at !== s.clock.minutes % 1440)
    )
      continue;
    if (!ready(s, p, k, a) || reason(h, a)) continue;
    award(s, p, k, a);
  }
}
export function timeRules(c: LifeContext) {
  const { s } = c;
  for (const family of Object.values(s.households)) {
    const h = s.journal!.square.books[family.id];
    if (!h || muted(h)) continue;
    for (const k in h.t) {
      if (!/^pack\d+$/.test(k) || h.n[k]) continue;
      const a = installed(h, k);
      if (
        !a?.moment ||
        a.type === 'social' ||
        a.moment.when !== 'clock' ||
        a.moment.at !== s.clock.minutes % 1440
      )
        continue;
      if (reason(h, a)) continue;
      for (const id of family.memberIds) {
        const p = s.people[id];
        if (p && ready(s, p, k, a)) award(s, p, k, a);
      }
    }
  }
}
export function storyEvent(c: LifeContext, e: GameEvent) {
  const s = c.s;
  if (e.type === 'social' && e.accepted) {
    for (const id of [e.actorId, e.targetId]) if (s.people[id]) trigger(c, s.people[id], ['chat']);
    return;
  }
  if (e.type === 'career' && e.what === 'paid' && s.people[e.personId])
    return trigger(c, s.people[e.personId], ['work']);
  if (e.type !== 'action.finished' || e.result !== 'done') return;
  const p = s.people[e.personId],
    h = p && s.journal!.square.books[p.householdId];
  if (!h || !Object.keys(h.t).some((k) => /^pack\d+$/.test(k))) return;
  const id = e.interactionId,
    events: When[] = [];
  if (/^(eat|haveMeal|haveBreakfast|dine|finishMeal)/i.test(id)) events.push('meal');
  if (/^(sleep|nap)/i.test(id)) events.push('sleep');
  if (/swim|paddleAtEdge/i.test(id)) events.push('swim');
  if (/study|homework|readSkill|learn|goToSchool/i.test(id)) events.push('study');
  if (/^read/i.test(id)) events.push('read');
  if (/freelance|workShift/i.test(id)) events.push('work');
  if (/^play|game|carePlay|puzzle|watchTv/i.test(id)) events.push('play');
  if (!/^(walk|goTo|travel|wait|stand|route|listen|chapterTask)/i.test(id) && isOutdoors({ state: s }, p))
    events.push('outdoors');
  if (events.length) trigger(c, p, events);
}
export function paidAssignment(c: LifeContext, p: Person) {
  trigger(c, p, ['work']);
}

function partners(s: WorldState, p: Person, q: Person, a: Pack) {
  if (!q || q === p || !meets(p, a) || !meets(q, a)) return false;
  const role = a.moment?.role;
  if (role === 'peers' && p.lifeStage !== q.lifeStage && !(isAdult(p) && isAdult(q))) return false;
  if (role === 'family' && ['none', 'roommate'].includes(familyTie(s, p.id, q.id))) return false;
  const need = role === 'close' ? 55 : role === 'friends' || a.scope === 'friend' ? 20 : 0;
  const a1 = peekRel(s, p.id, q.id),
    a2 = peekRel(s, q.id, p.id);
  return a1.familiarity >= 10 && Math.min(a1.friendship, a2.friendship) >= need;
}
const scenes = { talk: 88, show: 50, teach: 36, craft: 76, music: 66, practice: 43, watch: 41, relax: 44 };
export function storyPage(v: View, k: string, a: Pack) {
  const { p, s, u, h, show, act, now } = v,
    m = a.moment!;
  const until = u.n['until.' + k] || 0;
  const blocked =
    until > now
      ? '⏳ ' + Math.ceil(until - now) + ' min'
      : !match(s, p, m, now)
        ? '⌂ · ☀'
        : p.needs[m.need] > m.below
          ? '≤ ' + m.below
          : '';
  const status = a.name + ' · ✓ ' + (u.n['score.' + k] || 0);
  if (a.type !== 'social') {
    const paused = u.n['pause.' + k];
    act('track.' + k, (paused ? '▷ ' : '⏸ ') + status, () => {
      u.n['pause.' + k] = +!paused;
    });
    if (blocked) show(a.name + ' · ' + blocked);
    return;
  }
  show(status);
  for (const q of Object.values(s.people)) {
    if (q.location.kind !== 'lot' || q.location.lotId !== v.lot.id || !partners(s, p, q, a)) continue;
    act(
      k + '.' + q.id,
      a.name + ' · ' + q.firstName + ' · ' + m.minutes + ' min',
      (c) => {
        if (!ready(s, p, k, a) || !partners(s, p, q, a) || reason(h, a))
          return fail('Choose an available option.');
        const result = c.sim.storyReply(p, q, k, '', '', 0);
        if (result.blocked) return fail(result.blocked);
        return task(
          c,
          [p, q],
          'creator.story',
          scenes[m.activity],
          m.minutes,
          undefined,
          k + ',' + a.revision,
          47,
          'social',
        );
      },
      { why: blocked || (!free(s, p) || !free(s, q) ? '⏳' : '') },
    );
  }
}
export function resolveStory(c: LifeContext, j: Job) {
  const s = c.s,
    [p, q] = j.who.map((id) => s.people[id]),
    [k, rev] = j.id.split(',');
  const h = s.journal!.square.books[j.house],
    a = parsePack(h?.t[k]),
    m = a?.moment;
  if (
    !p ||
    !q ||
    !a ||
    !m ||
    a.type !== 'social' ||
    p.householdId !== j.house ||
    a.revision !== +rev ||
    j.duration !== m.minutes ||
    !ready(s, p, k, a) ||
    reason(h, a) ||
    !partners(s, p, q, a)
  )
    return;
  const result = c.sim.storyReply(p, q, k, a.answer || '✓', m.no || '✕', m.friendly, true);
  if (result.blocked) return;
  const u = book(s.journal!.square, p.id);
  if (!result.accepted) {
    u.n['until.' + k] = Math.ceil(s.clock.minutes) + m.cooldown;
    log(s, j.house, q.firstName, '✕ ' + a.name + ' · ' + m.no);
    return;
  }
  award(s, p, k, a);
  q.needs[m.need] = clamp(q.needs[m.need] + m.gain);
  log(s, j.house, q.firstName, a.answer || '✓');
}
