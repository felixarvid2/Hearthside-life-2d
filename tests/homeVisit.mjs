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

ok(act('pet', 'Greta', 2, 1));
const pet = () => api.companion(s, hh, 0),
  file = () => s.journal.years[hh].pets[0];
file().health = 18;
ok(act('vet'));
const who = Object.keys(square().books).find((i) => b(i).t.callHost === lo);
assert(who);
const doc = () => s.people[who],
  ride = () => api.passageFor(s, who),
  visiting = () => s.journal.chapters.jobs.find((j) => j.key === 'pet.exam');
const payments = (id) =>
  s.households[id].ledger.filter((e) => e.label === 'Veterinarian').map((e) => e.amount);
assert(ride());
assert(!act('vet').ok);
assert(!act('wash').ok);
step(0.5);
await load();
assert(ride());
assert.equal(ride().to, home().homeLotId);
assert(!visiting());
assert(
  until(() => visiting()?.started, 120),
  'professional did not arrive',
);
assert.equal(doc().location.lotId, home().homeLotId);
assert(visiting().who.includes(who));
assert.equal(file().health, 18);
assert.equal(pet().task, 'exam');
assert.deepEqual(payments(hh), []);
step(7);
await load();
assert(until(() => file().health === 100, 30));
assert.deepEqual(payments(hh), [-2500]);
assert.deepEqual(payments(doc().householdId), [2500]);
assert(until(ride, 10));
assert.equal(ride().to, s.households[doc().householdId].homeLotId);
assert(until(() => !ride()));
assert.equal(doc().location.kind, 'lot');
assert.equal(doc().location.lotId, s.households[doc().householdId].homeLotId);
check(
  'mobile vet drives over, joins the owner for a treatment, handles reload twice, earns the fee and travels home',
);
await reset();
ok(act('pet', 'Freja', 0, 0));
file().health = 27;
ok(act('vet'));
step(1);
ok(act('cancelVet'));
await load();
step(80);
assert.equal(file().health, 27);
assert.deepEqual(payments(hh), []);
assert(!visiting());
check('turn back a travelling professional without a phantom treatment or invoice');
