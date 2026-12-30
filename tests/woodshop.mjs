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

const pack = (base, n = 1) => ({
  format: 'hearthside-addon',
  version: 1,
  type: 'furniture',
  base,
  name: 'Björk ' + base,
  author: 'Lo',
  scope: 'adult',
  level: 0,
  cost: 130,
  tag: 'wood',
  shape: api.starting(base),
  revision: n,
});
const valid = [];
for (const frame of api.frames) {
  const a = pack(frame);
  const def = db.objects[frame];
  assert.deepEqual(api.dimensions(frame), def.footprint, frame);
  const samples = new Set();
  for (let n = 0; n < 7; n++) {
    Object.assign(a.shape, {
      back: n,
      legs: n % 5,
      arms: n % 3,
      top: n % 5,
      blocks: [api.extra(frame, n % 5)],
    });
    const text = JSON.stringify(a);
    assert(api.parsePack(text), frame);
    const piece = api.joinery({
      defId: frame,
      joinery: { frame, name: a.name, scope: a.scope, shape: a.shape },
    });
    const geometry = api.miniatureGeometry(frame, 0, undefined, undefined, { joinery: piece, def });
    assert(geometry.faces.length > 20);
    assert(
      geometry.colors.slice(1).every((t) => /^#[a-f0-9]{6}$/i.test(t)),
      frame,
    );
    assert(geometry.faces.every((f) => f.slice(0, 3).every((p) => p.every(Number.isFinite))));
    samples.add(JSON.stringify(geometry));
  }
  assert(samples.size >= 5, frame);
  valid.push(a);
}
assert.equal(valid.length, 14);
check('14 measured furniture frames with 98 independently built combinations, valid colour and coordinates');
const item = pack('sofa-tweed');
for (const edits of [
  { height: 500 },
  { width: -50 },
  { legs: 6 },
  { blocks: [[1, 0, 0, 52, 15, 15, 40, 1]] },
  { blocks: [null] },
  { blocks: Array(21).fill(api.extra(item.base, 1)) },
  { primary: 'bad' },
]) {
  const text = JSON.stringify({ ...item, shape: { ...item.shape, ...edits } });
  assert(!go(45, 'install', text).ok);
}
assert(!go(45, 'install', JSON.stringify({ ...item, base: 'square-lab' })).ok);
check('bounds and occupancy protect seats, beds and tabletops before installation');
item.shape.blocks.push(api.extra(item.base, 1));
run(45, 'install', JSON.stringify(item));
const funds = home().funds;
run(45, 'craft.pack1');
assert.equal(home().funds, funds - item.cost * 100);
const id = home().inventory.at(-1).object.id;
await load();
game.setMode('buy');
ok(game.startPlaceFromInventory(home().inventory.length - 1));
game.placementTile(6, 20);
ok(game.confirmPlacement());
const object = () => lot().objects[id];
assert(api.joinery(object()));
game.setMode('live');
const sit = (p) =>
  game
    .options(p, { kind: 'object', objectId: id, lotId: lot().id })
    .find((v) => v.interactionId === 'sit' && v.enabled);
assert(!sit(liv));
assert(sit(lo));
ok(game.queue(lo, sit(lo)));
assert(until(() => s.people[lo].location.posture === 'seated', 70));
assert.equal(s.people[lo].queue[0].target.objectId, id);
run(48, 'disable.pack1');
run(48, 'remove.pack1');
await load();
assert(api.joinery(object()));
assert.equal(s.people[lo].location.posture, 'seated');
assert(!sit(liv));
const plan = api.captureHouse(lot(), db, 'Vardagsrummet', true);
const file = api.designFile(db, plan);
ok(file);
const restored = api.readDesign(db, file.text);
ok(restored);
assert.deepEqual(restored.plan.objects.find((p) => p.joinery)?.joinery, object().joinery);
check(
  'paid craft, inventory placement, age gates, seat reservation and persistent custom geometry in shared houses',
);
