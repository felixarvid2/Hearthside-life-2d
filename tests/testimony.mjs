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

const names = ['Harriet', 'Kofi', 'Nico', 'Jules'];
const [w, q, r, above] = names.map((n) => Object.values(s.people).find((p) => p.firstName === n).id);
for (const [i, id] of [w, q, r, above].entries()) {
  const p = s.people[id];
  p.location = {
    kind: 'lot',
    lotId: lot().id,
    x: 6.5 + i,
    z: 20.5,
    level: id === above ? 1 : 0,
    posture: 'standing',
    facing: 0,
  };
  p.queue = [];
  p.career = null;
}
run(13, 'intake', w);
const files = () => b(lo);
assert.equal(files().t.sceneLot, lot().id);
assert.equal(files().n.timeSeen, s.clock.minutes);
assert.deepEqual(files().t.candidates.split(',').sort(), [q, r].sort());
const second = files().t.second,
  accused = files().t.suspect;
assert(second !== accused);
assert.equal(choice(13, 'evidence').goal.x, 6);
assert.equal(choice(13, 'evidence').goal.z, 20);
assert(!go(13, 'identify', accused).ok);
run(13, 'evidence');
assert(until(() => files().n.photoEvidence));
finish(13, 'exam');
finish(13, 'lab');
await load();
run(13, 'witness');
assert(until(() => files().n.evidence >= 2, 130));
assert(!go(13, 'identify', second).ok);
run(13, 'verify');
assert(until(() => files().n.corroborated, 130));
finish(13, 'compare');
assert.equal(files().n.evidence, 3);
run(13, 'identify', accused);
assert.equal(files().n.case13, 3);
assert(!go(13, 'resolve').ok);
check(
  'room and floor aware witnesses, exact evidence, chain of custody across reload and rejection of an unsupported identification',
);
