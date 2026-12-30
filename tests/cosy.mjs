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
const p = () => s.people[lo],
  companionId = Object.values(s.people).find((u) => u.firstName === 'Henrik').id,
  q = () => s.people[companionId];
const yr = () => s.journal.years[hh],
  partnerKey = [lo, companionId].sort().join('|');
const bed = Object.values(lot().objects).find((o) => o.defId.startsWith('bed-double')).id;
const single = Object.values(lot().objects).find((o) => o.defId.startsWith('bed-single')).id;
const love = (action = 'cuddle', names = '', id = lo, object = bed) =>
  game.manage({ kind: 'cosy', personId: id, action, bed: object, names });
function bond(visit = false) {
  q().romance = { interestedIn: ['any'], open: true };
  p().career = q().career = null;
  for (const [k, a] of Object.entries(s.bonds))
    if ((a.a === companionId || a.b === companionId) && ['partner', 'spouse', 'engaged'].includes(a.status))
      delete s.bonds[k];
  s.bonds[partnerKey] = {
    a: [lo, companionId].sort()[0],
    b: [lo, companionId].sort()[1],
    status: 'partner',
    familyAtoB: 'none',
    since: 480,
  };
  if (!visit) q().location = { ...p().location, x: p().location.x - 1 };
}
const together = () => s.journal.chapters.jobs.find((j) => j.key === 'couple');

assert(!love().ok);
bond();
assert(!love('tryBaby', '', liv).ok);
assert(!love('cuddle', '', lo, single).ok);
assert(!love('tryBaby', 'Kim, Kim').ok);
q().lifeStage = 'teen';
assert(!love().ok);
q().lifeStage = 'adult';
q().romance.open = false;
assert(!love().ok);
q().romance.open = true;
s.journal.arc.people[companionId] = { score: { bound1: 1 }, choice: {} };
assert(!love().ok);
s.journal.arc.people[companionId].score.bound1 = 0;
ok(love('cuddle'));
assert(!love('tryBaby').ok);
assert(until(() => !!together()?.started, 35));
assert([p(), q()].every((a) => a.location.posture === 'lying'));
assert.notEqual(p().queue[0].data.useSlot, q().queue[0].data.useSlot);
const reservations = () =>
  game.sim.nav
    .slotsOf(lot().id, bed)
    .filter((a) => a.kind === 'sleep')
    .map((a) => game.sim.cafeSeatFree(a, ''));
assert.deepEqual(reservations(), [false, false]);
step(4);
await load();
assert.deepEqual(reservations(), [false, false]);
assert(until(() => !yr().couple, 45));
assert.deepEqual(reservations(), [true, true]);
assert(!yr().expected && !api.expectingTest(s, p()));
check(
  'both adults, partner and boundaries required, both halves of a double bed reserved and released across load',
);
await reset();
bond();
ok(love('tryBaby', 'Kim'));
assert(until(() => together()?.started, 35));
step(7);
game.cancel(q().id, q().queue[0].id);
step(4);
assert(!together() && !yr().couple && !yr().expected && !api.expectingTest(s, p()));
assert([p(), q()].every((u) => u.location.posture !== 'lying'));
check('either partner can interrupt without completing the attempt or starting a cooldown');
await reset();
bond();
ok(love('tryBaby', 'Kim'));
assert(until(() => !yr().couple));
assert(!yr().expected);
assert.equal(s.journal.arc.people[lo].choice.test, 'negative');
assert(api.expectingTest(s, p()) > 710);
assert(!love('tryBaby', 'Kim').ok);
await load();
assert(!love('tryBaby', 'Kim').ok);
check('failed attempt respects the same 12-hour cooldown after reloading');
await reset();
bond(true);
s.clock.minutes += 122;
ok(love('tryBaby', 'Kim, Tor'));
assert.equal(yr().couple.phase, 'approach');
assert(Object.values(s.passages).some((r) => r.to === lot().id && r.people.includes(q().id)));
step(2);
await load();
assert(until(() => !!together()?.started));
assert(!yr().expected);
step(20);
assert(!yr().expected);
await load();
assert(until(() => !yr().couple, 20));
assert.equal(yr().expected?.name, 'Kim');
assert.equal(yr().expected.other, q().id);
assert.equal(s.journal.arc.homes[hh].choice.more, 'Tor');
assert.equal(yr().expected.due - s.clock.minutes, 4320);
check('visiting partner travels, both meet in the bed, test after completion and not before');
delete s.bonds[partnerKey];
await load();
s.clock.minutes = yr().expected.due - 1;
step(6);
const babies = home()
  .memberIds.map((id) => s.people[id])
  .filter((p) => p.lifeStage === 'baby');
assert.equal(babies.length, 2);
assert.deepEqual(
  babies.map((u) => u.firstName),
  ['Kim', 'Tor'],
);
for (const u of babies) assert.deepEqual(new Set(u.parentIds), new Set([lo, companionId]));
assert(!yr().expected);
check('twins keep their original family links through separation and a three-day pregnancy');
