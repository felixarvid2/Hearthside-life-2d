import {isTreatment} from '../world/baths'
import {attendingSpa} from './square/baths'
import type { WorldState, Person, TilePos } from '../core/types';
import { isAdult } from '../core/relations';
import { passageFor, travelFor } from '../sim/city/connections';
import { booked } from '../sim/city/commitments';
import { nextShift } from '../sim/careers';
import { type LifeContext, fail, ok, note } from './shared';
import { atVenue } from './venueContext';
import { book, type Entry } from './square/model';
import { type Creature, companion } from '../sim/animals/body';
import { task, free, local, stop } from './chapter';

// A call-out is a booking, not an instant service. Both participants have
// their regular schedules, queues and bodies throughout the visit.
type Appointment = {
  guest: Person;
  code: string;
  scene: number;
  minutes: number;
  value: string;
  step: number;
  goal?: TilePos;
};
export function available(c: LifeContext, p: Person, before = 95) {
  const { s } = c;
  if (
    !p ||
    !isAdult(p) ||
    p.location.kind !== 'lot' ||
    p.cafeVisit ||
    p.moveOrder ||
    travelFor(s, p.id) ||
    passageFor(s, p.id) ||
    booked(s, p, 45) ||
    p.queue.some(
      (a) =>
        a.source !== 'autonomy' &&
        !a.cancelRequested &&
        !(a.interactionId === 'leaveLot' && ['venue', 'home'].includes(String(a.data.to))) &&
        !(a.source === 'schedule' && a.interactionId === 'goHere'),
    ) ||
    s.journal!.chapters.jobs.some((j) => j.who.includes(p.id))
  )
    return false;
  const shift = nextShift(s, c.db, p, s.clock.minutes);
  return !shift || shift.start > s.clock.minutes + before;
}
export function request(c: LifeContext, p: Person, booking: Appointment) {
  const s = c.s,
    l = p.location,
    q = booking.guest;
  const current = passageFor(s, q.id);
  const finishing =
    q.location.kind === 'lot' &&
    q.queue.some((a) => a.source === 'chain' && ['eatMeal', 'introduce'].includes(a.interactionId));
  const pending =
    booking.code.startsWith('square.') &&
    (current?.purpose === 'neighbour' || finishing) &&
    !q.moveOrder &&
    !q.cafeVisit &&
    !booked(s, q);
  if (
    l.kind !== 'lot' ||
    l.lotId !== s.activeLotId ||
    !free(s, p) ||
    q.id === p.id ||
    (!pending && !available(c, q, booking.minutes + 60))
  )
    return fail('Choose an available visitor.');
  const b = book(s.journal!.square, q.id);
  if (
    b.t.callHost ||
    Object.values(s.journal!.square.books).some((v) => v.t.callHost === p.id && v.n.callPhase === 1)
  )
    return fail('There is already a visit in progress.');
  const trip = pending ? current : q.location.lotId === l.lotId ? undefined : c.sim.arrangeVisit(q, l.lotId);
  if (!pending && !trip && q.location.lotId !== l.lotId) return fail('No clear path.');
  const { t, n } = b;
  t.callHost = p.id;
  t.callSite = l.lotId;
  t.callCode = booking.code;
  t.callValue = booking.value;
  n.callStep = booking.step;
  n.callMinutes = booking.minutes;
  n.callScene = booking.scene;
  n.callPhase = 1;
  n.callUntil = Math.ceil(trip?.end ?? s.clock.minutes) + 65;
  if (booking.goal) {
    n.callX = booking.goal.x;
    n.callZ = booking.goal.z;
    n.callLevel = booking.goal.level;
  }
  return ok;
}
export function caller(s: WorldState, a: Creature) {
  return Object.values(s.people).find((q) => {
    const t = s.journal?.square.books[q.id]?.t;
    return t?.callCode === 'pet.exam' && t.callValue === a.id;
  });
}
export function homeVet(c: LifeContext, p: Person, a: Creature) {
  const s = c.s,
    x = s.journal!.square;
  if (caller(s, a)) return fail('Your pet is busy.');
  const competence = (v: Person) => {
    const skill = x.books[v.id]?.n.skill19 || 0;
    return (
      skill +
      Number(x.books[v.householdId]?.n.clinic || 0) * 20 +
      (v.career?.careerId.includes('vet') ? 35 : v.career?.careerId === 'medicine' ? 12 : 0) +
      (x.books.town?.t.onCall === v.id ? 8 : 0)
    );
  };
  const vets = Object.values(s.people)
    .filter((v) => v.householdId !== p.householdId && available(c, v))
    .sort((v, w) => competence(w) - competence(v));
  for (const guest of vets) {
    const r = request(c, p, { guest, code: 'pet.exam', value: a.id, step: a.index, scene: 93, minutes: 25 });
    if (r.ok) {
      book(x, 'town').t.onCall = guest.id;
      return r;
    }
  }
  return fail('No vet is available right now.');
}
function dismiss(c: LifeContext, q: Person, b: Entry) {
  const s = c.s,
    home = s.households[q.householdId]?.homeLotId,
    l = q.location;
  if (passageFor(s, q.id)) {
    b.n.callPhase = 3;
    return;
  }
  if (
    q.householdId !== s.activeHouseholdId &&
    home &&
    l.kind === 'lot' &&
    l.lotId === b.t.callSite &&
    l.lotId !== home &&
    !q.queue.some((a) => a.source !== 'autonomy' && !a.cancelRequested)
  ) {
    if (!c.sim.arrangeVisit(q, home, true) && b.n.callUntil + 120 > s.clock.minutes) {
      b.n.callPhase = 3;
      return;
    }
  }
  for (const k of ['callHost', 'callCode', 'callSite', 'callValue', 'callAction']) delete b.t[k];
  for (const k of [
    'callPhase',
    'callUntil',
    'callX',
    'callZ',
    'callLevel',
    'callScene',
    'callMinutes',
    'callStep',
  ])
    delete b.n[k];
}
export function cancelCall(c: LifeContext, q: Person) {
  const b = c.s.journal?.square.books[q.id];
  if (!b?.t.callHost) return;
  const j = c.s.journal!.chapters.jobs.find((j) => j.pending.includes(b.t.callAction));
  if (j) stop(c, j);
  b.n.callPhase = 3;
}
export function houseCalls(c: LifeContext) {
  const { s } = c,
    x = s.journal!.square;
  for (const q of Object.values(s.people)) {
    const b = x.books[q.id];
    if (!b?.t.callHost) continue;
    const { t, n } = b,
      p = s.people[t.callHost],
      site = t.callSite;
    if (n.callPhase === 2 && s.journal!.chapters.jobs.some((j) => j.pending.includes(t.callAction))) continue;
    if (
      p &&
      n.callStep === 12 &&
      [2, 4].includes(n.callPhase) &&
      q.location.kind === 'lot' &&
      q.location.lotId === site
    ) {
      const attending = x.books[p.id];
      const e =
        attending?.t.case12 === q.id ? attending.n.case12 : attending?.n['held.12.' + q.id + '.case12'];
      if (e >= 2) {
        if (n.callPhase === 2) {
          n.callPhase = 4;
          n.callUntil = Math.ceil(s.clock.minutes) + 300;
        }
        const shift = nextShift(s, c.db, q, s.clock.minutes);
        if (
          s.journal!.chapters.jobs.some((j) => j.who.includes(q.id)) ||
          (s.clock.minutes < n.callUntil && (!shift || shift.start > s.clock.minutes + 50))
        )
          continue;
      }
    }
    if (
      n.callPhase !== 1 ||
      !p ||
      !s.lots[site] ||
      s.clock.minutes > n.callUntil ||
      p.location.kind !== 'lot' ||
      p.location.lotId !== site
    ) {
      if (n.callPhase === 1 && p?.householdId === s.activeHouseholdId) note(c, q.firstName + ' · ×', p.id);
      dismiss(c, q, b);
      continue;
    }
    const here = atVenue(c, p.householdId, site);
    if (
      !local(here.s, q) &&
      q.location.kind === 'lot' &&
      !passageFor(s, q.id) &&
      q.queue.every((a) => a.source === 'autonomy' || a.cancelRequested)
    ) {
      c.sim.arrangeVisit(q, site);
      continue;
    }
    if (!local(here.s, q) || !free(here.s, p) || !free(here.s, q)) continue;
    const veterinary = t.callCode === 'pet.exam';
    const goal = Number.isInteger(n.callX) ? { x: n.callX, z: n.callZ, level: n.callLevel } : undefined;
    if (
      isTreatment(t.callCode)?n.callStep!==39||!attendingSpa(s,site,t.callCode,p,q,t.callValue):
      t.callCode==='fair.judge'?x.entries?.[p.householdId]?.id!==t.callValue||x.entries[p.householdId].judge!==q.id:
      t.callCode==='square.portrait'?n.callStep!==15||x.books[p.id]?.t.booking!==q.id:
      veterinary
        ? companion(s, p.householdId, n.callStep)?.id !== t.callValue
        : !/^square\.(exam|sample|witness|verify|prepare|resolve|control\.[\w.:-]+)$/.test(t.callCode) ||
          ![12, 13].includes(n.callStep)
    ) {
      dismiss(c, q, b);
      continue;
    }
    if (!(n.callMinutes > 0 && n.callMinutes <= 60 && n.callScene >= 0 && n.callScene < 180)) {
      dismiss(c, q, b);
      continue;
    }
    const r = task(
      here,
      [p, q],
      t.callCode,
      n.callScene,
      n.callMinutes,
      goal,
      t.callValue,
      n.callStep,
      veterinary ? 'family' : 'work',
    );
    if (r.ok) {
      const j = s.journal!.chapters.jobs.find((j) => j.key === t.callCode && j.who.includes(q.id))!;
      t.callAction = j.pending[0];
      n.callPhase = 2;
    }
  }
}
