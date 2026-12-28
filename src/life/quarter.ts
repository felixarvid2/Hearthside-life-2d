import type { GameEvent } from '../core/events';
import type { ContentDB } from '../content/types';
import type { Lot, WorldState } from '../core/types';
import { newId } from '../core/ids';
import { addMemory } from '../sim/relationships';
import { dayIndex } from '../core/clock';
import { shiftOn } from '../sim/careers';
import { schoolDayOn } from '../sim/school';
import { COMMUTE_LEAD_MINUTES, SCHOOL_COMMUTE_LEAD_MINUTES } from '../sim/tuning';
import { travelMinutes } from '../world/neighbourhood';
import { CLUB_MINUTES, schoolClub } from './clubs';
import { isDependentStage } from '../core/lifeStages';
import { familyCircle } from './history';
import { albumCommand, householdPhotos } from './album';
import { active, fail, member, natural, note, ok, ref, type LifeContext } from './shared';
import { type District, districtOf, plotCount } from './studio/district';

export interface Gathering {
  id: string;
  districtId: string;
  host: string;
  eventId: string;
  lotId: string;
  at: number;
  guests: string[];
  status: 'planned' | 'cancelled' | 'held';
  attended: string[];
  rating?: string;
  companions?: string[];
}
export interface Letter {
  id: string;
  districtId: string;
  personId: string;
  at: number;
  text: string;
}
export type QuarterCommand =
  | { kind: 'pinDistrict'; districtId?: string }
  | { kind: 'letter'; districtId: string; personId: string; text: string }
  | { kind: 'removeLetter'; id: string }
  | { kind: 'postcard'; districtId: string; personId: string; image: string }
  | {
      kind: 'reunion';
      districtId: string;
      hostId: string;
      guestIds: string[];
      lotId: string;
      startAt: number;
    };

export function validLetter(x: Letter) {
  return (
    ref(x.id) &&
    ref(x.districtId) &&
    ref(x.personId) &&
    natural(x.at) &&
    typeof x.text === 'string' &&
    x.text.length <= 260 &&
    !!x.text.trim()
  );
}
export function validGathering(x: Gathering) {
  return (
    [x.id, x.districtId, x.host, x.eventId, x.lotId].every(ref) &&
    natural(x.at) &&
    ['planned', 'cancelled', 'held'].includes(x.status) &&
    [x.guests, x.attended].every((v) => Array.isArray(v) && v.length <= 5 && v.every(ref)) &&
    (!x.rating || ['poor', 'fair', 'good', 'great'].includes(x.rating)) &&
    (x.companions === undefined ||
      (Array.isArray(x.companions) && x.companions.length <= 16 && x.companions.every(ref)))
  );
}
export function startQuarter(s: WorldState, name: string) {
  const j = s.journal!;
  const id = newId(s, 'plan');
  j.districts.push({ id, name, plots: Array(plotCount).fill(null) });
  j.pinnedDistrict = id;
}
/** Use current addresses for residency and remember old relatives for the family history. */
export function quarterStatus(s: WorldState, d: District, personId: string) {
  const family = familyCircle(s, personId),
    ids = new Set(family.map((x) => x.id));
  const plots = d.plots.map((id) => (id ? s.lots[id] : null)).filter((x): x is Lot => !!x);
  const houses = plots.filter((x) => x.kind === 'residential');
  const publicPlaces = plots.filter((x) => x.kind === 'venue');
  const residents = Object.values(s.households).filter(
    (h) => h.homeLotId && d.plots.includes(h.homeLotId) && h.memberIds.length > 0,
  );
  const relatives = residents.filter((h) => h.memberIds.some((id) => ids.has(id)));
  const branches = new Set(relatives.flatMap((h) => h.memberIds.filter((id) => ids.has(id))));
  const ancestry = family.some((k) => branches.has(k.id) && k.parents.some((p) => branches.has(p)));
  const together = relatives.length >= 2 && ancestry;
  const homes = new Set(relatives.map((h) => h.homeLotId));
  const relativesElsewhere = relatives
    .filter((h) => h.id !== s.activeHouseholdId)
    .flatMap((h) => h.memberIds)
    .map((id) => s.people[id]!)
    .filter((x) => x && ids.has(x.id) && !isDependentStage(x.lifeStage));
  const j = s.journal!;
  const letters = j.letters.filter((v) => v.districtId === d.id);
  const gatherings = j.gatherings.filter((x) => x.districtId === d.id);
  const party = gatherings.find(
    (x) => x.status === 'held' && (ids.has(x.host) || x.attended.some((id) => ids.has(id))),
  );
  const goals = {
    houses: houses.length >= 2,
    publicPlace: publicPlaces.length > 0,
    firstHome: homes.size > 0,
    generations: together,
    gathering: !!party,
    story: letters.some((x) => ids.has(x.personId)),
  };
  return {
    family,
    ids,
    houses,
    publicPlaces,
    residents,
    relatives,
    relativesElsewhere,
    goals,
    letters,
    gatherings,
    party,
    complete: Object.values(goals).every(Boolean),
  };
}

type PartySlot = Pick<
  Extract<QuarterCommand, { kind: 'reunion' }>,
  'hostId' | 'guestIds' | 'lotId' | 'startAt'
>;
/** A free clock time must also leave room for the journey, including the five
 * minutes before the party when everyone arrives. Check overnight shifts too. */
export function reunionTiming(s: WorldState, db: ContentDB, a: PartySlot) {
  const host = s.people[a.hostId],
    lot = s.lots[a.lotId];
  const from =
    host &&
    s.lots[
      host.location.kind === 'lot'
        ? host.location.lotId
        : (s.households[host.householdId]?.homeLotId ?? s.activeLotId)
    ];
  const travel = from && lot ? travelMinutes(from, lot) : 20;
  const depart = a.startAt - travel - 5,
    finish = a.startAt + db.events!.celebration!.minutes;
  const back = finish + travel + 5;
  const day = dayIndex(a.startAt);
  for (const id of [a.hostId, ...a.guestIds]) {
    const p = s.people[id];
    if (!p) continue;
    for (const d of [day - 1, day, day + 1]) {
      if (d < 0) continue;
      const w = shiftOn(db, p, d);
      if (w && w.end >= depart && w.start - COMMUTE_LEAD_MINUTES < back)
        return { depart, finish, conflict: { p, work: true, start: w.start, end: w.end } };
      const school = schoolDayOn(db, p, d);
      if (school) {
        const end = school.end + (schoolClub(s, db, p, school) ? CLUB_MINUTES : 0);
        if (end >= depart && school.start - SCHOOL_COMMUTE_LEAD_MINUTES < back)
          return { depart, finish, conflict: { p, work: false, start: school.start, end } };
      }
    }
  }
  return { depart, finish, conflict: null };
}

export function quarterCommand(c: LifeContext, a: QuarterCommand) {
  const { s } = c,
    j = s.journal!;
  if (a.kind === 'removeLetter') {
    const i = j.letters.findIndex((x) => x.id === a.id);
    if (i < 0 || !member(s, j.letters[i]!.personId)) return fail('Choose a letter from this household.');
    j.letters.splice(i, 1);
    return ok;
  }
  if (a.kind === 'pinDistrict' && !a.districtId) {
    delete j.pinnedDistrict;
    return ok;
  }
  const d = j.districts.find((x) => x.id === a.districtId);
  if (!d) return fail('Choose a neighbourhood.');
  if (a.kind === 'pinDistrict') {
    j.pinnedDistrict = d.id;
    return ok;
  }
  if (a.kind === 'letter') {
    if (!member(s, a.personId) || typeof a.text !== 'string' || !a.text.trim() || a.text.length > 260)
      return fail('Choose a writer and a short message.');
    if (j.letters.length >= 160) return fail('Make space in the guestbook first.');
    j.letters.unshift({
      id: newId(s, 'plan'),
      at: Math.floor(s.clock.minutes),
      districtId: d.id,
      personId: a.personId,
      text: a.text.trim(),
    });
    return ok;
  }
  if (a.kind === 'postcard') {
    const data = quarterStatus(s, d, a.personId);
    if (!data.complete || !data.party) return fail('Finish all six neighbourhood goals first.');
    if (householdPhotos(s).some((x) => x.sourceId === d.id))
      return fail('Your postcard is already in the album.');
    const people = [data.party.host, ...(data.party.companions ?? []), ...data.party.attended];
    const caption = people
      .map((id) => s.people[id]?.firstName)
      .filter(Boolean)
      .join(', ')
      .slice(0, 140);
    const result = albumCommand(c, {
      kind: 'photo',
      personId: a.personId,
      sourceId: 'now',
      image: a.image,
      caption,
    });
    if (result.ok) {
      const saved = j.album[0]!;
      saved.sourceId = d.id;
      saved.memory = d.name + ' · ' + (s.lots[data.party.lotId]?.name ?? '★ ★ ★');
      saved.when = data.party.at;
      saved.pinned = true;
    }
    return result;
  }
  const status = quarterStatus(s, d, a.hostId);
  const host = member(s, a.hostId),
    at = active(s).homeLotId;
  if (!at || !host || !d.plots.includes(at) || !status.goals.generations)
    return fail('Move two generations into separate homes here first.');
  if (!natural(a.startAt) || !status.publicPlaces.some((x) => x.id === a.lotId))
    return fail('Choose a meeting place and a time.');
  if (!a.guestIds.length || !a.guestIds.every((id) => status.relativesElsewhere.some((p) => p.id === id)))
    return fail('Invite relatives from another home in the neighbourhood.');
  if (reunionTiming(s, c.db, a).conflict)
    return fail('Choose a time outside work and school, including travel.');
  const req = {
    type: 'celebration' as const,
    hostId: a.hostId,
    guestIds: a.guestIds,
    lotId: a.lotId,
    startAt: a.startAt,
  };
  const result = c.sim.planEvent(req);
  if (!result.ok) return result;
  const party = s.homeEvents!.find((x) => x.id === result.eventId)!;
  party.title = d.name + ' · ' + host.lastName;
  j.gatherings.unshift({
    id: newId(s, 'plan'),
    districtId: d.id,
    host: host.id,
    eventId: party.id,
    lotId: a.lotId,
    at: a.startAt,
    guests: [...party.guestIds],
    status: 'planned',
    attended: [],
  });
  if (j.gatherings.length > 120) j.gatherings.pop();
  return ok;
}
export function quarterEvent(c: LifeContext, e: GameEvent) {
  if (e.type !== 'homeEvent' || (e.what !== 'ended' && e.what !== 'cancelled')) return;
  const { s } = c,
    j = s.journal!;
  const x = j.gatherings.find((r) => r.eventId === e.eventId && r.status === 'planned');
  if (!x) return;
  const event = s.homeEvents?.find((r) => r.id === e.eventId);
  if (e.what === 'cancelled' || !event || !event.arrivedIds.some((id) => x.guests.includes(id))) {
    x.status = 'cancelled';
    return;
  }
  x.attended = x.guests.filter((id) => event.arrivedIds.includes(id));
  x.status = 'held';
  x.rating = event.rating;
  const d = districtOf(s, x.lotId);
  if (!d) return;
  x.companions = (s.households[event.householdId]?.memberIds ?? []).filter((id) => {
    const loc = s.people[id]?.location;
    return id !== x.host && loc?.kind === 'lot' && loc.lotId === event.lotId;
  });
  const people = [x.host, ...x.companions, ...x.attended];
  const message =
    d.name +
    ' · ' +
    s.lots[x.lotId]!.name +
    ' · ' +
    people
      .map((id) => s.people[id]?.firstName)
      .filter(Boolean)
      .join(', ');
  for (const id of people) {
    const p = s.people[id];
    if (p)
      addMemory(s, p, {
        kind: 'party',
        text: message.slice(0, 200),
        importance: 3,
        withId: id === x.host ? x.attended[0] : x.host,
      });
  }
  note(c, message, x.host);
}
