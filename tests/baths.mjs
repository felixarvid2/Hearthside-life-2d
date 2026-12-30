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

const job = () => s.journal.chapters.jobs.find((j) => j.key.startsWith('square.spa'));
const person = (id = lo) => s.people[id];
const suit = (id = lo) => person(id).outfits.current.category;
const enter = () => assert(until(() => !!job()?.started, 180));
const finishSpa = () => {
  assert(until(() => !job()));
  step(1);
};
const appointment = (i) => Object.values(s.people).find((q) => b(q.id)?.t.callCode === 'square.spa' + i);
const attire = [lo, liv].map((id) => suit(id));
run(39, 'spa0');
assert(api.travelFor(s, lo));
await load();
enter();
assert.equal(lot().name, 'Lindvallen');
const pool = job().who;
assert.equal(pool.length, 2);
assert.equal(suit(), 'swim');
assert.equal(suit(liv), 'swim');
assert(person().location.x !== person(liv).location.x);
const energy = person(liv).needs.energy;
await load();
assert.equal(suit(liv), 'swim');
finishSpa();
assert.equal(suit(), attire[0]);
assert(person().location.x < 15 && person(liv).location.z >= 15);
assert.equal(suit(liv), attire[1]);
assert(person(liv).needs.energy > energy);
assert.equal(b(liv).n.spaVisits0, 1);
assert.equal(b(lo).n.spaVisits0, 1);
assert(!go(39, 'spa1', '', liv).ok);
run(39, 'spa1');
enter();
assert.equal(suit(), 'swim');
assert.notEqual(suit(liv), 'swim');
const before = home().funds;
game.cancel(lo, person().queue[0].id);
finishSpa();
assert.equal(suit(), attire[0]);
assert.equal(home().funds, before);
check('shared spring puts both guests into swimwear, cancelled sauna restores their original outfits');
run(39, 'spa2');
const host = appointment(2);
assert(host && host.householdId !== hh);
assert(api.passageFor(s, host.id) || host.location.lotId === lot().id);
assert(!go(39, 'spa3', '0').ok);
await load();
enter();
assert.equal(job().who[1], host.id);
assert.equal(person(host.id).location.x, person().location.x);
assert.equal(person(host.id).location.z + 1, person().location.z);
const provider = s.households[host.householdId],
  balance = provider.funds;
assert.equal(home().funds, before);
await load();
finishSpa();
assert.equal(home().funds, before - 2400);
assert.equal(s.households[host.householdId].funds, balance + 2400);
assert.equal(b(host.id).n.spa2work, 1);
assert(!b(host.id).t.callHost);
assert(b(lo).n.trailUntil > s.clock.minutes);
check('a therapist travels to a reserved table, finishes a paid appointment and goes home');
assert(!go(39, 'spa3', '9').ok);
run(39, 'spa3', '3');
assert(appointment(3));
run(39, 'cancelSpa');
step(2);
assert(!b(lo).t.polish);
assert.equal(home().funds, before - 2400);
run(39, 'spa3', '3');
enter();
assert.equal(job().who.length, 2);
finishSpa();
assert.equal(b(lo).t.polish, '#25afae');
assert.equal(home().funds, before - 4200);
check('choose nail polish and cancel or complete a visit with a manicurist');
for (const i of [4, 5]) {
  const reserve = (person().needs.energy = 46);
  run(39, 'spa' + i);
  enter();
  finishSpa();
  assert(person().needs.energy > reserve + 8);
}
assert.equal(b(lo).n.spa, 5);
check('yoga and meditation occupy separate stations and improve recovery');
await reset();
run(39, 'spa0');
enter();
game.cancel(lo, person().queue[0].id);
step(1);
await load();
step(12);
assert(!job());
for (const id of [lo, liv]) {
  const l = person(id).location;
  assert(l.x < 15 || l.z > 15 || l.z < 11 || l.x > 20);
  assert.equal(suit(id), attire[id === lo ? 0 : 1]);
  assert(!b(id)?.n.spa);
}
check('cancelled group bathing still routes both people to the deck and restores their clothes');
