import type { WorldState, Person, Lot, Household } from '../../core/types';
import { isAdult } from '../../core/relations';
import type { ContentDB } from '../../content/types';
import { type LifeContext, fail, ok } from '../shared';
import { type Entry, type View, type Option, book, add, clamp, log, pay, bond } from './model';
import { task, type Job, point, free } from '../chapter';
import { localOrGuest } from '../../sim/city/residents';
import { scheduleVisit, isVisitPending } from '../../sim/visitors';
import { travelFor } from '../../sim/city/connections';
import { addMemory } from '../../sim/relationships';
import { agenda } from '../calendar';
import { atVenue } from '../venueContext';
import { clearing } from '../../world/clearing';
import { climate } from '../../sim/air/records';
import {
  intervalDays,
  allowedDays,
  dayPlan,
  stopFor,
  siteNow,
  campParty,
  campDay,
  meetings,
  slotsAtCamp,
  tentSites,
  type Pitch,
} from '../../world/campRoute';
const reserved = 'Pågående resa|Trip in progress';
const days = [
  'Måndag|Monday',
  'Tisdag|Tuesday',
  'Onsdag|Wednesday',
  'Torsdag|Thursday',
  'Fredag|Friday',
  'Lördag|Saturday',
  'Söndag|Sunday',
];
export function campsites(v: View) {
  const { s, home } = v;
  return Object.values(s.lots).filter(
    (l) =>
      l.id !== home.homeLotId &&
      !l.buildSiteFor &&
      l.id !== s.journal!.chapters.island &&
      !s.journal!.coast.lots.includes(l.id) &&
      (l.kind === 'venue' || !l.ownerHouseholdId || s.households[l.ownerHouseholdId]),
  );
}
function sleepSlots(l: Lot, db: ContentDB) {
  return Object.values(l.objects)
    .filter((o) => !o.condition.broken)
    .flatMap(
      (o) =>
        db.objects[o.defId]?.slots.filter((slot) => slot.kind === 'sleep').map((slot) => ({ o, slot })) || [],
    );
}
function bedding(s: WorldState, db: ContentDB, home: Household, h: Entry, ids: string[]) {
  let beds = ids.length;
  for (let d = 0; d < allowedDays(h) - 1; d++) {
    const l = s.lots[stopFor(h, d)];
    if (l) beds = Math.min(beds, sleepSlots(l, db).length);
  }
  return Math.max(0, Math.ceil((ids.length - beds) / 2) - (h.n.tents || 0));
}
export function campersFree(s: WorldState, db: ContentDB, h: Entry, ids: string[], start: number) {
  const days = allowedDays(h),
    end = (start + days - 1) * 1440 + 960;
  for (let d = start; d < start + days; d++) {
    const item = agenda(s, db, d).find(
      (e) =>
        ['school', 'shift', 'invite', 'club'].includes(e.kind) &&
        e.start < end &&
        (e.end || e.start) >= start * 1440 + 600 &&
        e.people.some((pid) => ids.includes(pid)),
    );
    if (item) return item;
  }
}
function nextDate(v: View, ids: string[], weekday: number) {
  const first = v.day + 1 + ((weekday - v.day - 1 + 7) % 7);
  for (let i = 0; i < 35; i++) if (!campersFree(v.s, v.db, v.h, ids, first + i)) return first + i;
  return first;
}
export function wilderness(v: View) {
  const { act, show, s, db, h, home, p, lot, day, family, people, others } = v;
  const { n, t } = h;
  const options: Option[] = campsites(v).map((l) => [l.id, l.name]);
  const locked = n.campBack ? reserved : '';
  act(
    'site',
    'Välj lägerplats|Pick camp',
    (_, id) => {
      t.site = id;
    },
    { options, why: locked },
  );
  if (!s.lots[t.site]) return;
  const length = allowedDays(h);
  const index = Math.max(0, Math.min(length - 1, n.whichDay || 0));
  const present = campParty(home, h);
  const current = siteNow(h);
  const visitors = others.filter((q) => q.householdId !== home.id);
  act(
    'duration',
    'Antal dagar|Days',
    (_, id) => {
      n.duration = +id;
      n.whichDay = Math.min(n.duration - 1, index);
    },
    { options: Array.from({ length: 14 }, (_, i) => [String(i + 1), i + 1 + ' d']), why: locked },
  );
  act(
    'campDay',
    'Planera dagen|Plan a day',
    (_, id) => {
      n.whichDay = +id;
    },
    {
      options: Array.from({ length }, (_, i) => [
        String(i),
        'D' + (i + 1) + ' · ' + s.lots[stopFor(h, i)]?.name,
      ]),
    },
  );
  if (index > 0)
    act(
      'stopover',
      'Dagens resmål|Day destination',
      (_, id) => {
        if (id === 'same') delete t['stop.' + index];
        else t['stop.' + index] = id;
      },
      {
        options: [['same', 'Stanna kvar|Stay here'], ...options],
        why: n.campBack && index <= campDay(h, day) ? reserved : '',
      },
    );
  for (const person of family) {
    const going = present.includes(person.id);
    act(
      'camper.' + person.id,
      (going ? '✓ ' : '+ ') + person.firstName,
      () => {
        const pick = going ? present.filter((id) => id !== person.id) : [...present, person.id];
        if (!pick.some((id) => isAdult(s.people[id]))) return fail('Choose an adult leader.');
        const left = family.filter((a) => !pick.includes(a.id));
        if (left.some((a) => ['child', 'baby', 'toddler'].includes(a.lifeStage)) && !left.some(isAdult))
          return fail('An adult must be home with the children.');
        n['stayHome.' + person.id] = going ? 1 : 0;
        if (going && t.guide === person.id) delete t.guide;
      },
      { why: locked },
    );
  }
  const start = (id: string, once: boolean) => {
    if (!present.some((id) => isAdult(s.people[id]))) return fail('Choose an adult leader.');
    n.nextCamp = nextDate(v, present, +id);
    n.trip = once ? 2 : 1;
  };
  for (const once of [false, true])
    act(
      once ? 'once' : 'schedule',
      once
        ? 'Boka en gång|Book once'
        : length > 7
          ? 'Varannan vecka|Every other week'
          : 'Boka varje vecka|Book weekly',
      (_, id) => start(id, once),
      { options: days.map((z, i) => [String(i), z]), why: locked },
    );
  act(
    'annually',
    'Varje år|Every year',
    (_, id) => {
      const check = start(id, false);
      if (check) return check;
      n.trip = 3;
    },
    { options: days.map((z, i) => [String(i), z]), why: locked },
  );
  if (n.trip)
    act('stop', n.campBack ? 'Avboka kommande resor|Cancel future trips' : 'Avboka|Cancel', () => {
      n.trip = 0;
    });
  if (n.campBack) act('early', 'Åk hem tidigare|Go home early', (c) => homeward(c, home, h));
  act(
    'leader',
    'Lägerledare|Camp leader',
    (_, id) => {
      t.guide = id;
    },
    { options: people(family.filter((a) => isAdult(a) && present.includes(a.id))) },
  );
  act(
    'campGuest',
    'Bjud en vän till lägret|Invite a friend to camp',
    (_, id) => {
      t.campGuest = id;
    },
    { options: people(visitors) },
  );
  if (s.people[t.campGuest])
    act('uninvite', '✕ ' + s.people[t.campGuest].firstName, () => {
      delete t.campGuest;
    });
  for (const [slot, sv, en, allowed] of slotsAtCamp) {
    const key = 'program' + slot,
      time = 'slot' + slot;
    const setSlot = (k: string, hour: number, d: number) => {
      if (dayPlan(h, d).some((m) => m.slot !== slot && m.hour === hour && m.code !== '-'))
        return fail('Choose another time.');
      n[k] = hour;
    };
    const opts = allowed.map((i) => [String(i), String(i).padStart(2, '0') + ':00'] as Option);
    const acts = meetings.map(([id, n, e]) => [id, n + '|' + e] as Option);
    act(time, sv + '|' + en, (_, id) => setSlot(time, +id, index), { options: opts });
    act(
      key,
      sv + '|' + en,
      (_, id) => {
        t[key] = id;
      },
      { options: [...acts, ['-', 'Ledigt|Free time']] },
    );
    act(time + '.' + index, sv + '|' + en, (_, id) => setSlot(time + '.' + index, +id, index), {
      options: opts,
    });
    act(
      key + '.' + index,
      sv + '|' + en,
      (_, id) => {
        const plan = dayPlan(h, index),
          a = plan.find((z) => z.slot === slot)!;
        if (id !== '-' && plan.some((z) => z.slot !== slot && z.hour === a.hour && z.code !== '-'))
          return fail('Choose another time.');
        t[key + '.' + index] = id;
      },
      { options: [['-', 'Ledigt|Free time'], ...acts] },
    );
  }
  act('allDays', 'Kopiera till alla dagar|Copy to every day', () => {
    for (const entry of dayPlan(h, index)) {
      n['slot' + entry.slot] = entry.hour;
      t['program' + entry.slot] = entry.code;
      for (let d = 0; d < 14; d++) {
        delete t['program' + entry.slot + '.' + d];
        delete n['slot' + entry.slot + '.' + d];
      }
    }
  });
  act(
    'tent',
    'Köp tvåmannatält|Buy two-person tent',
    () => {
      add(h, 'tents');
    },
    { cost: 25, why: locked || (n.tents >= 4 ? '8 sovplatser|8 places' : '') },
  );
  for (const [i, role] of ['🍲', '🔥', '🏹'].entries()) {
    const k = 'camp' + role.codePointAt(0);
    act(
      'role' + i,
      role + ' ' + (s.people[t[k]]?.firstName || '–'),
      (_, id) => {
        t[k] = id;
      },
      {
        options: people(
          family.filter((q) => present.includes(q.id) && !['baby', 'toddler'].includes(q.lifeStage)),
        ),
      },
    );
  }
  if (n.trip === 3) show('Återkommer varje år|Repeats every year');
  if (n.campBack) {
    show('⛺ ' + s.lots[current]?.name + ' · D' + (campDay(h, day) + 1) + '/' + length);
    const pitch = tentSites(h).find((e) => e.people.includes(p.id));
    if (pitch && lot.id === current)
      act('napTent', 'Vila i tältet|Nap in the tent', (c) => rest(c, home, h, p, 55));
  } else {
    const hire = bedding(s, db, home, h, present);
    show('⛺ ' + (n.tents || 0) + ' · ' + present.length + ' ☺' + (hire ? ' · $' + 10 * hire : ''));
    if (n.trip) show('D' + (n.nextCamp + 1) + ' · 10:00 → D' + (n.nextCamp + length) + ' · 16:00');
    if (lot.id !== t.site) act('leave', 'Res med familjen|Family trip', (c) => c.sim.travel(present, t.site));
  }
  if (t.campNote) show(t.campNote);
}
function clearTrip(h: Entry) {
  h.n.campBack = h.n.hired = h.n.pitches = 0;
  delete h.t.campPlace;
  delete h.t.campIds;
}
function homeward(c: LifeContext, a: Household, h: Entry) {
  if (!a.homeLotId) return fail('Choose a home first.');
  const s = c.s,
    ids = campParty(a, h);
  if (
    !ids.length ||
    ids.every((id) => s.people[id]?.location.kind === 'lot' && s.people[id].location.lotId === a.homeLotId)
  ) {
    clearTrip(h);
    return ok;
  }
  if (ids.some((id) => travelFor(s, id))) return fail('Wait for everyone to arrive.');
  const where =
    ids.map((id) => s.people[id]?.location.lotId).find((id) => id && id !== a.homeLotId) || siteNow(h);
  const r = c.sim.excursion(atVenue(c, a.id, where).s, ids, a.homeLotId);
  if (r.ok) clearTrip(h);
  return r;
}
function pitch(c: LifeContext, a: Household, h: Entry, lot: Lot) {
  const people = campParty(a, h);
  const { n, t } = h;
  n.pitches = 0;
  t.campPlace = lot.id;
  const count = Math.min(Math.ceil(people.length / 2), (n.hired || 0) + (n.tents || 0));
  const avoid: Pitch[] = [];
  for (const other of Object.values(c.s.households)) {
    const b = c.s.journal!.square.books[other.id];
    if (a !== other && b?.n.campBack && siteNow(b) === lot.id) avoid.push(...tentSites(b));
  }
  if (count < 1) return;
  const clear = clearing(lot, c.db);
  const valid = (x: number, z: number) =>
    clear(x, z) &&
    Math.hypot(x - lot.entry.x, z - lot.entry.z) > 2.8 &&
    avoid.every((q) => Math.abs(q.x - x) > 2 || Math.abs(q.z - z) > 2);
  for (let z = lot.depth - 4; z >= 1; z--)
    for (let x = 2; x < lot.width - 1; x++) {
      if (!valid(x, z)) continue;
      const i = n.pitches++;
      const ids = people.slice(i * 2, i * 2 + 2);
      n['pitchX.' + i] = x;
      n['pitchZ.' + i] = z;
      t['pitch.' + i] = ids.join(',');
      avoid.push({ x, z, level: 0, people: ids });
      if (n.pitches >= count) return;
    }
}
function rest(c: LifeContext, a: Household, h: Entry, p: Person, duration: number) {
  const here = atVenue(c, a.id, siteNow(h));
  const tent = tentSites(h).find((q) => q.people.includes(p.id));
  if (!tent || !free(here.s, p)) return fail('Choose a free tent.');
  const index = tent.people.indexOf(p.id);
  return task(here, [p], 'outing.rest', 16, duration, point(tent.x + index, tent.z), String(index));
}
function occupyBeds(c: LifeContext, a: Household, h: Entry, lot: Lot) {
  const ids = campParty(a, h);
  const sites = tentSites(h);
  const guests = ids.filter((id) => !sites.some((e) => e.people.includes(id)));
  const beds = sleepSlots(lot, c.db);
  for (const id of ids) {
    const p = c.s.people[id];
    if (!free(atVenue(c, a.id, lot.id).s, p)) continue;
    if (!guests.includes(id)) {
      rest(c, a, h, p, 450);
      continue;
    }
    const bed = beds[guests.indexOf(id)];
    if (bed)
      c.sim.queue(id, {
        interactionId: 'sleep',
        target: { kind: 'object', objectId: bed.o.id, slotId: bed.slot.id },
        source: 'schedule',
      });
  }
}
export function campResult(c: LifeContext, job: Job) {
  const s = c.s,
    x = s.journal!.square,
    activity = meetings.find((z) => z[0] === job.id);
  if (!activity) return;
  const h = book(x, job.house);
  const camp = s.lots[job.lot].name;
  const label = '⛺ ' + camp + ' · ' + activity[1];
  h.t.campNote = label;
  log(s, job.house, s.people[job.who[0]]?.firstName || camp, label);
  for (const [i, id] of job.who.entries()) {
    const p = s.people[id];
    if (!p) continue;
    for (const other of job.who.slice(i + 1)) if (s.people[other]) bond(s, p, s.people[other], 4);
    if (job.id === 'toast' || job.id === 'soup') p.needs.hunger = 100;
    if (job.id === 'story') book(x, id).n.nightmare = 1;
    if (job.id === 'plants') add(h, 'herb');
    if (job.id === 'stars') add(book(x, id), 'astro');
    if (job.id === 'shelter') h.n.tarpDay = Math.floor(s.clock.minutes / 1440) + 1;
    if (job.id === 'stretch') p.needs.energy = clamp(p.needs.energy + 9);
    add(book(x, id), job.id === 'songs' ? 'music34.0' : job.id);
    if (!i) add(book(x, id), 'campLead');
    const skill = ['bow', 'map', 'stretch'].includes(job.id)
      ? 'fitness'
      : ['clouds', 'stars', 'cards'].includes(job.id)
        ? 'logic'
        : 'creativity';
    c.sim.practice(p, skill, 10 + Number(!i) * 8);
    p.needs.fun = clamp(p.needs.fun + 18);
    addMemory(s, p, { kind: 'party', text: label, importance: 2 });
  }
}

function embark(c: LifeContext, a: Household, h: Entry, day: number) {
  const { s } = c;
  if (!a.homeLotId) return;
  const { n, t } = h,
    site = s.lots[t.site],
    base = atVenue(c, a.id, a.homeLotId);
  const ids = campParty(a, h);
  const conflict = campersFree(base.s, c.db, h, ids, day);
  const ready =
    ids.length &&
    ids.some((id) => isAdult(s.people[id])) &&
    ids.every((id) => {
      const p = s.people[id];
      return (
        p &&
        p.location.kind === 'lot' &&
        p.location.lotId === a.homeLotId &&
        !p.queue.some((q) => q.source !== 'autonomy' && !q.cancelRequested) &&
        !travelFor(s, id)
      );
    });
  const rental = bedding(s, c.db, a, h, ids);
  if (
    conflict ||
    !ready ||
    !site ||
    site.id === a.homeLotId ||
    rental * 1000 > a.funds ||
    !c.sim.excursion(base.s, ids, t.site).ok
  ) {
    n.nextCamp = day + 1;
    t.campNote =
      '⏳ 10:00 · ' +
      (conflict?.label || (!ready ? '⌂' : rental * 1000 > a.funds ? '$' + rental * 10 : '⛺'));
    log(s, a.id, a.name, t.campNote);
    return;
  }
  n.hired = rental;
  if (rental) pay(c, a.id, -rental * 10, 'Tent hire');
  t.campIds = ids.join(',');
  n.campBack = day + allowedDays(h) - 1;
  n.nextCamp = day + (intervalDays(s, h) || 7);
  if (n.trip === 2) n.trip = 0;
  n.sleeptime = 0;
  pitch(c, a, h, site);
  t.campNote = '⛺ ' + site.name;
  log(s, a.id, a.name, t.campNote);
}
function meeting(
  c: LifeContext,
  a: Household,
  h: Entry,
  day: number,
  d: number,
  hour: number,
  minute: number,
) {
  const s = c.s,
    n = h.n,
    t = h.t,
    lot = siteNow(h);
  const due = dayPlan(h, d).find((z) => z.hour === hour && z.event);
  if (!due?.event || minute % 60 > 30 || n.lastEvent === day * 24 + hour) return;
  const ids = campParty(a, h);
  const venue = atVenue(c, a.id, lot);
  if (ids.some((id) => !!travelFor(s, id))) return;
  const sky = climate(s)[1];
  const weather = sky === '⛈' || sky === '❄❄';
  const fallback = weather && ['bow', 'fire', 'toast', 'map', 'plants', 'stars'].includes(due.code);
  const lesson = fallback
    ? meetings.find(
        (m) => m[0] === (due.code === 'toast' ? 'soup' : due.code === 'stars' ? 'clouds' : 'cards'),
      )!
    : due.event;
  const [key, name, , scene, dur] = lesson;
  const guide = t['camp' + (key === 'bow' ? 127993 : key === 'fire' ? 128293 : 127858)] || t.guide;
  const onSite = [...new Set([...ids, t.campGuest])]
    .map((id) => s.people[id])
    .filter(
      (p) =>
        p &&
        p.location.kind === 'lot' &&
        p.location.lotId === lot &&
        !['baby', 'toddler'].includes(p.lifeStage),
    );
  const team = onSite.filter((p) => free(venue.s, p));
  if (!team.some((q) => ids.includes(q.id)) || (minute % 60 < 30 && team.length < onSite.length)) return;
  team.sort((p, q) => Number(q.id === guide) - Number(p.id === guide));
  const spots = tentSites(h);
  const z = spots[0],
    x = (z && z.x + 1) || s.lots[lot].entry.x;
  const goal = z ? point(x, z.z + 1) : undefined;
  const r = task(venue, team, 'outing.square', scene, Math.max(20, dur - (minute % 60)), goal, key);
  if (!r.ok) {
    if (minute % 60 === 30) log(s, a.id, a.name, r.reason);
    return;
  }
  if (fallback) log(s, a.id, a.name, sky + ' ' + due.event[1] + ' → ' + name);
  n.lastEvent = day * 24 + hour;
}
export function campPulse(c: LifeContext) {
  const { s } = c,
    now = s.clock.minutes;
  const day = Math.floor(now / 1440),
    minute = now % 1440,
    hour = Math.floor(minute / 60);
  for (const a of Object.values(s.households)) {
    const h = s.journal!.square.books[a.id];
    if (!h?.n.campBack && !h?.n.trip) continue;
    const { n, t } = h;
    if (!n.campBack && n.trip && day >= n.nextCamp && minute === 600) embark(c, a, h, day);
    if (!n.campBack) continue;
    if (day > n.campBack || (day === n.campBack && minute >= 960)) {
      homeward(c, a, h);
      continue;
    }
    const d = campDay(h, day);
    const members = campParty(a, h);
    if (!members.length) {
      clearTrip(h);
      continue;
    }
    let current = siteNow(h);
    const next = stopFor(h, d);
    if (d > 0 && minute >= 435 && minute < 960 && next !== current && s.lots[next]) {
      const moving = members.some((id) => travelFor(s, id));
      if (
        !moving &&
        members.every((id) => s.people[id]?.location.kind === 'lot' && s.people[id].location.lotId === next)
      ) {
        pitch(c, a, h, s.lots[next]);
        current = next;
      } else {
        const r = !moving && c.sim.excursion(atVenue(c, a.id, current).s, members, next);
        if (!r || !r.ok) {
          if (r && minute === 435) {
            t.campNote = '⏳ ' + s.lots[next].name;
            log(s, a.id, a.name, t.campNote);
          }
          if (minute < 600) continue;
        } else {
          pitch(c, a, h, s.lots[next]);
          current = next;
          t.campNote = '⛺ ' + s.lots[next].name;
          log(s, a.id, a.name, t.campNote);
        }
      }
    }
    const lot = s.lots[current];
    if (!lot) continue;
    if (!t.campPlace) pitch(c, a, h, lot);
    if (minute === 660 && members.some((id) => s.people[id]?.location.lotId === current)) {
      const guest = s.people[t.campGuest];
      if (guest && localOrGuest(s, guest) && guest.location.lotId !== current && !isVisitPending(s, guest.id))
        scheduleVisit(atVenue(c, a.id, current).s, guest.id, now + 2, 'camp:' + day + ':' + guest.id, {
          lotId: current,
          invitedBy: members[0],
          curfew: now + (day === n.campBack ? 270 : 600),
        });
    }
    if (minute === 1320 && day < n.campBack && day + 1 !== n.sleeptime) {
      n.sleeptime = day + 1;
      occupyBeds(c, a, h, lot);
    }
    if (minute >= 480 && minute < 1320) meeting(c, a, h, day, d, hour, minute);
  }
}
