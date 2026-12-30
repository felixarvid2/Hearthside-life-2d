import type { Person, Lot } from '../../core/types';
import { placeOnLot } from '../places';
import { workplace } from '../../world/city/employers';
import { type Mark } from '../../world/city/body';
import { passenger } from '../../world/city/itinerary';
import { type SimCtx, setAnim } from '../context';
import { planPassage, attach, passageFor, clearJourney } from './connections';
import { placeResidents, streetMode } from './residents';
import { leavePost } from './duty';
import type { ShiftWindow } from '../careers';
import { walkInTile } from '../travel';
import { insertAction, makeAction } from '../queue';

export function commute(ctx: SimCtx, p: Person, shift: ShiftWindow, from?: string, exact?: Mark) {
  const s = ctx.state,
    sh = p.career?.shift;
  if (!sh) return;
  const to = workplace(s, ctx.content, shift.career.id).id;
  const start = ctx.now;
  p.location = { kind: 'offlot', place: 'work', lotId: to, origin: from, since: start, until: shift.end };
  if (!from || to === from) {
    sh.status = 'atWork';
    return;
  }
  const mode = streetMode(s, p, from, to);
  const duration = [16, 12, 10, 9, 24][mode] ?? 16;
  const trip = planPassage(ctx, {
    id: 'work:' + p.id + ':' + start,
    from,
    to,
    start,
    mode,
    end: start + duration,
    people: [p.id],
    purpose: 'job',
    publicUntil: Math.max(start + duration, shift.start),
    exact,
    strict: true,
  });
  if (!trip) {
    sh.status = 'atWork';
    return;
  }
  sh.status = 'commuting';
  sh.lateMinutes = Math.max(0, trip.end - shift.start);
  attach(s, trip);
}
export function reachHome(ctx: SimCtx, p: Person, lot: Lot) {
  placeResidents(ctx, lot, [p], true);
  ctx.events.emit({ type: 'career', personId: p.id, what: 'returned' });
  const t = walkInTile(ctx, p);
  if (t && !p.queue.length)
    insertAction(
      ctx,
      p,
      makeAction(
        ctx,
        p,
        {
          interactionId: 'goHere',
          target: { kind: 'tile', x: t.x, z: t.z, level: t.level ?? lot.entry.level, at: t.at },
        },
        'schedule',
      ),
    );
}
export function commuteHome(ctx: SimCtx, p: Person) {
  const s = ctx.state,
    home = s.households[p.householdId]?.homeLotId;
  const lot = home ? s.lots[home] : undefined;
  const post = leavePost(ctx, p);
  const ride = passageFor(s, p.id);
  const held = ride?.waitingExit?.marks[p.id];
  if (ride && held && lot && ride.from === lot.id) {
    clearJourney(s, p.id);
    placeOnLot(ctx, p, lot, { ...held, facing: 0 });
    const actual = p.location;
    if (actual.kind === 'lot') {
      actual.level = held.level;
      actual.rise = held.rise;
    }
    return;
  }
  const returning = ride && !held ? passenger(ride, ctx.now, ride.people.indexOf(p.id)) : undefined;
  const from = (held ? ride?.from : ride?.to) ?? post?.lotId ?? p.location.lotId;
  const exact = held ?? post ?? (p.location.kind === 'lot' ? p.location : undefined);
  clearJourney(s, p.id);
  if (!lot) {
    p.location = { kind: 'offlot', place: 'home', since: ctx.now, until: null };
    return;
  }
  if (!from || from === lot.id || !s.lots[from]) {
    reachHome(ctx, p, lot);
    return;
  }
  const mode = streetMode(s, p, from, lot.id);
  const travel = planPassage(ctx, {
    id: 'home:' + p.id + ':' + ctx.now,
    people: [p.id],
    from,
    to: lot.id,
    start: ctx.now,
    exact,
    origin: returning,
    mode,
    purpose: 'return',
    publicUntil: ctx.now + 40,
    fast: true,
  });
  if (!travel) {
    reachHome(ctx, p, lot);
    return;
  }
  p.location = { kind: 'offlot', place: 'errand', lotId: lot.id, since: ctx.now, until: travel.end };
  setAnim(p, 'walk', ctx.now);
  attach(s, travel);
  ctx.events.emit({ type: 'person.changed', personId: p.id, what: 'location' });
}
