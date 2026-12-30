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

for (const item of ['x', '1,0,85', '50,0,65,21', '3,9,-45,17', '-58,0,12,80', '20,9,10,101', '0,0,0,1e2'])
  assert(!api.decode(item));
const shots = new Set();
for (const power of [18, 55, 98])
  for (let aim = -90; aim <= 90; aim += 3) {
    const f = api.sendBall({ rack: 1023, value: '0,' + aim + ',0,' + power });
    assert.equal(f.hits + api.pinCount(f.remaining), 10);
    assert.equal(f.frames.length, api.frameCount);
    const last = f.frames.at(-1);
    assert.equal(last.pins.filter((p) => p.visible && !p.fall).length, 10 - f.hits);
    shots.add(f.remaining);
  }
assert(shots.size > 25);
assert.equal(api.sendBall({ rack: 1023, value: '0,9,0,98' }).hits, 10);
assert.equal(api.sendBall({ rack: 1023, value: '20,90,10,90' }).hits, 0);
assert.equal(api.scoreGame(Array(12).fill(10)).total, 300);
assert.equal(api.scoreGame(Array(21).fill(5)).total, 150);
assert.equal(api.scoreGame([...Array(18).fill(0), 10, 0, 10]).total, 20);
assert.equal(api.scoreGame([...Array(18).fill(0), 10, 4, 6]).total, 20);
check('physical contact at different speeds, standing geometry and regulation bonus rolls');
const desk = () => Object.values(lot().objects).filter((o) => o.defId === 'square-bowling');
const queue = (slot, who, value = '1', key = 'bowl') =>
  game.manage({ kind: 'square', step: 31, personId: who, key, value, station: desk()[slot]?.id });
const picture = (i, still = false) => api.onLane(s, lot().id, desk()[i].id, still);
const visit = () => {
  s.clock.minutes = 5 * 1440 + 610;
  for (const p of Object.values(s.people)) p.career = null;
  run(31, 'visit');
  assert(
    until(() =>
      [lo, liv].every(
        (q) => s.people[q].location.kind === 'lot' && s.people[q].location.lotId === b('town').t.site3,
      ),
    ),
  );
  step(1);
  assert.equal(desk().length, 3);
};
visit();

assert(!queue(1, lo, '0,0,0,103').ok);
ok(queue(1, lo, '0,35,0,66'));
assert(!queue(1, liv).ok);
ok(queue(0, liv));
assert(until(() => picture(1).frame > 0));
const motion = picture(1);
assert(motion.shot.rolling);
assert(!picture(2).shot.rolling);
assert.equal(picture(1, true).frame, 0);
const released = api.sendBall(motion.shot);
assert(released.hits > 0 && released.hits < 9);
const during = api.miniatureGeometry('square-bowling', motion.frame, undefined, undefined, {
  shot: motion.shot,
});
assert(during.faces.length > 30);
const finish = api.miniatureGeometry('square-bowling', api.frameCount - 1, undefined, undefined, {
  shot: motion.shot,
});
assert.notDeepEqual(during.faces, finish.faces);
const inactive = { shot: { ...motion.shot, rolling: false } };
const before = api.miniatureGeometry('square-bowling', 0, undefined, undefined, inactive);
assert.notDeepEqual(before.faces, during.faces);
await load();
assert.deepEqual(picture(1), motion);
assert(until(() => !!b(lo).n.bowl && !!b(liv).n.bowl));
assert.equal(picture(1).shot.rack, released.remaining);
assert.equal(b(lo).n.knocked, released.hits);
assert.equal(picture(2).shot.rack, 1023);
assert(!queue(1, liv).ok);
assert(!queue(2, lo).ok);
ok(queue(1, lo, '0,90,0,65'));
assert(until(() => b(lo).n.turn === 1));
assert.equal(b(lo).n.points, released.hits);
assert.equal(b(lo).n.gutter, 1);
assert.equal(picture(1).shot.rack, 1023);
check('independent adjacent lanes, aim and remaining rack survive an in-flight save');
await reset();
visit();
ok(queue(2, lo, '', 'series'));
assert(!queue(2, liv).ok);
assert(!queue(0, lo).ok);
ok(queue(2, lo, '0,84,20,51'));
assert(until(() => b(lo).n.bowl === 1));
assert(!queue(2, liv).ok);
ok(queue(2, lo, '0,85,0,80'));
assert(until(() => b(lo).n.bowl === 2));
assert(queue(2, liv).ok);
assert(!queue(2, lo).ok);
assert.equal(b().t.lane.split(',')[0], liv);
check('a family reservation stays on the chosen lane as turns change');
