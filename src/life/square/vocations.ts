import type { Person, WorldState } from '../../core/types';
import { isAdult } from '../../core/relations';
import { formatClock } from '../../core/clock';
import { type LifeContext, fail, ok } from '../shared';
import { agenda } from '../calendar';
import { free, task, type Job } from '../chapter';
import { atVenue } from '../venueContext';
import { travelFor } from '../../sim/city/connections';
import { book, add, log, pay, type Entry, type View, view } from './model';
import { duties, meets, reason, type Pack, parsePack, scheduledShift } from './addons';
import { paidAssignment } from './moments';
import { prepareSite } from './district';

const title = [
  'Skriv i biblioteket|Write in the library',
  'Keramikverkstad|Pottery studio',
  'Robotlabb|Robotics lab',
  'DJ-spelning|DJ set',
  'Dockteater|Puppet theatre',
  'Kundmöte|Meet clients',
  'Träningspass|Coach at the gym',
  'Nattobservatorium|Observatory',
  'Museivisning|Museum tour',
  'Parkarbete|Park work',
  'Arbeta hemifrån|Work from home',
  'Uppdrag på plats|Local commission',
];
export const dutyNames = title;
export const assignment = (u: Entry, a: Pack, k: string) => {
  const v = a.career!,
    n = u.n['score.' + k] || 0;
  const i = v.duties[n % v.duties.length];
  return { duty: duties[i], i, skill: v.profession || duties[i].skill };
};
export const reward = (u: Entry, k: string, a: Pack) => {
  const rank = Math.min(5, Math.floor((u.n['score.' + k] || 0) / a.career!.promotion));
  return Math.floor((a.career!.pay * (100 + rank * 12 + (u.t['branch.' + k] === 'lead' ? 24 : 0))) / 100);
};
function trouble(v: View, k: string, from: number, until: number) {
  const { s, p, db } = v;
  for (let d = Math.floor(from / 1440) - 1; d <= Math.floor(until / 1440); d++) {
    if (d < 0) continue;
    for (const z of agenda(s, db, d)) {
      if (
        z.contract === k ||
        !z.people.includes(p.id) ||
        !['school', 'shift', 'club', 'invite', 'outing', 'return', 'visit'].includes(z.kind)
      )
        continue;
      if (z.start < until && (z.end ?? z.start + 30) > from) return z.label || z.kind;
    }
  }
  for (const businesses of Object.values(s.journal?.arc.cafes || {}))
    for (const shop of businesses) {
      if (shop.manager !== p.id && !shop.staff.includes(p.id)) continue;
      if (!shop.auto && !shop.tabs.length) continue;
      if (shop.tabs.length) return shop.name;
      const a = shop.opens ?? 0,
        b = shop.closes ?? 24;
      for (let d = Math.floor(from / 1440) - 1; d <= Math.floor(until / 1440); d++) {
        if (d * 1440 + 60 * a < until && d * 1440 + 60 * (b + (b <= a ? 24 : 0)) > from) return shop.name;
      }
    }
  return '';
}
function available(u: Entry, p: Person, k: string, a: Pack) {
  const w = a.career!;
  return (
    (p.lifeStage === 'teen' || isAdult(p)) &&
    (isAdult(p) || w.mode !== 'full') &&
    meets(p, a) &&
    (u.n.experience || 0) + (u.n['score.' + k] || 0) >= a.level &&
    (!w.profession || (p.skills[w.profession]?.level || 1) >= w.mastery)
  );
}
const begins = (day: number, a: Pack) => day * 1440 + (a.hour ?? 9) * 60 + a.career!.minute;
export function careerPage(v: View, k: string, a: Pack) {
  const { s, h, p, u, home, act, show, now, day } = v;
  const w = a.career!;
  if (!isAdult(p) && (p.lifeStage !== 'teen' || w.mode === 'full')) return;
  if (w.profession && !v.db.skills[w.profession]) {
    show('⚠ ' + w.profession);
    return;
  }
  const { i, duty, skill } = assignment(u, a, k);
  const label = title[i].split('|');
  const enrolled = u.t.employer === home.id && u.t.contract === k;
  const hasRule = available(u, p, k, a);
  const needed = hasRule
    ? ''
    : (u.n.experience || 0) + (u.n['score.' + k] || 0) < a.level
      ? '★ ' + a.level
      : w.profession + ' ' + w.mastery;
  const next = reward(u, k, a);
  const shift = w.mode !== 'freelance',
    start = shift ? begins(day, a) : Math.ceil(now);
  const xp = u.n['score.' + k] || 0;
  const branch = u.t['branch.' + k];
  const timing = shift
    ? ' · ' + formatClock(start) + '–' + formatClock(start + w.length)
    : ' · ' + w.length + ' min';
  show(
    a.name +
      ' · $' +
      next +
      timing +
      ' · ' +
      skill +
      ' · ★ ' +
      xp +
      (branch ? ' · ' + w.branches[branch === 'lead' ? 0 : 1] : ''),
  );
  if (xp >= w.promotion && !branch)
    act(
      'branch.' + k,
      a.name + ' ★',
      (_, id) => {
        u.t['branch.' + k] = id;
      },
      {
        options: [
          ['lead', w.branches[0] + ' · +24 %'],
          ['craft', w.branches[1] + ' · 2× XP'],
        ],
      },
    );
  if (enrolled) {
    act('quit.' + k, 'Avsluta tjänsten · ' + a.name + '|Resign · ' + a.name, () => {
      delete u.t.contract;
      delete u.t.employer;
      if (u.t.dispatch === k) cancel(u);
    });
    const today = scheduledShift(s, p, day);
    if (today && now < today.start && !u.t.dispatch)
      act('leave.' + k, 'Ta ledigt i dag|Take today off', (c) => {
        u.n['leave.' + k] = day + 1;
        if (u.n['paidLeave.' + k]) {
          add(u, 'paidLeave.' + k, -1);
          pay(c, home.id, next, 'Paid leave');
        }
      });
  } else if (shift) {
    const prev = u.t.contract && u.t.employer === home.id ? parsePack(h.t[u.t.contract]) : undefined;
    let clash =
      prev?.career && prev.career.mode !== 'freelance' && meets(p, prev) && !reason(h, prev) ? prev.name : '';
    for (let n = day; n < day + 7 && !clash; n++)
      if (a.days!.includes(String(n % 7))) {
        const from = begins(n, a);
        clash = trouble(v, k, from, from + w.length);
        if (!isAdult(p) && ((from % 1440) + w.length > 21 * 60 || w.length > 240)) clash = '21:00';
      }
    act(
      'join.' + k,
      'Ta jobbet · ' + a.name + '|Take the job · ' + a.name,
      () => {
        u.t.contract = k;
        u.t.employer = home.id;
      },
      { why: needed || (clash ? '⚠ ' + clash : '') },
    );
  }
  if (u.t.dispatch === k) {
    act('cancelJob.' + k, 'Avbryt uppdraget · ' + a.name + '|Cancel assignment · ' + a.name, () => cancel(u));
    return;
  }
  const badTime =
    shift &&
    (!a.days?.includes(String(day % 7)) ||
      now < start - 45 ||
      now > start + 45 ||
      u.n['leave.' + k] === day + 1 ||
      u.n['worked.' + k] === day + 1);
  const conflict = badTime ? '' : trouble(v, k, Math.min(start, now), Math.max(now, start) + w.length);
  const late = !isAdult(p) && (Math.max(start, now) % 1440) + w.length > 21 * 60;
  act(
    k,
    label[0] + ' · ' + a.name + '|' + label[1] + ' · ' + a.name,
    (c) => {
      if (!free(s, p) || u.t.dispatch || s.journal!.chapters.jobs.some((j) => j.who.includes(p.id)))
        return fail('Someone is busy or away.');
      const target =
        duty.site !== undefined
          ? prepareSite(c, duty.site)
          : duty.area === 'home'
            ? home.homeLotId
            : duty.area === 'here'
              ? v.lot.id
              : Object.values(s.lots).find((l) => l.venueType === duty.area)?.id;
      if (!target) return fail('Choose a workplace.');
      if (target !== v.lot.id) {
        const r = c.sim.excursion(s, [p.id], target);
        if (!r.ok) return r;
      }
      u.t.dispatch = k;
      u.t.workFor = home.id;
      u.t.dutyAt = target;
      u.t.shiftFrom = v.lot.id;
      u.n.dispatchDay = day + 1;
      u.n.dispatchVersion = a.revision!;
      u.n.workAt = start;
      u.n.workBy = Math.max(now, start) + 120;
      u.n.workBack = +enrolled;
      if (target === v.lot.id && now >= start) {
        const out = clockIn(c, p, h, u, k, a);
        if (!out.ok) cancel(u);
        return out;
      }
    },
    { why: needed || (badTime || late ? '⏳' + timing : conflict ? '⚠ ' + conflict : '') },
  );
}

function cancel(u: Entry) {
  for (const i of ['dispatch', 'workFor', 'dutyAt', 'shiftFrom']) delete u.t[i];
  for (const i of ['dispatchDay', 'dispatchVersion', 'workAt', 'workBy', 'workBack']) delete u.n[i];
}
function clockIn(c: LifeContext, p: Person, h: Entry, u: Entry, k: string, a: Pack) {
  const { duty, i } = assignment(u, a, k);
  const site = c.s.lots[u.t.dutyAt];
  if (!site || site.id !== c.s.activeLotId) return fail('Choose a workplace.');
  const station =
    duty.station &&
    Object.values(site.objects).find(
      (o) =>
        o.defId === duty.station &&
        !o.condition.broken &&
        !c.s.journal?.chapters.jobs.some((j) => j.station === o.id),
    );
  if (duty.station && !station) return fail('Wait for a free station.');
  const id = [k, a.revision, u.n.dispatchDay, i, u.n.workBack, u.t.shiftFrom].join(',');
  const result = task(
    c,
    [p],
    'creator.shift',
    duty.scene,
    a.career!.length,
    undefined,
    id,
    46,
    'work',
    station ? station.id : undefined,
  );
  if (result.ok) {
    u.n['started.' + k] = u.n.dispatchDay;
    cancel(u);
  }
  return result;
}
function onDuty(s: WorldState, p: Person, u: Entry, h: Entry, k: string, a?: Pack) {
  return (
    !!a?.career &&
    available(u, p, k, a) &&
    !reason(h, a) &&
    !s.journal!.chapters.jobs.some((j) => j.who.includes(p.id)) &&
    (a.career.mode === 'freelance' ||
      u.n['worked.' + k] !== (u.n.dispatchDay ?? Math.floor(s.clock.minutes / 1440) + 1))
  );
}
export function contractPulse(c: LifeContext) {
  const { s } = c,
    now = s.clock.minutes;
  for (const p of Object.values(s.people)) {
    const u = s.journal!.square.books[p.id];
    if (!u || (!u.t.dispatch && !u.t.contract && !u.t.shiftReturn)) continue;
    const h = s.journal!.square.books[p.householdId];
    if (!h) {
      cancel(u);
      continue;
    }
    const lot = p.location.lotId;
    const here = lot && s.lots[lot] ? atVenue(c, p.householdId, lot) : null;
    if (u.t.shiftReturn) {
      if (!here || now > u.n.returnBy || lot === u.t.shiftReturn || !s.lots[u.t.shiftReturn])
        delete u.t.shiftReturn;
      else if (free(here.s, p) && c.sim.excursion(here.s, [p.id], u.t.shiftReturn).ok) delete u.t.shiftReturn;
      continue;
    }
    if (u.t.dispatch) {
      if (travelFor(s, p.id)) continue;
      const k = u.t.dispatch,
        a = parsePack(h.t[k]);
      if (
        !a ||
        !here ||
        u.n.dispatchVersion !== a.revision ||
        now > u.n.workBy ||
        !onDuty(s, p, u, h, k, a) ||
        lot !== u.t.dutyAt ||
        u.t.workFor !== p.householdId
      ) {
        cancel(u);
        continue;
      }
      if (now < u.n.workAt || !free(here.s, p)) continue;
      if (
        (!isAdult(p) && (now % 1440) + a.career!.length > 21 * 60) ||
        trouble(view(here.s, c.db, p, 46), k, now, now + a.career!.length)
      ) {
        cancel(u);
        continue;
      }
      clockIn(here, p, h, u, k, a);
      continue;
    }
    if (now % 5 || !here || !free(here.s, p) || h.n.pause || !u.t.contract) continue;
    const day = Math.floor(now / 1440);
    const shift = scheduledShift(s, p, day);
    const k = u.t.contract;
    if (
      !shift ||
      shift.start - now > 40 ||
      now > shift.start + 35 ||
      u.n['tried.' + k] === day + 1 ||
      u.n['started.' + k] === day + 1 ||
      u.n['worked.' + k] === day + 1
    )
      continue;
    const a = parsePack(h.t[k]);
    if (!a || !onDuty(s, p, u, h, k, a)) continue;
    const page = view(here.s, here.db, p, 46);
    careerPage(page, k, a);
    const action = page.actions.find((z) => z.key === k);
    if (!action || action.why) continue;
    const r = action.run(here, '');
    if (!r || r.ok) u.n['tried.' + k] = day + 1;
  }
}

export function careerDone(c: LifeContext, j: Job) {
  const { s } = c,
    p = s.people[j.who[0]],
    h = s.journal!.square.books[j.house],
    u = s.journal!.square.books[j.who[0]];
  const [k, revision, d, i, back, origin] = j.id.split(','),
    a = parsePack(h?.t[k]);
  if (
    !p ||
    !a?.career ||
    p.householdId !== j.house ||
    !u ||
    !available(u, p, k, a) ||
    reason(h, a) ||
    a.revision !== +revision ||
    +i !== assignment(u, a, k).i ||
    j.duration !== a.career.length ||
    (a.career.mode !== 'freelance' && u.n['worked.' + k] === +d)
  )
    return;
  const amount = reward(u, k, a),
    skill = assignment(u, a, k).skill;
  if (!c.db.skills[skill]) return;
  if (!pay(c, j.house, amount, a.name)) return;
  c.sim.practice(p, skill, Math.round(a.career.length * 0.37) * (u.t['branch.' + k] === 'craft' ? 2 : 1));
  paidAssignment(c, p);
  add(u, 'experience');
  const finished = add(u, 'score.' + k);
  if (a.career.mode !== 'freelance') {
    u.n['worked.' + k] = +d;
    if (finished % 4 === 0) add(u, 'paidLeave.' + k);
  }
  if (+back && origin !== j.lot && s.lots[origin]) {
    u.t.shiftReturn = origin;
    u.n.returnBy = Math.ceil(s.clock.minutes) + 25;
  }
  log(s, j.house, p.firstName, a.name + ' · +$' + amount + ' · ' + skill);
}
