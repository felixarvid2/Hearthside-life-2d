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

const flying = () => api.flying(s, lo);
const sky = (key, value = '', id = lo) => run(36, key, value, id);
const command = (lane, mode = 0, who = lo) => sky('steer', lane + ',' + mode, who);
const read = () => api.trajectory(flying().orbit, s.clock.minutes - flying().started);
const clock = () => s.clock.minutes - flying().started;
const newPlan = (target, seed) => ({ pad: { x: 1, z: 1 }, target, seed, boost: target, commands: [] });
for (let t = 0; t < 3; t++) {
  for (let i = 0; i < 18; i++) {
    const plan = newPlan(t, 321 * i);
    const marks = api.obstacles(plan);
    assert.equal(new Set(marks.map((m) => m.at)).size, 8 + t * 2);
    for (const g of marks) {
      assert.notEqual(g.lane, g.debris);
      assert(api.steer(plan, g.at - 4, g.lane, g.instrument));
    }
    const done = api.trajectory(plan, api.landing(t));
    assert.equal(done.best, marks.length);
    assert(done.charge >= 0);
    assert.equal(api.checkPlan(plan, api.landing(t), 24, 24, api.landing(t)), true);
    assert(!api.checkPlan(plan, 4, 24, 24, api.landing(t)));
    assert(!api.steer(plan, api.landing(t), 0, 1));
  }
}
const lean = newPlan(0, 0);
assert(api.steer(lean, 4, 2, 1));
assert(api.steer(lean, 4, 0, 1));
assert.equal(lean.commands.length, 1);
assert(api.trajectory(lean, 4.5).x > 0);
assert.equal(api.trajectory(lean, 6).x, 0);
assert(!api.steer(lean, 2, 2, 1));
for (let i = 1; i <= 5; i++) assert(api.steer(lean, 5 + i, i % 2 ? 2 : 0, 1));
assert(!api.steer(lean, 12, 0, 1));
check('54 routes in three orbits, finite thrust, charge limits and deterministic control replay');
if (s.weather) s.weather.current = 'clear';
finish(36, 'astro');
for (let i = 0; i < 3; i++) finish(36, 'build');
assert.equal(b().n.rocket, 3);
const site = b().t.padLot;
assert.equal(site, lot().id);
assert(!choice(36, 'build'));
assert(!go(36, 'space', '', liv).ok);
sky('destination', '2');
assert(!go(36, 'space').ok);
sky('destination', '0');
sky('crew.' + liv);
sky('space');
assert.deepEqual(flying().who, [lo, liv]);
assert(!go(36, 'steer', '0,0').ok);
assert(until(() => flying()?.started));
const pad = flying().orbit.pad;
for (const id of [lo, liv]) {
  const p = s.people[id];
  assert(p.queue[0].data.ready);
  assert(Math.hypot(p.location.x - pad.x - 0.5, p.location.z - pad.z - 0.5) < 2);
}
assert(!go(36, 'steer', '2,99').ok);
assert(!go(36, 'space').ok);
until(() => clock() >= 4);
let n = 0;
while (flying() && read().next) {
  const { lane, instrument, at } = read().next;
  command(lane, instrument, n % 2 === 0 ? lo : liv);
  if (n === 4) {
    const stamp = structuredClone(read());
    await load();
    assert.deepEqual(read(), stamp);
    assert(flying().orbit.commands.length === 5);
  }
  step(at - clock() + 0.25);
  n++;
}
assert.equal(n, 8);
assert.equal(read().best, 8);
assert(!go(36, 'steer', '0,1').ok);
const { score, samples } = read();
assert(until(() => !flying()));
assert.deepEqual([b().n.skyPhoto, b().n.gem, b().n.skySignal], samples);
for (const person of [lo, liv]) {
  assert.equal(b(person).n.star, 1);
  assert.equal(b(person).n.bestFlight, score);
  assert(s.people[person].memories.some((m) => m.text.includes('🚀')));
}
check('an adult pilot and child observer board at home, take turns, save, return and share a memory');
finish(36, 'developSky');
finish(36, 'traceSky');
assert.equal(b().n.skySignal, samples[2] - 1);
assert.equal(b().n.skyPhoto, samples[0] - 1);
assert.equal(b(lo).n.radio, 1);
finish(36, 'boost');
sky('destination', '1');
sky('space');
assert(until(() => flying()?.started));
step(19);
game.cancel(liv, s.people[liv].queue[0].id);
step(4);
assert(!flying());
assert.equal(b().n.flight, 1);
assert.equal(b(liv).n.star, 1);
check('science rewards, upgraded engine and no second prize on cancellation');
sky('visit');
assert(
  until(() => lot().name === 'Stjärnberget' && !s.people[lo].queue.length && !s.people[liv].queue.length),
);
assert.notEqual(lot().id, site);
assert(!go(36, 'space').ok);
finish(36, 'bringRocket');
assert.equal(b().t.padLot, lot().id);
assert.notEqual(site, b().t.padLot);
await load();
if (s.weather) s.weather.current = 'clear';
sky('space');
assert(until(() => flying()?.started));
assert.equal(flying().orbit.target, 1);
assert.equal(flying().lot, b().t.padLot);
assert(until(() => !flying()));
assert.equal(b().n.flight, 2);
assert.equal(b(lo).n['orbit.1'], 1);
check('a single family rocket can be moved to the observatory and used on location');
