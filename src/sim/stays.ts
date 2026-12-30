import {neighbourTrip,livesHere} from './city/residents';
import {passageFor} from './city/connections';
import type { SimCtx } from './context';
import { entrySpots, takeOffLot, placeOnLot } from './places';
import { applyRelDelta } from './relationships';
import { schoolOut } from './schoolTravel';
import { schoolDayOn } from './school';

/** Change only the child's current location. Household membership, funds and school stay put. */
export function syncGuests(ctx: SimCtx) {
  const { state: s, now } = ctx,
    f = s.journal?.family;
  // The tenant's second address still exists while the player is away.
  for(const [id,tenant] of Object.entries(s.journal?.evening.legacy.flats??{})){
    const who=s.people[tenant.payer],target=s.households[id]?.homeLotId;
    if(!target||!who?.isNpc||who.location.lotId===target||!livesHere(s,who))continue;
    const loc=who.location;
    if(loc.kind==='lot')neighbourTrip(ctx,who,loc.lotId,target,'visiting',loc);
  }
  if (!f?.stays.length) return;
  for (const x of [...f.stays]) {
    if (now < x.start) continue;
    const p = s.people[x.child],
      host = s.households[x.host],
      l = s.lots[host?.homeLotId || ''];
    if (
      !p ||
      !l ||
      (!x.daycare && !l.objects[x.bed]) ||
      !['child', 'teen'].includes(p.lifeStage) ||
      !s.people[x.helper] ||
      host.id === p.householdId
    ) {
      x.weekly = false;
      x.end = now;
    }
    const done = now >= x.end;
    if (done) {
      if (x.weekly) {
        x.start += 10080;
        x.end += 10080;
      } else f.stays.splice(f.stays.indexOf(x), 1);
      if (!x.here) continue;
      x.here = false;
      if (
        p &&
        x.prior !== undefined &&
        p.outfits.current.category === 'everyday' &&
        p.outfits.outfits.everyday[x.prior]
      ) {
        p.outfits.current.index = x.prior;
        ctx.events.emit({ type: 'person.changed', personId: p.id, what: 'outfit' });
      }
      delete x.prior;
    }
    if (!p) continue;
    const pos = p.location;
    if(s.journal?.chapters?.rides.some(r=>r.personId===p.id))continue;
    if (passageFor(s,p.id))continue;
    if (pos.kind === 'offlot' && (pos.transit || pos.place === 'school' || pos.place === 'work')) continue;
    const target = done ? s.lots[s.households[p.householdId]?.homeLotId || ''] : l;
    if (!target) continue;
    if (!done && !x.here) {
      x.here = true;
      if (
        x.outfit !== undefined &&
        p.outfits.current.category === 'everyday' &&
        p.outfits.outfits.everyday[x.outfit]
      ) {
        x.prior = p.outfits.current.index;
        p.outfits.current.index = x.outfit;
        ctx.events.emit({ type: 'person.changed', personId: p.id, what: 'outfit' });
      }
      applyRelDelta(s, p.id, x.helper, { trust: 2, friendship: 3 }, now);
    }
    if (!done && p.isNpc) {
      const w = schoolDayOn(ctx.content, p, Math.floor(now / 1440));
      if (w && now >= w.start - 20 && now < w.end) {
        takeOffLot(ctx, p, { kind: 'offlot', place: 'school', since: now, lotId: target.id, until: w.end });
        if(s.journal?.chapters)schoolOut(ctx,p,w,target.id);
        continue;
      }
    }
    if (pos.lotId === target.id && pos.kind === 'lot') continue;
    if(pos.kind==='lot'&&neighbourTrip(ctx,p,pos.lotId,target.id,done?'home':'visiting',pos))continue;
    takeOffLot(ctx, p, { kind: 'offlot', place: 'home', lotId: target.id, since: now, until: null });
    placeOnLot(ctx, p, target, entrySpots(ctx, target, 1)[0]!);
  }
}
