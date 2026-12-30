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

const other = Object.values(s.people).find(
  (p) => p.householdId !== hh && p.lifeStage === 'adult' && p.location.kind === 'lot',
);
const uid = other.id,
  house = other.householdId;
s.people[uid].career = null;
const active = () => b(lo);
const exam = () => s.journal.chapters.jobs.find((j) => j.key === 'square.exam');
run(12, 'intake', uid);
run(12, 'exam');
assert(api.passageFor(s, uid));
assert(!go(12, 'holdCase').ok);
assert(until(() => exam()?.started, 75));
assert(exam().who.includes(uid));
assert.equal(s.people[lo].location.lotId, s.people[uid].location.lotId);
assert(until(() => active().n.case12 === 2, 35));
const type = active().n.case12type;
assert.equal(choice(12, 'diagnose').options.length, 8);
run(12, 'holdCase');
assert(!choice(12, 'intake').options.some(([q]) => q === uid));
const otherId = Object.values(s.people).find(
  (p) =>
    p.householdId !== hh &&
    p.id !== uid &&
    p.lifeStage === 'adult' &&
    p.location.kind === 'lot' &&
    p.queue.every((a) => a.source === 'autonomy'),
).id;
s.people[otherId].career = null;
run(12, 'intake', otherId);
finish(12, 'exam');
assert.equal(active().n.case12, 2);
assert.equal(active().t.case12, otherId);
run(12, 'sample');
step(7);
assert(!go(12, 'resumeCase', uid).ok);
await load();
assert(until(() => active().n.case12test, 35));
run(12, 'resumeCase', uid);
assert(!active().n.case12test);
assert.equal(active().n.case12type, type);
assert.equal(active().n.case12, 2);
assert(!go(12, 'diagnose', String((type + 2) % 8)).ok);
run(12, 'diagnose', String(type));
finish(12, 'aftercare');
assert(active().n.case12plan);
finish(12, 'prepare');
run(12, 'resolve');
assert(until(() => !!b(uid).t.treatment, 125));
assert(b(uid).n.aftercare);
assert.equal(b(uid).n.sickPenalty, 1);
assert.equal(b(uid).t.doctor, lo);
assert.equal(b(uid).n.condition, type);
assert(!b(otherId)?.t.treatment);
assert(!active().t.case12);
run(12, 'resumeCase', otherId);
assert(active().n.case12test);
assert(!active().n.case12plan);
step(38);
ok(game.switchHousehold(house));
await load();
assert(b(uid).n.recovery > s.clock.minutes);
assert(show(12, uid).lines.some((t) => t.includes('Care plan')));
check(
  'travelling patients, interleaved records, no mid-exam swap, distinct symptoms and aftercare across a household change',
);

await reset();
s.clock.minutes = 420;
const early = Object.values(s.people).find((p) => p.firstName === 'Nico');
run(12, 'intake', early.id);
run(12, 'exam');
assert(until(() => active().n.case12 === 2, 70));
assert.equal(early.location.lotId, lot().id);
assert(until(() => early.career.shift?.status === 'atWork', 160));
assert.equal(early.location.post.type, 'work');
assert.equal(active().t.case12, early.id);
assert.equal(active().n.case12, 2);
assert(!b(early.id).t.treatment);
check('patient leaves the waiting room for a shift while their unfinished record stays open');
