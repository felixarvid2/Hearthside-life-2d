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

run(53, 'magic');
finish(53, 'form2');
run(53, 'rhythm', '7');
const today = 5 * 1440;
assert.equal(api.nightHours(s, s.people[lo]), 7);
assert.equal(api.nightHours(s, s.people[liv]), undefined);
assert.equal(api.daylightRest(s, db, s.people[lo], 7, 7), undefined);
s.people[lo].career = null;
const week = api.week(s);
week.pickup = { child: liv, helper: lo, at: today + 840, end: today + 950, from: 'school', to: lot().id };
let rest = api.daylightRest(s, db, s.people[lo], 5, 7);
assert(rest && rest.wake - rest.bed === 450 && rest.wake <= week.pickup.at - 45);
week.pickup.done = true;
assert.equal(api.daylightRest(s, db, s.people[lo], 5, 7).bed, today + 420);
delete week.pickup;
s.clock.minutes = today + 19 * 60;
run(53, 'wolf');
assert.equal(b(lo).n.changed, 0);
step(61);
assert.equal(b(lo).n.autoHowl, 1);
s.settings.autonomy = true;
assert(
  until(
    () => s.people[lo].queue[0]?.interactionId === 'sleep' && s.people[lo].queue[0].phase === 'perform',
    770,
  ),
);
const first = s.clock.minutes;
assert(first % 1440 >= 387 && first % 1440 < 490);
assert.equal(b(lo).n.changed, 0);
await load();
assert(until(() => s.people[lo].queue[0]?.interactionId !== 'sleep', 493));
assert(s.clock.minutes - first >= 418 && s.clock.minutes - first <= 482);
run(53, 'magic');
assert.equal(api.nightHours(s, s.people[lo]), undefined);
check('optional 7½ h daylight sleep in simulation, pickup, shift conflicts, children, full moon, reload');
await reset();
run(53, 'magic');
finish(53, 'form1');
run(53, 'hue', '5');
const adopted = game.sim.adopt(lo, { stage: 'baby', firstName: 'Val', sex: 'girl' });
ok(adopted);
assert.equal(b(adopted.personId)?.t.form, undefined);
const q = Object.values(s.people).find(
  (q) => q.householdId !== hh && ['youngAdult', 'adult'].includes(q.lifeStage),
);
function enable(q, form, hue) {
  const x = s.journal.square.books;
  const house = (x[q.householdId] ??= { n: {}, t: {} });
  house.n.magic = 1;
  const book = (x[q.id] ??= { n: {}, t: {} });
  api.changeForm(book, form);
  book.n.hue = hue;
}
enable(q, 'fairy', 2);
const baby = game.sim.welcomeBaby(lo, 'Siv', 'girl', q.id);
ok(baby);
await load();
const child = b(baby.personId),
  birth = child.t;
assert.deepEqual(new Set([birth.inherited, birth.hiddenForm]), new Set(['vampire', 'fairy']));
assert.deepEqual(
  new Set([birth.ancestor, birth.otherAncestor]),
  new Set([q.firstName, s.people[lo].firstName]),
);
assert.deepEqual(new Set([child.n.hue, child.n.hiddenHue]), new Set([2, 5]));
assert(s.people[baby.personId].parentIds.includes(q.id));
check('two independent family traits and pigments on birth, no simulated biological trait on adoption');
await reset();
run(54, 'magic');
finish(54, 'brew');
api.storeCrop(s, hh, 'tomato', 2, 3, 'Sund');
b().n.herb = 1;
b().n['flower.3'] = 1;
run(54, 'infusion', '3');
const id = take(54, 'distill.3');
run(54, 'distill.3', id);
step(14);
await load();
step(60);
assert.equal(b(lo).n['vial.3'], 2);
assert.equal(b().n.herb, 0);
assert.equal(b().n['flower.3'], 0);
assert.equal(s.journal.trades[hh].produce, 1);
assert.equal(api.harvestList(s, hh)[0].amount, 1);
const untilTomorrow = s.clock.minutes + 1440;
show(54, liv);
b(liv).n.recovery = untilTomorrow;
b(liv).n.sickPenalty = 3;
run(54, 'serve.3', liv);
assert.equal(b(liv).n.recovery, untilTomorrow - 720);
assert.equal(b(liv).n.sickPenalty, 2);
assert.equal(b(lo).n['vial.3'], 1);
const clothing = JSON.stringify(s.people[lo].outfits);
finish(54, 'form4');
assert.equal(b(lo).t.form, 'plant');
run(54, 'human');
assert(!b(lo).t.form);
assert.equal(JSON.stringify(s.people[lo].outfits), clothing);
run(54, 'infusion', '0');
run(54, 'distill.0', id);
step(7);
assert(api.weigh(s, hh, [id]));
step(50);
assert(!b(lo).n['vial.0']);
assert.equal(s.journal.trades[hh].produce, 0);
check(
  'herbal medicine consumes only selected crop and flower, preserves clothing, missing ingredients abort',
);
await reset();
run(55, 'magic');
finish(55, 'form6');
assert(!go(55, 'reef').ok);
s.clock.minutes = today + 1200;
b(lo).n.tide = 12;
b(lo).n.power = 23;
run(55, 'reef');
const swim = () => s.people[lo].queue[0];
assert(until(() => swim()?.data?.stage === 'swim' && swim()?.phase === 'perform', 45));
const pool = lot().pools[swim().data.poolId],
  a = s.people[lo].location;
assert(a.x >= pool.x0 && a.z >= pool.z0 && a.x < pool.x1 + 1 && a.z < pool.z1 + 1);
assert.equal(s.people[lo].outfits.current.category, 'swim');
step(3);
await load();
assert.equal(swim().data.moonBath, true);
assert(until(() => b(lo).n.moonBaths === 1, 150));
assert.equal(b(lo).n.tide, 100);
assert.equal(b(lo).n.power, 100);
step(5);
assert.equal(s.people[lo].outfits.current.category, 'everyday');
check('mermaid goes down a real ladder, swims laps across a save and restores clothes after moon bath');
await reset();
run(53, 'magic');
finish(53, 'form2');
s.clock.minutes = today + 1200;
enable(s.people[q.id], 'wolf', 1);
run(53, 'clan', 'Klipporna');
run(53, 'join', q.id);
run(53, 'summonPack', q.id);
assert(until(() => choice(53, 'moon') && !choice(53, 'moon').why, 180));
run(53, 'moon');
step(6);
await load();
assert(until(() => b(lo).n.gatherings === 1, 90));
assert.equal(b(q.id).n.gatherings, 1);
assert.equal(s.people[q.id].location.lotId, lot().id);
check('invite a wolf from a neighbouring home and meet in person after dark');
