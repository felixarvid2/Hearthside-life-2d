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
for (let i = 0; i < 5; i++) run(40, 'move3');
for (let i = 0; i < 2; i++) run(40, 'move2');
step(23);
run(41, 'gate', 'sun');
const rest = () =>
  assert(until(() => !api.travelFor(s, lo) && !s.people[lo].queue.length && !b(lo).t.afterTrip, 210));
const doIt = (k, t = '') => {
  run(41, k, t);
  rest();
};
run(41, 'tools');
run(41, 'dig');
assert(api.travelFor(s, lo));
await load();
rest();
assert.equal(lot().name, 'Solvik');
assert.equal(b().n.relic, 1);
assert(!go(41, 'dig', '').ok);
assert(!go(41, 'offer.0', '0').ok);
const access = () => api.privateSpace(s, s.people[lo], lot(), game.sim.nav);
assert(access().blocked.has('0:5:7'));
assert(!access().blocked.has('0:11:9'));
check('contact at sea, remote booking, continuous trip to island and closed temple boundaries');
doIt('scrub.0', '0');
const item = (i) => api.specimen(i, api.seedOf(show(41)));
doIt('date.0', String(item(0).replica ? 3 : item(0).period));
assert(!go(8, 'gift1').ok);
doIt('study1');
assert.equal(b().n.survey1, 1);
assert(api.onSite(s.people[lo], lot().id, [5, 9]));
doIt('seal', String((api.gateClue(b().n) + 1) % 3));
assert.equal(b().n.seals, 0);
assert(!go(41, 'shrine').ok);
await load();
for (let i = 0; i < 3; i++) doIt('seal', String(api.gateClue(b().n)));
doIt('shrine');
assert(!access().blocked.has('0:5:7'));
doIt('dig1', '4');
assert.equal(b().n['antique.4'], 1);
assert(api.onSite(s.people[lo], lot().id, [5, 7]));
check('wax rubbing, wrong and correct glyphs, passage into the moon chamber');
doIt('study2');
for (let i = 0; i < 4; i++) if (api.targetMass(api.seedOf(show(41))) & (1 << i)) doIt('weigh', String(i));
doIt('tide');
doIt('dig2', '8');
assert.equal(b().n['antique.8'], 1);
assert(!go(41, 'study3').ok);
await load();
run(8, 'gift0');
doIt('study3');
const answer = api.solved(api.seedOf(show(41)));
for (let i = 0; i < 3; i++) {
  let n = 0;
  while (api.ringValues(b().n.astrolabe || 0)[i] !== api.ringValues(answer)[i] && n++ < 4)
    doIt('stars', String(i));
}
doIt('vault');
doIt('dig3', '12');
assert.equal(b().n['antique.12'], 1);
assert.equal(b().n.vault, 1);
assert.equal(b().n.gem, 2);
check('balance scales, gift unlock and a three-ring dial open the final vault');
doIt('offer.0', '0');
assert.equal(lot().name, 'Torgets museum');
assert.equal(b().n['antique.0'], 5);
assert.equal(b().n.relic, 3);
assert(!go(41, 'offer.0', '0').ok);
await load();
assert.equal(square().gifts.at(-1).artifact, 0);
assert.equal(square().gifts.at(-1).person, lo);
doIt('expert');
assert.equal(api.waiting(b()).length, 3);
for (const i of [4, 8, 12]) {
  const real = api.specimen(i, api.seedOf(show(41)));
  const proper = real.replica ? 3 : real.period;
  doIt('date.' + i, String((proper + 1) % 4));
  assert.equal(b().n['antique.' + i], 2);
  doIt('date.' + i, String(proper));
  assert.equal(b().n['antique.' + i], real.replica ? 4 : 3);
}
assert.equal(b().n.relic, api.fitted(b()));
check('attributed donation survives across sites and a reload, dating rejects the wrong period');
for (let seed = 0; seed < 256; seed++) {
  let n = 0;
  for (let i = 0; i < 16; i++) if (api.specimen(i, seed).replica) n++;
  assert.equal(n, 4);
  assert(api.targetMass(seed) > 0 && api.targetMass(seed) <= 15);
  let r = 0,
    answer = api.solved(seed);
  for (let i = 0; i < 3; i++) {
    let count = 0;
    while (api.ringValues(r)[i] !== api.ringValues(answer)[i] && count++ < 4) r = api.rotateStone(r, i);
  }
  assert.equal(r, answer);
}
check('256 worlds have a solvable vault and one replica per ruin');
