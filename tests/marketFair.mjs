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
const crops = () => api.harvestList(s, hh);
const rack = () => square().cellars?.[hh] ?? [];
const plant = (crop, amount, q, where) => api.storeCrop(s, hh, crop, amount, q, where);
const bag = () => s.journal.trades[hh];
plant('apple', 3, 2, 'Lo · A2');
plant('apple', 2, 3, 'Liv · A3');
plant('lemon', 2, 3, 'Lo · B2');
const [ap, red, le] = crops().map((a) => a.id);
run(22, 'primary', red);
run(22, 'aroma', le);
run(22, 'crush');
step(7);
await load();
assert(until(() => rack().length === 1));
assert.equal(bag().produce, 5);
assert.equal(crops().find((a) => a.id === red).amount, 1);
const bottle = rack()[0];
assert(bottle.source.includes('Liv · A3') && bottle.source.includes('Lo · B2'));
assert.deepEqual(bottle.fruit, ['apple', 'lemon']);
assert.equal(bottle.quality, 91);
run(22, 'label', 'Solros');
run(22, 'oak');
step(2);
run(22, 'press');
assert(until(() => rack().length === 2));
const other = rack()[1],
  price = api.valueOf(bottle, 5);
s.clock.minutes += 2 * 1440;
await load();
assert.equal(rack().length, 2);
assert.equal(rack()[0].name, 'Solros');
assert.equal(rack()[0].source, bottle.source);
assert(api.valueOf(rack()[0], 7) > price + 18);
run(22, 'vintage', bottle.id);
run(22, 'seal');
assert.equal(rack()[0].oak, 2);
run(22, 'vintage', other.id);
run(22, 'bottle');
assert.equal(rack().length, 1);
assert.equal(rack()[0].id, bottle.id);
const apples = api.ingredients(s, hh, 3);
assert.equal(apples.id, 'apple');
assert.equal(apples.quality, 2);
assert.equal(bag().produce, 2);
assert.equal(crops().length, 2);
assert.equal(api.weigh(s, hh, [red, red]), undefined);
assert.equal(bag().produce, 2);
check('trace two trees into one labelled bottle, age in oak, keep harvest grades through cooking and reload');
await reset();
const fair = () => square().entries?.[hh];
const owner = () => s.people[lo];
api.storeCrop(s, hh, 'apple', 3, 3, 'Gullan');
owner().career = null;
const id = take(22, 'enterFair');
run(22, 'enterFair', id);

assert.equal(bag().produce, 2);
assert.equal(fair().item.batch.amount, 1);
assert(until(() => owner().location.transit));
await load();
run(22, 'withdraw');
assert(!fair());
assert.equal(crops()[0].amount, 3);
assert.equal(bag().produce, 3);
assert(!go(22, 'withdraw').ok);
assert(until(() => owner().location.kind === 'lot' && lot().venueType === 'market'));
step(1);
run(22, 'enterFair', id);
assert(until(() => fair()?.judge));
const judgeId = fair().judge;
await load();
const job = () => s.journal.chapters.jobs.find((j) => j.key === 'fair.judge');
assert(until(() => job()?.started));
const [a, b0] = job().who.map((id) => s.people[id].location);
assert.equal(job().who[1], judgeId);
assert.equal(a.lotId, b0.lotId);
assert.equal(a.level, b0.level);
assert(Math.hypot(a.x - b0.x, a.z - b0.z) < 1.9);
await load();
assert(until(() => !fair()));
assert.equal(bag().produce, 2);
assert.equal(square().results.at(-1).judge, s.people[judgeId].firstName);
assert.equal(b().n.showDay, 6);
assert(b().n.fairGrade >= 88);
assert(!go(22, 'enterFair', id).ok);
const prize = () => home().ledger.filter((x) => x.label.startsWith('County fair ·'));
assert.equal(prize().length, 1);
await load();
step(10);
assert.equal(prize().length, 1);
assert.equal(square().results.length, 1);
run(22, 'fairBack');
assert(until(() => owner().location.kind === 'lot' && owner().location.lotId === home().homeLotId));
check('withdraw on the road, arrive at market, judge physical entry, reload twice, award once and go home');
await reset();
show(22);
b().n.nectar = 3;
b().t.vineyard = 'Berg · 30.0';
await load();
assert.equal(rack().length, 1);
assert.equal(rack()[0].day, 2);
assert.equal(rack()[0].source, 'Berg · 30.0');
run(22, 'enterFair', take(22, 'enterFair'));
assert.equal(rack().length, 0);
assert(!go(22, 'bottle').ok);
await load();
assert(until(() => job()?.started));
run(22, 'withdraw');
step(26);
assert(!job());
assert(!fair());
assert.equal(rack().length, 1);
assert.equal(prize().length, 0);
check('pre-update bottle migration, no sale of a reserved item and withdrawal at judging');
await reset();
plant('apple', 1, 3, 'A');
plant('lemon', 1, 2, 'B');
run(22, 'primary', crops()[0].id);
run(22, 'crush');
step(4);
run(22, 'primary', crops()[1].id);
step(35);
assert.equal(rack().length, 0);
assert.equal(bag().produce, 2);
check('changing ingredients during a queued job cannot silently substitute the selected batch');
