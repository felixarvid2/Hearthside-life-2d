import {bodyOf} from '../world/city/body'
import {computeRooms,roomAtPoint} from '../world/rooms'
import {setThought} from './context'
import {booked} from './city/commitments';
import {travelFor} from './city/connections';
// The light schedule chooses an address. Residents use real street routes
// and working positions, including on lots far away from the player.
import {neighbourTrip,placeResidents} from './city/residents';
import {leavePost} from './city/duty';
import type { ContentDB } from '../content/types';
import { atDayMinute, dayIndex, minuteOfDay, weekday } from '../core/clock';
import { isProcessed, markProcessed, transact } from '../core/state';
import type { Id, Lot, Person, PersonLocation, WorldState } from '../core/types';
import { lotIsOpen, venueInfo } from '../world/neighbourhood';
import type { SimCtx } from './context';
import { clamp, hashString, lotLoc } from './context';
import { billBreakdown, billWeek, openBills, payBill } from './economy';
import { runningCommunityEvents, runCommunityEvents, communityEventsBetween } from './community';
import { atVenueEvent, inActiveEvent } from './events';
import { entrySpots, homeLocation, isControlled, placeOnLot, takeOffLot, visitingLocation } from './places';
import { insertAction, makeAction } from './queue';
import { applyRelDelta, peekRel } from './relationships';
import { beginLightShift, shiftOn } from './careers';
import { beginLightSchool, lightSchool, schoolDayOn } from './school';
import {passageFor} from './city/connections';
import { isDependentStage } from '../core/lifeStages';
import { walkInTile } from './travel';
import type { ActionData } from './types';

export type Place = { kind: 'home' } | { kind: 'work' } | { kind: 'school' } | { kind: 'venue'; lotId: Id };

/** Slots of the free-time day: 07:00 to 22:30 in 90-minute blocks. */
export const SLOT_MINUTES = 90;
export const DAY_START = 7 * 60;
export const DAY_END = 22 * 60 + 30;
/** NPCs are shown at work this many minutes before the shift starts. */
export const WORK_LEAD_MINUTES = 40;
/** Friendship that light socialising at venues never takes past this value. */
export const LIGHT_FRIENDSHIP_CAP = 35;

const HOME: Place = { kind: 'home' };

/** The venue lots, in lot order. */
export function venueLots(state: WorldState): Lot[] {
  return Object.values(state.lots).filter((l) => venueInfo(l) !== undefined);
}

/** How much a person likes a kind of venue (higher = more often), from traits and likes. */
export function venueWeight(content: ContentDB, p: Person, venueType: string): number {
  let w = 2;
  const bias = (key: string): number => p.traits.reduce((m, t) => m * (content.traits[t]?.effects.autonomyBias?.[key] ?? 1), 1);
  const likes = (tag: string) => (p.likes.includes(tag) ? 1.8 : 1) * (p.dislikes.includes(tag) ? 0.5 : 1);
  switch (venueType) {
    case 'park': w = 3 * bias('social') * likes('topic:nature') * likes('activity:gardening'); break;
    case 'cafe': w = 3 * bias('social') * bias('cookMeal') * likes('food:breakfast') * likes('topic:food'); break;
    case 'gym': w = 2 * bias('active') * likes('activity:fitness') * likes('topic:sports'); break;
    case 'library': w = 2 * bias('reading') * likes('activity:reading') * likes('topic:books'); break;
    case 'arts': w = 2 * bias('creative') * bias('music') * likes('activity:music') * likes('activity:dance') * likes('topic:music'); break;
    case 'market': w = 2.5 * bias('cookMeal') * likes('activity:cooking') * likes('topic:food'); break;
    case 'pool': w = 2.2 * bias('active') * likes('activity:fitness') * likes('activity:swim'); break;
    default: break;
  }
  return Math.max(0.2, w);
}

/**
 * Where a person (outside the player's household) is supposed to be at `now`, ignoring venue capacity. Pure and
 * deterministic: it reads the person's job, traits and likes and the clock, never the random generator.
 */
export function plannedPlace(state: WorldState, content: ContentDB, p: Person, now: number): Place {
  const day = dayIndex(now), mod = minuteOfDay(now);
  // Babies and toddlers stay at home; pupils are at school during school hours (Milestone 8).
  if (isDependentStage(p.lifeStage)) return HOME;
  const sw = schoolDayOn(content, p, day);
  if (sw && now >= sw.start - WORK_LEAD_MINUTES && now < sw.end) return { kind: 'school' };
  if (p.career) {
    for (const d of [day - 1, day]) {
      const w = shiftOn(content, p, d);
      if (w && !onLeave(state,p,w.start) && now >= w.start - WORK_LEAD_MINUTES && now < w.end) return { kind: 'work' };
    }
  }
  if (mod < DAY_START || mod >= DAY_END) return HOME;
  const slot = Math.floor((mod - DAY_START) / SLOT_MINUTES);
  const slotStart = DAY_START + slot * SLOT_MINUTES;
  // No outing right before a shift.
  if (p.career) {
    const w = shiftOn(content, p, day);
    if (w && w.start > now && w.start < now + SLOT_MINUTES + 60) return HOME;
  }
  const local=state.journal?.village
  if(local){
    const dayOut=local.fair, group=local.regulars
    const available=(id:string)=>!!state.lots[id]?.venueType&&lotIsOpen(state.lots[id],mod)
    if(dayOut.day===day&&mod>=480&&mod<1260&&available(dayOut.lot)&&hashString(p.id+slot)%4!==0)
      return {kind:'venue',lotId:dayOut.lot}
    if(group.day===day&&group.people.includes(p.id)&&mod>=600&&mod<810&&available(group.lot))
      return {kind:'venue',lotId:group.lot}
    if(sw&&now>=sw.end&&mod<local.curfew&&available(local.school))return {kind:'venue',lotId:local.school}
    const fav=local.favorites[p.id]
    if(fav?.count>=2&&available(fav.lot)&&slot===hashString(p.id)%9)
      return {kind:'venue',lotId:fav.lot}
  }
  const weekend = weekday(now) >= 5;
  // A community event during this slot draws a crowd to its venue (pure: the calendar is a function of the clock).
  const drawn = communityEventsBetween(state, content, atDayMinute(day, slotStart), atDayMinute(day, slotStart) + SLOT_MINUTES).map((e) => e.lotId);
  const social = p.traits.reduce((m, t) => m * (content.traits[t]?.effects.autonomyBias?.social ?? 1), 1);
  const goChance = (weekend ? 70 : slotStart >= 17 * 60 ? 58 : 36) + (social > 1 ? 12 : social < 1 ? -12 : 0) + (drawn.length > 0 ? 30 : 0);
  if (hashString(`${p.id}:${day}:${slot}:go`) % 100 >= goChance) return HOME;
  const open = venueLots(state).filter((l) => lotIsOpen(l, slotStart) && lotIsOpen(l, Math.min(slotStart + SLOT_MINUTES - 1, mod)));
  if (open.length === 0) return HOME;
  const weights = open.map((l) => { const w = venueWeight(content, p, l.venueType ?? ''); const sheltered=l.venueType!=='park'||Object.keys(l.roofs||{}).length>0
    const bad=state.weather?.current==='rain'||state.weather?.current==='snow'
    const garden=local?.garden[l.id]
    return (drawn.includes(l.id)?Math.max(w*5,8):w)*(garden?.step===5?2:1)*(bad&&!sheltered?.18:1); });
  const total = weights.reduce((s, w) => s + w, 0);
  let r = (hashString(`${p.id}:${day}:${slot}:where`) % 10000) / 10000 * total;
  for (let i = 0; i < open.length; i++) {
    r -= weights[i]!;
    if (r <= 0) return { kind: 'venue', lotId: open[i]!.id };
  }
  return { kind: 'venue', lotId: open[open.length - 1]!.id };
}

/** Everyone outside the player's household. */
import {onSchoolRun} from './schoolTravel'
import {onLeave} from '../life/coast'
export function npcPeople(state: WorldState): Person[] {
  return Object.values(state.people).filter((p) => !isControlled(state, p));
}

/**
 * Plans for everyone outside the household at `now`, with venue capacity applied (people who do not fit change their
 * mind and stay home, in a stable order). Keyed by person id.
 */
export function plansAt(state: WorldState, content: ContentDB, now: number): Map<Id, Place> {
  const plans = new Map<Id, Place>();
  const byVenue = new Map<Id, Person[]>();
  for (const p of npcPeople(state)) {
    const place = plannedPlace(state, content, p, now);
    plans.set(p.id, place);
    if (place.kind === 'venue') {
      const list = byVenue.get(place.lotId) ?? [];
      list.push(p);
      byVenue.set(place.lotId, list);
    }
  }
  const slot = Math.floor((minuteOfDay(now) - DAY_START) / SLOT_MINUTES);
  const day = dayIndex(now);
  for (const [lotId, list] of byVenue) {
    const cap = (state.journal?.village.fair.day===day&&state.journal.village.fair.lot===lotId?12:0)+(venueInfo(state.lots[lotId]!)?.capacity ?? 4) + (runningCommunityEvents(state, content, now).some((e) => e.lotId === lotId) ? 4 : 0);
    if (list.length <= cap) continue;
    list.sort((a, b) => hashString(`${a.id}:${day}:${slot}:cap`) - hashString(`${b.id}:${day}:${slot}:cap`) || (a.id < b.id ? -1 : 1));
    for (const p of list.slice(cap)) plans.set(p.id, HOME);
  }
  return plans;
}

/** Who the light schedule has at a lot right now (venue patrons or residents who are home), by person id. */
export function whoIsPlannedAt(state: WorldState, content: ContentDB, lotId: Id, now: number): Id[] {
  const lot = state.lots[lotId];
  if (!lot) return [];
  const plans = plansAt(state, content, now);
  const out: Id[] = [];
  for (const p of npcPeople(state)) {
    const plan = plans.get(p.id) ?? HOME;
    if (plan.kind === 'venue' && plan.lotId === lotId) out.push(p.id);
    else if (plan.kind === 'home' && state.households[p.householdId]?.homeLotId === lotId) out.push(p.id);
  }
  return out;
}

/**
 * How much the light schedule leaves a person alone: 'hard' (in transit, a guest on a lot, in a conversation, already
 * leaving) means no moves at all; 'soft' (an invitation or visit is about to bring them over) only allows leaving a
 * venue for home, so they are free when the host expects them. Somebody at work stays at work: they are missed.
 */
function engagement(ctx: SimCtx, p: Person): 'hard' | 'soft' | null {
  const loc = p.location;
  if (p.cafeVisit || (loc.kind === 'offlot' && (loc.transit||loc.post?.type==='shop'||loc.post?.type==='customer'))) return 'hard';
  if (atVenueEvent(ctx.state, p.id, ctx.now)||ctx.state.journal?.chapters?.jobs.some(j=>j.who.includes(p.id))) return 'hard';
  const sched = ctx.state.schedule;
  if (lotLoc(p)) {
    if(ctx.state.journal?.dinners.some(d=>d.finished===undefined&&d.diners.some(g=>g.personId===p.id&&(g.status==='waiting'||g.status==='eating'))))return 'hard';
    if(p.queue.some(a=>a.source==='player'&&!a.cancelRequested)||travelFor(ctx.state,p.id))return 'hard';
    if (sched.some(e=>e.personId===p.id&&e.kind==='visitArrive'&&e.at<=ctx.now+45))return 'soft';
    // Only residents at home and patrons of a venue follow the plan; anybody else on a lot is a guest, who leaves on their own.
    const here = ctx.state.lots[lotLoc(p)!.lotId];
    if (here?.kind === 'residential' && here.id !== ctx.state.households[p.householdId]?.homeLotId) return 'hard';
    if (inActiveEvent(ctx.state, p.id) || ctx.state.journal?.evening.pairs.some(r=>!r.end&&r.players.includes(p.id))) return 'hard';
    if (sched.some((e) => e.personId === p.id && e.kind === 'visitLeave')) return 'hard';
    if (p.queue.some((a) => a.interactionId === 'leaveLot' || a.data.social === true || a.data.role === 'listen')) return 'hard';
    return null;
  }
  if (inActiveEvent(ctx.state, p.id)) return 'soft';
  if (sched.some((e) => e.personId === p.id && e.kind === 'visitArrive' && e.at <= ctx.now + 120)) return 'soft';
  return null;
}

function homeLotIdOf(state: WorldState, p: Person): Id | null {
  return state.households[p.householdId]?.homeLotId ?? null;
}

/** True when the person's current location already matches the place. */
function isAt(state: WorldState, p: Person, place: Place): boolean {
  const loc = p.location;
  if (place.kind === 'work') return loc.kind === 'offlot' && loc.place === 'work';
  if (place.kind === 'school') return loc.kind === 'offlot' && loc.place === 'school';
  const target = place.kind === 'home' ? homeLotIdOf(state, p) : place.lotId;
  if (loc.kind === 'lot') return loc.lotId === target;
  if (place.kind === 'home') return loc.place === 'home';
  return loc.place === 'visiting' && loc.lotId === place.lotId;
}

/** The off-lot location that stands for a place. */
function offLotFor(state: WorldState, p: Person, place: Place, now: number): PersonLocation {
  if (place.kind === 'home') return homeLocation(state, p, now);
  if (place.kind === 'venue') return visitingLocation(place.lotId, now);
  if (place.kind === 'school') return { kind: 'offlot', place: 'school', since: now, until: null };
  return { kind: 'offlot', place: 'work', since: now, until: null };
}

/** Sends a person to a place: walking out of the lot when they are on it, else just changing their location. */
function moveTo(ctx: SimCtx, p: Person, place: Place): void {
  const state = ctx.state;
  if (lotLoc(p)) {
    // Leave through the lot entry; the leaveLot action finishes the move.
    p.queue = p.queue.filter((a) => a.phase !== 'queued');
    if (p.queue[0] && p.queue[0].phase !== 'queued') p.queue[0].cancelRequested = true;
    const data: ActionData = place.kind === 'venue' ? { to: 'venue', lotId: place.lotId } : { to: place.kind };
    p.queue.push(makeAction(ctx, p, { interactionId: 'leaveLot', target: { kind: 'self' }, data }, 'schedule'));
    ctx.events.emit({ type: 'person.changed', personId: p.id, what: 'queue' });
    return;
  }
  const target = place.kind === 'home' ? homeLotIdOf(state, p) : place.kind === 'venue' ? place.lotId : null;
  const from=p.location.lotId??homeLotIdOf(state,p)??undefined;
  const exact=leavePost(ctx,p);
  if(target&&from&&target!==from&&neighbourTrip(ctx,p,from,target,place.kind==='home'?'home':'visiting',exact))return;
  if(target&&state.lots[target]){placeResidents(ctx,state.lots[target],[p],true);return;}
  p.location = offLotFor(state, p, place, ctx.now);
  if (place.kind === 'work') beginLightShift(ctx, p,from,exact);
  if (place.kind === 'school') beginLightSchool(ctx, p,from);
  ctx.events.emit({ type: 'person.changed', personId: p.id, what: 'location' });
}

/**
 * Moves everyone outside the household to where the schedule says they are now. Runs every 30 game minutes; `force`
 * also moves people who would be left alone (used when a lot becomes active, so the lot shows the right people).
 */
export function syncPresence(ctx: SimCtx, force = false): void {
  const plans = plansAt(ctx.state, ctx.content, ctx.now);
  for (const p of npcPeople(ctx.state)) {
    if(p.moveOrder||onSchoolRun(ctx.state,p.id)||passageFor(ctx.state,p.id))continue;
    if(booked(ctx.state,p,45)||ctx.state.journal?.chapters.jobs.some(j=>j.who.includes(p.id)))continue
    if(p.location.kind==='offlot'&&p.location.place==='school'&&(p.location.until??0)>ctx.now)continue;
    if(ctx.state.journal?.family?.stays.some(x=>x.here&&x.child===p.id))continue
    if (atVenueEvent(ctx.state, p.id, ctx.now)) continue;
    if(ctx.state.homeEvents?.some(e=>(e.status==='running'||e.status==='invited')&&
        (e.hostId===p.id||e.householdId===p.householdId&&ctx.state.journal?.gatherings.some(g=>g.eventId===e.id))&&
        (e.status==='running'||(e.departAt??e.startAt)-ctx.now<=60))) continue;
    if(ctx.state.schedule.some(e=>e.kind==='eventTravel'&&e.data?.phase==='home'&&
        ctx.state.homeEvents?.some(v=>v.id===e.data?.eventId&&v.householdId===p.householdId)))continue;
    const busy = engagement(ctx, p);
    if (busy === 'hard' && (!force || (p.location.kind === 'offlot' && p.location.transit))) continue;
    const workshop=ctx.state.journal?.chapters?.shops[ctx.state.activeHouseholdId]
    const appointment=workshop?.order?.buyer===p.id||workshop?.placed.some(x=>x.customer===p.id)
    const scheduled=plans.get(p.id)??HOME
    // Keep an ordinary outing for at least half an hour. Work and school
    // can interrupt a visit in time for the journey to the next address.
    if(!force&&ctx.now%30&&scheduled.kind!=='work'&&scheduled.kind!=='school'&&
        !(p.location.kind==='offlot'&&['work','school'].includes(p.location.place))) continue
    const place = appointment&&homeLotIdOf(ctx.state,p)===ctx.state.activeLotId&&scheduled.kind==='venue'?HOME:scheduled;
    if (busy === 'soft' && !force && !(place.kind === 'home' && p.location.kind === 'offlot' && p.location.place === 'visiting')) continue;
    if (isAt(ctx.state, p, place)) {
      if (place.kind === 'work') beginLightShift(ctx, p);
      if (place.kind === 'school') beginLightSchool(ctx, p);
      continue;
    }
    // A person on a lot who is a guest elsewhere is not pulled around by the plan.
    moveTo(ctx, p, place);
  }
}

// ---------------------------------------------------------------------------------------------
// Jobs and bills of people outside the household (once per occurrence, same keys as Milestone 6)
// ---------------------------------------------------------------------------------------------

/**
 * Pays finished shifts of everyone outside the household. A shift that has ended and was not processed pays its full
 * length once (`pay:<personId>:<day>`, the same key a controlled worker uses) and marks the shift processed
 * (`shift:<personId>:<day>`), so switching households or loading can never pay or count a shift twice.
 */
export function lightCareers(ctx: SimCtx): void {
  const today = dayIndex(ctx.now);
  for (const p of npcPeople(ctx.state)) {
    const cs = p.career;
    const career = cs ? ctx.content.careers[cs.careerId] : undefined;
    if (!cs || !career) continue;
    for (const d of [today - 1, today]) {
      const w = shiftOn(ctx.content, p, d);
      if (!w || onLeave(ctx.state,p,w.start)||ctx.now < w.end || isProcessed(ctx.state, w.occurrence)) continue;
      // A shift that ended before this person started the job does not count.
      if (w.start + 60 < cs.joinedAt) { markProcessed(ctx.state, w.occurrence); continue; }
      markProcessed(ctx.state, w.occurrence);
      const len = w.end - w.start;
      const late = cs.shift?.occurrence === w.occurrence && cs.shift.status === 'atWork' ? cs.shift.lateMinutes : 0;
      const pay = Math.round((w.level.hourlyWage * clamp(len - late, 0, len)) / 60);
      if (pay > 0) transact(ctx.state, ctx.events, p.householdId, pay, 'wage', `${career.name} wage (${p.firstName})`, { occurrence: `pay:${p.id}:${d}` });
      cs.daysWorked += 1;
      cs.performance = clamp(cs.performance + 2, -100, 100);
      cs.shift = { occurrence: w.occurrence, status: 'done', workedMinutes: len - late, lateMinutes: late };
      ctx.events.emit({ type: 'career', personId: p.id, what: 'paid', amount: pay });
    }
  }
}

/**
 * Households outside the player's pay their weekly bill automatically: the first time a week is seen (occurrence
 * `bill:<householdId>:<week>`, the key the controlled bill uses, so a household that becomes controlled mid-week gets no
 * second bill) the base amount is charged once (`billpay:npc:<householdId>:<week>`) when the household can afford it;
 * otherwise the week is skipped (no debt, no late fee). Open bills left over from when the household was controlled are
 * paid as soon as there is money.
 */
export function lightBills(ctx: SimCtx): void {
  const week = billWeek(ctx.now);
  for (const hh of Object.values(ctx.state.households)) {
    if (hh.id === ctx.state.activeHouseholdId || !hh.homeLotId) continue;
    for (const bill of openBills(ctx.state, hh.id)) payBill(ctx, hh.id, bill.id);
    const issued = `bill:${hh.id}:${week}`;
    if (isProcessed(ctx.state, issued)) continue;
    markProcessed(ctx.state, issued);
    const bd = billBreakdown(ctx.state, ctx.content, hh.id);
    if (bd.base <= 0 || hh.funds < bd.base) continue;
    transact(ctx.state, ctx.events, hh.id, -bd.base, 'bill', `Household bill (week ${week + 1})`, { occurrence: `billpay:npc:${hh.id}:${week}` });
  }
}

// A neighbour can return a greeting while working at a counter or
// standing in a queue. Only a nearby person in the same room hears it.
// Choose a single partner per round, independently of camera ownership.
export function lightSocial(ctx: SimCtx): void {
  const here = new Map<Id, Person[]>();
  for (const p of npcPeople(ctx.state)) {
    const loc=bodyOf(p);
    if(!loc||loc.posture==='lying'||loc.posture==='walking'||isDependentStage(p.lifeStage)||p.queue[0]?.data.social||p.moveOrder)continue
    const key=loc.lotId+'/'+loc.level
    const list=here.get(key)??[];
    list.push(p);
    here.set(key,list)
  }
  for (const list of here.values()) {
    if(list.length<2)continue
    const grouped=new Set<Id>()
    let rooms:ReturnType<typeof computeRooms>|undefined
    const pairs:{a:Person;b:Person;gap:number}[]=[]
    for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
       const a=list[i],b=list[j]
       if(a.householdId===b.householdId)continue
       const x=bodyOf(a)!,y=bodyOf(b)!
       const gap=Math.hypot(x.x-y.x,x.z-y.z)
       if(gap>2.65||Math.abs((x.rise||0)-(y.rise||0))>.75)continue
       rooms??=computeRooms(ctx.state.lots[x.lotId],x.level)
       if(roomAtPoint(rooms,x)!==roomAtPoint(rooms,y))continue
       pairs.push({a,b,gap})
    }
    for(const {a,b} of pairs.sort((x,y)=>x.gap-y.gap)){
       if(grouped.has(a.id)||grouped.has(b.id))continue
       grouped.add(a.id);grouped.add(b.id)
        for (const [x, y] of [[a, b], [b, a]] as const) {
          if (peekRel(ctx.state, x.id, y.id).friendship >= LIGHT_FRIENDSHIP_CAP) continue;
          applyRelDelta(ctx.state, x.id, y.id, { familiarity: 1, friendship: 0.4 }, ctx.now);
          x.needs.social=Math.min(100,x.needs.social+1.25)
          if(!x.thought&&!x.queue.length)setThought(x,'social',y.firstName,ctx.now+3)
        }
    }
  }
}

/** One step of the light world, called every game minute that is a multiple of 15 (simulation flow step 3c). */
export function runLightWorld(ctx: SimCtx): void {
  const mod = Math.round(minuteOfDay(ctx.now));
  lightCareers(ctx);
  lightSchool(ctx, (p) => !isControlled(ctx.state, p));
  lightBills(ctx);
  runCommunityEvents(ctx);
  syncPresence(ctx);
  if (mod % 30 === 0) lightSocial(ctx);
}

// Only broken references in edited saves need recovery. A person working,
// cooking or keeping an appointment elsewhere in the city is in a valid state.
export function reconcileStrays(ctx: SimCtx): void {
  const people=new Set(ctx.state.schedule.filter(e=>e.kind==='travelArrive').flatMap(e=>String(e.data?.personIds??'').split(',')));
  for(const p of Object.values(ctx.state.people)){
    const loc=p.location;
    if(loc.kind==='offlot'&&loc.transit&&!people.has(p.id)){
      p.location=homeLocation(ctx.state,p,ctx.now);
      ctx.events.emit({type:'person.changed',personId:p.id,what:'location'});
    }else if(loc.kind==='lot'&&!ctx.state.lots[loc.lotId])takeOffLot(ctx,p,homeLocation(ctx.state,p,ctx.now));
  }
}
