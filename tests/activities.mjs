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
const a = s.people[lo],
  house = lot();
const template = Object.values(house.objects).find((o) => o.defId.startsWith('bed-double'));
function add(id, x, z, defId = 'square-stars') {
  const o = (house.objects[id] = {
    ...template,
    x,
    z,
    rot: 0,
    defId,
    id,
    condition: { ...template.condition },
  });
  delete o.pose;
  return o;
}
const first = add('first', 2, 2),
  last = add('last', 11, 2);
game.sim.onLotChanged(house.id);
const look = (station = last.id) =>
  game.manage({ kind: 'square', personId: lo, key: 'astro', step: 36, station });
const job = () => s.journal.chapters.jobs.find((j) => j.key === 'square.astro');
const spot = () => game.sim.nav.slotsOf(house.id, last.id)[0];

assert.equal(show(36).actions.find((a) => a.key === 'astro').station, first.id);
assert.equal(look('missing').ok, false);
assert.equal(look(template.id).ok, false);
ok(look());
assert(until(() => !!job()?.started));
const here = () => s.people[lo].location;
const onSite = () => here().x === spot().x && here().z === spot().z;
assert(onSite());
assert.equal(game.sim.cafeSeatFree(spot(), ''), false);
step(4);
await load();
assert(onSite());
assert.equal(game.sim.cafeSeatFree(spot(), ''), false);
assert(until(() => !job()));
assert.equal(b(lo).n.astro, 1);
assert.equal(game.sim.cafeSeatFree(spot(), ''), true);
check('the telescope the player tapped is used and reserved instead of the first matching item on the lot');
ok(look());
assert(until(() => !!job()?.started));
lot().objects[last.id].condition.broken = true;
step(4);
assert(!job());
assert.equal(look().ok, false);
assert.equal(b(lo).n.astro, 1);
ok(look('first'));
assert(until(() => !!job()?.started));
assert.notEqual(here().x, spot().x);
assert(until(() => !job()));
assert.equal(b(lo).n.astro, 2);
check('breaking a selected station interrupts the activity and other stations remain usable');
