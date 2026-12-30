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

const owner = Object.values(s.people).find(
  (p) => p.householdId !== hh && p.lifeStage === 'adult' && p.location.kind === 'lot',
);
const house = owner.householdId,
  original = s.households[house].homeLotId;
const patient = () => api.companion(s, house, 0);
const vehicle = () => s.passages?.[patient()?.bound];
const jobs = () => s.journal.chapters.jobs;
run(19, 'clinic');
ok(game.switchHousehold(house));
ok(act('pet', 'Luna', 0, 1, owner.id));
s.journal.years[house].pets[0].health = 47;
run(19, 'refer0', hh, owner.id);
ok(game.switchHousehold(hh));
const office = home().homeLotId;
run(19, 'intake', house + '.0');
assert(until(vehicle, 4));
assert.equal(vehicle().from, original);
assert.equal(vehicle().to, office);
step(1);
await load();
assert(vehicle());
assert(until(() => !vehicle(), 75));
assert.equal(patient().lotId, office);
run(19, 'exam');
assert(until(() => jobs()[0]?.started));
const here = s.people[lo].location;
assert.equal(patient().level, here.level);
assert(Math.hypot(patient().x - here.x, patient().z - here.z) < 1.78);
assert(until(() => b(lo).n.case19 === 2, 45));
step(30);
assert.equal(patient().task, 'wait');
assert(!vehicle());
await load();
assert.equal(api.boarding(s, patient()).site, office);
run(19, 'diagnose', '1');
finish(19, 'prepare');
assert(!vehicle());
run(19, 'resolve');
assert(until(() => jobs()[0]?.started));
step(12);
await load();
assert(until(vehicle, 65));
assert.equal(vehicle().from, office);
assert.equal(vehicle().to, original);
assert(until(() => !vehicle(), 65));
assert.equal(patient().lotId, original);
assert.equal(s.journal.years[house].pets[0].health, 100);
for (const [id, n] of [
  [hh, 6500],
  [house, -6500],
])
  assert.deepEqual(
    s.households[id].ledger.filter((e) => e.label === 'Vet · Luna').map((e) => e.amount),
    [n],
  );
check(
  'clinic transfer, shared exam, stay through diagnosis, treatment after reload, one invoice and trip home',
);
