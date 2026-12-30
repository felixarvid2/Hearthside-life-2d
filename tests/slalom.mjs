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

for (let sport = 0; sport < 3; sport++)
  for (let level = 1; level < 4; level++) {
    const times = new Set();
    for (let n = 0; n < 6; n++) {
      const r = api.freshRun(sport, level, n, (n % 3) - 1, true);
      assert(api.validRun(r));
      let steps = 0;
      let last = api.onSnow(r);
      while (r.phase !== 'end' && steps++ < 500) {
        api.downhill(r, 0.25);
        const current = api.onSnow(r);
        assert(Math.hypot(last.x - current.x, last.z - current.z) < 0.56);
        assert(api.validRun(r));
        last = current;
      }
      assert.equal(r.phase, 'end');
      assert.equal(r.next, r.gates.length);
      assert(r.clears >= r.gates.length - 1);
      times.add(r.time);
    }
    assert(times.size > 1);
  }
check('54 runs with changing snow, different equipment and continuous motion over lift and downhill');
const job = (id = lo) => api.skiJob(s, id);
const start = (sport = 0, grade = 1, id = lo) => run(39, 'snow' + sport, String(grade), id);
const cue = (key, id = lo) => run(39, 'skiCue', key, id);
const pilot = (id = lo) => s.people[id];
const active = (id = lo) => job(id)?.descent;
const atStart = (id = lo) => assert(until(() => job(id)?.started, 170));
assert(!go(39, 'snow0', '3').ok);
start();
assert(api.travelFor(s, lo));
assert(b(lo).t.passSki);
await load();
atStart();
assert.equal(lot().name, 'Lindvallen');
assert(!go(39, 'skiCue', 'jump').ok);
assert(!go(39, 'skiCue', 'test').ok);
step(6);
assert.equal(active().phase, 'lift');
assert(pilot().location.rise > 1);
await load();
assert(active());
step(6.5);
assert.equal(active().phase, 'down');
let input = 0;
while (active() && input++ < 290) {
  const r = active();
  const { gate, near } = api.forecast(r);
  if (gate && r.direction !== gate.side) cue(String(gate.side));
  if (near && gate.jump) cue('jump');
  step(0.25);
}
assert(!active());
assert.equal(b(lo).n.goodGates, 4);
assert.equal(b(lo).n.snow0, 1);
assert(b(lo).n.lastSlalom > 60);
assert(b().t.slopeRecord.includes('Lo'));
assert.equal(pilot().location.z, api.baseZ);
assert(!pilot().location.rise);
check('from home to Lindvallen, reload on both sides of boarding and manually carve all gates');
start();
atStart();
cue('assist');
step(26);
cue('assist');
assert(active().assisted && !active().auto);
await load();
assert(active().assisted);
const record = b().t.slopeRecord;
b(lot().id).n.snow0 = 0;
step(30);
assert.equal(b(lot().id).n.snow0, 0);
assert.equal(b().t.slopeRecord, record);
assert(!active());
assert.equal(b(lo).n.snow0, 2);
assert(choice(39, 'snow0').options.some(([k]) => k === '2'));
start(0, 2);
atStart();
step(16);
game.cancel(lo, pilot().queue[0].id);
step(2);
assert(!active());
assert(!pilot().location.rise);
assert.equal(b(lo).n.winterTrips, 2);
check('new difficulty after two runs and cancellation without rewards or floating bodies');
await reset();
run(39, 'visit');
assert(until(() => lot().name === 'Lindvallen' && !api.travelFor(s, lo) && !api.travelFor(s, liv), 180));
show(39, liv);
b(liv).n.snow2 = 2;
start(1, 1);
assert(!go(39, 'snow2', '1', liv).ok);
start(2, 2, liv);
atStart();
atStart(liv);
cue('assist');
cue('assist', liv);
step(14);
await load();
assert.equal(active().sport, 1);
assert.equal(active(liv).sport, 2);
assert(pilot().location.x < 7 && pilot(liv).location.x >= 7);
step(62);
assert.equal(b(lo).n.winterTrips, 1);
assert.equal(b(liv).n.winterTrips, 1);
assert(!active(liv) && !active());
check('a snowboard and a sled share the mountain on two separate runs');
