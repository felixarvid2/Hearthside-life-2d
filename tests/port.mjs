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

function staff(i) {
  return api.guild(s, i);
}
async function sail() {
  run(50, 'magic');
  run(56, 'sail');
  const target = b('town').t.harbour;
  assert(
    until(
      () =>
        Object.values(s.passages || {}).some(
          (r) => r.to === target && r.people.includes(lo) && r.stops.some((q) => q.by === 4),
        ),
      45,
    ),
  );
  await load();
  assert(until(() => s.activeLotId === target, 75));
  assert(
    until(
      () =>
        [0, 1, 2].every(
          (i) =>
            staff(i)?.location.kind === 'lot' &&
            staff(i).location.lotId === target &&
            staff(i).queue[0]?.data.portDuty,
        ),
      65,
    ),
  );
  for (const i of [0, 1, 2]) assert.equal(s.households[staff(i).householdId].homeLotId, b('town').t.portHome);
}
await sail();
const shift = [0, 1, 2].map((i) => staff(i).id);
run(56, 'clue');
step(12);
await load();
step(60);
assert.equal(b().n.mystery, 1);
finish(56, 'clue');
assert.equal(b().n.mystery, 2);
const fish = staff(2).id;
run(56, 'clue');
const job = s.journal.chapters.jobs.find((j) => j.key === 'square.clue');
assert(job.who.includes(fish));
step(64);
assert.equal(b().t.solution, '🎣');
assert(!go(56, 'prism').ok);
run(56, 'ring.0');
await load();
assert.deepEqual(api.lenses(b()), [1, 1, 0]);
const keys = api.beaconPattern(s, b());
for (let i = 0; i < 3; i++) {
  const turns = (keys[i] - api.lenses(b())[i] + 4) % 4;
  for (let k = 0; k < turns; k++) run(56, 'ring.' + i);
}
assert.deepEqual(api.lenses(b()), keys);
run(56, 'prism');
step(16);
await load();
step(63);
assert.equal(b().n.mystery, 4);
assert.equal(b('town').t.keeper, lo);
assert.equal(b().n.sun, 1);
assert(b('town').n.beacon);
assert(!b(lo).n.wish);
for (const who of shift) assert.equal(b(who).n.relief, 1);
check(
  'real ferry with residents commuting from their own house, testimony and three lenses persist across saves',
);
run(56, 'return');
assert(until(() => s.activeLotId === home().homeLotId, 86));
await load();
run(58, 'sail');
assert(until(() => s.activeLotId === b('town').t.harbour, 90));
step(10);
assert.deepEqual(
  [0, 1, 2].map((i) => staff(i).id),
  shift,
);
run(58, 'side', '☀');
finish(58, 'quest');
finish(58, 'quest');
finish(58, 'quest');
assert.equal(b().n.sun, 4);
assert.equal(b(lo).n.quest, 3);
run(58, 'crate.0');
step(11);
await load();
step(48);
assert.equal(api.harvestList(s, hh).at(-1).amount, 3);
assert(!go(58, 'crate.0').ok);
finish(58, 'market.0');
assert.equal(api.harvestList(s, hh).at(-1).amount, 2);
assert.equal(b().n['cargo.0'], 1);
check('permanent guild family, reputation, daily basket and real crop inventory after return');
await reset();
await sail();
finish(56, 'tale.1');
finish(56, 'tale.2');
finish(56, 'clue');
finish(56, 'clue');
finish(56, 'statements');
finish(56, 'clue');
assert.equal(b().t.solution, '☀☽');
assert.equal(b().n.mystery, 4);
run(56, 'wishType', '2');
run(56, 'well');
step(10);
await load();
step(55);
assert.equal(b(lo).n.wish, 1);
assert([4, 5].includes(b(lo).n.wishResult));
run(56, 'magic');
assert(!go(56, 'well').ok);
assert(!go(56, 'clue').ok);
run(56, 'return');
assert(until(() => s.activeLotId === home().homeLotId, 86));
check('compare independent statements and finish with no wish, then visit the well and switch fantasy off');
