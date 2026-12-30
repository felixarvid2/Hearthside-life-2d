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
  entry: { ...p(8, 3), level: 0 },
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

const grid = api.envelope(s, db, house),
  data = () => api.indoor(s, house.id);
let nodes = grid.nodes,
  zone = nodes[0].zone;
const a = grid.edges.find((t) => t.portal === 'win1').a;
const temps = () => nodes.map((n) => api.temperature(data(), n));
const summary = () => {
  const t = temps();
  return [
    Math.min(...t),
    b().n.heatWh,
    Math.round((t.reduce((sum, n) => sum + n, 0) / t.length) * 100) / 100,
    Math.max(...t),
    t[a],
    t[1],
    t[23],
  ];
};
s.settings.weather = true;
s.weather = { ...s.weather, current: 'snow' };
const heat = (n) => {
  for (let i = 0; i < n; i++) api.heatStep(s, db);
};
run(23, 'temp', '22');

const target = { level: 0, lotId: house.id };
const source = { ...p(8.5, 6.6), ...target, power: 82 };
const field = () => api.soundField(s, db, source);
const listener = { ...target, ...p(13.9, 7.2) };
const door = { ...target, ...p(8.5, 4.4) };
const solid = { ...target, ...p(14, 8.5) };
let db1 = field();
const closed = db1(listener),
  frontDb = db1(door),
  wallDb = db1(solid);
assert(frontDb > closed && closed > wallDb);
run(23, 'thermWindow', glass.id);
const ventilating = field()(listener);
assert(ventilating - closed > 10);
run(23, 'thermWindow', glass.id);
run(23, 'thermPanel', zone);
assert(field()(listener) < closed - 3);
assert(field()(door) < frontDb - 3);
assert(field()(solid) < wallDb - 3);
assert(field()({ ...target, ...p(11.9, 10.4) }) > 58);
check(
  'trace sound across the actual curved wall, door and open or closed glass over a distance greater than three tiles',
);
run(23, 'thermPanel', zone);
const parent = s.people[lo],
  neighbour = Object.values(s.households).find((h) => h.id !== hh && h.memberIds.length > 1);
const [one, two] = neighbour.memberIds.map((id) => s.people[id]);
neighbour.homeLotId = house.id;
const place = (u, at) => {
  u.location = { ...at, kind: 'lot', posture: 'standing', facing: 0 };
  u.needs.energy = 80;
};
place(parent, source);
place(one, listener);
place(two, solid);
one.anim.id = two.anim.id = 'sleep';
s.clock.minutes = 5 * 1440 + 22 * 60 + 44;
const hurt = () => api.disturbance(s, db, parent, source);
hurt();
assert(one.needs.energy < 80 && two.needs.energy === 80);
const after = one.needs.energy;
hurt();
assert.equal(one.needs.energy, after);
assert.equal(b(neighbour.id).n.noiseLevel, closed);
assert.equal(b(neighbour.id).t.noise, lo);
assert.equal(b(one.id).n.lastDb, closed);
s.clock.minutes += 70;
one.anim.id = 'idle';
hurt();
assert.equal(one.needs.energy, after);
run(23, 'thermWindow', glass.id);
hurt();
assert(one.needs.energy < after);
check('sleep threshold and quiet hours use each listener position, with a cooldown per home');
s.clock.minutes += 100;
run(3, 'soundLevel', '-24');
assert.equal(api.soundOf(s, db, parent, 'playPiano').power, 65);
const good = one.needs.energy;
api.listen(s, db, parent, 'playPiano');
assert.equal(one.needs.energy, good);
s.clock.minutes = 6 * 1440 + 600;
run(3, 'soundLevel', '6');
api.listen(s, db, parent, 'party');
assert.equal(one.needs.energy, good);
check('tuning volume, distance and the time of day can prevent a disturbance');
