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
const a = () => s.animals?.[api.animalId(hh, 'horse', 0)];
const r = () => a()?.ride;
const p = () => s.people[lo];
p().career = null;
s.clock.minutes -= 3 * 1440;
run(22, 'newhorse', 'Gullan');
s.clock.minutes += 3 * 1440;
run(22, 'pen5');
run(22, 'care5');
assert(until(() => b().n.horsecare === 6));
step(1);
run(22, 'ride');
const control = () => {
  const bar = r().bars[r().i];
  if (!bar) return;
  const gap = api.remaining(a(), r());
  const pace = gap <= 3.35 ? api.ideal(bar.cue) : 2;
  if (pace !== r().gait || !r().manual) run(22, 'stride', String(pace));
  if (gap <= 3.25 && !r().good) run(22, 'cue', bar.cue);
};
assert(until(() => !!r()?.state));
await load();
assert(a().bound && r().state === 'leaving');
assert(until(() => r()?.state === 'course'));
let checkpoints = 0,
  poses = new Set(),
  length = 0;
for (let i = 0; i < 800 && r()?.state === 'course'; i++) {
  if (!i) {
    assert(!go(22, 'cue', 'jump').ok || api.remaining(a(), r()) < 6);
    assert(!go(22, 'stride', '-1').ok);
  }
  control();
  const prev = { x: a().x, z: a().z },
    d = p().location.post;
  assert(d && d.x === a().x && d.z === a().z);
  poses.add(Math.floor(a().x) + '/' + Math.floor(a().z));
  if (r().i > checkpoints) {
    checkpoints++;
    if (checkpoints === 3 || checkpoints === 8) await load();
  }
  step(0.25);
  const delta = Math.hypot(a().x - prev.x, a().z - prev.z);
  assert(delta < 1);
  length += delta;
}
assert(poses.size >= 80);
assert.equal(checkpoints, r().bars.length);
assert(Math.abs(length - r().distance) < 6);
check(
  'over 80 real positions on the park circuit, every prompt timed, reload during outward trip, at two markers and going home',
);
assert.equal(r().state, 'return');
assert.equal(r().perfect, r().bars.length);
await load();
assert(until(() => !r()));
assert.equal(a().lotId, home().homeLotId);
assert.equal(p().location.lotId, a().lotId);
assert(b(lo).n.rider > 0);
const prior = b().n.riding;
assert.equal(b(liv)?.n.rider || 0, 0);
assert(!go(22, 'race', '', liv).ok);
run(22, 'reverse');
run(22, 'ride', '', liv);
assert(until(() => r()?.state === 'course'));
assert.equal(r().horse, prior);
assert.equal(r().skill, 0);
assert.equal(r().host, liv);
assert(!go(22, 'dismount', '', lo).ok);
assert(until(() => r()?.i === 2));
run(22, 'dismount', '', liv);
await load();
assert(until(() => !r()));
assert.equal(b().n.riding, prior);
assert.equal(b(liv)?.n.rider || 0, 0);
assert.equal(a().lotId, home().homeLotId);
check('the horse retains training with a new rider, withdrawal brings both home without a prize');
assert(until(() => a().energy >= 65, 180));
p().needs.energy = 96;
run(22, 'race');
assert(until(() => r()?.state === 'course'));
for (let i = 0; i < 640 && r()?.state === 'course'; i++) {
  control();
  if (i === 32) await load();
  step(0.25);
}
assert(r() && r().score > 0);
assert.equal(r().perfect, r().bars.length);
assert.equal(b().n.rank, 1);
assert(b().t.raceResult.includes('Gullan'));
const ledger = () => home().ledger.filter((x) => x.label.startsWith('Fair ·'));
assert.equal(ledger().length, 1);
assert.equal(ledger()[0].amount, 12500);
await load();
assert(until(() => !r()));
assert(!go(22, 'race').ok);
assert.equal(ledger().length, 1);
check(
  'reverse time trial with skill-dependent pace, individual records, payout only once, no same-day repeat',
);
