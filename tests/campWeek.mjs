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

s.clock.minutes = 420;
const onTrip = (key, value = '') => run(37, key, value);
const parks = () => Object.values(s.lots);
const first = parks().find((l) => l.venueType === 'park').id;
const second = parks().find((l) => l.venueType === 'gym').id;
const q = () => [s.people[lo], s.people[liv]];
const skip = (minute) => {
  s.clock.minutes = minute - 1;
  step(1);
};
const arrive = (where) => {
  assert(
    until(
      () =>
        q().every((p) => p.location.kind === 'lot' && p.location.lotId === where && !api.travelFor(s, p.id)),
      160,
    ),
  );
  assert.equal(lot().id, where);
};
onTrip('site', first);
assert(!go(37, 'camper.' + lo).ok);
assert(!go(37, 'camper.' + liv).ok);
onTrip('leader', lo);
onTrip('program12', 'songs');
onTrip('program18.0', 'toast');
onTrip('campDay', '1');
onTrip('stopover', second);
onTrip('program12.1', 'print');
onTrip('once', '1');
const day = b().n.nextCamp,
  stamp = day * 1440;
assert.equal(day, 5);
const plan = (d) => api.agenda(s, db, day + d).filter((z) => z.label?.startsWith('⛺'));
assert.deepEqual(
  plan(0).map((z) => z.start - stamp),
  [600, 720, 1080],
);
assert.deepEqual(
  plan(1).map((z) => z.start - stamp - 1440),
  [435, 720, 960],
);
assert(!plan(7).length);
assert(!go(37, 'campDay', '14').ok);
skip(stamp + 600);
assert.equal(b().n.hired, 1);
assert.deepEqual(
  home()
    .ledger.filter((e) => e.label === 'Tent hire')
    .map((e) => e.amount),
  [-1000],
);
assert(!go(37, 'duration', '4').ok);
assert(!go(37, 'site', second).ok);
arrive(first);
assert.deepEqual(api.tentSites(b())[0].people, [lo, liv]);
skip(stamp + 720);
step(62);
assert.equal(b(lo).n['music34.0'], 1);
assert.equal(b(liv).n['music34.0'], 1);
check('skip school conflicts, calculate the actual fee and start sessions at the first stop');
skip(stamp + 1080);
step(60);
for (const person of q()) {
  assert(person.needs.hunger > 94);
  person.needs.energy = 12;
}
skip(stamp + 1320);
assert(until(() => q().every((p) => p.location.posture === 'lying')));
assert(q().every((p) => p.queue[0].data.chapter === 'outing.rest'));
await load();
assert.equal(api.tentSites(b()).length, 1);
step(454);
assert(q().every((p) => p.needs.energy > 93 && !p.queue.some((a) => a.data.chapter === 'outing.rest')));
check('marshmallows and a shared two-person tent, with sleep through reload and wake-up before departure');
const day2 = stamp + 1440;
skip(day2 + 435);
assert(api.travelFor(s, lo));
await load();
arrive(second);
assert.equal(b().t.campPlace, second);
skip(day2 + 720);
step(61);
assert.equal(b(lo).n.print, 1);
assert.equal(b(liv).n.print, 1);
skip(day2 + 960);
arrive(home().homeLotId);
assert(!b().n.trip && !b().n.campBack);
assert(!api.tentSites(b()).length);
assert.equal(b().t.site, first);
assert.equal(b().t['stop.1'], second);
assert(s.people[lo].memories.some((m) => m.text.startsWith('⛺') && m.text.includes('Naturtryck')));
check('save between addresses, a new stop on day two, real homeward route and reusable trip details');
await reset();
s.clock.minutes = 420;
onTrip('site', first);
onTrip('duration', '14');
onTrip('campDay', '13');
onTrip('stopover', second);
onTrip('program12.13', 'cards');
onTrip('program15.13', 'stretch');
onTrip('allDays');
assert.equal(api.dayPlan(b(), 2).find((a) => a.slot === 12).event[0], 'cards');
assert(!go(37, 'slot15.13', '12').ok);
onTrip('duration', '1');
onTrip('schedule', '5');
const start = b().n.nextCamp * 1440;
assert.equal(api.dayPlan(b(), 0).filter((m) => m.possible).length, 2);
skip(start + 600);
assert(!b().n.hired);
arrive(first);
await load();
onTrip('early');
arrive(home().homeLotId);
assert(!b().n.campBack);
assert.equal(b().n.trip, 1);
onTrip('stop');
assert(!b().n.trip);
onTrip('annually', '5');
assert.equal(b().n.trip, 3);
const yearly = b().n.nextCamp;
assert(api.agenda(s, db, yearly + 4 * (s.settings.seasonDays || 7)).some((q) => q.label?.startsWith('⛺')));
check('a fortnight planner, copy days, day trips, early arrivals home and cancellation of future dates');
