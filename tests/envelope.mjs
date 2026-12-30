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

assert(Math.abs(nodes.reduce((area, t) => area + t.area, 0) - nodes[0].room.area) < 0.00001);
assert(Math.abs(grid.portals.get(glass.id).reduce((a, e) => a + e.span, 0) - glass.width) < 0.00001);
assert(grid.at(0, p(6.5, 5.51)) && !grid.at(0, p(6.5, 5.2)));
heat(48);
assert(temps()[a] > 20);
const warm = temps();
run(23, 'thermWindow', glass.id);
heat(36);
assert(temps()[a] < warm[a] - 1.5);
assert(Math.abs(temps()[1] - warm[1]) < 0.3);
const was = b().n.heatWh;
heat(48);
const unlined = b().n.heatWh - was;
run(23, 'thermWindow', glass.id);
run(23, 'thermPanel', zone);
heat(48);
const prior = b().n.heatWh;
heat(48);
assert(b().n.heatWh - prior < unlined * 0.8);
check(
  'curved room conserves area, open window creates a measurable local draught and insulation cuts energy use',
);
const cash = home().funds;
run(23, 'thermPlace', nodes[23].key + ',30');
run(23, 'thermPlace', nodes[23].key + ',32');
assert(!go(23, 'thermPlace', nodes[23].key + ',33').ok);
assert(!go(23, 'thermPlace', nodes[23].key + ',00').ok);
assert.equal(home().funds, cash - 3200);
heat(36);
assert(temps()[23] > temps()[1] + 3);
const energy = b().n.heatWh,
  before = temps(),
  day = Math.floor(s.clock.minutes / 1440);
await load();
assert.deepEqual(temps(), before);
assert.equal(b().n.heatWh, energy);
assert.equal(data().heaters[nodes[23].key].set, 32);
home().powerOff = true;
heat(24);
assert(temps()[23] < before[23] - 4);
assert.equal(b().n.heatWh, energy);
assert(!b().n.heatW);
check('radiator pays once, saves local reading and position, loses power on an outage');
run(23, 'thermPlace', nodes[23].key + ',0');
run(23, 'temp', '0');
const priorBill = api.costOf(b());
s.clock.minutes = (day + 1) * 1440 - 1;
step(1);
assert.equal(b().n.lastHeatWh, energy);
assert.equal(b().n.heatWh, 0);
assert.equal(
  home()
    .ledger.filter((e) => e.label === 'Water & heat')
    .at(-1).amount,
  -priorBill * 100,
);
await load();
step(1);
assert.equal(home().ledger.filter((e) => e.label === 'Water & heat').length, 1);
check('actual metered energy billed once at midnight');
await reset();
const here = lot(),
  family = s.people[lo],
  map = api.envelope(s, db, here);
const place = map.nodes.find((a) => !a.level && a.area === 1);
Object.assign(family.location, { level: 0, x: place.x, z: place.z });
const controls = api.indoor(s, here.id);
controls.temperatures[place.key] = -850;
for (let i = 0; i < 20; i++) api.comfort(s, db, family);
assert(b(lo).n.exposure >= 50);
const beforeCoat = b(lo).n.feelsLike;
b(lo).n.warm = 1;
api.comfort(s, db, family);
assert.equal(b(lo).n.feelsLike, beforeCoat + 40);
controls.temperatures[place.key] = 1850;
for (let i = 0; i < 24; i++) api.comfort(s, db, family);
assert.equal(b(lo).n.exposure, 0);
check('dressing for cold and recovery use the local temperature over time');
