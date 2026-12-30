import {internalFloors} from '../world/city/blocks'
// Travel is a queue action up to the property line and a timed route beyond
// it. An activated lot is the camera/edit target. Other homes keep running.
import {clearToLeave,frontage} from './city/gates';
import {placeResidents} from './city/residents';
import {clearJourney,travelFor,passageFor,onStreet,syncDeparture,eventGoal,travellers} from './city/connections';
import {sample} from '../world/city/itinerary';
import {walkInTile} from './travel';
import {requestReason} from './options';

import { transport } from './journey'
import { minuteOfDay } from '../core/clock';
import { addFeed, isProcessed } from '../core/state';
import type { Id, Lot, Person, ScheduledEvent, WorldState } from '../core/types';
import { ensureLotBuilt } from '../world/lotBuilders';
import { hoursText, lotIsOpen, travelMinutes, venueInfo } from '../world/neighbourhood';
import { abortQueue } from './actions';
import type { SimCtx } from './context';
import { lotLoc } from './context';
import { eventsOf, gatherAtVenue } from './events';
import { entrySpots, homeLocation, placeOnLot, scatterSpots, takeOffLot, visitingLocation } from './places';
import { insertAction, makeAction } from './queue';
import { syncPresence } from './townlife';

/** Event types that start by themselves when somebody walks in; they do not keep the household from going out. */
const AMBIENT_EVENTS: ReadonlySet<string> = new Set(['visit', 'welcomeWagon', 'dropIn', 'reconciliation']);

export type TripResult =
  | { ok: true; minutes: number; arriveAt: number; occurrence: string }
  | { ok: false; reason: string };

/** The trip under way (its travelArrive entry is still waiting), or null. */
export function activeTrip(state: WorldState, owner=state.activeHouseholdId, group?:readonly string[]): ScheduledEvent | null {
  return state.schedule.find(e=>e.kind==='travelArrive'&&!isProcessed(state,e.occurrence)&&
    travellers(e).some(id=>state.people[id]?.householdId===owner&&(!group||group.includes(id))))??null
}

const names = (people: Person[]): string => {
  const n = people.map((p) => p.firstName);
  return n.length <= 1 ? n[0] ?? 'Nobody' : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
};

/** The lot a traveller sets out from: the active lot when they are on it, else their home. */
function originOf(state: WorldState, p: Person): Lot | undefined {
  const loc = p.location;
  const id = loc.kind === 'lot' ? loc.lotId : loc.lotId ?? state.households[p.householdId]?.homeLotId ?? state.activeLotId;
  return state.lots[id] ?? state.lots[state.activeLotId];
}

/** Why these people cannot set out for the lot now, or null. Pure. */
export function duration(state:WorldState,from:Lot|undefined,lot:Lot){
 const coast=state.journal?.coast
 if(coast&&(coast.lots.includes(lot.id)||coast.lots.includes(from?.id||'')))return coast.trips[state.activeHouseholdId]?.bikes?35:45
 const city=state.journal?.city
 const mode=city?.vehicles[state.activeHouseholdId]??0
 const floors=from&&internalFloors(state,from.id,lot.id)
 if(floors)return Math.ceil(1+floors*1.5)
 return Math.max(5,Math.round((from?travelMinutes(from,lot):20)*[1,.76,.62,.44][mode]*(city?.projects.includes(0)?.8:1)))
}
export function travelProblem(ctx: SimCtx, personIds: Id[], lotId: Id, opts: { allowHosting?: boolean; movingIn?: boolean;street?:boolean;walking?:boolean } = {}): string | null {
  const state = ctx.state;
  const lot = state.lots[lotId];
  if (!lot) return 'There is no such place.';
  if (lot.buildSiteFor && !(opts.movingIn && lot.buildSiteFor === state.activeHouseholdId)) return 'That home is under construction.';
  const hh = state.households[state.activeHouseholdId];
  const k=state.journal?.coast
  const ch=state.journal?.chapters, vacation=ch?.camps[state.activeHouseholdId]?.trip
  if(ch?.island===lotId&&(!vacation||state.activeLotId!==k?.lots[0]))return 'Book the ferry first.'
  if(k?.lots.includes(lotId)&&!(vacation&&personIds.every(id=>vacation.people.includes(id))&&k.lots[0]===lotId)){
    const r=k.trips[state.activeHouseholdId]
    if(!r||r.lot!==lotId||ctx.now<r.start||ctx.now>=r.back||personIds.some(x=>!r.people.includes(x)))return 'Book the ferry first.'
  }
  const ids = [...new Set(personIds)];
  if (!hh || ids.length === 0) return 'Choose who goes.';
  const people: Person[] = [];
  for (const id of ids) {
    const p = state.people[id];
    if (!p) return 'Unknown person.';
    if (p.householdId !== hh.id) return `${p.firstName} doesn't live with you.`;
    const loc = p.location;
    if (loc.kind === 'offlot'&&!onStreet(state,p.id)) {
      if (loc.transit) return `${p.firstName} is already on the way.`;
      if (loc.place === 'work') return `${p.firstName} is at work.`;
      if (loc.place === 'school') return `${p.firstName} is at school.`;
      if (loc.place !== 'home') return `${p.firstName} is out.`;
    }
    people.push(p);
  }
  if(people.some(p=>travelFor(state,p.id)))return 'A trip is already under way.';
  if (!opts.street&&people.every((p) => lotLoc(p)?.lotId === lotId)) return `Already at ${lot.name}.`;
  const hosting = opts.allowHosting ? undefined : eventsOf(state).find((e) => e.householdId === hh.id && (e.status === 'invited' || e.status === 'running') && !AMBIENT_EVENTS.has(e.type));
  if (hosting) return `Finish or cancel "${hosting.title}" first.`;
  const from = originOf(state, people[0]!);
  const minutes=duration(state,from,lot)
  const v = venueInfo(lot);
  if (!opts.street&&v && !lotIsOpen(lot, minuteOfDay(ctx.now + minutes))) {
    return `${lot.name} will be closed when you get there (open ${hoursText(v)}).`;
  }
  return null;
}

/** Sets people off for a lot (see the header). Nothing changes when this returns `ok: false`. */
export function startTrip(ctx: SimCtx, personIds: Id[], lotId: Id, opts: { allowHosting?: boolean;street?:boolean;walking?:boolean;background?:boolean;taxi?:string } = {}): TripResult {
  const problem = travelProblem(ctx, personIds, lotId, opts);
  if (problem) return { ok: false, reason: problem };
  const state = ctx.state;
  const lot = state.lots[lotId]!;
  const ids = [...new Set(personIds)];
  const people = ids.map((id) => state.people[id]!).filter(p=>opts.street||lotLoc(p)?.lotId!==lotId);
  for(const p of people){
    if(!clearToLeave(ctx,p)) return {ok:false,reason:p.firstName+' cannot reach the street. Open a path at the front of the lot.'};
  }
  if(!opts.street&&lot.built!==false&&!frontage(ctx,lot))
    return {ok:false,reason:'The entrance at '+lot.name+' is blocked.'};
  const parties=new Map<string,Id[]>();
  for(const p of people){
    const from=onStreet(state,p.id)?.id??originOf(state,p)?.id??'';
    const group=parties.get(from)??[];
    group.push(p.id);parties.set(from,group);
  }
  if(parties.size>1){
    // Check ALL departures before mutating any queue. Opening hours can
    // differ at arrival for the members travelling from farther away.
    for(const group of parties.values()){
      const reason=travelProblem(ctx,group,lotId,opts);
      if(reason)return {ok:false,reason};
    }
    const results=[...parties.values()].map(group=>startTrip(ctx,group,lotId,opts));
    return results.find(r=>!r.ok)??results.sort((a,b)=>(b.ok?b.arriveAt:0)-(a.ok?a.arriveAt:0))[0];
  }
  ids.splice(0,ids.length,...people.map(p=>p.id));
  const held=onStreet(state,ids[0]);
  const start=held&&sample(held.stops,ctx.now);
  const built = ensureLotBuilt(state, ctx.content, lotId);
  if (!built.ok) return { ok: false, reason: built.reason };
  if (built.built) ctx.nav.invalidate(lotId);
  const from = originOf(state, people[0]!);
  const minutes=duration(state,from,lot)
  const arriveAt = ctx.now + minutes;
  const occurrence = 'travel:'+ids[0]+':'+ctx.now;
  for (const p of people) {
    if (lotLoc(p)) {
      abortQueue(ctx, p, null);
      insertAction(ctx, p, makeAction(ctx, p, { interactionId: 'travelTo', target: { kind: 'self' }, data: { lotId, arriveAt, trip: occurrence } }, 'player'));
    } else {
      p.location = { kind: 'offlot', place: 'errand', lotId, since: ctx.now, until: arriveAt, transit: true };
      ctx.events.emit({ type: 'person.changed', personId: p.id, what: 'location' });
    }
  }
  const origin = from ?? state.lots[state.activeLotId];
  state.schedule.push({
    occurrence, at: arriveAt, kind: 'travelArrive',
    data: {
      lotId, personIds: ids.join(','), fromLotId: origin.id, start: ctx.now,
      ...(opts.background?{background:true}:{}),
      ...(start?{originX:start.x,originZ:start.z}:{}),
      ...(opts.walking?{walk:true}:{}),mode: opts.walking?0:transport(state, origin, lot), bikes: !!state.journal?.coast.trips[state.activeHouseholdId]?.bikes,
    },
  });
  if(held)clearJourney(state,ids[0]);
  if(!opts.background)addFeed(state, ctx.events, 'info', opts.taxi?'Taxi '+opts.taxi+' → '+lot.name:`${names(people)} set off for ${lot.name} (about ${minutes} minutes).`, people[0]!.id);
  ctx.events.emit({ type: 'travel', what: 'departed', personIds: ids, lotId });
  return { ok: true, minutes, arriveAt, occurrence };
}

/** The household's way home: everybody who is on a lot goes to the home lot. */
export function startTripHome(ctx: SimCtx, personIds?: Id[]): TripResult {
  const state = ctx.state;
  const hh = state.households[state.activeHouseholdId];
  if (!hh?.homeLotId) return { ok: false, reason: 'There is no home to go to.' };
  const ids = personIds ?? hh.memberIds.filter((id) => {
    const p = state.people[id];
    return !!p && (!!onStreet(state,id)||lotLoc(p) !== null && lotLoc(p)!.lotId !== hh.homeLotId);
  });
  if (ids.length === 0) return { ok: false, reason: 'Everybody is already home.' };
  return startTrip(ctx, ids, hh.homeLotId);
}

/** A `travelArrive` entry came due: the travellers arrive and their lot becomes active. */
export function completeTrip(ctx: SimCtx, e: ScheduledEvent): void {
  if(e.data?.taxiRejected)return;
  const state = ctx.state;
  const lotId = typeof e.data?.lotId === 'string' ? e.data.lotId : '';
  const ids = typeof e.data?.personIds === 'string' ? e.data.personIds.split(',') : [];
  const arrivals: Person[] = [];
  for (const id of ids) {
    const p = state.people[id];
    if (!p) continue;
    const loc = p.location;
    if (loc.kind === 'offlot' && loc.transit && loc.lotId === lotId) arrivals.push(p);

  }
  const lot = state.lots[lotId];
  if (!lot || arrivals.length === 0) {
    addFeed(state, ctx.events, 'info', 'The trip was called off.');
    return;
  }
  const ride=state.passages?.[e.occurrence];
  if(ride?.stand){
    for(const p of arrivals){
      p.location={kind:'offlot',place:'errand',lotId,since:ctx.now,until:null};
      ctx.events.emit({type:'person.changed',personId:p.id,what:'location'});
    }
    ctx.events.emit({type:'travel',what:'arrived',personIds:arrivals.map(p=>p.id),lotId});
    return;
  }
  if(state.passages)delete state.passages[e.occurrence];
  const r = activateLot(ctx, lotId, arrivals, !e.data?.background&&arrivals.some(p=>p.householdId===state.activeHouseholdId));
  const task=ride?.target??eventGoal(e);
  if(r.ok)for(const p of arrivals){
    if(task&&(!task.actor||task.actor===p.id)){
       const target=task.objectId?
         {kind:'object' as const,objectId:task.objectId,slotId:null}:
         task.personId? {kind:'person' as const,personId:task.personId}:
         task.itemId? {kind:'item' as const,itemId:task.itemId}:
         {kind:'tile' as const,x:task.x,z:task.z,level:task.level,at:task.at};
       const req={interactionId:task.interactionId??'goHere',target,data:task.data};
       const reason=requestReason(ctx,p,req,false);
       if(reason){addFeed(state,ctx.events,'warning',reason,p.id);continue;}
       insertAction(ctx,p,makeAction(ctx,p,req,'player'));
    }else if(!p.queue.length&&e.data?.walk){
       const tile=walkInTile(ctx,p);
       if(tile)insertAction(ctx,p,makeAction(ctx,p,{interactionId:'goHere',target:{kind:'tile',x:tile.x,z:tile.z,at:tile.at,level:lot.entry.level}},'schedule'));
    }
  }
  if (!r.ok) {
    // Could not open the lot: everybody goes home instead (never leave anybody in limbo).
    for (const p of arrivals) p.location = homeLocation(state, p, ctx.now);
    addFeed(state, ctx.events, 'warning', r.reason);
  }
}

export type ActivateResult = { ok: true } | { ok: false; reason: string };

// Focus changes are independent of residence and never end an action.
export function activateLot(ctx: SimCtx, lotId: Id, arrivals: Person[],focus=true): ActivateResult {

  const state = ctx.state;
  const lot = state.lots[lotId];
  if (!lot) return { ok: false, reason: 'There is no such place.' };
  const built = ensureLotBuilt(state, ctx.content, lotId);
  if (!built.ok) return { ok: false, reason: built.reason };
  if (built.built) ctx.nav.invalidate(lotId);
  const fromId = state.activeLotId;
  const keep = new Set(arrivals.map((p) => p.id));

  // Changing the view must not evict residents of another block.
  if(focus)state.activeLotId=lotId;

  const present = Object.values(state.people).filter((p) => {
    const loc = p.location;
    return loc.kind === 'offlot' && !loc.transit && !passageFor(state,p.id) && loc.lotId === lotId && (loc.place === 'home' || loc.place === 'visiting') && !keep.has(p.id);
  });
  placeResidents(ctx,lot,present);
  placeResidents(ctx,lot,arrivals,true);

  gatherAtVenue(ctx,lotId);
  if (focus&&fromId !== lotId) ctx.events.emit({ type: 'lot.activated', lotId, fromLotId: fromId });
  if (arrivals.length > 0) {
    ctx.events.emit({ type: 'travel', what: 'arrived', personIds: arrivals.map((p) => p.id), lotId });
    const home = state.households[state.activeHouseholdId]?.homeLotId === lotId;
    if(arrivals.some(p=>p.householdId===state.activeHouseholdId))addFeed(state, ctx.events, 'info', home ? `${names(arrivals)} came home.` : `${names(arrivals)} arrived at ${lot.name}.`, arrivals[0]!.id);
  }
  return { ok: true };
}
