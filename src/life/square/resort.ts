import type { Person } from '../../core/types';
import { type LifeContext, fail, ok } from '../shared';
import { atVenue } from '../venueContext';
import { type View, type Entry, book, log } from './model';
import { free } from '../chapter';
import { travelFor } from '../../sim/city/connections';
import { prepareSite } from './district';
import { runSquare } from './index';

export const reserved = (u: Entry) => u.t.afterTrip;
export function cancelOuting(u: Entry) {
  delete u.t.afterTrip;
  delete u.t.afterParty;
  delete u.t.afterLot;
  delete u.t.afterValue;
  delete u.n.afterWhen;
  delete u.n.afterStep;
}
export function planTrip(
  c: LifeContext,
  v: View,
  site: number,
  key: string,
  value: string,
  guests: Person[],
) {
  const { s, u } = v;
  const where = prepareSite(c, site);
  const next = guests.map((g) => g.id);
  if (guests.some((g) => !free(s, g) || reserved(book(v.x, g.id))) || where === v.lot.id)
    return fail('Check the group.');
  const r = c.sim.travel(next, where);
  if (!r.ok) return r;
  u.t.afterTrip = key;
  u.t.afterParty = next.join(',');
  u.t.afterLot = where;
  u.t.afterValue = value;
  u.n.afterWhen = Math.ceil(s.clock.minutes) + 300;
  u.n.afterStep = v.step;
  return ok;
}
export function outingQueue(c: LifeContext) {
  const { s } = c,
    x = s.journal!.square;
  for (const p of Object.values(s.people)) {
    const u = x.books[p.id];
    if (!u || !reserved(u)) continue;
    const { afterTrip: key, afterParty, afterLot, afterValue } = u.t;
    const { afterWhen, afterStep } = u.n;
    const group = afterParty?.split(',') || [];
    if (
      !s.lots[afterLot] ||
      group[0] !== p.id ||
      group.some((id) => s.people[id]?.householdId !== p.householdId) ||
      !(afterWhen > s.clock.minutes) ||
      !allowed(afterStep, key, x.books.town?.t, afterLot)
    ) {
      cancelOuting(u);
      continue;
    }
    if (group.some((id) => travelFor(s, id))) continue;
    if (group.some((id) => s.people[id].location.lotId !== afterLot)) {
      cancelOuting(u);
      continue;
    }
    const here = atVenue(c, p.householdId, afterLot);
    if (!group.every((id) => free(here.s, s.people[id]))) continue;
    cancelOuting(u);
    const result = runSquare(
      here,
      { kind: 'square', step: afterStep, personId: p.id, key, value: afterValue },
      false,
      undefined,
      undefined,
      group,
    );
    if (!result.ok) log(s, p.householdId, p.firstName, result.reason);
  }
}
function allowed(n: number, k: string, t: Record<string, string> | undefined, lot: string) {
  if (n === 41)
    return (
      (lot === t?.site2 && /^(dig[1-3]?|study[1-3])$/.test(k)) ||
      (lot === t?.site0 && /^offer\.\d{1,2}$/.test(k))
    );
  return n === 39 && lot === t?.site1 && /^(peak|spa[0-5])$/.test(k);
}
export function outingPanel(v: View) {
  const { u, show, act, s } = v;
  if (!reserved(u)) return;
  show(
    '→ ' +
      (s.lots[u.t.afterLot]?.name || '') +
      ' · ' +
      (u.t.afterParty || '')
        .split(',')
        .map((id) => s.people[id]?.firstName)
        .join(' · '),
  );
  act('skipOuting', 'Avboka aktiviteten|Cancel activity', () => cancelOuting(u));
}
