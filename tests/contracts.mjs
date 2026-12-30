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
run(1, 'unit', take(1, 'unit'));
const unit = () => square().leases[0],
  id = unit().id,
  tenant = take(2, 'rent.' + id);
const lodger = s.households[tenant].memberIds.find((i) =>
  ['adult', 'youngAdult', 'elder'].includes(s.people[i].lifeStage),
);
const price = 'price.' + id,
  hours = 'hours.' + id;
assert(!go(2, price, '1.2').ok);
assert(!go(2, price, '-5').ok);
assert(!go(2, hours, '19:66-08:25').ok);
run(2, price, '103');
run(2, hours, '21:35–08:12');
assert(api.quietHours(unit(), 21 * 60 + 35) && api.quietHours(unit(), 8 * 60 + 11));
assert(!api.quietHours(unit(), 21 * 60 + 34) && !api.quietHours(unit(), 8 * 60 + 12));
const lodging = api.valuation(db, lot(), unit());
assert.equal(lodging.area, 25);
assert(lodging.functions.has('bed') && lodging.windows > 0);
run(1, 'extend.' + id, take(1, 'extend.' + id));
const expanded = api.valuation(db, lot(), unit());
assert(expanded.area > lodging.area && expanded.estimate > lodging.estimate);
run(1, 'unit', take(1, 'unit'));
const other = square().leases[1].id;
run(2, 'value.' + other);
let standing = square().leases[1].rent;
run(2, 'rent.' + id, tenant);
assert(!go(2, hours, '05:00–21:00').ok);
run(2, price, '95');
assert(!go(2, 'accept.' + id).ok);
assert.equal(unit().rent, 103);
await load();
assert.equal(unit().offer.rent, 95);
check('custom lease pricing, measured space, appliances, light and minute-accurate quiet hours');
ok(game.switchHousehold(tenant));
run(2, 'accept.' + id, '', lodger);
assert(!go(2, 'accept.' + id, '', lodger).ok);
assert.equal(unit().rent, 103);
await load();
s.clock.minutes = 6 * 1440 - 1;
step(1);
assert.equal(unit().rent, 95);
assert(!unit().offer);
assert.equal(s.households[tenant].ledger.filter((e) => e.label.startsWith('Rent ·')).at(-1).amount, -10300);
assert.equal(square().leases[1].rent, standing);
run(2, price, '88', lodger);
ok(game.switchHousehold(hh));
run(2, 'decline.' + id);
assert.equal(unit().rent, 95);
assert(!unit().offer);
check('joint changes only take effect next day, last night invoiced at old rate and other leases unaffected');
run(2, price, '3900');
s.clock.minutes = 7 * 1440 - 1;
step(1);
assert(!unit().offer);
run(2, price, '74');
s.clock.minutes = 8 * 1440 - 1;
step(1);
assert(unit().offer?.confirmed);
await load();
s.clock.minutes = 9 * 1440 - 1;
step(1);
assert.equal(unit().rent, 74);
assert(!unit().offer);
check('NPC family refuses excess costs, agrees to a reduction and honours it across a save');
const house = lot(),
  walls = { ...house.walls };
house.walls = {};
api.syncUnits(s, house);
assert(unit().waived);
const dueCount = () => s.households[tenant].ledger.filter((e) => e.label.startsWith('Rent ·')).length;
const before = dueCount();
s.clock.minutes = 10 * 1440 - 1;
step(1);
assert.equal(dueCount(), before);
house.walls = walls;
api.syncUnits(s, house);
assert(!unit().waived);
check('opening the entire flat to the street pauses bills and restoring boundaries reactivates the lease');

await reset();
{
  const house = lot(),
    p = (x, z) => ({ x, z }),
    nav = game.sim.nav;
  const doorDef = Object.values(db.openings).find((d) => d.kind === 'door');
  const winDef = Object.values(db.openings).find((d) => d.kind === 'window');
  const paper = { designId: 'paper', paletteId: 'plain' };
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
    entry: p(8, 3),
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
  const glass = {
    id: 'win1',
    defId: winDef.id,
    at: 2,
    width: 1.4,
    purchasePrice: 0,
    boughtAt: 0,
    flip: false,
  };
  right.insets = [glass];
  const back = wall(p(12.5, 11.8), p(4.5, 11.8));
  const left = wall(p(4.5, 11.8), p(4.5, 5.4));
  nav.invalidate(house.id);

  Object.assign(s.people[lo].location, { lotId: house.id, level: 0, x: 8.5, z: 2.5 });
  run(1, 'unit', take(1, 'unit'));
  const lease = square().leases[0];
  lease.tenant = tenant;
  const shape = api.valuation(db, house, lease);
  assert(shape.area > 51.2 && shape.area < 55);
  assert.equal(shape.windows, 1);
  const path = (person, x, z) => {
    const privacy = api.privateSpace(s, s.people[person], house, nav);
    return nav.findPath(house.id, 0, api.exact(p(8.5, 3.8)), [api.exact(p(x, z))], privacy);
  };
  assert(path(lo, 8.5, 5.1));
  assert(!path(lo, 8.5, 5.8));
  assert(!path(lo, 8.5, 8));
  assert(path(lodger, 8.5, 8));
  lease.key = lo;
  assert(path(lo, 8.5, 8));
  lease.key = '';
  Object.assign(s.people[lo].location, { x: 8.5, z: 8 });
  const access = api.privateSpace(s, s.people[lo], house, nav);
  assert(nav.findPath(house.id, 0, api.exact(p(8.5, 8)), [api.exact(p(8.5, 3.8))], access));
  check('fractional area and privacy at an off-centre door, both sides of one tile, key and egress');
}
