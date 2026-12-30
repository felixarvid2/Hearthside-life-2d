import {localOrGuest} from '../sim/city/residents';
import type { Person, WorldState } from '../core/types';
import type { ContentDB } from '../content/types';
import type { SimCtx } from '../sim/context';
import type { SchoolWindow } from '../sim/school';
import { isGrownStage, isSchoolStage } from '../core/lifeStages';
import { randomPersonDraft } from '../characters/names';
import { createPerson } from '../sim/people';
import { linkParent } from '../sim/family';
import { homeLocation } from '../sim/places';
import { addMemory, applyRelDelta, peekRel } from '../sim/relationships';
import { addSkillXp } from '../sim/skills';
import { changeNeed } from '../sim/needs';
import { isVisitPending, scheduleVisit } from '../sim/visitors';
import { shiftOn } from '../sim/careers';
import { addFeed } from '../core/state';
import { active, atHome, fail, member, natural, note, ok, ref, type LifeContext } from './shared';

export const clubs = ['art', 'sport', 'chess'] as const;
export type ClubId = (typeof clubs)[number];
export const clubSkills = { art: 'creativity', sport: 'fitness', chess: 'logic' } as const;
export const CLUB_MINUTES = 45;
export interface Club {
  personId: string;
  club: ClubId;
  attended: number;
  joined: number;
  last: number;
  peer?: string;
  enabled: boolean;
}
export type ClubCommand =
  | { kind: 'joinClub'; personId: string; club: ClubId }
  | { kind: 'leaveClub' | 'invitePeer'; personId: string };
export function clubValid(x: Club) {
  return (
    ref(x.personId) &&
    clubs.includes(x.club) &&
    natural(x.attended) &&
    natural(x.joined) &&
    (x.last === -1 || natural(x.last)) &&
    (!x.peer || ref(x.peer)) &&
    typeof x.enabled === 'boolean'
  );
}
export function schoolClub(s: WorldState, db: ContentDB, p: Person, w: SchoolWindow) {
  const x = s.journal?.clubs.find((x) => x.personId === p.id);
  if (!x?.enabled || x.joined > w.end || ![0, 2, 4].includes(w.day % 7)) return;
  const shift = shiftOn(db, p, w.day);
  if (shift && shift.start < w.end + CLUB_MINUTES + 30) return;
  return x;
}
/** Use a real neighbour first. Small neighbourhoods may have no other pupils of that age. */
export function findPeer(ctx: SimCtx, p: Person, prev?: string, accept:(o:Person)=>boolean=()=>true) {
  const s = ctx.state;
  const suitable = (other: Person) =>
    accept(other) && other.isNpc && other.householdId !== p.householdId && other.lifeStage === p.lifeStage;
  const existing = prev && s.people[prev];
  if (existing && suitable(existing)) return existing;
  const peer = Object.values(s.people).find(suitable);
  if (peer) return peer;
  const guardian = Object.values(s.people).find(
    (o) =>
      o.isNpc &&
      isGrownStage(o.lifeStage) &&
      o.householdId !== p.householdId &&
      s.households[o.householdId]?.homeLotId &&
      s.households[o.householdId]!.memberIds.length < 8,
  );
  if (!guardian) return;
  const draft = randomPersonDraft(ctx.rng, ctx.content, {
    lastName: guardian.lastName,
    lifeStage: p.lifeStage,
    careerChance: 0,
  });
  draft.careerId = null;
  const friend = createPerson(
    s,
    ctx.content,
    draft,
    guardian.householdId,
    homeLocation(s, guardian, ctx.now),
  );
  friend.stageDays=p.stageDays||0;
  linkParent(s, friend.id, guardian.id);
  ctx.events.emit({ type: 'person.added', personId: friend.id });
  return friend;
}
/** While attending, keep the same school commute and return exactly once after the activity. */
export function clubInSession(ctx: SimCtx, p: Person, w: SchoolWindow) {
  const x = schoolClub(ctx.state, ctx.content, p, w);
  if (!x || x.last === w.day) return false;
  const end = w.end + CLUB_MINUTES;
  if (ctx.now < end) {
    if (p.location.kind === 'offlot') p.location.until = end;
    return true;
  }
  x.last = w.day;
  x.attended++;
  addSkillXp(ctx, p, clubSkills[x.club], 28);
  changeNeed(ctx, p, 'fun', 18);
  changeNeed(ctx, p, 'social', 12);
  const peer = findPeer(ctx, p, x.peer);
  if (!peer) return false;
  const first = peer.id !== x.peer;
  x.peer = peer.id;
  for (const [a, b] of [
    [p, peer],
    [peer, p],
  ] as const) {
    applyRelDelta(
      ctx.state,
      a.id,
      b.id,
      { friendship: first ? 16 : 9, familiarity: first ? 30 : 6, trust: 4 },
      ctx.now,
    );
    if (first)
      addMemory(ctx.state, a, {
        kind: 'met',
        importance: 2,
        withId: b.id,
        text: '★ ' + b.firstName + ' · ' + ctx.content.skills[clubSkills[x.club]]!.name,
      });
    ctx.events.emit({ type: 'relationship', fromId: a.id, toId: b.id, what: 'value' });
  }
  addFeed(
    ctx.state,
    ctx.events,
    'social',
    p.firstName + ' + ' + peer.firstName + ' · ' + ctx.content.skills[clubSkills[x.club]]!.name,
    p.id,
  );
  return false;
}
export function clubCommand(c: LifeContext, a: ClubCommand) {
  const { s } = c,
    j = s.journal!,
    p = member(s, a.personId);
  if (!p || !isSchoolStage(p.lifeStage)) return fail('Choose a school pupil.');
  const old = j.clubs.find((x) => x.personId === p.id);
  if (a.kind === 'joinClub') {
    if (!clubs.includes(a.club)) return fail('Choose a club.');
    if (old?.club === a.club) {
      old.enabled = true;
      return ok;
    }
    j.clubs = j.clubs.filter((x) => x !== old);
    j.clubs.push({
      personId: p.id,
      club: a.club,
      joined: Math.ceil(s.clock.minutes),
      last: -1,
      attended: 0,
      enabled: true,
      ...(old?.peer ? { peer: old.peer } : {}),
    });
    return ok;
  }
  if (!old) return fail('Choose a club.');
  if (a.kind === 'leaveClub') {
    old.enabled = false;
    return ok;
  }
  const friend = old.peer && s.people[old.peer];
  if (
    !friend ||
    !friend.isNpc ||
    friend.householdId === p.householdId ||
    peekRel(s, p.id, friend.id).friendship <= 0
  )
    return fail('Meet a classmate at the club first.');
  const comingHome=s.journal?.chapters?.rides.some(e=>e.personId===p.id&&e.data?.leg==='back'&&e.data.lotId===active(s).homeLotId&&e.at<=s.clock.minutes+30)
  if (!atHome(s, p)&&!comingHome) return fail('Come home first.');
  if (isVisitPending(s, friend.id) || (friend.location.kind==='lot'&&friend.location.lotId===active(s).homeLotId))
    return fail('Your friend is visiting or already invited.');
  const route=Object.values(s.passages??{}).find(r=>r.people.includes(friend.id));
  const freeSoon=route&&['neighbour','school','return'].includes(route.purpose)&&route.end<=s.clock.minutes+26&&
    (route.purpose!=='school'||s.journal?.chapters?.rides.some(r=>r.occurrence===route.id&&r.data?.leg==='back'));
  if (!localOrGuest(s,friend)&&!freeSoon)
    return fail('Your friend is busy. Try after school.');
  const at = Math.ceil(s.clock.minutes) + 30;
  if (at % 1440 < 7 * 60 || at % 1440 > 21 * 60) return fail('Choose a daytime visit.');
  scheduleVisit(s, friend.id, at, 'classmate:' + p.id + ':' + at, {
    invitedBy: p.id,
    lotId: active(s).homeLotId,
  });
  note(c, p.firstName + ' + ' + friend.firstName + ' · 30 min', p.id);
  return ok;
}
