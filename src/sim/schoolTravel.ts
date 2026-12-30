import type { WorldState, Person, ScheduledEvent } from '../core/types';
import type { ContentDB } from '../content/types';
import type { SimCtx } from './context';
import type { SchoolWindow } from './school';
import { createLot } from '../world/lots';
import { buildHouse } from '../world/housekit';
import { F, P, outline } from '../world/planKit';
import {planPassage,attach,passageFor} from './city/connections';
import {placeResidents} from './city/residents';
import {keepAddresses} from '../world/city/blocks';
import {beginPost,leavePost} from './city/duty';
import {bodyOf} from '../world/city/body';
import {takeOffLot} from './places';
import { addFeed } from '../core/state';
import { schoolClub, CLUB_MINUTES } from '../life/clubs';
import { insertAction, makeAction } from './queue';
import { log } from '../life/year';

export const dismissal = (s: WorldState, db: ContentDB, p: Person, w: SchoolWindow) =>
  w.end + (schoolClub(s, db, p, w) ? CLUB_MINUTES : 0);
export function campus(s: WorldState, db: ContentDB) {
  const k = s.journal!.chapters;
  if (s.lots[k.school]) return s.lots[k.school];
  const copy = { ...s, lots: { ...s.lots } };
  const l = createLot(copy, {
    name: 'Björkbackens skola',
    address: 'Skolvägen 1',
    kind: 'venue',
    venueType: 'school',
    entry: { x: 12, z: 23, level: 0 },
    width: 24,
    depth: 24,
    landValue: 0,
  });
  const desks = [7, 11, 15].flatMap((x) =>
    [8, 11, 14].flatMap((z) => [F('desk-oak', x, z), F('chair-desk', x, z + 1, 2)]),
  );
  buildHouse(
    copy,
    db,
    l,
    {
      walls: outline(5, 5, 19, 17),
      openings: [
        { dir: 'h', x: 12, z: 17, defId: 'door-glazed', flip: true },
        ...[6, 9, 15, 17].map((x) => ({ dir: 'h' as const, x, z: 17, defId: 'window-wide' })),
        ...[7, 10, 13].map((z) => ({ dir: 'v' as const, x: 5, z, defId: 'window-sash' })),
      ],
      rooms: [
        { name: 'Klassrum', probe: { x: 8, z: 8 }, wall: P('plain-paint', 4), floor: P('oak-planks', 2) },
      ],
      exterior: P('brick-classic', 2),
      path: { to: { x: 12, z: 17 }, finish: P('stone-pavers') },
      furniture: [
        ...desks,
        F('table-dining-oak',9,14),
        F('fridge-standard',5,15),
        F('chair-dining-oak',9,15,2),
        F('chair-dining-oak',10,13),
        F('bookcase-open', 6, 5),
        F('bookcase-open', 8, 5),
        F('bookcase-open', 16, 5),
        F('desk-oak', 12, 6, 2),
        F('plant-potted', 18, 5),
        F('bench-low-cushion', 8, 19),
        F('bench-low-cushion', 9, 19),
        F('plant-potted', 14, 18),
        F('plant-potted', 10, 18),
      ],
    },
    'Björkbacken',
  );
  l.built = true;
  l.map = { x: 49, y: 12 };
  s.lots[l.id] = l;
  s.nextId = copy.nextId;
  k.school = l.id;
  keepAddresses(s);
  return l;
}
type Pickup = NonNullable<import('../life/week').Week['pickup']>;
export function retime(s: WorldState, b: Pickup, at: number) {
  if (b.at === at) return;
  const sleep = s.journal!.family.stays.find(
    (x) => x.child === b.child && x.helper === b.helper && x.start === b.end,
  );
  b.at = at;
  b.end = at + 20;
  if (sleep) sleep.start = b.end;
}
function ride(
  ctx: SimCtx,
  child: Person,
  others: Person[],
  from: string,
  to: string,
  leg: 'out' | 'back' | 'meet',
  end: number,
  until = 0,
) {
  const s = ctx.state,
    k = s.journal!.chapters,
    mode = k.schoolModes[child.id] ?? 0;
  const riders = leg === 'meet' ? others : [child, ...others];
  const e: ScheduledEvent = {
    occurrence: 'schoolride:' + child.id + ':' + leg + ':' + ctx.now,
    at: end,
    kind: 'custom',
    personId: child.id,
    householdId: child.householdId,
    data: {
      leg,
      mode,
      start: ctx.now,
      until,
      fromLotId: from,
      lotId: to,
      personIds: riders.map((p) => p.id).join(','),
    },
  };
  const exact=leavePost(ctx,riders[0])??bodyOf(riders[0]);

  if(from!==to){
    const street=planPassage(ctx,{id:e.occurrence,from,to,start:ctx.now,end,strict:true,mode,
      people:riders.map(q=>q.id),exact:exact?.lotId===from?exact:undefined,
      purpose:leg==='meet'||leg==='back'&&others.length?'pickup':'school'});
    if(street){
      e.at=end=street.end;
      attach(s,street);
    }
  }
  for(const person of riders.slice(1))leavePost(ctx,person);
  k.rides.push(e);
  for (const p of riders) {
    if((leg==='meet'||leg==='back'&&others.includes(p))&&p.location.kind==='lot')takeOffLot(ctx,p,{kind:'offlot',place:'errand',lotId:to,since:ctx.now,until:end});
    else{
      p.location = { kind: 'offlot', place: 'errand', lotId: to, since: ctx.now, until: end };
      ctx.events.emit({ type: 'person.changed', personId: p.id, what: 'location' });
    }
  }
}
function arrive(ctx: SimCtx, p: Person, id: string) {
  const s = ctx.state,
    l = s.lots[id] || s.lots[s.households[p.householdId].homeLotId!];
  if (!l) {
    p.location = { kind: 'offlot', place: 'home', since: ctx.now, until: null };
    return;
  }
  leavePost(ctx,p);
  placeResidents(ctx,l,[p],true);
}
export function schoolOut(ctx: SimCtx, p: Person, w: SchoolWindow, origin: string) {
  const s = ctx.state,
    l = campus(s, ctx.content),
    k = s.journal!.chapters;
  const at = dismissal(s, ctx.content, p, w),
    b = k.weeks[p.householdId]?.pickup;
  if (b?.child === p.id && !b.done && Math.floor(b.at / 1440) === w.day) {
    retime(s, b, at);
    b.from = l.id;
  }
  if (l.id === origin)
    p.location = { kind: 'offlot', place: 'school', lotId: l.id, since: ctx.now, until: at };
  else ride(ctx, p, [], origin, l.id, 'out', ctx.now + [20, 12, 15][k.schoolModes[p.id] || 0], at);
}
export function schoolBack(ctx: SimCtx, p: Person) {
  const s = ctx.state,
    k = s.journal!.chapters,
    l = campus(s, ctx.content),
    b = k.weeks[p.householdId]?.pickup;
  const staying = s.journal!.family.stays.find(
    (x) => x.child === p.id && x.start <= ctx.now && ctx.now < x.end,
  );
  let dest = s.households[staying?.host || p.householdId].homeLotId!;
  const companions: Person[] = [];
  if (b?.child === p.id && !b.done && Math.floor(b.at / 1440) === Math.floor(ctx.now / 1440)) {
    const helper = s.people[b.helper];
    if (helper && !passageFor(s,helper.id) && canMeet(helper) && helper.location.lotId === l.id && s.lots[b.to]) {
      companions.push(helper);
      dest = b.to;
      b.started = ctx.now;
      b.from = l.id;
      retime(s, b, ctx.now);
    } else cancelPickup(ctx, b);
  }
  const length = companions.length ? 20 : [20, 12, 15][k.schoolModes[p.id] || 0];
  ride(ctx, p, companions, l.id, dest, 'back', ctx.now + length);
}
function canMeet(p: Person) {
  const l = p.location;
  return l.kind === 'lot'
    ? !p.queue.some((q) => ['goToWork', 'travelTo'].includes(q.interactionId))
    : !l.transit && ['home', 'visiting', 'errand'].includes(l.place);
}
function cancelPickup(ctx: SimCtx, b: Pickup) {
  const f = ctx.state.journal!.family;
  f.stays = f.stays.filter((x) => x.child !== b.child || x.helper !== b.helper || x.start !== b.end);
  b.done = true;
  addFeed(ctx.state, ctx.events, 'info', 'Pickup cancelled.', b.child);
}
export function onSchoolRun(s: WorldState, id: string) {
  const ch = s.journal?.chapters;
  return (
    !!ch &&
    (ch.rides.some((r) => String(r.data?.personIds).split(',').includes(id)) ||
      Object.values(ch.weeks).some((w) => w.pickup?.helper === id && w.pickup.meeting && !w.pickup.done))
  );
}
export function advanceSchoolTrips(ctx: SimCtx) {
  const s = ctx.state,
    k = s.journal?.chapters;
  if (!k) return;
  for (const e of [...k.rides]) {
    if (e.at > ctx.now) continue;
    k.rides.splice(k.rides.indexOf(e), 1);
    if(s.passages)delete s.passages[e.occurrence];
    const d = e.data!,
      p = s.people[e.personId!];
    for (const id of String(d.personIds).split(',')) {
      const q = s.people[id];
      if (!q || q.location.kind !== 'offlot' || q.location.place !== 'errand') continue;
      if (d.leg === 'out') {
        q.location = {
          kind: 'offlot',
          place: 'school',
          lotId: k.school,
          since: ctx.now,
          until: Number(d.until),
        };
        ctx.events.emit({ type: 'person.changed', personId: q.id, what: 'location' });
      } else if (d.leg === 'meet') {
        const b = k.weeks[e.householdId!]?.pickup;
        if (!b || b.done || b.helper !== id) arrive(ctx, q, s.households[q.householdId].homeLotId!);
        else {
          q.location.until = b.at;
          if(s.lots[k.school])beginPost(ctx,q,s.lots[k.school],'pickup');
        }
      } else if(d.leg!=='back')arrive(ctx, q, String(d.lotId));
    }
    if(d.leg==='back'){
      const arrived=String(d.personIds).split(',').map(id=>s.people[id]).filter(q=>q?.location.kind==='offlot'&&q.location.place==='errand')
      const destination=s.lots[String(d.lotId)]
      if(destination){
        for(const q of arrived)leavePost(ctx,q)
        placeResidents(ctx,destination,arrived,true)
      }else for(const q of arrived)arrive(ctx,q,String(d.lotId))
    }
    if (d.leg === 'back' && p) {
      const b = k.weeks[p.householdId]?.pickup;
      if (b?.child === p.id && b.started !== undefined && !b.done) {
        b.done = true;
        const name = s.people[b.helper]?.firstName;
        log(s, p, 'Hämtad av ' + name, 'Collected by ' + name);
      }
      ctx.events.emit({ type: 'school', personId: p.id, what: 'returned' });
      if(!p.isNpc)addFeed(s, ctx.events, 'info', p.firstName + ' came home from school with homework.', p.id);
    }
  }
  for (const w of Object.values(k.weeks)) {
    const b = w.pickup;
    if (!b || b.done || b.started !== undefined || ctx.now < b.at - 30) continue;
    const q = s.people[b.helper],
      p = s.people[b.child];
    if (!q || !p || ctx.now > b.at + 60) {
      cancelPickup(ctx, b);
      if (q && b.meeting) arrive(ctx, q, s.households[q.householdId].homeLotId!);
      continue;
    }
    if (b.meeting) continue;
    if (ctx.now >= b.at && q.location.lotId !== k.school) {
      cancelPickup(ctx, b);
      continue;
    }
    if (p.location.kind !== 'offlot' || p.location.place !== 'school') {
      if (ctx.now >= b.at) cancelPickup(ctx, b);
      continue;
    }
    if (!canMeet(q)||passageFor(s,q.id)) continue;
    if (ctx.now < b.at - 20) {
      if (!b.called && q.location.kind === 'lot' && !q.queue.length) {
        const entry = s.lots[q.location.lotId].entry;
        insertAction(
          ctx,
          q,
          makeAction(ctx, q, { interactionId: 'goHere', target: { kind: 'tile', ...entry } }, 'schedule'),
        );
        b.called = true;
      }
      continue;
    }
    const from = q.location.lotId || b.to;
    b.from = campus(s, ctx.content).id;
    b.meeting = true;
    if (from === b.from) continue;
    if (ctx.now < b.at) ride(ctx, p, [q], from, b.from, 'meet', b.at);
  }
}
