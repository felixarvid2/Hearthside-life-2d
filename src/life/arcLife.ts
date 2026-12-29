import { createLot } from '../world/lots';
import { furnishStarterHouse } from '../world/starter';
import { ingredients } from '../life/produce';
import { schoolStep, schoolWalk } from './schoolDay';
import type { WorldState, Person } from '../core/types';
import type { GameEvent } from '../core/events';
import { isAdult, mutualRomance } from '../core/relations';
import { transact } from '../core/state';
import { applyRelDelta, commitmentOf, peekRel } from '../sim/relationships';
import { linkParent } from '../sim/family';
import { MAX_HOUSEHOLD_SIZE } from '../sim/tuning';
import {
  type LifeContext,
  active,
  member,
  members,
  atHome,
  ok,
  fail,
  ref,
  natural,
  findOption,
  enqueue,
  note,
} from './shared';
import { isVisitPending, scheduleVisit } from '../sim/visitors';
import {
  profile,
  household,
  freshness,
  takePortion,
  inc,
  phase,
  dayPart,
  type ArcAction,
  kin,
  book,
  like,
} from './arc';
import { firstLove, firstDone, dates, checkAges } from './firstLove';
import { runStaff, onShift, cafeAction, earnSkill, serve, endLesson } from './cafe';
import { spot, local, task, type Job } from './chapter';
import { trade, tradeAction } from './enterprise';
import { startDinner, recipes } from './home';
import { yearAction, log, year } from './year';
import { play } from './village';
export const both = (s: WorldState, p: Person, q: Person) => {
  const a = p.location,
    b = q.location;
  return (
    a.kind === 'lot' &&
    b.kind === 'lot' &&
    a.lotId === b.lotId &&
    a.level === b.level &&
    Math.hypot(a.x - b.x, a.z - b.z) <= 6
  );
};
export const pupil = (p: Person) => ['child', 'teen'].includes(p.lifeStage);
export function emotion(s: WorldState, p: Person) {
  const x = s.journal?.arc?.people[p.id]?.score || {},
    now = s.clock.minutes;
  return [
    x.sad > now ? 'sad' : '',
    x.joy > now ? 'joy' : '',
    x.focus > now ? 'focus' : '',
    p.needs.energy < 30 ? 'tired' : '',
    p.needs.social < 30 ? 'lonely' : '',
  ].filter(Boolean);
}
function bond(s: WorldState, p: Person, q: Person, points: number) {
  for (const [a, b] of [
    [p, q],
    [q, p],
  ])
    applyRelDelta(s, a.id, b.id, { friendship: points, trust: Math.sign(points) }, s.clock.minutes);
}
export function arcAction(c: LifeContext, a: ArcAction) {
  const { s } = c,
    p = member(s, a.personId),
    q = a.other && ref(a.other) ? s.people[a.other] : undefined,
    act = a.action,
    n = a.n ?? 0,
    v = a.value ?? '',
    now = s.clock.minutes,
    home = active(s);
  if (
    !p ||
    !ref(act) ||
    !natural(n) ||
    n > 1000 ||
    typeof v !== 'string' ||
    v.length > 150 ||
    (a.ids && (!Array.isArray(a.ids) || !a.ids.every(ref)))
  )
    return fail('Invalid choice.');
  const b = profile(s, p),
    h = household(s),
    z = b.score,
    lot = s.lots[s.activeLotId],
    arc = s.journal!.arc;
  if (act.startsWith('biz.')) return cafeAction(c, p, q, a);
  if (
    [
      ...dates,
      'yes',
      'crush',
      'decline',
      'reopen',
      'withdraw',
      'prom',
      'friends',
      'toggleLove',
      'optout',
      'split',
    ].includes(act)
  )
    return firstLove(c, p, q, a);
  const pay = (cents: number, label: string) =>
    transact(s, c.events, home.id, cents, cents < 0 ? 'purchase' : 'sale', label).ok;
  const denied = fail('Check age, location, time and availability.');
  const day = Math.floor(now / 1440) + 1;
  const group = members(s).filter((u) => u === p || a.ids?.includes(u.id));
  switch (act) {
    case 'sunday': {
      if (h.choice.weekly) {
        delete h.choice.weekly;
        return ok;
      }
      if ((!isAdult(p) && p.lifeStage !== 'teen') || !recipes(c.db, p).some((r) => r.id === v)) return denied;
      h.choice.weekly = p.id;
      h.choice.recipe = v;
      h.choice.diners = group.map((u) => u.id).join(',');
      return ok;
    }
    case 'meal': {
      const r = startDinner(c, p.id, v || recipes(c.db, p)[0]?.id);
      if (!r.ok) return r;
      const d = s.journal!.dinners.find((d) => d.householdId === home.id)!;
      d.shared = true;
      d.diners = group
        .filter((u) => u.lifeStage !== 'baby')
        .map((u) => ({ personId: u.id, status: 'waiting' }));
      const helper = group.find(
        (u) => u !== p && ['teen', 'youngAdult', 'adult', 'elder'].includes(u.lifeStage) && atHome(s, u),
      );
      const counter = Object.values(lot.objects).find((o) => /counter|table-dining/.test(o.defId));
      if (helper) task(c, [helper], 'arc.prep', 5, 5, spot(c, helper, counter), d.action, 0, 'hunger');
      for (const u of group) profile(s, u).choice.topic = 'meal';
      return ok;
    }
    case 'takePlate': {
      let count = 0;
      for (const u of group) {
        const o = findOption(c, u, 'eatMeal');
        if (o && enqueue(c, u, o).ok) count++;
      }
      return count ? ok : fail('No portions left.');
    }
    case 'group': {
      if (!['watchTv', 'workOut', 'readBook', 'sleep'].includes(v)) return denied;
      let count = 0;
      for (const u of group) {
        const opt = findOption(c, u, v);
        if (opt && enqueue(c, u, opt).ok) {
          profile(s, u).choice.topic = v;
          count++;
        }
      }
      return count ? ok : denied;
    }
    case 'gather':
      return task(c, group, 'arc.talk', 88, 12);
    case 'topic': {
      if (!q || q === p || !both(s, p, q) || z.talk > now || n > 2) return denied;
      const other = profile(s, q);
      const same = b.choice.topic && b.choice.topic === other.choice.topic;
      for (const [a, d] of [
        [p, q],
        [q, p],
      ]) {
        const diary = profile(s, a);
        diary.score['heard.' + d.id] = n;
        diary.score['time.' + d.id] = now;
      }
      bond(s, p, q, same ? 4 : 2);
      z.talk = now + 15;
      for (const u of [p, q]) {
        const r = profile(s, u);
        u.needs.social = Math.min(100, u.needs.social + 12);
        r.score[n === 1 ? 'focus' : 'joy'] = now + 90;
        if (n === 2) r.score.sad = 0;
        r.score.chat = now + 8;
      }
      log(
        s,
        p,
        ['Ett skratt', 'Gemensamma planer', 'Fick stöd'][n] + ' · ' + q.firstName,
        ['Laughter', 'Plans', 'Support'][n] + ' · ' + q.firstName,
      );
      return ok;
    }
    case 'bed': {
      const bed = lot.objects[v];
      if (
        !bed ||
        !c.db.objects[bed.defId]?.interactions.includes('sleep') ||
        n >= c.db.objects[bed.defId].slots.filter((x) => x.kind === 'sleep').length
      )
        return denied;
      if (
        members(s).some(
          (u) =>
            u !== p &&
            profile(s, u).choice['bed.' + lot.id] === v &&
            profile(s, u).score['side.' + lot.id] === n,
        )
      )
        return fail('That side is taken.');
      b.choice['bed.' + lot.id] = v;
      z['side.' + lot.id] = n;
      return ok;
    }
    case 'rest': {
      const opt = findOption(
        c,
        p,
        'sleep',
        (o) => o.target.kind === 'object' && o.target.objectId === b.choice['bed.' + lot.id],
      );
      if (!opt) return denied;
      return enqueue(c, p, { ...opt, data: { ...opt.data, bedtimeBook: true } });
    }
    case 'coffee':
      if (!(isAdult(p) || p.lifeStage === 'teen') || z.coffee > now || !pay(-200, 'Coffee')) return denied;
      z.coffee = now + 150;
      p.needs.bladder = Math.max(0, p.needs.bladder - 12);
      p.needs.energy = Math.min(100, p.needs.energy + 12);
      play(s, p.id, 6);
      return ok;
    case 'pantry':
      trade(s).keep = !trade(s).keep;
      return ok;
    case 'fresh':
      h.score.fresh = +!h.score.fresh;
      if (h.score.fresh) trade(s).keep = true;
      return ok;
    case 'ingredient':
      if (!(h.score['crop.' + v] > 0)) return denied;
      h.choice.ingredient = v;
      return ok;
    case 'groceries':
      if (!pay(-1200, 'Produce')) return fail('Not enough funds.');
      trade(s).produce += 4;
      return ok;
    case 'sell':
      if (trade(s).produce < 1) return denied;
      ingredients(s, home.id, 1);
      pay(250, 'Produce');
      return ok;
    case 'cool': {
      const meal = s.items[v];
      if (
        !meal ||
        meal.kind !== 'meal' ||
        meal.lotId !== home.homeLotId ||
        h.score['cold.' + v] ||
        !atHome(s, p) ||
        !Object.values(lot.objects).some((o) => /fridge/.test(o.defId))
      )
        return denied;
      meal.spoilsAt += 1440;
      h.score['cold.' + v] = meal.spoilsAt;
      return ok;
    }
    case 'nurture': {
      const target = lot.objects[v],
        g = target?.garden;
      if (
        !atHome(s, p) ||
        !g?.crop ||
        g.growth >= g.need ||
        n > 2 ||
        h.score['garden.' + v] ||
        trade(s).produce < 1 ||
        ['baby', 'toddler'].includes(p.lifeStage)
      )
        return denied;
      if (n === 1 && target.defId !== 'garden-fruit-tree') return denied;
      return task(c, [p], 'arc.garden', 93, 12, spot(c, p, target), v, n);
    }
    case 'machine':
      if (n > 3 || h.score['tool' + n] || !pay(-6000, 'Kitchen equipment')) return denied;
      h.score['tool' + n] = 1;
      return ok;
    case 'bake': {
      if (
        !(isAdult(p) || p.lifeStage === 'teen') ||
        !atHome(s, p) ||
        n > 4 ||
        (n > 0 && !h.score['tool' + (n - 1)]) ||
        trade(s).produce < 2
      )
        return denied;
      const oven = Object.values(lot.objects).find((o) => /stove|oven/.test(o.defId));
      if (!oven) return fail('Needs a stove.');
      return task(c, [p], 'arc.bake', 5, 18, spot(c, p, oven), oven.id, n, 'hunger');
    }
    case 'stand':
      if (n > 3 || !atHome(s, p) || !takePortion(h, now)) return denied;
      pay(650 + (z.cook || 0) * 5, 'Market · ' + (h.choice.stand || 'Pie'));
      play(s, p.id, 76);
      return ok;
    case 'standName':
      h.choice.stand = v.slice(0, 30);
      return ok;
    case 'expect': {
      const names = v
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      if (
        names.length < 1 ||
        names.length > 3 ||
        names.some((x) => x.length > 16) ||
        names.length + home.memberIds.length > MAX_HOUSEHOLD_SIZE ||
        new Set(names).size !== names.length
      )
        return fail('Choose 1–3 different names and check space.');
      if (!isAdult(p) || p.lifeStage === 'elder' || year(s).expected) return denied;
      if (n === 0 && !commitmentOf(s, p.id)) return fail('Choose medical help or a partner.');
      if (z.test > now) return denied;
      if (!n) {
        z.test = now + 720;
        if ((day + Math.floor(now / 60) + p.id.length) % 4 === 0) {
          b.choice.test = 'negative';
          return ok;
        }
      }
      const r = yearAction(c, {
        kind: 'year',
        action: 'expect',
        personId: p.id,
        value: names[0],
        choice: day % 2,
      });
      if (r.ok) {
        h.choice.more = names.slice(1).join(',');
        b.choice.test = 'positive';
        h.score.medical = n;
      }
      return r;
    }
    case 'adoptStep': {
      if (
        !q ||
        !isAdult(p) ||
        isAdult(q) ||
        p.householdId !== q.householdId ||
        !q.parentIds?.includes(commitmentOf(s, p.id)?.otherId || '') ||
        q.parentIds.length >= 2
      )
        return denied;
      if (!linkParent(s, q.id, p.id)) return denied;
      checkAges(c);
      log(s, p, 'Bonusfamilj · ' + q.firstName, 'Stepfamily · ' + q.firstName);
      return ok;
    }
    case 'promise': {
      if (
        !q ||
        !isAdult(p) ||
        isAdult(q) ||
        p.householdId !== q.householdId ||
        !both(s, p, q) ||
        b.choice.promised ||
        n > 2
      )
        return denied;
      b.choice.promised = q.id;
      z.until = now + 360;
      z.plan = n;
      return ok;
    }
    case 'fulfil': {
      if (!q || b.choice.promised !== q.id || now > z.until || !both(s, p, q)) return denied;
      return task(c, [p, q], 'arc.promise', [17, 10, 35][z.plan], 20, undefined, q.id, z.plan);
    }
    case 'crawl': {
      if (
        !q ||
        !isAdult(p) ||
        q.lifeStage !== 'baby' ||
        q.carriedBy ||
        p.householdId !== q.householdId ||
        !both(s, p, q)
      )
        return denied;
      const kid = profile(s, q);
      if (!(kid.score.care >= 4)) return denied;
      kid.choice.supervisor = p.id;
      kid.score.floorNext = now;
      kid.score.floorEnd = now + 30;
      return c.sim.crawl(q) ? ok : fail('Stand in the same room and leave a clear play area.');
    }
    case 'guide': {
      if (!q || p === q || n > 4 || !isAdult(p) || isAdult(q) || !both(s, p, q) || z.guide > now)
        return denied;
      const kid = profile(s, q);
      z.guide = now + 90;
      inc(b, 'parent');
      inc(kid, 'value' + n);
      inc(kid, 'care');
      const level = kid.score.care;
      if (q.lifeStage === 'baby' && [2, 4].includes(level))
        log(s, q, level === 2 ? 'Sitter själv' : 'Kryper', level === 2 ? 'Sits up' : 'Crawls');
      if (q.lifeStage === 'toddler') inc(kid, n % 2 ? 'imagination' : 'thinking');
      bond(s, p, q, 2);
      q.needs.fun = Math.min(100, q.needs.fun + 5 + Math.min(10, z.parent));
      play(s, p.id, 11);
      play(s, q.id, level >= 4 ? 12 : 11, 1);
      return ok;
    }
    case 'playmate':
      if (
        (!pupil(p) && p.lifeStage !== 'toddler') ||
        !q ||
        (!pupil(q) && q.lifeStage !== 'toddler') ||
        p === q
      )
        return denied;
      return task(c, [p, q], 'arc.playmate', 10, 20);
    case 'imaginary':
      if (!pupil(p) || !v.trim()) return denied;
      b.choice.friend = v.trim().slice(0, 20);
      return ok;
    case 'growth':
      if (n > 3) return denied;
      return task(c, [p], 'arc.growth', [17, 35, 73, 55][n], 20, undefined, '', n);
    case 'reward':
      if (n > 2 || !(z.points >= 3) || z['talent' + n]) return denied;
      z.points -= 3;
      z['talent' + n] = 1;
      return ok;
    case 'story':
      if (n > 2) return denied;
      h.score.story = n;
      return ok;
    case 'morning':
      if (!h.score.story || h.score.picked === day || n > 2) return denied;
      h.score.picked = day;
      for (const u of h.score.story === 2 ? members(s) : [p]) {
        const person = profile(s, u);
        person.score.wish = n;
        person.score[n === 0 ? 'focus' : 'joy'] = now + 120;
      }
      return ok;
    case 'look':
      if (n > 12) return denied;
      z.height = n - 6;
      b.choice.nick = v.trim().slice(0, 20);
      play(s, p.id, 28);
      return ok;
    case 'tone':
      if (!/^#[0-9a-f]{6}$/i.test(v) || n > 2) return denied;
      if (n === 0) {
        b.choice.natural ??= p.appearance.hair.color;
        p.appearance.hair.color = v;
      }
      if (n === 1) b.choice.eye = v;
      if (n === 2) b.choice.sock = v;
      return ok;
    case 'style':
      if (n > 4) return denied;
      z['style' + n] = +!z['style' + n];
      return ok;
    case 'bound':
      if (!isAdult(p) || n > 3) return denied;
      z['bound' + n] = +!z['bound' + n];
      return ok;
    case 'tripDate': {
      if (
        !q ||
        q === p ||
        kin(s, p, q) ||
        !mutualRomance(p, q) ||
        q.householdId !== p.householdId ||
        !s.lots[v] ||
        !['cafe', 'park', 'arts', 'library', 'market', 'gym'].includes(s.lots[v].venueType || '')
      )
        return denied;
      if ([p, q].some((u) => profile(s, u).score.bound0)) return fail('Respect their boundaries.');
      const r = c.sim.travel([p.id, q.id], v);
      if (r.ok) {
        b.choice.nextDate = v;
        b.choice.withDate = q.id;
      }
      return r;
    }
    case 'discuss': {
      if (
        !q ||
        q === p ||
        !isAdult(p) ||
        !isAdult(q) ||
        commitmentOf(s, p.id)?.otherId !== q.id ||
        kin(s, p, q) ||
        z.discuss > now
      )
        return denied;
      return task(c, [p, q], 'arc.discuss', 88, 18);
    }
    case 'adultDate': {
      if (q && n !== 3 && [p, q].some((u) => profile(s, u).score.bound0))
        return fail('Respect their boundaries.');
      if (!q || q === p || kin(s, p, q) || !mutualRomance(p, q) || n > 3) return denied;
      if (n === 3 && commitmentOf(s, p.id)?.otherId !== q.id) return denied;
      return task(c, [p, q], 'arc.adult', [6, 55, 59, 45][n], 30, undefined, '', n);
    }
    case 'weddingPlan':
      if (!isAdult(p) || !commitmentOf(s, p.id) || n > 2 || !v.trim()) return denied;
      b.choice.intended = commitmentOf(s, p.id)!.otherId;
      b.choice.wedding = v.trim().slice(0, 45);
      z.order = n;
      return ok;
    case 'meetPeer': {
      if (!pupil(p) || !atHome(s, p) || z.met > now) return denied;
      const friend = c.sim.classmate(
        p,
        (o) => Math.abs(dayPart(s, p) - dayPart(s, o)) <= 0.32 && !kin(s, p, o),
      );
      if (!friend) return denied;
      z.met = now + 1440;
      b.choice.peer = friend.id;
      for (const [u, w] of [
        [p, friend],
        [friend, p],
      ])
        applyRelDelta(s, u.id, w.id, { familiarity: 15, friendship: 8 }, now);
      log(s, p, 'Klasskamrat · ' + friend.firstName, 'Classmate · ' + friend.firstName);
      return ok;
    }
    case 'inviteFriend': {
      if (
        !q ||
        !atHome(s, p) ||
        q.householdId === p.householdId ||
        !q.isNpc ||
        isVisitPending(s, q.id) ||
        q.location.kind !== 'offlot' ||
        q.location.transit ||
        ['school', 'work'].includes(q.location.place) ||
        q.lifeStage !== p.lifeStage ||
        !pupil(p)
      )
        return denied;
      const at = Math.ceil(now) + 30;
      if (at % 1440 < 420 || at % 1440 > 1260) return fail('Choose a daytime visit.');
      scheduleVisit(s, q.id, at, 'classmate:' + p.id + ':' + at, { invitedBy: p.id, lotId: home.homeLotId });
      return ok;
    }
    case 'locker':
      if (!pupil(p)) return denied;
      b.choice.locker = v.slice(0, 22);
      return ok;
    case 'benefit':
      if (
        !pupil(p) ||
        n > 2 ||
        z.benefit !== undefined ||
        Math.max(z.grade0 || 0, z.grade1 || 0, z.grade2 || 0) < 3
      )
        return denied;
      z.benefit = n;
      return ok;
    case 'subject':
      if (!pupil(p) || n > 2) return denied;
      z.subject = n;
      return ok;
    case 'schoolWalk':
      return schoolWalk(c, p, n, v, a.other);
    case 'lesson': {
      if (z.walkTo !== undefined || !p.school || !pupil(p) || n > 5 || z.lesson > now) return denied;
      const inSchool = p.location.kind === 'offlot' && p.location.place === 'school';
      if (!inSchool && n < 5) return denied;
      if (!inSchool && n === 5) return task(c, [p], 'arc.tutor', 17, 40);
      z.lesson = now + (z.benefit === 0 ? 35 : 45);
      z.period = n;
      if (n < 3 || n === 5) learn(c, p, n === 5 ? z.subject || 0 : n);
      if (n === 3) {
        p.needs.hunger = 100;
        if (z.benefit === 1) p.needs.energy = Math.min(100, p.needs.energy + 12);
      }
      if (n === 4) {
        p.needs.social = Math.min(100, p.needs.social + 20);
        if (q && pupil(q) && q !== p && q.location.kind === 'offlot' && q.location.place === 'school')
          bond(s, p, q, z.benefit === 2 ? 6 : 3);
      }
      return ok;
    }
    case 'graduate':
      if (
        !p.school ||
        p.lifeStage !== 'teen' ||
        z.diploma ||
        Math.max(z.grade0 || 0, z.grade1 || 0, z.grade2 || 0) < 3
      )
        return denied;
      z.diploma = 1;
      log(s, p, 'Studentdagen', 'Graduation');
      play(s, p.id, 49);
      return ok;
    case 'dorm': {
      const study = trade(s).courses[p.id];
      if (!study?.housing || !isAdult(p)) return denied;
      if (!s.lots[h.choice.dorm]) {
        const dorm = createLot(s, {
          name: 'Björkbacken · Studenthem',
          address: 'Skolvägen 2',
          kind: 'residential',
          width: 24,
          depth: 24,
          entry: { x: 12, z: 23, level: 0 },
          landValue: 0,
        });
        furnishStarterHouse(s, c.db, dorm.id);
        dorm.map = { x: 51, y: 13 };
        dorm.built = true;
        h.choice.dorm = dorm.id;
      }
      if (local(s, p) && s.activeLotId === h.choice.dorm) return c.sim.travelHome([p.id]);
      return c.sim.travel([p.id], h.choice.dorm);
    }
    case 'exam': {
      const study = trade(s).courses[p.id];
      if (!study || study.credits < 3 || z.exam >= study.credits || !isAdult(p) || !local(s, p))
        return denied;
      return task(c, [p], 'arc.exam', 19, 60, undefined, '', study.track);
    }
    case 'course': {
      if (!isAdult(p) || n > 2) return denied;
      const program = trade(s).courses[p.id];
      if (program && program.track !== n) return fail('Choose your enrolled course.');
      const grant = !program && z.diploma && z['grade' + n] >= 3;
      return tradeAction(c, {
        kind: 'trade',
        personId: p.id,
        action: 'college',
        choice: n,
        value: grant ? 'aid' : '',
      });
    }
    case 'club':
      if (n > 2 || p.lifeStage === 'baby' || !v.trim()) return denied;
      h.score.club = n;
      h.choice.club = v.trim().slice(0, 20);
      return ok;
    case 'meeting': {
      if (
        !h.choice.club ||
        h.score.lastMeeting === day ||
        !q ||
        !pupil(p) ||
        !pupil(q) ||
        q === p ||
        !both(s, p, q)
      )
        return denied;
      return task(c, [p, q], 'arc.meeting', [28, 10, 49][h.score.club], 30, undefined, '', h.score.club);
    }
    case 'outfit':
      if (p.lifeStage !== 'teen' || z.sold === day || !h.choice.club || h.score.club !== 0 || !(z.looks > 0))
        return denied;
      z.sold = day;
      z.looks--;
      pay(1000 + Math.min(4000, h.score.clubXP * 200), 'Style club');
      return ok;
    default:
      return fail('Unknown choice.');
  }
}
function learn(c: LifeContext, p: Person, n: number) {
  const b = profile(c.s, p);
  inc(b, 'grade' + n, b.score.subject === n ? 2 : 1);
  if (p.school) p.school.performance = Math.min(100, p.school.performance + 2);
  earnSkill(c, p, ['logic', 'charisma', 'painting'][n], 10);
}
export function arcDone(c: LifeContext, j: Job) {
  if (j.key.startsWith('first.') || j.key === 'ball' || j.key === 'friends') return firstDone(c, j);
  const s = c.s,
    [p, q] = j.who.map((id) => s.people[id]),
    now = s.clock.minutes;
  if (!p || j.house !== s.activeHouseholdId) return;
  const b = profile(s, p),
    h = household(s);
  switch (j.key) {
    case 'arc.prep': {
      const d = s.journal!.dinners.find((d) => d.action === j.id);
      if (!d) return;
      const lead = s.people[d.cook]?.queue.find((a) => a.id === d.action);
      if (lead) {
        lead.data.prepared = true;
        earnSkill(c, p, 'cooking', 12);
        bond(s, p, s.people[d.cook], 2);
      }
      break;
    }
    case 'arc.promise': {
      if (!q || b.choice.promised !== q.id || b.score.until < now) return;
      delete b.choice.promised;
      inc(b, 'kept.' + q.id);
      inc(profile(s, q), 'value1');
      for (const [u, v] of [
        [p, q],
        [q, p],
      ]) {
        applyRelDelta(s, u.id, v.id, { friendship: 5, trust: 4 }, now);
        u.needs.fun = Math.min(100, u.needs.fun + 15);
        profile(s, u).score.joy = now + 150;
        log(s, u, 'Höll löftet · ' + v.firstName, 'Kept a promise · ' + v.firstName);
        earnSkill(c, u, ['logic', 'charisma', 'painting'][j.n], 15);
      }
      break;
    }
    case 'arc.playmate':
    case 'arc.talk': {
      for (const [i, id] of j.who.entries()) {
        const u = s.people[id];
        u.needs.social = Math.min(100, u.needs.social + 20);
        for (const other of j.who.slice(i + 1)) bond(s, u, s.people[other], 4);
        profile(s, u).score.joy = now + 120;
        if (j.key === 'arc.playmate') inc(profile(s, u), 'play');
      }
      break;
    }
    case 'arc.meeting': {
      const day = Math.floor(now / 1440) + 1;
      if (!q || h.score.lastMeeting === day || j.n !== h.score.club) break;
      h.score.lastMeeting = day;
      inc(h, 'clubXP');
      for (const u of [p, q]) {
        earnSkill(c, u, ['painting', 'logic', 'charisma'][j.n], 15 + Math.min(15, h.score.clubXP));
        if (!j.n) inc(profile(s, u), 'looks');
        log(s, u, h.choice.club, h.choice.club);
      }
      bond(s, p, q, 5);
      break;
    }
    case 'arc.tutor':
      learn(c, p, b.score.subject || 0);
      break;
    case 'arc.growth': {
      const n = j.n;
      if (n > 3) return;
      inc(b, 'habit' + n);
      inc(b, 'xp');
      if (n === 2 && b.score.fear) {
        b.score.worry = Math.max(0, b.score.worry - 1);
        if (!b.score.worry) {
          b.score.fear = 0;
          inc(b, 'points');
          log(s, p, 'Vågade försöka igen', 'Tried again');
        }
      }
      if ((b.score.wish ?? 0) === n) {
        inc(b, 'points');
        b.score.wish = (n + 1) % 4;
      }
      earnSkill(c, p, ['logic', 'painting', 'charisma', 'fitness'][n], 12 + 5 * (b.score['talent' + n] || 0));
      b.score[n < 2 ? 'focus' : 'joy'] = now + 180;
      p.needs.fun = Math.min(100, p.needs.fun + 12);
      if (b.score['habit' + n] === 3) {
        b.score.lifestyle = n;
        log(s, p, 'En ny vana', 'New routine');
      }
      break;
    }
    case 'arc.garden': {
      const target = s.lots[j.lot]?.objects[j.id],
        g = target?.garden,
        key = 'garden.' + j.id,
        t = trade(s);
      if (
        !g?.crop ||
        g.growth >= g.need ||
        h.score[key] ||
        t.produce < 1 ||
        j.n > 2 ||
        (j.n === 1 && target.defId !== 'garden-fruit-tree')
      )
        break;
      ingredients(s, p.householdId, 1);
      h.score[key] = j.n + 1;
      if (j.n === 0) {
        g.growth = Math.min(g.need, g.growth + 1);
        g.weeds = 0;
      }
      if (j.n === 2) g.growth = Math.max(0, g.growth - 1);
      earnSkill(c, p, 'gardening', 14);
      break;
    }
    case 'arc.bake': {
      const t = trade(s);
      if (t.produce < 2 || !s.lots[j.lot]?.objects[j.id] || (h.batches?.length || 0) >= 200) {
        note(c, 'Check the stove and ingredients.', p.id);
        return;
      }
      const harvest = ingredients(s, p.householdId, 2)!;
      const crop = harvest.id,
        quality = harvest.quality;
      (h.batches ??= []).push({ flavour: j.n, expires: now + 2880 + quality * 240, left: 4, crop, quality });
      h.batches.sort((a, b) => a.expires - b.expires);
      freshness(h, now);
      inc(b, 'cook');
      earnSkill(c, p, 'cooking', 20);

      log(s, p, 'Fyra portioner', 'Four servings');
      break;
    }
    case 'arc.exam': {
      const study = trade(s).courses[p.id];
      if (!study || study.track !== j.n || study.credits <= b.score.exam) break;
      b.score.exam = study.credits;
      const skill = ['logic', 'charisma', 'painting'][j.n];
      const grade = (p.skills[skill]?.level || 1) + Math.floor((b.score['grade' + j.n] || 0) / 2);
      earnSkill(c, p, skill, 25 + 5 * grade);
      if (grade >= 3) {
        inc(b, 'points');
        b.score.focus = now + 180;
      }
      log(s, p, 'Tentamen · ' + grade + ' ★', 'Exam · ' + grade + ' ★');
      break;
    }
    case 'arc.discuss': {
      if (!q || commitmentOf(s, p.id)?.otherId !== q.id || !isAdult(p) || !isAdult(q)) break;
      for (const [u, v] of [
        [p, q],
        [q, p],
      ]) {
        const self = profile(s, u),
          partner = profile(s, v);
        const compatible = !!self.score.bound3 === !!partner.score.bound3;
        self.score.discuss = now + 240;
        self.choice['dynamic.' + v.id] = compatible ? 'close' : 'independent';
        inc(self, 'couple.' + v.id, compatible ? 5 : 2);
        applyRelDelta(s, u.id, v.id, { trust: 4, friendship: compatible ? 3 : 1 }, now);
        log(s, u, 'Pratade om oss · ' + v.firstName, 'Relationship talk · ' + v.firstName);
      }
      break;
    }
    case 'arc.adult': {
      if (q && j.n !== 3 && [p, q].some((u) => profile(s, u).score.bound0)) break;
      if (!q || !mutualRomance(p, q) || kin(s, p, q)) return;
      for (const [u, v] of [
        [p, q],
        [q, p],
      ]) {
        const z = profile(s, u).score;
        const score = z.bound3 && j.n === 1 ? 8 : 4;
        inc(profile(s, u), 'couple.' + v.id, score);
        applyRelDelta(s, u.id, v.id, { friendship: 3, romance: score, trust: 1 }, now);
        log(s, u, 'Dejt · ' + v.firstName, 'Date · ' + v.firstName);
      }
      if (j.n === 3) year(s).partyUntil = now + 240;
      break;
    }
  }
}
export function arcEvent(c: LifeContext, e: GameEvent) {
  const s = c.s,
    arc = s.journal?.arc,
    now = s.clock.minutes;
  if (!arc) return;
  if (e.type === 'travel' && e.what === 'arrived') {
    for (const id of e.personIds) {
      const u = s.people[id],
        r = arc.people[id];
      if (!u || r?.choice.nextDate !== e.lotId) continue;
      const other = r.choice.withDate;
      delete r.choice.nextDate;
      delete r.choice.withDate;
      if (!e.personIds.includes(other)) continue;
      const venue = s.lots[e.lotId].venueType;
      const choice = venue === 'park' ? 1 : venue === 'cafe' ? 0 : 2;
      const result = arcAction(c, { kind: 'arc', action: 'adultDate', personId: id, other, n: choice });
      if (!result.ok) note(c, result.reason, id);
    }
  }
  if (e.type === 'person.removed') {
    arc.pairs = arc.pairs.filter((x) => x.a !== e.personId && x.b !== e.personId);
    for (const list of Object.values(arc.cafes))
      for (const shop of list) {
        shop.tabs = shop.tabs.filter((x) => x.guest !== e.personId);
        shop.staff = shop.staff.filter((id) => id !== e.personId);
      }
  }
  if (e.type === 'aspiration' && e.what === 'complete' && s.people[e.personId]) {
    const b = profile(s, s.people[e.personId]);
    inc(b, 'points', 3);
    inc(b, 'ambition');
  }
  if (e.type === 'social' && s.people[e.actorId] && s.people[e.targetId]) {
    const a = profile(s, s.people[e.actorId]),
      b = profile(s, s.people[e.targetId]);
    if (e.accepted) {
      a.score.joy = b.score.joy = now + 60;
      if (e.socialId === 'apologize') b.score.sad = 0;
    } else {
      a.score.sad = now + 120;
      inc(a, 'worry');
      if (a.score.worry >= 3) a.score.fear = 1;
    }
  }
  if (e.type === 'birthday') {
    checkAges(c);
    const p = s.people[e.personId];
    if (p) {
      const b = profile(s, p);
      if (e.stage === 'child') earnSkill(c, p, 'logic', (b.score.thinking || 0) * 5);
      if (e.stage === 'youngAdult') {
        const idx = [0, 1, 2, 3, 4].find((i) => b.score['value' + i] >= 3);
        if (idx !== undefined) {
          b.score.valueReward = idx;
          earnSkill(c, p, ['charisma', 'logic', 'charisma', 'charisma', 'fitness'][idx], 70);
        }
      }
    }
  }
  if (e.type === 'school') {
    const p = s.people[e.personId];
    if (!p) return;
    const b = profile(s, p);
    if (e.what === 'missed') {
      inc(b, 'absence');
      if (b.score.absence === 3) {
        b.score.sad = now + 360;
        log(s, p, 'Skolan erbjuder stöd', 'School offers support');
      }
    }
    if (e.what === 'returned' && p.school) {
      learn(c, p, b.score.subject || 0);
      b.score.absence = 0;
    }
  }
  if (e.type === 'tick' && Number.isInteger(e.minutes)) {
    const h = arc.homes[s.activeHouseholdId];
    for (const home of Object.values(arc.homes))
      if (home.batches?.length && home.batches[0].expires <= now) freshness(home, now);
    for (const [owner, list] of Object.entries(arc.cafes))
      for (const shop of list)
        for (const tab of shop.tabs) {
          if (tab.paused !== undefined) continue;
          if (
            owner !== s.activeHouseholdId ||
            s.households[owner]?.homeLotId !== s.activeLotId ||
            now - tab.start - (tab.away || 0) >= 480
          ) {
            endLesson(c, tab);
            tab.paused = now;
            continue;
          }
          tab.wages = (tab.wages || 0) + shop.staff.filter((id) => onShift(s, id)).length * 12;
          if (
            tab.lesson !== undefined &&
            (now >= tab.lesson + 30 ||
              (tab.teacher && shop.staff.includes(tab.teacher) && !onShift(s, tab.teacher)))
          )
            endLesson(c, tab);
        }
    for (const student of members(s)) {
      if (student.lifeStage === 'baby' && arc.people[student.id]?.choice.supervisor && !student.carriedBy)
        c.sim.crawl(student);
      const arrived = schoolStep(s, student);
      if (arrived) arcAction(c, { kind: 'arc', action: 'lesson', personId: student.id, ...arrived });
    }
    if (now % 5 !== 0) return;
    celebration(s);
    if (
      h?.choice.weekly &&
      Math.floor(now / 1440) % 7 === 6 &&
      now % 1440 >= 1020 &&
      now % 1440 <= 1140 &&
      now % 30 === 0 &&
      h.score.sunday !== Math.floor(now / 1440)
    ) {
      const result = arcAction(c, {
        kind: 'arc',
        action: 'meal',
        personId: h.choice.weekly,
        value: h.choice.recipe,
        ids: h.choice.diners?.split(','),
      });
      if (result.ok) h.score.sunday = Math.floor(now / 1440);
      else if (now % 1440 === 1140) note(c, result.reason);
    }
    if (arc.pairs.length) checkAges(c);
    for (const p of members(s)) {
      const b = arc.people[p.id];
      if (!b) continue;
      const z = b.score,
        a = p.queue[0];
      if (b.choice.promised && now > z.until) {
        const child = s.people[b.choice.promised];
        delete b.choice.promised;
        if (child) {
          applyRelDelta(s, child.id, p.id, { trust: -5 }, now);
          inc(b, 'missed.' + child.id);
          profile(s, child).score.sad = now + 180;
          log(s, child, 'Brutet löfte · ' + p.firstName, 'Broken promise · ' + p.firstName);
        }
      }
      if (z.coffee && now >= z.coffee) {
        p.needs.energy = Math.max(0, p.needs.energy - 10);
        delete z.coffee;
      }
      if (a?.phase === 'perform') {
        if (
          a.interactionId === 'workOut' &&
          local(s, p) &&
          Object.values(s.lots[s.activeLotId].objects).some((o) => /^tv/.test(o.defId))
        )
          p.needs.fun = Math.min(100, p.needs.fun + 1);

        if (['eatMeal', 'workOut', 'watchTv'].includes(a.interactionId)) {
          for (const other of members(s))
            if (
              p.id < other.id &&
              both(s, p, other) &&
              other.queue[0]?.phase === 'perform' &&
              other.queue[0].interactionId === a.interactionId
            ) {
              for (const u of [p, other]) {
                profile(s, u).score.chat = now + 4;
                u.needs.social = Math.min(100, u.needs.social + 4);
              }
              bond(s, p, other, 1);
            }
        }
      }
      if (now % 1440 === 360 && h?.score.story)
        z.wish = p.needs.social < 40 ? 2 : z.sad > now ? 1 : (z.xp || 0) % 4;
    }
    for (const v of arc.cafes[s.activeHouseholdId] || []) {
      if (!v.tabs.length) continue;
      v.staff = v.staff.filter(
        (id) => s.people[id] && peekRel(s, id, active(s).memberIds[0]).friendship > -30,
      );
      if (now % 15 === 0) runStaff(c, v);
    }
  }
}

// The event system alone exchanges vows. This listener only stages the reception.
function celebration(s: WorldState) {
  const now = s.clock.minutes;
  for (const event of s.homeEvents || []) {
    if (
      event.status !== 'running' ||
      event.ceremony !== 'done' ||
      !event.partnerId ||
      event.householdId !== s.activeHouseholdId
    )
      continue;
    const couple = [event.hostId, event.partnerId];
    const plan = couple
      .map((id) => s.journal!.arc.people[id])
      .find((b) => b?.choice.wedding && couple.includes(b.choice.intended));
    if (!plan) continue;
    const h = household(s),
      key = 'party.' + event.id;
    const step = h.score[key] || 0;
    if (step >= 3 || h.score.nextScene > now) continue;
    const present = [...new Set([...couple, ...event.arrivedIds])]
      .map((id) => s.people[id])
      .filter((p) => p?.location.kind === 'lot' && p.location.lotId === event.lotId);
    if (!couple.every((id) => present.some((p) => p.id === id))) continue;
    const part = (step + plan.score.order) % 3;
    h.score[key] = step + 1;
    h.score.nextScene = now + 25;
    for (const u of present) {
      if (part === 0) {
        profile(s, u).score.chat = now + 8;
        u.needs.social = Math.min(100, u.needs.social + 10);
      }
      if (part === 1) {
        const fresh = takePortion(h, now);
        u.needs.hunger = Math.min(100, u.needs.hunger + (fresh ? 50 : 20));
        if (fresh) profile(s, u).score.joy = now + 90;
      }
      if (part === 2) u.needs.fun = Math.min(100, u.needs.fun + 20);
      play(s, u.id, [88, 3, 49][part], 0, 12);
      if (couple.includes(u.id))
        log(
          s,
          u,
          ['Tal', 'Tårta', 'Dans'][part] + ' · ' + plan.choice.wedding,
          ['Speech', 'Cake', 'Dance'][part] + ' · ' + plan.choice.wedding,
        );
    }
  }
}
