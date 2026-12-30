import { inActiveEvent } from '../../sim/events';
import { shiftOn } from '../../sim/careers';
import { nearby } from '../chapter';
import { isProcessed } from '../../core/state';
import { formatClock } from '../../core/clock';
import type { WorldState, Person } from '../../core/types';
import { isAdult } from '../../core/relations';
import { addMemory } from '../../sim/relationships';
import { booked } from '../../sim/city/commitments';
import { livesHere, localOrGuest } from '../../sim/city/residents';
import { passageFor } from '../../sim/city/connections';
import { isVisitPending } from '../../sim/visitors';
import { eventSkill, programme, plaza, liveNow, showHours, subject } from '../../world/city/calendar';
import { type LifeContext, ref } from '../shared';
import { type Square, type View, type Option, book, add, log, pay, clamp } from './model';

export type Round = { id: string; name: string; score: number; registered: number; home: string };
export type Edition = { day: number; headlines: string[]; venue?: string; podium?: Round[] };
type Outing = { day: number; until: number; place: string; slot: number; task?: string };
export type CivicLife = {
  editions?: Edition[];
  contestants?: Round[];
  crowd?: Record<string, Outing>;
};
const valid = (v: unknown) => typeof v === 'string' && v.length <= 500 && !/[\x00-\x1f<>|]/.test(v);
const small = (v: number) => Number.isInteger(v) && v >= 0 && v < 1e10;
function rankings(list?: Round[]) {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  return list
    .filter((r) => {
      if (
        !r ||
        !ref(r.id) ||
        !ref(r.home) ||
        !valid(r.name) ||
        !small(r.score) ||
        r.score > 100 ||
        !small(r.registered) ||
        seen.has(r.id)
      )
        return false;
      seen.add(r.id);
      return true;
    })
    .sort((a, b) => b.score - a.score || a.registered - b.registered)
    .slice(0, 200);
}
export function readCivicLife(s: WorldState, x: Square, raw?: CivicLife) {
  const today = Math.floor(s.clock.minutes / 1440);
  x.editions = Array.isArray(raw?.editions)
    ? raw.editions.slice(-112).flatMap((e) => {
        if (!e || !small(e.day) || e.day > today || !Array.isArray(e.headlines)) return [];
        return [
          {
            day: e.day,
            headlines: e.headlines.filter(valid).slice(0, 12),
            venue: valid(e.venue) ? e.venue : undefined,
            podium: rankings(e.podium).slice(0, 3),
          },
        ];
      })
    : [];
  x.contestants = rankings(raw?.contestants).filter(
    (r) => !!s.people[r.id] && Math.floor(r.registered / 1440) === today,
  );
  x.crowd = {};
  for (const [id, q] of Object.entries(raw?.crowd || {})) {
    if (
      !ref(id) ||
      !s.people[id] ||
      !q ||
      !small(q.day) ||
      !small(q.until) ||
      !ref(q.place) ||
      !s.lots[q.place] ||
      !small(q.slot) ||
      q.slot > 5 ||
      (q.task && !ref(q.task))
    )
      continue;
    x.crowd[id] = q;
  }
}
export function printToday(s: WorldState, day: number) {
  const x = s.journal!.square;
  const editions = (x.editions ??= []);
  if (editions.at(-1)?.day === day) return;
  const headlines = x.history.filter(
    (z) => z.day === day - 1 && /^(🎳|🏛|🔥|📢|🏆|♻|⚽|🎨|🏅|🎪)/u.test(z.text),
  );
  const venue = programme(s, day).venue?.name;
  const lines = Array.from(new Set(headlines.map((a) => a.name + ' · ' + a.text))).slice(-12);
  editions.push({
    day,
    headlines: lines,
    venue,
    podium: rankings(x.contestants)
      .filter((q) => Math.floor(q.registered / 1440) === day - 1)
      .slice(0, 3),
  });
  if (editions.length > 112) editions.shift();
  x.contestants = x.contestants?.filter((q) => Math.floor(q.registered / 1440) === day) || [];
}

export const themes = [
  ['Precision', 'Precision'],
  ['Fantasi', 'Imagination'],
  ['Samspel', 'Connection'],
];
export const jury = (day: number) => (Math.floor(day / 4) + day * 2 + 1) % 3;
const frequencies = ['Folk', 'Jazz', 'Pop', 'Sport', 'Kultur', 'Nyheter'];
function entry(c: LifeContext, p: Person, focus: number, day: number) {
  const { s } = c,
    x = s.journal!.square;
  const u = book(x, p.id),
    h = book(x, p.householdId);
  if (u.n.stageDay === day + 1 || x.contestants?.some((q) => q.id === p.id)) return;
  const skill = eventSkill(p, day),
    ability = p.skills[skill]?.level || 0;
  const style = focus === jury(day) ? 18 : 4;
  const needs = (p.needs.energy + p.needs.fun + p.needs.social) / 300;
  const warm = u.n.fair === day + 1;
  const n = Math.min(100, Math.round(20 + ability * 4 + style + 18 * needs + (warm ? 10 : 0)));
  const name = (p.firstName + ' ' + p.lastName).trim();
  const list = (x.contestants ??= []);
  list.push({ name, score: n, id: p.id, home: p.householdId, registered: Math.floor(s.clock.minutes) });
  list.sort((a, b) => b.score - a.score || a.registered - b.registered);
  u.n.stageDay = day + 1;
  u.n.stageScore = n;
  c.sim.practice(p, skill, 26);
  add(h, 'find' + (day % 3));
  add(h, 'prestige');
  p.needs.social = clamp(p.needs.social + 14);
  addMemory(s, p, { kind: 'other', importance: 2, text: subject(day)[0] + ' · ' + n + '/100' });
  log(s, p.householdId, p.firstName, '🎪 ' + subject(day)[0] + ' · ' + n + '/100');
}
function award(c: LifeContext, day: number) {
  const { s } = c,
    x = s.journal!.square;
  const town = book(x, 'town');
  if (town.n.lastShow === day + 1) return;
  town.n.lastShow = day + 1;
  const ribbons = [75, 40, 15];
  for (const [i, q] of rankings(x.contestants)
    .filter((q) => Math.floor(q.registered / 1440) === day)
    .slice(0, 3)
    .entries()) {
    if (!s.households[q.home]) continue;
    pay(c, q.home, ribbons[i], subject(day)[0]);
    log(s, q.home, q.name, '🏅 ' + (i + 1) + ' · ' + subject(day)[0] + ' · $' + ribbons[i]);
    add(book(x, q.home), 'ribbon' + i);
    if (s.people[q.id])
      addMemory(s, s.people[q.id], {
        kind: 'other',
        importance: 3,
        text: '🏅 ' + subject(day)[0] + ' · ' + (i + 1),
      });
  }
}
export function festivalCommands(v: View, end = false, startedAt?: number) {
  const { p, s, h, u, db, lot, day, now, show, act, work, land } = v;
  const { venue, theme } = programme(s, day);
  const skill = eventSkill(p, day);
  const record = Object.values(s.people)
    .filter((z) => z.skills[skill]?.level)
    .sort((a, b) => b.skills[skill].level - a.skills[skill].level)
    .slice(0, 4);
  if (record.length)
    show(
      (db.skills[skill]?.name || skill) +
        ' · ' +
        record.map((a) => a.firstName + ' ★' + a.skills[skill].level).join(' · '),
    );
  const done = u.n.fair === day + 1;
  work(
    'fair',
    'Öva hemma eller på plats|Rehearse anywhere',
    theme[4],
    (c) => {
      add(h, 'find' + (day % 3));
      c.sim.practice(p, skill, 14);
      u.n.fair = day + 1;
    },
    { why: done || Math.floor((startedAt ?? now) / 1440) !== day ? 'I morgon|Tomorrow' : '', minutes: 18 },
  );
  act(
    'radio',
    'Radio',
    (_, id) => {
      land.t.radio = id;
    },
    {
      options: frequencies.map((a, i) => [
        a,
        (a === land.t.radio ? '✓ ' : '') + (i === 5 ? 'Nyheter|Local news' : i === 4 ? 'Kultur|Culture' : a),
      ]),
    },
  );
  const tuned = land.t.radio || 'Folk';
  work(
    'broadcast',
    'Lyssna på lokalradion|Listen to the local station',
    41,
    (c) => {
      u.n.tips = day + 1;
      const radioSkill = ['music', 'music', 'music', 'fitness', 'painting', skill][
        Math.max(0, frequencies.indexOf(tuned))
      ];
      c.sim.practice(p, p.lifeStage === 'child' ? 'creativity' : radioSkill, 6);
      p.needs.fun = clamp(p.needs.fun + 9);
    },
    { minutes: 7 },
  );
  if (!venue) return;
  if (venue.id !== lot.id) {
    act('festival', '→ ' + venue.name, (c) => c.sim.travel([p.id], venue.id));
    return;
  }
  const gate = plaza(s)!;
  const at = end ? (startedAt ?? now) : now;
  const { opening, closing } = showHours(day);
  const can = liveNow(s) && Math.floor(at / 1440) === day && (at % 1440) + 24 < closing;
  if (u.n.stageDay !== day + 1)
    work('stage', theme[5] + '|' + theme[6], theme[4], (c, id) => entry(c, p, Number(id), day), {
      goal: gate,
      options: themes.map((a, i) => [String(i), a.join('|')] as Option),
      minutes: 22,
      why: can ? '' : formatClock(opening) + ' – ' + formatClock(closing - 25),
    });
  if (liveNow(s) && u.n.watched !== day + 1)
    work(
      'audience',
      'Heja på deltagarna|Cheer for the contestants',
      49,
      () => {
        p.needs.fun = clamp(p.needs.fun + 15);
        p.needs.social = clamp(p.needs.social + 12);
        u.n.watched = day + 1;
      },
      { goal: { ...gate, x: gate.x + 2 }, minutes: 12 },
    );
  if (u.n.stageDay === day + 1) show('🏅 ' + p.firstName + ' · ' + u.n.stageScore + '/100');
}

function hasTime(c: LifeContext, p: Person, day: number) {
  const { s } = c;
  if (
    !p.isNpc ||
    p.householdId === s.activeHouseholdId ||
    !isAdult(p) ||
    !localOrGuest(s, p) ||
    !livesHere(s, p) ||
    p.location.kind !== 'lot' ||
    p.carriedBy ||
    p.moveOrder ||
    p.queue.some((a) => a.source !== 'autonomy') ||
    p.needs.energy < 30 ||
    p.needs.hunger < 25 ||
    inActiveEvent(s, p.id) ||
    booked(s, p, 125) ||
    isVisitPending(s, p.id) ||
    Object.values(s.people).some((q) => q.carriedBy === p.id) ||
    s.journal!.square.books[p.id]?.n.stageDay === day + 1
  )
    return false;
  if (s.journal!.chapters.jobs.some((j) => j.who.includes(p.id))) return false;
  const h = s.households[p.householdId];
  if (
    h?.memberIds.some((id) => ['toddler', 'baby'].includes(s.people[id]?.lifeStage)) &&
    !h.memberIds.some(
      (id) =>
        id !== p.id &&
        s.people[id] &&
        isAdult(s.people[id]) &&
        livesHere(s, s.people[id]) &&
        !booked(s, s.people[id], 60),
    )
  )
    return false;
  for (let d = day - 1; d <= day + 1; d++) {
    const shift = shiftOn(c.db, p, d);
    if (
      shift &&
      shift.start <= s.clock.minutes + 125 &&
      shift.end > s.clock.minutes &&
      !isProcessed(s, shift.occurrence)
    )
      return false;
  }
  return true;
}
export function podium(c: LifeContext, p: Person, id: string, won: boolean) {
  const { s } = c,
    q = s.journal!.square.crowd?.[p.id];
  if (!q || !q.task || q.task !== id) return;
  delete q.task;
  if (
    won &&
    p.location.kind === 'lot' &&
    p.location.lotId === q.place &&
    q.day === Math.floor(s.clock.minutes / 1440) &&
    liveNow(s)
  ) {
    entry(c, p, (q.slot + p.firstName.length + q.day) % 3, q.day);
    q.until = Math.min(q.until, Math.floor(s.clock.minutes) + 25);
  }
}
export function festivalTick(c: LifeContext) {
  const { s } = c,
    x = s.journal!.square;
  const now = s.clock.minutes,
    m = now % 1440,
    day = Math.floor(now / 1440);
  if (!x.editions?.length || x.editions.at(-1)?.day !== day) printToday(s, day);
  const { opening, closing } = showHours(day);
  if (m >= closing) award(c, day);
  if (m % 3 !== 0) return;
  const people = (x.crowd ??= {});
  const open = liveNow(s) && s.settings.visitors && s.journal!.village.visits !== 0;
  const { theme, venue } = programme(s, day);
  for (const [id, q] of Object.entries(people)) {
    const p = s.people[id];
    if (!p || !p.isNpc || p.householdId === s.activeHouseholdId) {
      delete people[id];
      continue;
    }
    const l = p.location;
    const traveling = passageFor(s, id);
    if (traveling && traveling.to === q.place) continue;
    if (l.kind !== 'lot' || l.lotId !== q.place || !localOrGuest(s, p)) {
      delete people[id];
      continue;
    }
    if (q.task && p.queue.some((a) => a.id === q.task)) continue;
    if (!open || now >= q.until || venue?.id !== l.lotId || inActiveEvent(s, id) || isVisitPending(s, p.id)) {
      delete people[id];
      if (!p.queue.some((a) => a.source !== 'autonomy') && !inActiveEvent(s, id)) {
        const home = s.households[p.householdId]?.homeLotId;
        if (home) c.sim.arrangeVisit(p, home, true);
      }
      continue;
    }
    if (x.books[id]?.n.stageDay === day + 1 || p.queue.some((a) => a.source !== 'autonomy')) continue;
    const pad = plaza(s)!;
    const target = nearby(c, p, { ...pad, x: pad.x + [-2, 2, -1, 1][q.slot % 4], z: pad.z - (q.slot % 2) });
    if (!target) continue;
    const r = c.sim.queue(id, {
      interactionId: 'chapterTask',
      target: { kind: 'tile', ...target },
      source: 'schedule',
      data: {
        chapter: 'square.stage',
        scene: theme[4],
        minutes: 22,
        ready: true,
        icon: 'star',
        roleIndex: 0,
        propIndex: 7,
      },
    });
    if (r.ok) q.task = r.actionId;
  }
  if (
    !venue ||
    !open ||
    m < opening + 30 ||
    m > closing - 100 ||
    m % 60 !== 30 ||
    Object.keys(people).length >= 3
  )
    return;
  // Shift workers take turns. The journey and performance have to finish
  // in the actual town before a result goes up on the board.
  const allowed = Object.values(s.people).filter((p) => !people[p.id] && hasTime(c, p, day));
  const slots = Object.values(people).map((q) => q.slot);
  const slot = [0, 1, 2].find((i) => !slots.includes(i));
  if (slot === undefined) return;
  for (let i = 0; i < allowed.length; i++) {
    const p = allowed[(day + i + Math.floor(m / 60)) % allowed.length];
    if (!c.sim.arrangeVisit(p, venue.id)) continue;
    people[p.id] = { day, place: venue.id, until: now + 105, slot };
    break;
  }
}
