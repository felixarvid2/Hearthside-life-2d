import {livesHere,localOrGuest} from '../sim/city/residents';
import {atVenue,premises} from './venueContext';
import { nextAt } from './shared';
import { shiftOn } from '../sim/careers';
import { hashString } from '../sim/context';
import { attending } from './schoolDay';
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
import { available } from './cafePeople';
import { venueTick, runStaff, onShift, cafeAction, earnSkill, serve, endLesson } from './cafe';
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
export const insights = ['bookish', 'artistic', 'outgoing', 'athletic'];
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
    case 'joinDinner': {
      if (!q || q.householdId === p.householdId || !q.isNpc || q.lifeStage === 'baby' || !atHome(s, p))
        return denied;
      if (!v && h.choice.sundayGuest === q.id) {
        delete h.choice.sundayGuest;
        return ok;
      }
      h.choice.sundayGuest = q.id;
      return ok;
    }
    case 'sunday': {
      if (h.choice.weekly) {
        delete h.choice.weekly;
        return ok;
      }
      if ((!isAdult(p) && p.lifeStage !== 'teen') || !recipes(c.db, p, c.s).some((r) => r.id === v)) return denied;
      h.choice.weekly = p.id;
      h.choice.recipe = v;
      h.choice.diners = group.map((u) => u.id).join(',');
      return ok;
    }
    case 'meal': {
      const guest = s.people[h.choice.sundayGuest];
      const guests = guest && atHome(s, guest) && guest.isNpc ? [guest] : [];
      if (
        a.other &&
        (!q ||
          !group.includes(q) ||
          q === p ||
          !atHome(s, q) ||
          !['teen', 'youngAdult', 'adult', 'elder'].includes(q.lifeStage))
      )
        return denied;
      const r = startDinner(
        c,
        p.id,
        v || recipes(c.db, p, c.s)[0]?.id,
        guests.map((g) => g.id),
      );
      if (!r.ok) return r;
      const d = s.journal!.dinners.find((d) => d.householdId === home.id)!;
      d.shared = true;
      d.diners = [...group, ...guests]
        .filter((u) => u.lifeStage !== 'baby')
        .map((u) => ({ personId: u.id, status: 'waiting' }));
      const helper =
        q ||
        group.find(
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
    case 'exerciseTV': {
      const tv = lot.objects[v];
      if (
        !tv ||
        !c.db.objects[tv.defId]?.interactions.includes('watchTv') ||
        tv.condition?.broken ||
        home.powerOff ||
        group.some((u) => u.lifeStage === 'baby' || u.lifeStage === 'toddler') ||
        s.journal!.chapters.jobs.some((j) => j.id === v)
      )
        return denied;
      return task(c, group, 'arc.exercise', 55, 30, spot(c, p, tv), v);
    }
    case 'gather':
      return task(c, group, 'arc.talk', 88, 12);
    case 'topic': {
      if (!q || q === p || !both(s, p, q) || z.talk > now || n > 4) return denied;
      if ((n === 3 && lot.id !== home.homeLotId) || (n === 4 && !lot.venueType)) return denied;
      const listeners = members(s).filter((u) => u !== p && u !== q && both(s, p, u) && both(s, q, u));
      for (const listener of listeners) {
        const heard = profile(s, listener);
        heard.score['heard.' + p.id] = n;
        heard.score['time.' + p.id] = now;
        heard.choice['place.' + p.id] = lot.name;
      }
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
        r.choice[n === 1 ? 'focus' : 'joy'] = 'Samtal|Conversation';
        r.score[n === 1 ? 'focus' : 'joy'] = now + 90;
        if (n === 2) r.score.sad = 0;
        r.score.chat = now + 8;
      }
      log(
        s,
        p,
        ['Ett skratt', 'Gemensamma planer', 'Fick stöd', 'Vårt hem', 'Utflykten'][n] + ' · ' + q.firstName,
        ['Laughter', 'Plans', 'Support', 'Our home', 'The outing'][n] + ' · ' + q.firstName,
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
      if (
        Object.values(s.people).some((u) =>
          u.queue.some((a) => a.target.kind === 'item' && a.target.itemId === meal.id),
        )
      )
        return fail('Someone is eating that meal.');
      const fridge = Object.values(lot.objects).find((o) => /fridge/.test(o.defId))!;
      meal.position = { x: fridge.x + 0.5, z: fridge.z + 0.5, level: fridge.level, onObjectId: fridge.id };
      meal.stored = true;
      c.events.emit({ type: 'item.changed', lotId: lot.id, itemId: meal.id });
      meal.spoilsAt += 1440;
      h.score['cold.' + v] = meal.spoilsAt;
      return ok;
    }
    case 'unpack': {
      const meal = s.items[v];
      if (
        !meal ||
        !atHome(s, p) ||
        meal.kind !== 'meal' ||
        !meal.stored ||
        meal.lotId !== home.homeLotId ||
        p.location.kind !== 'lot'
      )
        return denied;
      meal.position = { x: p.location.x, z: p.location.z, level: p.location.level };
      delete meal.stored;
      c.events.emit({ type: 'item.changed', lotId: lot.id, itemId: meal.id });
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
    case 'station':
      if (
        !atHome(s, p) ||
        n > 3 ||
        !h.score['tool' + n] ||
        lot.objects[v]?.defId !== 'counter-basic' ||
        s.journal!.chapters.jobs.some((j) => j.key === 'arc.bake' && (j.id === v || j.n === n + 1))
      )
        return denied;
      for (let k = 0; k < 4; k++) if (h.choice['station' + k] === v) delete h.choice['station' + k];
      h.choice['station' + n] = v;
      return ok;
    case 'machine':
      if (n > 3 || h.score['tool' + n] || !pay(-6000, 'Kitchen equipment')) return denied;
      h.score['tool' + n] = 1;
      const free = Object.values(lot.objects).find(
        (o) => o.defId === 'counter-basic' && ![0, 1, 2, 3].some((k) => h.choice['station' + k] === o.id),
      );
      if (free) h.choice['station' + n] = free.id;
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
      const oven = n
        ? lot.objects[h.choice['station' + (n - 1)]]
        : Object.values(lot.objects).find((o) => /stove|oven/.test(o.defId));
      if (n && oven?.defId !== 'counter-basic') return fail('Place the appliance on a counter.');
      if (oven && s.journal!.chapters.jobs.some((j) => j.key === 'arc.bake' && j.id === oven.id))
        return fail('That station is busy.');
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
        (p.householdId !== q.householdId && !kin(s, p, q)) ||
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
    case 'playdate': {
      if (
        !isAdult(p) ||
        !atHome(s, p) ||
        !q?.isNpc ||
        q.lifeStage !== 'toddler' ||
        q.householdId === p.householdId ||
        !livesHere(s,q) ||
        isVisitPending(s, q.id) ||
        !members(s).some((u) => u.lifeStage === 'toddler' && atHome(s, u))
      )
        return denied;
      const carer = s.households[q.householdId]?.memberIds
        .map((id) => s.people[id])
        .find(
          (u) =>
            u &&
            isAdult(u) &&
            u.isNpc &&
            livesHere(s,u) &&
            !isVisitPending(s, u.id),
        );
      if (!carer) return fail('Invite a family with an available adult.');
      for (const u of [carer, q])
        scheduleVisit(s, u.id, now + 15, 'playdate:' + u.id + ':' + now, { lotId: lot.id, invitedBy: p.id });
      h.choice.playGuest = q.id;
      h.choice.playCarer = carer.id;
      h.score.playAt = now + 15;
      return ok;
    }
    case 'nursery': {
      if (
        !isAdult(p) ||
        !atHome(s, p) ||
        !q ||
        q.lifeStage !== 'baby' ||
        !both(s, p, q) ||
        q.householdId !== p.householdId
      )
        return denied;
      const kid = profile(s, q);
      if (n === 0) kid.score.gate = kid.score.gate ? 0 : 1;
      else if (n === 1 && /^#[a-f0-9]{6}$/i.test(v)) kid.choice.onesie = v;
      else if (n === 2 && ['curious', 'calm', 'social'].includes(v)) kid.choice.temper = v;
      else return denied;
      return ok;
    }
    case 'childGoal': {
      if (p.lifeStage !== 'child' || n > 3 || n < 0 || !Number.isInteger(n)) return denied;
      const advanced = phase(s, p) === 'preteen';
      if (v === 'project' && (!advanced || !(z['growth' + n] >= 3))) return denied;
      return task(
        c,
        [p],
        'arc.childGoal',
        [35, 49, 10, 88][n],
        v === 'project' ? 45 : 20,
        undefined,
        v === 'project' ? 'project' : 'practice',
        n,
      );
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
      if (phase(s, q) !== 'infant' || !(kid.score.care >= 4)) return denied;
      kid.choice.supervisor = p.id;
      kid.score.floorNext = now;
      kid.score.floorEnd = now + (kid.choice.temper === 'calm' ? 45 : 30);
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
      if (q.lifeStage === 'baby' && level >= 2 && !kid.score.infant) {
        kid.score.infant = 1;
        log(s, q, 'Från nyfödd till spädbarn', 'From newborn to infant');
      }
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
    case 'playFriend':
      if (!b.choice.friend || p.lifeStage !== 'child' || n > 2) return denied;
      return task(c, [p], 'arc.friend', [10, 35, 49][n], 25, undefined, '', n);
    case 'resolve':
      if (!q || !isAdult(p) || !pupil(q) || !both(s, p, q) || n > 2) return denied;
      {
        const kid = profile(s, q);
        if (!kid.choice.dilemma || kid.score.respondBy < now) return denied;
        delete kid.choice.dilemma;
        inc(kid, 'value' + [1, 2, 3][n], kid.score.respondBy - now >= 60 ? 2 : 1);
        bond(s, p, q, 2 + n);
        {
          kid.choice.joy = 'Familjeråd|Family advice';
          kid.score.joy = now + 120;
        }
        log(s, q, 'Fick hjälp att välja', 'Worked through a dilemma');
        return ok;
      }
    case 'imaginary':
      if (!pupil(p) || !v.trim()) return denied;
      b.choice.friend = v.trim().slice(0, 20);
      if(s.journal?.square.books[p.id])s.journal.square.books[p.id].t.imaginary=b.choice.friend;
      return ok;
    case 'growth':
      if (n > 3) return denied;
      return task(c, [p], 'arc.growth', [17, 35, 73, 55][n], 20, undefined, '', n);
    case 'reflect': {
      if (
        (!isAdult(p) && p.lifeStage !== 'teen') ||
        z.lifestyle === undefined ||
        !(z['habit' + z.lifestyle] >= 4) ||
        !(z.xp > (z.lastChange || 0) + 3)
      )
        return denied;
      const next = insights[z.lifestyle];
      const remaining = p.traits.filter((id) => id !== v);
      if (
        !p.traits.includes(v) ||
        p.traits.includes(next) ||
        remaining.some(
          (id) => c.db.traits[id]?.conflicts.includes(next) || c.db.traits[next]?.conflicts.includes(id),
        )
      )
        return fail('Choose a compatible trait.');
      p.traits = p.traits.map((t) => (t === v ? next : t));
      z.lastChange = z.xp;
      log(s, p, 'En ny sida av mig', 'A new side of me');
      return ok;
    }
    case 'renew': {
      if (p.lifeStage !== 'adult' || dayPart(s, p) < 0.5 || z.renew || n > 3) return denied;
      z.renew = n + 1;
      z.renewUntil = now + 7 * 1440;
      z.renewCount = 0;
      return ok;
    }
    case 'budget': {
      if (
        !isAdult(p) ||
        now >= 1440 ||
        h.score.startBudget ||
        !/^\d{1,6}$/.test(v) ||
        home.funds < 0 ||
        s.settings.unlimitedFunds
      )
        return denied;
      const amount = Number(v) * 100 - home.funds;
      if (!amount || !pay(amount, 'Starting budget')) return denied;
      h.score.startBudget = 1;
      return ok;
    }
    case 'reward':
      if (n > 3 || !(z.points >= 3) || z['talent' + n]) return denied;
      z.points -= 3;
      z['talent' + n] = 1;
      return ok;
    case 'story':
      if (n > 2) return denied;
      if (!n) {
        delete h.score.nextStory;
        delete h.choice.nextReader;
      }
      h.score.story = n;
      return ok;
    case 'morning':
      if (!h.score.story || h.score.picked === day || n > 3) return denied;
      const sleeping = members(s)
        .filter((u) => u.lifeStage !== 'baby')
        .every((u) => u.queue[0]?.interactionId === 'sleep' && u.queue[0]?.phase === 'perform');
      if (sleeping && (now % 1440 >= 1080 || now % 1440 < 360)) {
        if (h.score.nextStory) return denied;
        h.score.nextStory = n + 1;
        h.choice.nextReader = p.id;
        return ok;
      }
      h.score.picked = day;
      for (const u of h.score.story === 2 ? members(s) : [p]) {
        const person = profile(s, u);
        person.score.wish = n;
        person.choice[n === 0 ? 'focus' : 'joy'] = 'Morgonval|Morning decision';
        person.score[n === 0 ? 'focus' : 'joy'] = now + 120;
      }
      return ok;
    case 'names':
      if (n > 1 || v.length > 25 || /[\u0000-\u001f]/.test(v)) return denied;
      p.middleName = v.trim();
      p.surnameFirst = !!n;
      c.events.emit({ type: 'person.changed', personId: p.id, what: 'appearance' });
      return ok;
    case 'look':
      if (n > 12) return denied;
      z.height = n - 6;
      p.nickname = b.choice.nick = v.trim().slice(0, 20);
      play(s, p.id, 28);
      return ok;
    case 'tone':
      if (!/^#[0-9a-f]{6}$/i.test(v) || n > 4) return denied;
      if (n === 0) {
        b.choice.natural ??= p.appearance.hair.color;
        p.appearance.hair.color = v;
      }
      if (n === 1) p.appearance.face.rightEye = b.choice.eye = v;
      if (n === 3) p.appearance.rightSock = v;
      if (n === 4) p.appearance.face.eyeColor = v;
      if (n === 2) p.appearance.leftSock = b.choice.sock = v;
      c.events.emit({ type: 'person.changed', personId: p.id, what: 'appearance' });
      return ok;
    case 'style':
      if (n > 4) return denied;
      z['style' + n] = +!z['style' + n];
      if (n === 0) {
        if (z.style0) z.oldFreckles = p.appearance.face.freckles;
        p.appearance.face.freckles = z.style0 ? 0.9 : z.oldFreckles || 0;
      }
      if (n === 1) p.appearance.glasses = !!z.style1;
      if (n === 2) p.appearance.wristband = !!z.style2;
      if (n === 3) p.appearance.ostomy = !!z.style3;
      if (n === 4) p.appearance.bodyHair = !!z.style4;
      c.events.emit({ type: 'person.changed', personId: p.id, what: 'appearance' });
      return ok;
    case 'bound':
      if (!isAdult(p) || n > 3) return denied;
      z['bound' + n] = +!z['bound' + n];
      return ok;
    case 'hall': {
      if (p.lifeStage !== 'teen' || !local(s, p)) return denied;
      if (!s.lots[h.choice.hall]) {
        const hall = createLot(s, {
          name: 'Björkbackens balsal',
          address: 'Skolvägen 4',
          kind: 'venue',
          venueType: 'arts',
          width: 32,
          depth: 32,
          entry: { x: 16, z: 31, level: 0 },
          landValue: 0,
        });
        hall.built = false;
        hall.map = { x: 54, y: 15 };
        h.choice.hall = hall.id;
      }
      if (s.activeLotId === h.choice.hall)
        return c.sim.travelHome(group.filter((u) => u.lifeStage === 'teen' && local(s, u)).map((u) => u.id));
      const guests = group.filter((u) => u.lifeStage === 'teen').map((u) => u.id);
      return c.sim.travel(guests, h.choice.hall);
    }
    case 'afterparty':
      if (!b.choice.prom || p.lifeStage !== 'teen' || z.afterparty || z.lastParty === day || !local(s, p))
        return denied;
      return task(
        c,
        [
          p,
          ...Object.values(s.people)
            .filter((u) => u !== p && u.lifeStage === 'teen' && both(s, p, u) && !u.queue.length)
            .slice(0, 5),
        ],
        'arc.afterparty',
        49,
        40,
      );
    case 'agree':
      if (
        !q ||
        !isAdult(q) ||
        !isAdult(p) ||
        !both(s, p, q) ||
        commitmentOf(s, p.id)?.otherId !== q.id ||
        n > 2
      )
        return denied;
      {
        const partner = profile(s, q);
        if (partner.choice.proposal === p.id) {
          if (n === partner.score.request) {
            for (const [u, w] of [
              [p, q],
              [q, p],
            ]) {
              const r = profile(s, u);
              r.score['agreement.' + w.id] = n + 1;
              delete r.choice.proposal;
              log(s, u, 'Gemensamt beslut · ' + w.firstName, 'Agreement · ' + w.firstName);
            }
            bond(s, p, q, 4);
            return ok;
          }
          delete partner.choice.proposal;
        }
        if (q.isNpc && q.householdId !== p.householdId) {
          if (peekRel(s, q.id, p.id).trust < 10 || (n === 2 && q.needs.social < 40))
            return fail('Your partner would prefer a different plan.');
          z['agreement.' + q.id] = n + 1;
          partner.score['agreement.' + p.id] = n + 1;
          bond(s, p, q, 3);
        } else {
          b.choice.proposal = q.id;
          z.request = n;
        }
        return ok;
      }
    case 'tripDate': {
      if (
        !q ||
        q === p ||
        kin(s, p, q) ||
        !mutualRomance(p, q) ||
        (q.householdId !== p.householdId &&
          (!q.isNpc ||
            like(s, p, q) < 10 ||
            !livesHere(s,q) ||
            isVisitPending(s, q.id))) ||
        !s.lots[v] ||
        !['cafe', 'park', 'arts', 'library', 'market', 'gym'].includes(s.lots[v].venueType || '')
      )
        return denied;
      if ([p, q].some((u) => profile(s, u).score.bound0)) return fail('Respect their boundaries.');
      if (now % 1440 < 360 || now % 1440 >= 1320) return fail('Dates start between 06:00 and 22:00.');
      const r = c.sim.travel(p.householdId === q.householdId ? [p.id, q.id] : [p.id], v);
      if (r.ok) {
        b.choice.nextDate = v;
        b.choice.withDate = q.id;
        b.choice.route = (a.ids || [])
          .filter((id) => id !== v && s.lots[id]?.venueType)
          .slice(0, 3)
          .join(',');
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
    case 'reserveCake': {
      const order = h.batches?.[n];
      if (!order || !isAdult(p) || !atHome(s, p)) return denied;
      order.reserved = !order.reserved;
      return ok;
    }
    case 'formal':
      if (!isAdult(p) || !commitmentOf(s, p.id) || n > 2) return denied;
      z.dress = n;
      return ok;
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
        !localOrGuest(s,q) || q.location.lotId===home.homeLotId ||
        q.lifeStage !== p.lifeStage ||
        !pupil(p)
      )
        return denied;
      const at = Math.ceil(now) + 30;
      if (at % 1440 < 420 || at % 1440 > 1260) return fail('Choose a daytime visit.');
      scheduleVisit(s, q.id, at, 'classmate:' + p.id + ':' + at, { invitedBy: p.id, lotId: home.homeLotId });
      return ok;
    }
    case 'timetable':
      if (!p.school || !pupil(p) || !/^[012]{5}$/.test(v)) return denied;
      b.choice.week = v;
      return ok;
    case 'paintLocker':
      if (!p.school || n > 4) return denied;
      z.paint = n;
      return ok;
    case 'skip':
      if (!attending(p) || z.lesson > now || z.walkTo !== undefined || z.skipped === day || !p.school)
        return denied;
      z.skipped = day;
      z.lesson = now + 35;
      z.period = 6;
      if (hashString(p.id + day) % 3 || z.warnings) {
        inc(b, 'warnings');
        p.school.performance = Math.max(-100, p.school.performance - 8);
        log(s, p, 'Rektorn ringde hem', 'The principal called home');
        note(c, p.firstName + ' · Missed class. The principal called home.', p.id);
      } else p.needs.fun = Math.min(100, p.needs.fun + 12);
      return ok;
    case 'supportVisit':
      if (!p.school || !(z.absence >= 3) || !atHome(s, p)) return denied;
      return task(c, [p], 'arc.support', 17, 45);
    case 'campus':
      if (!isAdult(p) || !trade(s).courses[p.id] || n > 2 || z.campus === day) return denied;
      return task(c, [p], 'arc.campus', [28, 10, 49][n], 45, undefined, '', n);
    case 'planExam': {
      const study = trade(s).courses[p.id];
      if (!study || !isAdult(p) || n > 2 || study.credits < 3 || z.exam >= study.credits) return denied;
      const at = nextAt(now, [540, 840, 1080][n]);
      const shift = shiftOn(c.db, p, Math.floor(at / 1440));
      if (shift && shift.start < at + 60 && shift.end > at) return fail('That conflicts with a shift.');
      z.examAt = at;
      return ok;
    }
    case 'assignment':
      if (!isAdult(p) || !trade(s).courses[p.id] || n > 1 || z['work' + n]) return denied;
      return task(c, [p], 'arc.assignment', n === 0 ? 17 : 88, 40, undefined, '', n);
    case 'assembly':
      if (!z.diploma || z.assembly || !local(s, p)) return denied;
      return task(
        c,
        [p, ...group.filter((u) => u !== p && local(s, u) && u.lifeStage !== 'baby')],
        'arc.assembly',
        49,
        35,
      );
    case 'clubRule':
      if (!h.choice.club || n > 2 || !/^[012]$/.test(v)) return denied;
      h.score.clubRule = n;
      h.score.clubStyle = +v;
      h.choice.founder = p.id;
      h.choice.roster = [...new Set(a.ids || [])]
        .filter((id) => s.people[id] && pupil(s.people[id]))
        .slice(0, 8)
        .join(',')
        .slice(0, 170);
      return ok;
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
        if (q && pupil(q) && q !== p && q.location.kind === 'offlot' && q.location.place === 'school'&&q.location.lotId===p.location.lotId)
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
      z.bestSubject = [0, 1, 2].sort((a, d) => (z['grade' + d] || 0) - (z['grade' + a] || 0))[0];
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
        const roommate = Object.values(s.people).find(
          (u) => isAdult(u) && u.isNpc && u.householdId !== p.householdId && !isVisitPending(s, u.id),
        );
        if (roommate) h.choice.roommate = roommate.id;
      }
      if (local(s, p) && s.activeLotId === h.choice.dorm) return c.sim.travelHome([p.id]);
      return c.sim.travel([p.id], h.choice.dorm);
    }
    case 'exam': {
      const study = trade(s).courses[p.id];
      if (study?.credits === 6 && (!z.work0 || !z.work1))
        return fail('Finish the assignment and presentation first.');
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
        {
          profile(s, u).choice.joy = 'Ett löfte hölls|A promise kept';
          profile(s, u).score.joy = now + 150;
        }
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
        {
          profile(s, u).choice.joy = 'Umgänge|Time together';
          profile(s, u).score.joy = now + 120;
        }
        if (j.key === 'arc.playmate') {
          const kid = profile(s, u);
          inc(kid, 'play');
          if (u.lifeStage === 'toddler') inc(kid, kid.score.play % 2 ? 'imagination' : 'thinking');
          for (const other of j.who)
            if (other !== u.id && inc(kid, 'grewUp.' + other) === 3) {
              applyRelDelta(s, u.id, other, { friendship: 8, trust: 4 }, now);
              log(
                s,
                u,
                'Vi växte upp ihop · ' + s.people[other].firstName,
                'Growing up together · ' + s.people[other].firstName,
              );
            }
        }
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
      if (b.score.worrySchool > 0) {
        b.score.worrySchool--;
        if (!b.score.worrySchool) inc(b, 'points');
      }
      learn(c, p, b.score.subject || 0);
      break;
    case 'arc.exercise': {
      if (!s.lots[j.lot]?.objects[j.id]) break;
      for (const id of j.who) {
        const u = s.people[id];
        earnSkill(c, u, 'fitness', 22);
        u.needs.fun = Math.min(100, u.needs.fun + 20);
        u.needs.hygiene = Math.max(0, u.needs.hygiene - 7);
        if (j.who.length > 1) {
          u.needs.social = Math.min(100, u.needs.social + 12);
          if (u !== p) bond(s, p, u, 3);
        }
        inc(profile(s, u), 'habit3');
        profile(s, u).score.trained3 = now;
      }
      break;
    }
    case 'arc.childGoal': {
      if (p.lifeStage !== 'child' || j.n < 0 || j.n > 3) break;
      const count = inc(b, 'growth' + j.n);
      const skill = ['logic', 'painting', 'fitness', 'charisma'][j.n];
      if (j.id === 'project' && phase(s, p) === 'preteen' && !b.score['project' + j.n]) {
        b.score['project' + j.n] = 1;
        inc(b, 'points', 2);
        log(s, p, 'Mitt första projekt', 'My first project');
      }
      if (count === 3) {
        inc(b, 'points');
        log(s, p, 'Nytt barndomsmål', 'Childhood achievement');
      }
      earnSkill(c, p, skill, j.id === 'project' ? 36 : 14);
      p.needs.fun = Math.min(100, p.needs.fun + 15);
      break;
    }
    case 'arc.friend': {
      if (!b.choice.friend || p.lifeStage !== 'child') break;
      inc(b, 'imagination', 2);
      if (inc(b, 'friendship') === 3) {
        inc(b, 'points');
        log(s, p, b.choice.friend + ' · bästa vänner', b.choice.friend + ' · best friends');
      }
      earnSkill(c, p, ['logic', 'painting', 'charisma'][j.n], 14);
      p.needs.fun = Math.min(100, p.needs.fun + 20);
      p.needs.social = Math.min(100, p.needs.social + 10);
      log(s, p, 'Lek med ' + b.choice.friend, 'Playing with ' + b.choice.friend);
      break;
    }
    case 'arc.growth': {
      const n = j.n;
      if (n > 3) return;
      inc(b, 'habit' + n);
      b.score['trained' + n] = now;
      if (
        b.score.lifestyle !== undefined &&
        b.score.lifestyle !== n &&
        b.score['habit' + n] > b.score['habit' + b.score.lifestyle]
      )
        b.score.lifestyle = n;
      inc(b, 'xp');
      if (b.score.renew === n + 1 && b.score.renewUntil >= now && b.score.renewCount < 5) {
        if (inc(b, 'renewCount') === 5) {
          b.score.reinvented = n + 1;
          inc(b, 'points', 3);
          log(s, p, 'En ny riktning', 'A new direction');
        }
      }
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
      b.choice[n < 2 ? 'focus' : 'joy'] = 'Övning|Practice';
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
    case 'arc.afterparty':
      for (const id of j.who) {
        const u = s.people[id];
        if (!u || u.lifeStage !== 'teen') continue;
        const guest = profile(s, u);
        guest.score.afterparty = 1;
        guest.score.lastParty = Math.floor(now / 1440) + 1;
        u.needs.fun = Math.min(100, u.needs.fun + 28);
        log(s, u, 'Efterfest', 'Afterparty');
      }
      break;
    case 'arc.assembly':
      if (b.score.assembly) break;
      b.score.assembly = 1;
      inc(b, 'points', 2);
      for (const id of j.who) {
        {
          profile(s, s.people[id]).choice.joy = 'Studentfirande|Graduation';
          profile(s, s.people[id]).score.joy = now + 180;
        }
        log(s, s.people[id], 'Studentfirande · ' + p.firstName, 'Graduation day · ' + p.firstName);
      }
      break;
    case 'arc.support':
      if (!p.school || !(b.score.absence >= 3)) break;
      b.score.absence = 0;
      b.score.followUp = 0;
      b.score.worrySchool = 0;
      p.school.performance = Math.min(100, p.school.performance + 12);
      log(s, p, 'Stödsamtal med skolan', 'School support meeting');
      break;
    case 'arc.assignment':
      if (!trade(s).courses[p.id] || b.score['work' + j.n]) break;
      b.score['work' + j.n] = 1;
      earnSkill(c, p, j.n ? 'charisma' : 'writing', 20);
      break;
    case 'arc.campus':
      if (b.score.campus === Math.floor(now / 1440) + 1) break;
      b.score.campus = Math.floor(now / 1440) + 1;
      b.score.society = j.n;
      inc(b, 'campusXP');
      earnSkill(c, p, ['painting', 'logic', 'charisma'][j.n], 15);
      p.needs.social = Math.min(100, p.needs.social + 20);
      if (s.people[h.choice.roommate] && h.choice.dorm === s.activeLotId)
        bond(s, p, s.people[h.choice.roommate], 5);
      log(s, p, 'Föreningsträff', 'Student society meeting');
      break;
    case 'arc.exam': {
      const study = trade(s).courses[p.id];
      if (!study || study.track !== j.n || study.credits <= b.score.exam) break;
      b.score.exam = study.credits;
      delete b.score.examAt;
      if (study.credits >= 6 && b.score.work0 && b.score.work1 && !b.score.degree) {
        b.score.degree = study.track + 1;
        inc(b, 'points', 3);
        log(s, p, 'Universitetsexamen', 'University degree');
      }
      const skill = ['logic', 'charisma', 'painting'][j.n];
      const grade = (p.skills[skill]?.level || 1) + Math.floor((b.score['grade' + j.n] || 0) / 2);
      earnSkill(c, p, skill, 25 + 5 * grade);
      if (grade >= 3) {
        inc(b, 'points');
        {
          b.choice.focus = 'Tentamen|Exam';
          b.score.focus = now + 180;
        }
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
        const score = (z.bound3 && j.n === 1 ? 8 : 4) + (z['agreement.' + v.id] === j.n + 1 ? 3 : 0);
        inc(profile(s, u), 'couple.' + v.id, score);
        applyRelDelta(s, u.id, v.id, { friendship: 3, romance: score, trust: 1 }, now);
        log(s, u, 'Dejt · ' + v.firstName, 'Date · ' + v.firstName);
      }
      if (b.choice.route && b.choice.withDate === q.id && q.householdId === p.householdId)
        b.score.nextStop = now + 5;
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
    const home = arc.homes[s.activeHouseholdId];
    if (home?.choice.hall === e.lotId) {
      year(s).partyUntil = now + 240;
      for (const id of e.personIds) {
        const student = s.people[id];
        if (!student || student.lifeStage !== 'teen') continue;
        const friend = s.people[profile(s, student).choice.peer];
        if (friend?.lifeStage === 'teen' && friend.isNpc && !isVisitPending(s, friend.id))
          scheduleVisit(s, friend.id, now + 2, 'ball:' + friend.id + ':' + now, {
            lotId: e.lotId,
            invitedBy: id,
            curfew: now + 240,
          });
      }
    }
    if (
      home?.choice.dorm === e.lotId &&
      s.people[home.choice.roommate] &&
      !isVisitPending(s, home.choice.roommate)
    ) {
      scheduleVisit(s, home.choice.roommate, now + 1, 'dorm:' + e.lotId + ':' + now, {
        lotId: e.lotId,
        invitedBy: e.personIds[0],
        curfew: now + 1440,
      });
    }
    for (const id of e.personIds) {
      const u = s.people[id],
        r: import('./arc').RecordBook = arc.people[id];
      if (!u || r?.choice.nextDate !== e.lotId) continue;
      const other = r.choice.withDate;
      delete r.choice.nextDate;
      if (!e.personIds.includes(other)) {
        if (s.people[other]?.isNpc && mutualRomance(u, s.people[other]) && !kin(s, u, s.people[other])) {
          scheduleVisit(s, other, now + 1, 'date:' + id + ':' + now, {
            lotId: e.lotId,
            invitedBy: id,
            curfew: now + 140,
          });
          r.score.awaitDate = now + 90;
          r.choice.meetPlace = e.lotId;
        }
        continue;
      }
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
  if (e.type === 'action.finished' && e.result === 'done' && s.people[e.personId]) {
    const u = s.people[e.personId],
      record = arc.people[u.id];
    const n = ['readBook', 'paint', 'friendlyChat', 'workOut'].indexOf(e.interactionId);
    if (record && n >= 0 && (record.score.wish ?? 0) === n) {
      inc(record, 'points');
      record.score.wish = (n + 1) % 4;
      {
        record.choice.joy = 'Uppfylld önskan|Wish fulfilled';
        record.score.joy = now + 90;
      }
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
      if (e.socialId === 'greet' || e.socialId === 'introduce')
        a.score.newFriend = b.score.newFriend = now + 1440;
      a.choice.joy = b.choice.joy = 'Umgänge|Socialising';
      a.score.joy = b.score.joy = now + 60;
      if (e.socialId === 'apologize') b.score.sad = 0;
    } else {
      {
        a.choice.sad = 'Avvisad|Rejection';
        a.score.sad = now + 120;
      }
      inc(a, 'worry');
      if (a.score.worry >= 3) a.score.fear = 1;
    }
  }
  if (e.type === 'birthday') {
    checkAges(c);
    const p = s.people[e.personId];
    if (p) {
      const b = profile(s, p);
      if (e.stage === 'child') {
        earnSkill(c, p, 'logic', (b.score.thinking || 0) * 5);
        earnSkill(c, p, 'painting', (b.score.imagination || 0) * 5);
      }
      if (e.stage === 'teen') {
        for (const [i, skill] of ['logic', 'painting', 'fitness', 'charisma'].entries())
          if (b.score['growth' + i] >= 3) {
            b.score['talent' + [0, 1, 3, 2][i]] = 1;
            earnSkill(c, p, skill, b.score['project' + i] ? 70 : 30);
          }
      }
      if (e.stage === 'youngAdult') {
        const idx = [0, 1, 2, 3, 4].find((i) => b.score['value' + i] >= 3);
        if (idx !== undefined) {
          b.score.valueReward = idx;
          earnSkill(c, p, ['charisma', 'logic', 'charisma', 'charisma', 'fitness'][idx], 70);
        }
      }
    }
  }
  if (e.type === 'lot.changed') {
    for (const shop of arc.cafes[s.activeHouseholdId] || [])
      if (shop.tabs.length && (shop.lot || active(s).homeLotId) === e.lotId) shop.reroute = true;
  }
  if (e.type === 'school') {
    const p = s.people[e.personId];
    if (!p) return;
    const b = profile(s, p);
    if (e.what === 'missed') {
      inc(b, 'absence');
      if (b.score.absence === 3) {
        {
          b.choice.sad = 'Skolfrånvaro|School absence';
          b.score.sad = now + 360;
        }
        log(s, p, 'Skolan erbjuder stöd', 'School offers support');
      }
    }
    if (e.what === 'missed' && b.score.absence === 5) {
      b.score.followUp = 1;
      note(c, p.firstName + ' · School support meeting requested.', p.id);
      log(s, p, 'Skolan ordnar hembesök', 'School arranges a home visit');
      const helper = Object.values(s.people).find(
        (u) => u.isNpc && isAdult(u) && u.householdId !== p.householdId,
      );
      if (helper && active(s).homeLotId)
        scheduleVisit(s, helper.id, nextAt(now, 1020), 'schoolVisit:' + p.id + ':' + now, {
          lotId: active(s).homeLotId!,
          invitedBy: p.id,
        });
    }
    if (e.what === 'returned' && p.school) {
      if (!b.choice.dilemma && Math.floor(now / 1440) % 3 === 1) {
        b.choice.dilemma = 'project';
        b.score.respondBy = now + 360;
        note(c, p.firstName + ' · School project. Ask a parent for advice.', p.id);
      }
      const index = Math.floor(now / 1440) % 7;
      if (b.score.skipped !== Math.floor(now / 1440) + 1)
        learn(c, p, Number(b.choice.week?.[index] ?? b.score.subject ?? 0));
      if (b.score.afterparty) {
        p.needs.energy = Math.max(0, p.needs.energy - 8);
        delete b.score.afterparty;
      }
      if (b.score.followUp && b.score.absence > 0) b.score.followUp = 0;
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
            !s.lots[shop.lot || s.households[owner]?.homeLotId || ''] ||
            now - tab.start - (tab.away || 0) >= 480
          ) {
            endLesson(atVenue(c,owner,shop.lot||s.households[owner]?.homeLotId||''),tab);
            tab.paused = now;
            continue;
          }
          // Split the cost of each employee-minute exactly once across active guests.
          const open = shop.tabs.filter((t) => t.paused === undefined && now - t.start - (t.away || 0) < 480);
          const scope=atVenue(c,owner,shop.lot||s.households[owner].homeLotId||'');
          const workers=shop.staff.filter(id=>s.people[id]?.cafeVisit?.lot===scope.s.activeLotId&&onShift(s,id)&&available(scope.s,s.people[id]))
          const payroll=workers.length*12
          if(open[0]===tab)for(const id of workers){
            const hh=s.people[id].householdId
            if(s.households[hh])transact(s,c.events,hh,12,'wage',shop.name)
          }
          tab.wages =
            (tab.wages || 0) +
            Math.floor(payroll / open.length) +
            Number(open.indexOf(tab) < payroll % open.length);
          if (
            tab.lesson !== undefined &&
            (now >= tab.lesson + 30 ||
              (tab.teacher && shop.staff.includes(tab.teacher) && !onShift(s, tab.teacher)))
          )
            endLesson(scope, tab);
        }
    for (const site of premises(c))for(const v of arc.cafes[site.s.activeHouseholdId] || []) {
      if((v.lot||active(site.s).homeLotId)!==site.s.activeLotId)continue;
      const owner = members(site.s).find((p) => p.id===v.manager&&isAdult(p)) || members(site.s).find((p) => isAdult(p) && local(site.s, p)) || members(site.s).find(isAdult);
      if (owner) venueTick(site,v,owner);
    }
    if (h?.score.playAt && now >= h.score.playAt) {
      const guest = s.people[h.choice.playGuest],
        carer = s.people[h.choice.playCarer],
        child = members(s).find((u) => u.lifeStage === 'toddler' && local(s, u));
      if (now > h.score.playAt + 45 || !guest || !carer || guest.lifeStage !== 'toddler')
        delete h.score.playAt;
      else if (
        child &&
        local(s, carer) &&
        local(s, guest) &&
        task(c, [child, guest], 'arc.playmate', 10, 20).ok
      )
        delete h.score.playAt;
    }
    for (const student of members(s)) {
      if (student.lifeStage === 'baby' || student.lifeStage === 'child') {
        const step = phase(s, student);
        if (step === 'infant' || step === 'preteen') {
          const rec = profile(s, student);
          if (!rec.score[step]) {
            rec.score[step] = 1;
            log(
              s,
              student,
              step === 'preteen' ? 'På väg mot tonåren' : 'Nu är jag spädbarn',
              step === 'preteen' ? 'Preteen years' : 'Infancy',
            );
          }
        }
      }
      if (student.lifeStage === 'baby' && arc.people[student.id]?.choice.supervisor && !student.carriedBy)
        c.sim.crawl(student);
      const studentBook = arc.people[student.id];
      if (studentBook?.score.examAt && studentBook.score.examAt <= now) {
        delete studentBook.score.examAt;
        const exam = arcAction(c, { kind: 'arc', action: 'exam', personId: student.id });
        if (!exam.ok) note(c, exam.reason, student.id);
      }
      const arrived = schoolStep(s, student);
      if (arrived) arcAction(c, { kind: 'arc', action: 'lesson', personId: student.id, ...arrived });
    }
    if (now % 5 !== 0) return;
    if (h?.choice.weekly && h.choice.sundayGuest && Math.floor(now / 1440) % 7 === 6 && now % 1440 === 930) {
      const guest = s.people[h.choice.sundayGuest];
      if (
        guest &&
        s.people[h.choice.weekly]?.householdId === s.activeHouseholdId &&
        !isVisitPending(s, guest.id)
      ) {
        const late = guest.location.kind === 'offlot' && ['work', 'school'].includes(guest.location.place);
        const accepted = guest.needs.energy > 10 && peekRel(s, guest.id, h.choice.weekly).friendship >= -10;
        h.score.guestAt = accepted ? now + (late ? 120 : 75) : 0;
        if (accepted)
          scheduleVisit(s, guest.id, h.score.guestAt, 'sunday:' + guest.id + ':' + now, {
            lotId: active(s).homeLotId!,
            invitedBy: h.choice.weekly,
          });
        log(
          s,
          s.people[h.choice.weekly],
          guest.firstName + (accepted ? (late ? ' · 17:30' : ' · 16:45') : ' tackade nej'),
          guest.firstName + (accepted ? (late ? ' · 17:30' : ' · 16:45') : ' declined'),
        );
      }
    }
    celebration(s);
    if (
      now % 1440 === 1020 &&
      h?.choice.roster &&
      h.choice.club &&
      h.score.lastMeeting !== Math.floor(now / 1440) + 1
    ) {
      const roster = h.choice.roster
        .split(',')
        .map((id) => s.people[id])
        .filter(
          (u) =>
            u &&
            pupil(u) &&
            (!h.score.clubRule ||
              (h.score.clubRule === 1 ? u.lifeStage === 'teen' : (u.school?.performance ?? 0) >= 25)) &&
            ((!u.queue.length && u.location.kind === 'lot') ||
              (u.location.kind === 'offlot' && u.location.place === 'home')),
        );
      if (roster.length >= 2) {
        h.score.lastMeeting = Math.floor(now / 1440) + 1;
        inc(h, 'clubXP', roster.length);
        for (const u of roster) {
          const member = profile(s, u);
          member.score.clubStyle = h.score.clubStyle;
          member.score.clubUntil = now + 60;
          if (!h.score.club) inc(member, 'looks');
          if (h.score.clubXP >= 5) {
            member.choice.focus = 'Klubbträff|Club meeting';
            member.score.focus = now + 120;
          }
          earnSkill(c, u, ['painting', 'logic', 'charisma'][h.score.club], 12);
          log(s, u, h.choice.club, h.choice.club);
        }
        bond(s, roster[0], roster[1], 3);
      }
    }
    if (
      h?.choice.weekly &&
      Math.floor(now / 1440) % 7 === 6 &&
      now % 1440 >= 1020 &&
      now % 1440 <= 1140 &&
      now % 30 === 0 &&
      h.score.sunday !== Math.floor(now / 1440) &&
      (!(h.score.guestAt >= now) || now % 1440 >= 1110)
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
      const b = h?.score.nextStory ? profile(s, p) : arc.people[p.id];
      if (!b) continue;
      const z = b.score,
        a = p.queue[0];
      if (z.nextStop && now >= z.nextStop) {
        const [place, ...remaining] = (b.choice.route || '').split(',');
        delete z.nextStop;
        const result = arcAction(c, {
          kind: 'arc',
          action: 'tripDate',
          personId: p.id,
          other: b.choice.withDate,
          value: place,
          ids: remaining,
        });
        if (!result.ok) {
          if (!z.retryUntil) z.retryUntil = now + 30;
          if (now < z.retryUntil && s.people[b.choice.withDate] && local(s, p)) z.nextStop = now + 5;
          else {
            delete z.retryUntil;
            delete b.choice.route;
            note(c, result.reason, p.id);
          }
        } else delete z.retryUntil;
      }
      if (z.awaitDate) {
        const u = s.people[b.choice.withDate];
        if (now > z.awaitDate || b.choice.meetPlace !== s.activeLotId || !u) delete z.awaitDate;
        else if (local(s, u) && local(s, p)) {
          const result = arcAction(c, {
            kind: 'arc',
            action: 'adultDate',
            personId: p.id,
            other: u.id,
            n: s.lots[s.activeLotId].venueType === 'park' ? 1 : 0,
          });
          if (result.ok) delete z.awaitDate;
        }
      }
      if (b.choice.dilemma && now > z.respondBy) {
        delete b.choice.dilemma;
        b.choice.sad = 'Inget svar|No reply';
        z.sad = now + 120;
      }
      if (now % 1440 === 360) {
        for (let i = 0; i < 4; i++)
          if (z['habit' + i] && now - z['trained' + i] > 4320) {
            z['habit' + i]--;
            if (z.lifestyle === i && z['habit' + i] < 2) delete z.lifestyle;
          }
        if (z.absence >= 3 && !z.worrySchool) z.worrySchool = 2;
      }
      if (b.choice.promised && now > z.until) {
        const child = s.people[b.choice.promised];
        delete b.choice.promised;
        if (child) {
          applyRelDelta(s, child.id, p.id, { trust: -5 }, now);
          inc(b, 'missed.' + child.id);
          {
            profile(s, child).choice.sad = 'Brutet löfte|Broken promise';
            profile(s, child).score.sad = now + 180;
          }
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
          members(s).some(
            (u) =>
              u !== p &&
              both(s, p, u) &&
              u.queue[0]?.phase === 'perform' &&
              u.queue[0].interactionId === 'watchTv' &&
              u.queue[0].data.programme === 'match',
          )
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
      if (now % 1440 === 360 && h?.score.story) {
        const atHomeLot = s.lots[active(s).homeLotId || ''];
        const objects = Object.values(atHomeLot?.objects || {});
        z.wish =
          p.needs.social < 40 || z.newFriend > now
            ? 2
            : z.sad > now
              ? 1
              : z.focus > now
                ? 0
                : objects.some((o) => o.defId.includes('easel'))
                  ? 1
                  : objects.some((o) => o.defId.includes('treadmill'))
                    ? 3
                    : (z.xp || 0) % 4;
        if (h.score.nextStory && (h.score.story === 2 || h.choice.nextReader === p.id)) {
          z.wish = h.score.nextStory - 1;
          const mood = z.wish < 2 ? 'focus' : 'joy';
          z[mood] = now + 180;
          b.choice[mood] = 'Nattens val|Overnight choice';
          h.score.picked = Math.floor(now / 1440) + 1;
        }
      }
    }
    if (now % 1440 === 360 && h?.score.nextStory) {
      delete h.score.nextStory;
      delete h.choice.nextReader;
    }
    for(const site of premises(c))for(const v of arc.cafes[site.s.activeHouseholdId]||[]) {
      if (!v.tabs.length || (v.lot || active(site.s).homeLotId) !== site.s.activeLotId) continue;
      v.staff = v.staff.filter(
        (id) => s.people[id] && peekRel(s, id, active(site.s).memberIds[0]).friendship > -30,
      );
      if (now % 15 === 0) runStaff(site, v);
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
    if (s.weather?.current === 'rain' && !h.score['rain.' + event.id]) {
      h.score['rain.' + event.id] = 1;
      h.score.nextScene = now + 10;
      log(s, s.people[couple[0]], 'Regnpaus · festen flyttar in', 'Rain break · reception moving inside');
      continue;
    }
    h.choice.photoGroup = couple.join(',');
    h.choice.weddingPhoto = ['Tal', 'Tårta', 'Dans'][part] + ' · ' + plan.choice.wedding;
    h.score.photoTime = now;
    for (const id of couple) {
      const rec = profile(s, s.people[id]);
      rec.score.dressedUntil = now + 50;
      rec.score.partyDress = plan.score.dress || 0;
    }
    h.score[key] = step + 1;
    h.score.nextScene = now + 25;
    for (const u of present) {
      if (part === 0) {
        profile(s, u).score.chat = now + 8;
        u.needs.social = Math.min(100, u.needs.social + 10);
      }
      if (part === 1) {
        const fresh = takePortion(h, now, true);
        u.needs.hunger = Math.min(100, u.needs.hunger + (fresh ? 50 : 20));
        if (fresh) {
          profile(s, u).choice.joy = 'Bröllop|Wedding';
          profile(s, u).score.joy = now + 90;
        }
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
