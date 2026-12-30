import assert from 'node:assert/strict';
import {
  api,
  game,
  s,
  lo,
  liv,
  hh,
  ok,
  db,
  step,
  load,
  home,
  lot,
  reset,
  square,
  b,
  show,
  choice,
  go,
  take,
  run,
  finish,
  check,
  until,
  act,
} from './lib/life.mjs';
const cabs = () => s.journal.taxis[hh];
const coast = () => s.journal.coast;
const trip = () => coast().trips[hh];
const car = () => api.passageFor(s, lo);
const order = (options = {}) =>
  game.manage({ kind: 'taxi', action: 'call', personId: lo, people: [lo, liv], ...options });
const cancel = () => game.manage({ kind: 'taxi', action: 'cancel', personId: lo });
const driver = () => s.passages?.[cabs()?.id];
const at = () => s.people[lo].location;
const fares = () => home().ledger.filter((e) => e.label?.startsWith('Taxi '));
const funds = () => home().funds;
const road = () => Object.values(s.passages).filter((r) => !!r.taxi);

const runs = () => s.schedule.filter((e) => e.data?.taxi);
const waiting = () => !!driver();
const homeId = home().homeLotId;
const stopIds = () => car()?.stops.flatMap((q, i, a) => (i && q.by !== a[i - 1].by ? [q.by] : [])) || [];
const playUntil = (pred, max = 90) => assert(until(pred, max));
const prep = () => {
  s.settings.autoPayBills = false;
  s.settings.weather = false;
  for (const u of Object.values(s.people)) u.career = null;
};
prep();
const before = funds();
assert(!order({ cottage: 0, people: [liv] }).ok);
assert(!order({ cottage: 0, nights: 9 }).ok);
assert(!order({ cottage: 1, people: [lo, lo] }).ok);
assert(!order({ cottage: 1, people: [lo, liv], personId: liv }).ok);
assert(!order({ lot: homeId }).ok);
assert.equal(coast().lots.length, 0);
assert.equal(funds(), before);
ok(order({ cottage: 0, nights: 1 }));
assert.equal(cabs().stage, 'call');
assert(!order({ cottage: 1 }).ok);
assert.equal(funds(), before - trip().paid * 100);
await load();
assert.equal(cabs().stage, 'call');
playUntil(waiting);
assert.equal(driver().people.length, 0);
assert.equal(driver().taxi, cabs().code);
assert(api.validPassage(driver()));
assert(api.distance(driver().stops) > 6);
await load();
ok(cancel());
assert(!cabs() && !trip());
assert.equal(funds(), before);
assert(!cancel().ok);
step(14);
assert.equal(at().lotId, homeId);
assert(!runs().length);
check('call and cab arrival survive saving, cancellation before pickup refunds the exact deposit once');

ok(order({ cottage: 1, nights: 1 }));
const total = (cabs().fare + trip().paid) * 100;
const cabin = trip().lot;
playUntil(waiting);
const arriving = structuredClone(driver());
playUntil(() => !!car());
assert.equal(car().taxi, arriving.taxi);
assert.deepEqual(car().people, [lo, liv]);
assert(api.validPassage(car()));
assert.deepEqual(stopIds(), [api.CAR, api.FERRY, api.CAR, api.WALKING]);
const projected = car().stops.findIndex((v) => api.vehicle(v.by));
const stepIn = car().stops[projected - 1];
assert(stepIn.at >= arriving.stops.at(-2).at);
assert(Math.hypot(stepIn.x - arriving.stops.at(-1).x, stepIn.z - arriving.stops.at(-1).z) < 0.001);
assert.equal(fares().length, 1);
assert.equal(funds(), before - total);
assert(!cancel().ok);
playUntil(() => api.sample(car().stops, s.clock.minutes).by === api.FERRY, 45);
const progress = structuredClone(car());
await load();
assert.deepEqual(car(), progress);
assert.equal(fares().length, 1);
playUntil(() => !car());
assert.equal(road().filter((v) => v.people.length > 0).length, 0);
assert.equal(at().lotId, cabin);
assert.equal(s.people[liv].location.lotId, cabin);
assert(trip().aboard);
check(
  'same taxi picks up at the kerb, crosses by car ferry, unloads on the island, and does not recharge after a save',
);
ok(order({ lot: homeId }));
playUntil(() => !!car());
assert.deepEqual(stopIds(), [api.CAR, api.FERRY, api.CAR, api.WALKING]);
assert(!trip());
playUntil(() => !car());
assert.equal(at().lotId, homeId);
assert.equal(s.people[liv].location.lotId, homeId);
assert.equal(fares().length, 2);
step(35);
assert.equal(road().length, 0);
check('the holiday party can take a cab back from the island without waiting for the scheduled return');

await reset();
prep();
const park = Object.values(s.lots).find((l) => l.venueType === 'park')?.id;
assert(park);
ok(order({ lot: park }));
playUntil(() => !!car());
assert.deepEqual(stopIds(), [api.CAR, api.WALKING]);
assert(!trip());
await load();
playUntil(() => !car());
assert.equal(at().lotId, park);
assert.equal(fares().length, 1);
check('town taxis use real lanes without resorting to an island booking');
await reset();
prep();
const reserve = (action, args = {}) => game.manage({ kind: 'coast', action, personId: lo, ...args });
ok(reserve('create'));
const start = Math.floor(s.clock.minutes / 1440) * 1440 + 540;
ok(reserve('reserve', { choice: 0, people: [lo, liv], start, back: start + 420 }));
const t = trip().lot;
const balance = funds();
ok(order({ lot: t }));
step(5);
assert.equal(cabs().stage, 'reserved');
assert(!reserve('cancel').ok);
ok(cancel());
assert.equal(funds(), balance);
assert(!trip().aboard);
ok(order({ lot: t }));
step(16);
await load();
playUntil(() => !!car(), 90);
assert(s.clock.minutes > start);
assert(car().taxi);
assert.equal(runs().length, 1);
playUntil(() => !car());
assert.equal(at().lotId, t);
assert.equal(fares().length, 1);
step(start + 420 - s.clock.minutes);
playUntil(() => at().kind === 'lot' && at().lotId === homeId);
assert.equal(fares().length, 1);
check('a pre-booked holiday shares one departure with the driver and keeps the ordinary trip home');
await reset();
prep();
s.clock.minutes = 480;
const initial = funds();
assert(!order({ cottage: 0 }).ok);
assert.equal(coast().lots.length, 0);
assert.equal(funds(), initial);
assert(!cabs());
home().funds = 100;
assert(!order({ cottage: 0, people: [lo] }).ok);
assert(!order({ lot: park }).ok);
check('school, adult accompaniment and budget limits precede reservations and payment');

for (const action of ['cancel party', 'cancel one seat', 'board']) {
  await reset();
  prep();
  const start = funds();
  ok(order({ cottage: 0 }));
  const total = (cabs().fare + trip().paid) * 100;
  playUntil(
    () => cabs()?.stage === 'boarding' && at().kind === 'offlot' && s.people[liv].location.kind === 'lot',
  );
  const mark = at().boarding;
  assert.equal(mark.lotId, homeId);
  assert(!trip().aboard);
  assert(!fares().length);
  await load();
  assert.equal(cabs().stage, 'boarding');
  if (action === 'board') {
    playUntil(() => !!car());
    assert.equal(fares().length, 1);
    assert.equal(funds(), start - total);
    assert.deepEqual(car().people, [lo, liv]);
    check('a save with only one person at the car resumes one group reservation and payment');
    continue;
  }
  if (action === 'cancel party') ok(cancel());
  else game.cancel(liv, s.people[liv].queue.find((a) => a.data?.trip === cabs().occurrence).id);
  step(2);
  assert.equal(at().kind, 'lot');
  assert.equal(at().lotId, homeId);
  assert.equal(s.people[liv].location.kind, 'lot');
  assert.equal(s.people[liv].location.lotId, homeId);
  assert(!runs().length && !trip() && !cabs() && !car());
  assert.equal(funds(), start);
  assert.equal(fares().length, 0);
  await load();
  step(20);
  assert(!road().length);
  assert.equal(at().lotId, homeId);
  check(action + ' before the car leaves returns everybody to the same address with no new charge');
}
