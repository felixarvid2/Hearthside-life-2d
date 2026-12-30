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
ok(act('pet', 'Luna', 2, 3));
const pet = () => api.companion(s, hh, 0),
  ride = () => s.passages?.[pet().bound],
  coach = () => s.people[lo],
  jobs = () => s.journal.chapters.jobs;
const list = choice(18, 'obstacle0').options;
const pick = (l, reg) => list.find(([id]) => l.objects[id] && reg.test(l.objects[id].defId));
const park = Object.values(s.lots).find((l) => l.venueType === 'park' && pick(l, /bench|chair/));
const stops = [pick(lot(), /rug/), pick(park, /bench|chair/), pick(lot(), /chair/)];
for (const [id] of stops) run(18, 'obstacle0', id);
run(18, 'agility0');

const underway = () => jobs().find((j) => j.key === 'pet.agility' && j.started);
const active = () => pet()?.course;
const checkStop = (i) => {
  assert.equal(active().i, i);
  assert.equal(active().trick, i);
  assert.equal(pet().task, 'agility');
  assert.equal(pet().goal, String(i));
  const goal = active().target,
    l = coach().location;
  assert.equal(l.lotId, pet().lotId);
  assert.equal(l.level, pet().level);
  assert(Math.hypot(l.x - pet().x, l.z - pet().z) < 1.78);
  assert(Math.hypot(pet().x - goal.x - 0.5, pet().z - goal.z - 0.5) < 0.2);
};
assert(until(underway, 40));
checkStop(0);
assert(!go(18, 'obstacle0', list.at(-1)[0]).ok);
assert(until(ride, 45));
assert.equal(ride().to, park.id);
assert(ride().approaches[lo].leave);
assert(ride().approaches[pet().id].leave);
const first = ride().id;
step(9);
await load();
assert.equal(ride().id, first);
assert(until(underway));
checkStop(1);
assert.equal(pet().lotId, park.id);
step(3);
await load();
assert(until(ride, 25));
assert.equal(ride().to, home().homeLotId);
assert(until(underway));
checkStop(2);
assert(until(() => !active(), 25));
const duration = b().n.pet0best;
assert(duration > 20);
assert.equal(b().n.pet0rounds, 1);
assert.equal(b().n.pet0lap, 3);
for (let i = 0; i < 3; i++) assert.equal(b().n['pet0trick' + i], 1);
assert.equal(b(lo).n.pet0team, 3);
assert(!go(18, 'agility0').ok);
assert.equal(pet().lotId, home().homeLotId);
check('sit at a rug, jump by a park bench, return for slalom, both street approaches and two reloads');
step(20);
run(18, 'earlierObstacle0', stops[1][0]);
assert(b().t.pet0course.startsWith(stops[1][0]));
run(18, 'agility0');
assert(until(ride));
run(18, 'endRound0');
await load();
assert(until(() => !active(), 150));
assert.equal(pet().lotId, home().homeLotId);
assert.equal(coach().location.lotId, home().homeLotId);
assert(!b().n.pet0rounds);
assert.equal(b().n.pet0lap, 0);
assert.equal(b(lo).n.pet0team, 3);
check('move a station and call the team home during the first journey without a false victory');

await reset()
s.clock.minutes=600
s.people[lo].career=structuredClone(Object.values(s.people).find(p=>p.firstName==='Nico').career)
s.people[lo].career.shift=null
ok(act('pet','Pax',2,3))
for(const [id] of stops.slice(0,2))run(18,'obstacle0',id)
assert(until(()=>coach().location.place==='work',55))
assert(!go(18,'agility0').ok)
assert(!active()&&!b().n.pet0rounds)
assert.equal(pet().lotId,home().homeLotId)
check('a worker on the way to a shift cannot double as a trainer')

