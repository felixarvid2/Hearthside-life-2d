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

const active = () => api.expedition(s, lo);
const route = () => active()?.ascent;
const cmd = (value, who = lo) => run(39, 'summitCue', value, who);
const up = () => run(39, 'peak', '0');
const arrival = () => assert(until(() => route()?.at === 1, 150));
const returnSafe = () => {
  assert(until(() => !route(), 140));
  for (const id of [lo, liv]) {
    assert.equal(s.people[id].location.lotId, b('town').t.site1);
    assert(s.people[id].location.z >= 8);
    assert.equal(b(id).n.homeSafe, 1);
  }
};
assert(!go(39, 'peak', '0').ok);
run(39, 'kit');
assert.equal(choice(39, 'peak').options.length, 1);
assert(!go(39, 'peak', '2').ok);
up();
assert.equal(b(lo).t.afterTrip, 'peak');
await load();
arrival();
assert.equal(active().who.length, 2);
assert.equal(b(lo).t.afterTrip, undefined);
cmd('rest', liv);
assert(until(() => route()?.shelter && active()?.started));
const reserve = s.people[liv].needs.energy;
await load();
assert(api.validTrek(route()));
assert(until(() => route()?.at === 2));
assert(s.people[liv].needs.energy > reserve + 7);
assert(until(() => route()?.summit));
assert.equal(b(liv).n.peaks, 1);
assert.equal(b(lo).n.peaks, 1);
assert(s.people[lo].location.z < 4);
await load();
returnSafe();
assert.equal(b().n.trailSuccess, 1);
assert.equal(b().n.prestige, 1);
run(39, 'return');
assert(
  until(
    () =>
      [lo, liv].every(
        (id) => s.people[id].location.kind === 'lot' && s.people[id].location.lotId === home().homeLotId,
      ),
    180,
  ),
);
check('team trip, rest at a ledge, summit and full descent survive three reloads and a return journey');
await reset();
run(39, 'kit');
up();
arrival();
s.people[liv].needs.energy = 16;
assert(until(() => route()?.descending));
assert.equal(route().reason, 'tired');
returnSafe();
assert(!b().n.trailSuccess);
assert(!b(liv).n.peaks);
check('fatigue of one child brings both back, with no summit reward');
await reset();
run(39, 'kit');
s.clock.minutes += 2 * 1440;
up();
arrival();
s.weather.current = 'snow';
s.weather.today = ['snow', 'snow'];
assert.equal(api.risk(s), 3);
assert(until(() => route()?.reason === 'storm'));
returnSafe();
assert(!go(39, 'peak', '0').ok);
check('a blizzard closes the ridge and triggers a group return');
await reset();
run(39, 'kit');
run(39, 'spikes');
b(lo).n.climb = 5;
assert(!go(39, 'peak', '2').ok);
run(39, 'summitTeam', liv);
b().n.med = 1;
run(39, 'peak', '2');
arrival();
assert.deepEqual([...active().who], [lo]);
assert.equal(s.people[liv].location.lotId, home().homeLotId);
cmd('tea');
assert.equal(b().n.med, 0);
assert(!go(39, 'summitCue', 'tea').ok);
cmd('back');
await load();
assert(until(() => !route()));
assert(!b().n.trailSuccess);
assert.equal(b(lo).n.homeSafe, 1);
check('team selection, crampons, herbal tea and manual retreat on the hardest route');
