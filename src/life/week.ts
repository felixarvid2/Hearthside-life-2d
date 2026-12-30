import type { WorldState, Person, OutfitCategory } from '../core/types';
import {
  active,
  members,
  member,
  fail,
  ok,
  ref,
  natural,
  findOption,
  enqueue,
  type LifeContext,
} from './shared';
import { type Choice, type Job, task, spot, free, local, stopKey } from './chapter';
import { adult, pupil, available, familyAction } from './kinship';
import { recipes, startDinner } from './home';
import { drawerSpace, drawerAnchor } from './workshop';
import { log } from './year';
import {campus,dismissal} from '../sim/schoolTravel'
import { schoolDayOn } from '../sim/school';
import { applyRelDelta } from '../sim/relationships';
type Rule = {
  mask: number;
  mode: string;
  days: number[];
  at: number;
  lead: string;
  ids: string[];
  skip: number;
  last: number;
  paused: boolean;
};
type Night = {
  remaining?: number;
  lead: string;
  children: string[];
  steps: string[];
  until: number;
  lot: string;
};
export type Week = {
  day: number;
  mask?: number;
  skills: Record<string, number[]>;
  turns: Record<string, string>;
  bag: Record<string, { contents: string[]; left: string[]; lot: string; bed: string }>;
  pickup?: {
    child: string;
    helper: string;
    at: number;
    end: number;
    from: string;
    to: string;
    meeting?:boolean;called?:boolean;started?: number;
    done?: boolean;
    route?: import('../core/types').ScheduledEvent;
  };
  rules: Rule[];
  night?: Night;
  light: string;
  table: string;
  helped: string[];
  clash: boolean;
  overnight: boolean;
  breakfast: boolean;
  evening: boolean;
  final: boolean;
  demonstrate?: string;
  complete: boolean;
};
export function blankWeek(day: number): Week {
  return {
    day,
    skills: {},
    turns: {},
    bag: {},
    rules: [],
    light: '',
    table: '',
    helped: [],
    clash: false,
    overnight: false,
    breakfast: false,
    evening: false,
    final: false,
    complete: false,
  };
}
export function week(s: WorldState, h = s.activeHouseholdId) {
  return (s.journal!.chapters.weeks[h] ??= blankWeek(Math.floor(s.clock.minutes / 1440)));
}
export function validWeek(w: Week) {
  return (
    w &&
    natural(w.day) &&
    Array.isArray(w.rules) &&
    w.rules.every(
      (r) =>
        r &&
        Array.isArray(r.days) &&
        r.days.every((n) => natural(n) && n < 7) &&
        Array.isArray(r.ids) &&
        r.ids.every(ref) &&
        ref(r.lead),
    ) &&
    w.skills &&
    Object.values(w.skills).every((x) => Array.isArray(x) && x.every(natural)) &&
    w.turns &&
    w.bag &&
    Object.values(w.bag).every((b) => b && Array.isArray(b.contents) && Array.isArray(b.left)) &&
    Array.isArray(w.helped) &&
    (!w.night || (Array.isArray(w.night.children) && Array.isArray(w.night.steps)))
  );
}
export const young = (p: Person) => pupil(p) || p.lifeStage === 'toddler';
export function wear(c: LifeContext, p: Person, category: OutfitCategory, index = 0) {
  if (!p.outfits.outfits[category]?.[index]) return;
  p.outfits.current = { category, index };
  c.events.emit({ type: 'person.changed', personId: p.id, what: 'outfit' });
}
const conflict = () => fail('Choose a free adult and a child on this lot.');
export function runWeek(c: LifeContext, a: Choice) {
  const { s, db } = c,
    p = member(s, a.personId),
    now = s.clock.minutes,
    day = Math.floor(now / 1440),
    w = week(s),
    lot = s.lots[s.activeLotId],
    id = a.id || '',
    n = a.n || 0;
  if (!p) return fail('Choose a person.');
  const child = member(s, id),
    other = s.people[a.other || ''],
    kids = members(s).filter((q) => young(q) && (!a.ids || a.ids.includes(q.id))),
    helper = other || members(s).find((q) => adult(q) && free(s, q));
  const find = (pattern: RegExp) => Object.values(lot.objects).find((o) => pattern.test(o.defId));
  const goal = (q: Person, pattern: RegExp) => spot(c, q, find(pattern));
  switch (a.action) {
    case 'schoolMode':
      if(!child||!pupil(child)||n>2)return conflict()
      s.journal!.chapters.schoolModes[child.id]=n
      return ok
    case 'visitSchool': return c.sim.travel([p.id],campus(s,db,child?.school?child:p.school?p:kids.find(q=>q.school)).id)
    case 'breakfast': {
      const diners = members(s).filter((q) => q.lifeStage !== 'baby' && (!a.ids || a.ids.includes(q.id)));
      if (!diners.length) return fail('Choose diners.');
      const cook =
        diners.find((q) => q === p && adult(q) && free(s, q)) ||
        diners.find((q) => (adult(q) || q.lifeStage === 'teen') && free(s, q));
      if (!cook) return fail('Choose a free cook.');
      const r = startDinner(c, cook.id, recipes(db, cook, s)[0]?.id);
      if (!r.ok) return r;
      const d = s.journal!.dinners.find((d) => d.householdId === active(s).id)!;
      d.diners = diners.map((q) => ({ personId: q.id, status: 'waiting' }));
      d.shared = true;
      const setter = diners.find((q) => q !== cook && free(s, q)),
        table = find(/table-dining|table-picnic/);
      w.table = '';
      if (setter && !(day >= w.day + 6 && w.skills[setter.id]?.[0] >= 2))
        task(c, [setter], 'layTable', 30, 7, spot(c, setter, table), table?.id, 0, 'hunger');
      const expert = diners.find((q) => young(q) && w.skills[q.id]?.[0] >= 2 && q !== cook);
      delete w.demonstrate;
      if(expert&&day>=w.day+6){
        if(!free(s,expert)||!task(c,[expert],'demonstrate',31,8,goal(expert,/fridge/),'',0,'hunger').ok)
           w.demonstrate=expert.id;
      }
      return ok;
    }
    case 'help': {
      if (!child || !helper || !adult(helper) || !young(child) || n > 2) return conflict();
      const high = s.journal!.chapters.shops[p.householdId]?.placed.find(
        (x) => x.lot === lot.id && x.plan.drawer > 1 && !x.open && x.ids.some((id) => lot.objects[id]),
      );
      if (!n && high) {
        const o = drawerAnchor(lot,db,high);
        if (o) return task(c, [child, helper], 'handover', 9, 12, spot(c, child, o), o.id, 0, 'family');
      }
      return task(
        c,
        [child, helper],
        'handover',
        [9, 27, 7][n],
        12,
        goal(child, [/bookcase|shelf/, /wardrobe/, /fridge/][n]),
        id,
        n,
        'family',
      );
    }
    case 'learn': {
      if (!child || !young(child) || n > 2) return conflict();
      const solo = (w.skills[id]?.[n] || 0) >= 2;
      if (!solo && (!helper || !adult(helper))) return conflict();
      return task(
        c,
        solo ? [child] : [child, helper!],
        'lesson',
        [31, 16, 34][n],
        solo ? 7 : 14,
        goal(child, [/fridge/, /desk|table/, /bed-/][n]),
        id,
        n,
        ['hunger', 'book', 'bed'][n],
      );
    }
    case 'toy': {
      if (!child || !other || !young(child) || !young(other) || other === child || n > 4)
        return fail('Choose two children.');
      const key = [id, other.id].sort().join(':');
      if (n === 0 && w.turns[key] && w.turns[key] !== id)
        return fail('Their friend goes first. Swap, wait or ask for help.');
      const start = n === 2 && w.turns[key] === other.id ? other : child;
      const group = [start, start === child ? other : child];
      if (n === 3) {
        const q = members(s).find((q) => adult(q) && free(s, q));
        if (!q) return conflict();
        group.push(q);
      }
      return task(
        c,
        group,
        'toy',
        n === 4 ? 36 : n === 3 ? 18 : n === 2 ? 21 : 7,
        14,
        goal(child, /toy|train/),
        key,
        n,
        'fun',
      );
    }
    case 'pickup': {
      if (!child || !pupil(child) || !other || !adult(other) || !s.households[other.householdId]?.homeLotId)
        return conflict();
      if (w.pickup && !w.pickup.done && (w.pickup.started !== undefined||w.pickup.meeting))
        return fail('Pickup is already under way.');
      let at = 0;
      for (let d = day; d <= day + 10; d++) {
        const window = schoolDayOn(db, child, d);
        if (window && dismissal(s,db,child,window) > now+20) {
          at = dismissal(s,db,child,window);
          break;
        }
      }
      if (!at) return fail('No school day found.');
      if (!available(db, other, at)||!available(db,other,at-20)||!available(db,other,at+20)) return fail('Work overlaps pickup. Choose another adult or time.');
      const from=campus(s,db,child)
      const to = s.households[other.householdId].homeLotId!;
      const old = w.pickup;
      const fam = s.journal!.family,
        stays = fam.stays,
        original = fam.rights;
      if (old && !old.done)
        fam.stays = fam.stays.filter(
          (x) => x.child !== old.child || x.helper !== old.helper || x.start !== old.end,
        );
      if (other.householdId !== p.householdId) {
        const rights = familyAction(c, {
          kind: 'kinship',
          action: 'rights',
          personId: id,
          other: other.id,
          n: 7,
        });
        if (!rights.ok) {
          fam.stays = stays;
          return rights;
        }
        const r = familyAction(c, {
          kind: 'kinship',
          action: 'stay',
          personId: id,
          other: other.id,
          start: at + 20,
          end: Math.floor(at / 1440) * 1440 + 1440 + 390,
        });
        if (!r.ok) {
          fam.stays = stays;
          fam.rights = original;
          return r;
        }
      }
      w.pickup = { child: id, helper: other.id, at, end: at + 20, from: from.id, to };
      w.clash =
        w.clash ||
        (!!old && old.helper !== other.id) ||
        members(s).some((q) => adult(q) && !available(db, q, at));
      log(s, child, other.firstName + ' hämtar efter skolan', other.firstName + ' will collect after school');
      return ok;
    }
    case 'stay': {
      if (!child || !other || !adult(other) || other.householdId === p.householdId) return conflict();
      const start = Math.max(Math.ceil(now) + 5, day * 1440 + 1050);
      const saved = s.journal!.family.rights;
      const r = familyAction(c, { kind: 'kinship', action: 'rights', personId: id, other: other.id, n: 7 });
      if (!r.ok) return r;
      const result = familyAction(c, {
        kind: 'kinship',
        action: 'stay',
        personId: id,
        other: other.id,
        start,
        end: day * 1440 + 1830,
      });
      if (!result.ok) s.journal!.family.rights = saved;
      return result;
    }
    case 'pack':
    case 'unpack':
    case 'collect': {
      if (!child || !young(child)) return conflict();
      const bag = w.bag[id],
        items = (a.ids || []).filter((x) => ['toy', 'work', 'clothes'].includes(x));
      if (a.action === 'pack' && (!items.length || !local(s, child)))
        return fail('Choose something to pack.');
      if (a.action === 'collect' && (!bag?.left.length || bag.lot !== lot.id))
        return fail('Visit the guest room first.');
      if (
        a.action === 'unpack' &&
        (!local(s, child) ||
          !bag?.contents.length ||
          (bag.left.length && bag.lot !== lot.id) ||
          lot.id === active(s).homeLotId)
      )
        return fail('Visit the guest room first.');
      const bed = lot.objects[s.journal!.family.stays.find((x) => x.child === id)?.bed || ''] || find(/bed-/);
      if (!bed) return fail('Place a guest bed in Buy mode first.');
      const who = free(s, child) ? child : p;
      return task(
        c,
        [who],
        a.action,
        16,
        8,
        spot(c, who, bed),
        id,
        ['toy', 'work', 'clothes'].reduce((m, v, i) => m + (items.includes(v) ? 1 << i : 0), 0),
        'book',
      );
    }
    case 'night': {
      if (w.night || !helper || !adult(helper) || !free(s, helper) || !kids.some((q) => local(s, q)))
        return conflict();
      if (n > 15 || a.n === 0) return fail('Choose an activity.');
      w.mask = n || 15;
      w.night = {
        lead: helper.id,
        children: kids.filter((q) => local(s, q)).map((q) => q.id),
        lot: lot.id,
        steps: ['wash', 'pyjamas', 'story', 'lamp'].filter((_, i) => (n || 15) & (1 << i)),
        until: now + 155,
      };
      return ok;
    }
    case 'takeover': {
      const night = w.night;
      if (!night || !other || !adult(other) || !free(s, other)) return conflict();
      const story = s.journal!.chapters.jobs.find((j) => j.key === 'story' && j.house === p.householdId);
      if (story) {
        night.steps.unshift('story');
        night.until += 25;
        night.remaining = Math.max(2, story.duration - Math.floor(now - (story.started ?? now)));
        stopKey(c, 'story');
      }
      night.lead = other.id;
      return ok;
    }
    case 'stopNight': {
      delete w.night;
      for (const k of ['wash', 'pyjamas', 'story', 'lamp']) stopKey(c, k);
      return ok;
    }
    case 'saveRule': {
      if (
        !['night', 'breakfast'].includes(id) ||
        (id === 'night' ? !w.evening : !w.breakfast) ||
        !a.days?.length ||
        !helper ||
        !adult(helper) ||
        n >= 1440
      )
        return fail('Complete the routine once and choose weekdays.');
      w.rules = w.rules.filter((r) => r.mode !== id);
      w.rules.push({
        mask: w.mask || 15,
        mode: id,
        lead: helper.id,
        at: n,
        days: a.days,
        ids: a.ids || [],
        last: -1,
        skip: -1,
        paused: false,
      });
      return ok;
    }
    case 'pause':
    case 'skip':
    case 'assign': {
      const r = w.rules[n];
      if (!r) return conflict();
      if (a.action === 'pause') r.paused = !r.paused;
      if (a.action === 'skip') {
        r.skip = day + Number(now % 1440 >= r.at);
        for (let i = 0; i < 7 && !r.days.includes(r.skip % 7); i++) r.skip++;
      }
      if (a.action === 'assign' && other && adult(other)) r.lead = other.id;
      return ok;
    }
  }
  return fail('Unknown choice.');
}
export function weekDone(c: LifeContext, j: Job) {
  const s = c.s,
    w = week(s, j.house),
    [p, q] = j.who.map((x) => s.people[x]),
    child = s.people[j.id],
    lot = s.lots[j.lot];
  if (q) applyRelDelta(s, p.id, q.id, { friendship: 3, trust: 2 }, s.clock.minutes);
  switch (j.key) {
    case 'layTable':
      w.table = j.id;
      break;
    case 'demonstrate':
      w.final = true;
      break;
    case 'handover': {
      const x = s.journal!.chapters.shops[j.house]?.placed.find((o) => o.ids.includes(j.id));
      const obj = lot.objects[j.id];
      if (x && obj && drawerSpace(lot, c.db, obj)) {
        x.open = true;
        x.openedAt = obj.id;
      }
      w.helped.push(j.id + ':' + j.n);
      w.helped = w.helped.slice(-20);
      p.needs.social = Math.min(100, p.needs.social + 10);
      break;
    }
    case 'lesson': {
      const a = (w.skills[p.id] ??= [0, 0, 0]);
      a[j.n] = Math.min(2, a[j.n] + 1);
      if (j.n === 0) p.needs.hunger = Math.min(100, p.needs.hunger + 35);
      if (j.n === 1 && p.school) p.school.performance = Math.min(100, p.school.performance + 2);
      if (j.n === 2) p.needs.fun = Math.min(100, p.needs.fun + 7);
      if (
        !q &&
        j.n === 0 &&
        s.clock.minutes >= 1440 * (w.day + 6) &&
        s.journal!.dinners.some((x) => x.shared && !x.finished && x.householdId === j.house)
      )
        w.final = true;
      break;
    }
    case 'toy':
      w.turns[j.id] = q.id;
      for (const k of [p, q]) k.needs.fun = Math.min(100, k.needs.fun + 20);
      break;
    case 'pack':
    case 'unpack':
    case 'collect': {
      if (!child) return;
      const b = (w.bag[j.id] ??= { contents: [], left: [], lot: '', bed: '' });
      const items = ['toy', 'work', 'clothes'].filter((_, i) => j.n & (1 << i));
      if (j.key === 'pack')
        b.contents = [...new Set([...b.contents, ...items.filter((x) => !b.left.includes(x))])];
      else if (j.key === 'collect') {
        b.contents = [...new Set([...b.contents, ...b.left])];
        b.left = [];
        b.bed = '';
      } else {
        if (!b.left.length || b.lot === j.lot)
          b.left = [...new Set([...b.left, ...b.contents.filter((x) => items.includes(x))])];
        else return;
        b.contents = [];
        b.lot = j.lot;
        b.bed =
          s.journal!.family.stays.find((x) => x.child === j.id)?.bed ||
          Object.values(lot.objects).find((o) => /bed-/.test(o.defId))?.id ||
          '';
        if (!b.left.includes('clothes') && local(s, child)) wear(c, child, 'sleep');
      }
      break;
    }
    case 'wash':
      p.needs.hygiene = 100;
      break;
    case 'pyjamas':
      wear(c, p, 'sleep');
      break;
    case 'story':
      for (const id of j.who) s.people[id].needs.social = Math.min(100, s.people[id].needs.social + 15);
      break;
    case 'lamp':
      w.light = j.id;
      break;
  }
}
export function weekTick(c: LifeContext) {
  const s = c.s,
    now = s.clock.minutes,
    day = Math.floor(now / 1440),
    w = s.journal!.chapters.weeks[s.activeHouseholdId];
  if (!w) return;
  const d = s.journal!.dinners.find((x) => x.shared && x.householdId === s.activeHouseholdId);
  // A diner returning from a sleepover can still demonstrate the recipe
  // before the meal is served. Never interrupt an ongoing trip or activity.
  if(w.demonstrate){
    const diner=s.people[w.demonstrate];
    if(!d||d.finished||d.item||!diner||!d.diners.some(g=>g.personId===diner.id))delete w.demonstrate;
    else if(free(s,diner)){
      const fridge=Object.values(s.lots[s.activeLotId].objects).find(o=>/fridge/.test(o.defId));
      if(task(c,[diner],'demonstrate',31,8,spot(c,diner,fridge),'',0,'hunger').ok)delete w.demonstrate;
    }
  }
  if (d?.finished) {
    if (d.diners.some((x) => x.status === 'done')) w.breakfast = true;
    w.table = '';
  }
  if (s.journal!.family.stays.some((x) => x.here && !x.daycare && member(s, x.child) && now % 1440 < 360))
    w.overnight = true;
  if (
    w.final &&
    w.overnight &&
    w.clash &&
    d?.finished &&
    d.start >= 1440 * (w.day + 6) &&
    d.diners.some((x) => x.status === 'done') &&
    !w.complete
  ) {
    w.complete = true;
    log(s, members(s)[0], 'Familjeveckan klar', 'Family week complete');
  }
  if (now % 1440 === 420) w.light = '';
  const pickup = w.pickup;
  if (pickup?.route && !pickup.done && now >= pickup.at) {
    if (now >= pickup.end) {
      pickup.done = true;
      log(
        s,
        s.people[pickup.child],
        'Hämtad av ' + s.people[pickup.helper].firstName,
        'Collected by ' + s.people[pickup.helper].firstName,
      );
    }
  }
  for (const r of w.rules) {
    if (r.paused || r.last === day || r.skip === day || !r.days.includes(day % 7) || now % 1440 !== r.at)
      continue;
    r.last = day;
    const lead = members(s)
      .filter((q) => adult(q) && free(s, q) && available(c.db, q, now))
      .sort((a, b) => Number(b.id === r.lead) - Number(a.id === r.lead))[0];
    if (
      !lead ||
      r.ids.some((id) => {
        const p = s.people[id],
          a = p && schoolDayOn(c.db, p, day);
        return a && now >= a.start - 70 && now < a.end;
      })
    )
      continue;
    runWeek(c, {
      kind: 'chapter',
      page: 'week',
      action: r.mode,
      n: r.mask,
      personId: lead.id,
      other: lead.id,
      ids: [...new Set([...r.ids, lead.id])],
    });
  }
  const night = w.night;
  if (!night) return;
  const kids = night.children.map((id) => s.people[id]).filter((p) => local(s, p)),
    lead = s.people[night.lead];
  if (now > night.until || night.lot !== s.activeLotId || !kids.length) {
    delete w.night;
    return;
  }
  if (
    s.journal!.chapters.jobs.some(
      (j) => j.house === s.activeHouseholdId && ['wash', 'story', 'lamp', 'pyjamas'].includes(j.key),
    ) ||
    kids.some((p) => !free(s, p))
  )
    return;
  const k = night.steps[0];
  if (!k) {
    delete w.night;
    w.evening = true;
    return;
  }
  if (!free(s, lead)) return;
  const bed = Object.values(s.lots[s.activeLotId].objects).find((o) => /bed-/.test(o.defId));
  if (k === 'story' || k === 'lamp') {
    if (
      !task(
        c,
        [lead, ...(k === 'story' ? kids : [])],
        k,
        k === 'story' ? 57 : 9,
        k === 'story' ? night.remaining || 24 : 4,
        spot(c, lead, bed),
        bed?.id,
        0,
        'book',
      ).ok
    )
      return;
  } else
    for (const kid of kids) {
      const bath = k === 'wash' && findOption(c, kid, 'takeBath');
      if (bath && !kids.some((q) => q.queue[0]?.interactionId === 'takeBath')) enqueue(c, kid, bath);
      else
        task(
          c,
          [kid],
          k,
          k === 'wash' ? 32 : 26,
          8,
          spot(
            c,
            kid,
            k === 'wash'
              ? Object.values(s.lots[s.activeLotId].objects).find((o) => /shower|sink/.test(o.defId))
              : bed,
          ),
          '',
          0,
          'shirt',
        );
    }
  night.steps.shift();
}
