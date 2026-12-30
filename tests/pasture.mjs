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

const styles = Object.values(api.exteriorOf(db).fences);
const images = new Set();
for (const d of styles) {
  const sprite = (r, j = 0) => api.railPixels(d, 0, true, r, j);
  for (let r = 0; r < 4; r++) {
    const { data, frame } = sprite(r);
    assert(data.length === frame[2] * frame[3] * 4 && data.some((x) => x === 255 || x === 112));
  }
  images.add(Buffer.from(sprite(0).data).toString('base64'));
  if (d.kind === 'gate' && !d.style.endsWith('Arch')) assert.notDeepEqual(sprite(0).data, sprite(0, 7).data);
}
assert.equal(images.size, styles.length);
check(
  'individual pixel geometry and changing hinged leaves across all ' +
    styles.length +
    ' fence and gate designs',
);
const cash = () => home().funds;
const yard = () => api.assigned(b(), lot(), 'hen');
const animal = () => s.animals[api.animalId(hh, 'hen', 0)];
run(20, 'newhen', 'Una');
step(7);
const paid = cash();
game.setMode('build');
const tool = { kind: 'fence', shape: 'pen', defId: 'picket-white', gate: 'gate-picket', side: 'e' };
game.setBuildTool(tool);
const target = { from: { x: 1, z: 20 }, to: { x: 5, z: 23 }, level: 0 };
const plan = game.buildPreview(target);
assert(plan.ok, JSON.stringify(plan));
assert.equal(plan.cost, 18600);
ok(game.buildApply(target));
assert.equal(paid - cash(), plan.cost);
assert.equal(api.pastures(lot()).length, 1);
const field = api.pastures(lot())[0];
assert.equal(field.area, 12);
assert.equal(field.gates.length, 1);
assert.equal(field.gates[0].f.defId, 'gate-picket');
assert(game.undo());
assert.equal(cash(), paid);
assert.equal(api.pastures(lot()).length, 0);
assert(game.redo());
assert.equal(api.pastures(lot()).length, 1);
const invalid = { ...target, to: { x: 2, z: 23 } };
assert(!game.buildPreview(invalid).ok);
game.setMode('live');
run(20, 'assignPen0', field.id);
assert.equal(yard().area, 12);
assert(!yard().contains(animal()));
let prev = animal().x,
  through = false;
for (let j = 0; j < 320; j++) {
  step(0.25);
  const { x, z } = animal();
  if (prev >= 5 && x < 5) {
    assert.equal(Math.floor(z), 21);
    through = true;
  }
  if (through) assert(yard().contains(animal()));
  prev = x;
  if (j === 15 || j === 210) await load();
}
assert(through);
check(
  'real pen perimeter and gate cost, atomic undo, assign a hen and track the only crossing across two reloads',
);
game.setMode('build');
game.setBuildTool({ kind: 'eraseFence' });
ok(game.buildApply({ from: { x: 1.55, z: 20 }, level: 0 }));
assert(!yard());
assert(game.undo());
assert(yard());
game.setMode('live');
run(20, 'freeRange0');
assert(!yard());
run(20, 'pen0');
assert(yard());
assert.equal(api.pastures(lot()).length, 2);
assert(game.undo());
assert(!yard());
assert.equal(api.pastures(lot()).length, 1);
check('a missing section opens the boundary, reassignment, automated clear ground placement and undo');
