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
const originals = Object.values(lot().objects);
const house = lot(),
  p = (x, z) => ({ x, z }),
  nav = game.sim.nav;
const doorDef = Object.values(db.openings).find((d) => d.kind === 'door');
const winDef = Object.values(db.openings).find((d) => d.kind === 'window');
const paper = Object.values(house.walls)[0].sideA,
  plank = Object.values(house.floors)[0];
let n = 0;
Object.assign(house, {
  walls: {},
  strokes: {},
  roofs: {},
  fences: {},
  floors: {},
  objects: {},
  openings: {},
  pools: {},
  levels: 1,
  entry: { x: 8, z: 3, level: 0 },
});
function wall(...points) {
  const id = 'line' + ++n;
  return (house.strokes[id] = {
    points,
    id,
    level: 0,
    height: 2.8,
    sideA: paper,
    sideB: paper,
    insets: [],
    purchasePrice: 0,
    boughtAt: 0,
  });
}
const front = wall(p(4.5, 5.4), p(12.5, 5.4));
const entry = {
  id: 'doorP',
  defId: doorDef.id,
  at: 4,
  width: 1.04,
  purchasePrice: 0,
  boughtAt: 0,
  flip: false,
};
front.insets = [entry];
const right = wall(p(12.5, 5.4), p(13.9, 8.2), p(12.5, 11.8));
const glass = { id: 'win1', defId: winDef.id, at: 2, width: 1.4, purchasePrice: 0, boughtAt: 0, flip: false };
right.insets = [glass];
const back = wall(p(12.5, 11.8), p(4.5, 11.8));
const left = wall(p(4.5, 11.8), p(4.5, 5.4));
nav.invalidate(house.id);

const biz = (name, d = {}) => game.manage({ kind: 'arc', action: 'biz.' + name, personId: lo, ...d });
s.people[lo].location = {
  kind: 'lot',
  lotId: house.id,
  level: 0,
  x: 5.5,
  z: 10.5,
  posture: 'standing',
  facing: 0,
};
s.people[liv].location = { ...s.people[lo].location, x: 6.5 };
for (let z = 5; z <= 11; z++) for (let x = 5; x <= 12; x++) house.floors['0:' + x + ':' + z] = plank;
for (const [id, k, x, z, rot] of [
  ['table', 'table-dining', 9, 7, 0],
  ['seat', 'chair-dining', 9, 8, 2],
]) {
  const base = originals.find((o) => o.defId.startsWith(k));
  assert(base);
  const o = (house.objects[id] = { ...base, id, x, z, rot });
  const pan = api.poseOf(o, db.objects[o.defId].footprint),
    a = 0.43,
    dx = pan.x - 9.5,
    dz = pan.z - 7.5;
  o.pose = {
    ...pan,
    x: 9.83 + dx * Math.cos(a) + dz * Math.sin(a),
    z: 7.94 - dx * Math.sin(a) + dz * Math.cos(a),
    angle: pan.angle + (a * 180) / Math.PI,
  };
}
const guest = Object.values(s.people).find(
  (u) => u.householdId !== hh && u.lifeStage === 'adult' && s.households[u.householdId],
).id;
const visit = () => s.people[guest].cafeVisit,
  loc = () => s.people[guest].location,
  tab = () => s.journal.arc.cafes[hh][0].tabs[0];
nav.invalidate(house.id);
ok(biz('new', { value: 'Bågen' }));
ok(biz('in', { other: guest, value: '0' }));
const approach = tab().walk.at(-1),
  at = approach.at;
const seat = () => game.sim.nav.slotsOf(house.id, 'seat')[0];
assert.equal(tab().table, 'table');
assert.deepEqual(at, seat().approach.at);
assert(Math.abs(at.x - Math.floor(at.x) - 0.5) > 0.12);
let mid = false,
  entryCross = false,
  last;
for (let k = 0; k < 200 && !visit()?.seatObj; k++) {
  step(0.25);
  if (!visit() || visit().seatObj) continue;
  if (last && loc().lotId === house.id) {
    assert(Math.hypot(last.x - loc().x, last.z - loc().z) <= 0.681);
    assert(game.sim.nav.isClear(house.id, 0, last, loc()));
    if (last.z < 5.4 && loc().z >= 5.4) {
      entryCross = true;
      assert(Math.abs(loc().x - 8.5) < 0.51);
    }
  }
  last = { ...loc() };
  if (entryCross && !mid) {
    await load();
    mid = true;
    assert.deepEqual(tab().walk.at(-1), approach);
  }
}
assert(mid);
assert.equal(visit().seatObj, 'seat');
assert(Math.hypot(seat().x - loc().x, seat().z - loc().z) < 0.001);
check('customer walks through an off-grid opening, resumes from exact position and sits at an angled table');
await load();
assert.equal(visit().seatObj, 'seat');
assert.deepEqual(visit().approach.at, at);
step(6);
ok(biz('out', { other: guest }));
assert(until(() => !visit(), 45));
check('customer retains seat through reload, gets up at the approach point and leaves');
