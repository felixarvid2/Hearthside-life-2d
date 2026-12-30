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

const active = () => s.journal.chapters.jobs.find((j) => j.practice);
const place = (key, value = '') => run(38, key, value);
const trial = (key, good = true) => {
  const scene = api.fieldSample(show(38));
  const d = api.drift(scene.distance, scene.wind, 76);
  const word = api.encodeAim({
    x: good ? -d.x : 77,
    y: good ? -d.y : 77,
    power: 76,
    herb: (scene.herb + Number(!good)) % 8,
  });
  place(key, word);
  assert(until(() => active()?.started));
  return structuredClone(active().practice);
};
const resolve = () => assert(until(() => !active()));
for (const wrong of ['1', '0,0,999,1', '1,0,82,8', '101,0,80,0', '0,0,80,-2'])
  assert(!go(38, 'bow', wrong).ok);
assert(!go(38, 'range', '3').ok);
const { members, marks } = trial('bow');
assert.deepEqual(members, [lo]);
assert.equal(marks[lo].points, 10);
assert(!go(38, 'bow').ok);
await load();
assert.deepEqual(active().practice.marks, marks);
resolve();
assert.equal(b(lo).n.lastAim, 10);
assert.equal(b(lo).n.bullseyes, 1);
trial('bow', false);
resolve();
assert.equal(b(lo).n.lastAim, 0);
place('range', '2');
assert.equal(api.fieldSample(show(38)).distance, 2);
check('power and wind alter impact, precision unlocks longer ranges, the target survives saving');
trial('plants', false);
resolve();
assert(!b().n.herb);
for (let i = 0; i < 2; i++) {
  const a = trial('plants');
  resolve();
  assert.equal(b(lo).n.lastPick, a.herb);
  assert.equal(b(lo).n.correct, 1);
}
assert.equal(b().n.herb, 2);
finish(38, 'brew');
assert.equal(b().n.herb, 0);
assert.equal(b().n.med, 1);
const old = (s.people[lo].needs.energy = 20);
place('takeMed');
assert.equal(s.people[lo].needs.energy, old + 12);
assert(!go(38, 'takeMed').ok);
check('identify the actual species, combine two specimens, use the result once');
await reset();
s.clock.minutes = 13 * 1440 + 740;
s.settings.weather = true;
s.weather = { day: 13, today: ['clear', 'clear'], tomorrow: ['clear', 'clear'], current: 'clear' };
place('rounds', '5');
place('challenge');
assert.equal(b().n.roundsMax, 5);
assert.equal(api.onList(b()).length, 2);
trial('round');
resolve();
assert.equal(b(lo).n.roundScore, 16);
assert.equal(b().n.round, 1);
assert(!go(38, 'shirt38.' + lo).ok);
trial('round');
s.weather.current = 'rain';
s.weather.today[1] = 'rain';
assert(api.rangeClosed(s));
step(2);
assert(!active());
assert.equal(b(lo).n.roundScore, 16);
assert.equal(b().n.round, 1);
assert(!go(38, 'round').ok);
s.weather.current = 'clear';
s.settings.weather = false;
await load();
for (let i = 1; i < 5; i++) {
  trial('round');
  resolve();
}
assert(!b().t.regatta);
assert.equal(b(lo).n.roundScore, 80);
assert.equal(b(lo).n.forestWins, 1);
assert(b().t.winner.includes('Lo'));
check('five rounds, a storm stops play without resetting or awarding extra points');
await reset();
const a = Object.values(s.people).find((q) => q.householdId !== hh && q.lifeStage === 'adult');
assert(a);
a.queue = [];
a.location = { ...s.people[lo].location, x: 4.5, z: 20.5, visiting: true };
place('contest');
assert.equal(api.onList(b()).length, 3);
trial('round');
resolve();
assert.equal(b().n.round, 1);
assert(b().t.bench);
const watching = b().t.bench;
trial('round');
resolve();
assert.equal(b(watching).n.spectated, 1);
assert.equal(b().n.round, 2);
assert(b().t.winner);
assert(!b().t.regatta);
check('a visiting third player and elimination with a real spectator and a final');

await reset();
show(38);
b().t.regatta = [lo, liv].join(',');
b().n.round = 2;
b(lo).n.roundScore = 23;
await load();
assert.equal(b().n.roundsMax, 3);
assert.notEqual(b(lo).n.side, b(liv).n.side);
trial('round');
resolve();
assert(!b().t.regatta);
assert.equal(b(lo).n.roundScore, 39);
check('resume the final round of a saved pre-team 30.0 competition with old scores intact');
