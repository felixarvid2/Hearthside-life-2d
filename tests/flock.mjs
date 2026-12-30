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

const body = (k, i) => s.animals?.[api.animalId(hh, k, i)];
const stock = (n, key) =>
  Object.values(s.animals ?? {}).filter((a) => a.house === hh && a.species === key).length === n;
run(20, 'newhen', 'Lisa');
run(20, 'pen0');
assert(stock(1, 'hen'));
const inside = (i) => api.assigned(b(), lot(), 'hen')?.contains(body('hen', i));
assert(until(() => inside(0)));
run(20, 'care0');
assert(until(() => s.journal.chapters.jobs[0]?.started));
assert(inside(0));
assert(until(() => b().n['🥚'] === 1));
assert(!go(20, 'care0').ok);
run(20, 'hatch');
s.clock.minutes = 7 * 1440 - 1;
step(1);
assert(stock(2, 'hen'));
assert.equal(body('hen', 1).born, 7);
run(20, 'name0.1', 'Sol');
assert(until(() => inside(1)));
assert.equal(body('hen', 1).name, 'Sol');
const earlier = body('hen', 0).care;
run(20, 'henCare1');
assert(until(() => s.journal.chapters.jobs[0]?.started));
const q = body('hen', 1),
  p = s.people[lo].location;
assert.equal(q.task, 'care');
assert(Math.hypot(p.x - q.x, p.z - q.z) < 1.78);
await load();
assert(until(() => body('hen', 1).care === 8));
assert.equal(body('hen', 0).care, earlier);
assert.equal(body('hen', 1).name, 'Sol');
assert.equal(b().n['🥚'], 0);
assert(!go(20, 'henCare1').ok);
assert(go(20, 'care0').ok);
assert(until(() => b().n['🥚'] === 1));
assert(b().t.source0.startsWith('Lisa'));
await load();
assert(inside(0) && inside(1));
check(
  'incubation creates a separate chick, named care, growth before laying and one product per hen per day',
);
await reset();
run(21, 'newcow', 'Disa');
run(21, 'herd1', 'Blomma');
run(21, 'pen1');
assert(stock(2, 'cow'));
assert(until(() => api.assigned(b(), lot(), 'cow').contains(body('cow', 1))));
finish(21, 'care1.1');
await load();
assert.equal(b().n['🥛'], 1);
const first = b().n.quality1;
assert(b().t.source1.startsWith('Blomma'));
body('cow', 0).health = 60;
finish(21, 'care1');
assert.equal(b().n['🥛'], 2);
assert.equal(b().n.quality1, first);
run(21, 'produce1');
assert(b().t.source1.startsWith('Disa'));
assert(b().n.quality1 < first);
assert(home().ledger.some((e) => e.label.startsWith('Farm · Blomma')));
check('each cow has its own health, products retain their names and qualities through sale and reload');

await reset();
{
  run(20, 'newhen', 'Lisa');
  run(20, 'pen0');
  run(21, 'newcow', 'Disa');
  run(21, 'herd1', 'Blomma');
  run(21, 'pen1');
  const flock = () => Object.values(s.animals);
  const pen = (a) => api.assigned(b(), lot(), a.species);
  assert(until(() => flock().every((a) => pen(a).contains(a))));
  const checkSpace = () => {
    const spots = [...flock(), s.people[lo].location, s.people[liv].location]
      .filter((a) => !a.bound && a.kind === 'lot' && a.lotId === lot().id)
      .map((a) => [a.level, Math.floor(a.x), Math.floor(a.z)].join('.'));
    assert.equal(
      spots.length,
      new Set(spots).size,
      'collision ' + JSON.stringify(spots) + ' at ' + s.clock.minutes,
    );
  };
  const tick = () => {
    step(0.25);
    checkSpace();
  };
  for (let i = 0; i < 80; i++) tick();
  for (const [ch, k] of [
    [21, 'care1.1'],
    [21, 'care1'],
    [20, 'care0'],
  ]) {
    run(ch, k);
    for (let i = 0; i < 236 && s.journal.chapters.jobs.length; i++) {
      tick();
      if (i === 17) await load();
    }
    assert.equal(s.journal.chapters.jobs.length, 0, k + ' did not finish');
  }
  assert.equal(b().n['🥛'], 2);
  assert.equal(b().n['🥚'], 1);
  assert(flock().every((a) => pen(a).contains(a)));
  s.clock.minutes = 5 * 1440 + 1350;
  for (const a of flock()) a.energy = 57;
  for (let i = 0; i < 90; i++) tick();
  assert(flock().every((a) => a.task === 'sleep' && a.energy > 58));
  check('two neighbouring enclosures, three care sessions through occupied gates and three sleeping animals');
}
