import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      [
        'world/placement',
        'building/facings',
        'life/studio/transfer',
        'world/free/canopy',
        'world/roofs',
        'building/exteriorPlans',
        'building/coverRoom',
        'content/exterior',
        'sim/weather',
        'world/free/steps',
        'world/walls',
        'world/rooms',
        'world/free/faces',
        'building/roomTransform',
        'building/roomShell',
        'world/free/math',
        'world/free/pose',
        'world/free/surfaces',
        'world/navgrid',
        'world/levels',
        'world/structure',
        'world/nav',
        'building/steps',
        'life/studio/district',
        'life/studio/draw',
        'life/studio/model',
        'life/studio/share',
        'life/studio/build',
        'game/GameCore',
        'content/index',
        'characters/creator',
      ]
        .map((m) => "export * from './src/" + m + "'")
        .join(';') +
      ";export {rafters} from './pixel/canopy.js';export {position} from './src/world/free/pose';export {point} from './src/world/free/math'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  write: false,
});
const c = {};
Function('module', bundle.outputFiles[0].text)(c);
const api = c.exports;
const {
  stepCount,
  staircase,
  runFor,
  point: p,
  dist,
  corners,
  GameCore,
  content,
  splitHeight,
  buildNavGrid,
  LotNav,
  exact,
} = api;
const roughly = (a, b, tol = 1e-6) => assert(Math.abs(a - b) < tol, a + ' vs ' + b);
const db = content(),
  finish = { designId: 'oak-planks', paletteId: 'natural-oak' };
api.setStageBodyAvailability(() => true);
const game = new GameCore({ content: db, saves: null });
const ok = (r) => assert(r.ok, r.reason ?? r.reasons?.join(', '));
ok(
  game.startNewGame(
    'create',
    game.premadeHouseholds().find((h) => h.name === 'Berg'),
    987,
  ),
);
const s = game.state(),
  lot = s.lots[s.activeLotId],
  actor = s.people[game.selected()];
const budget = () => s.households[s.activeHouseholdId].funds;
const stand = Object.values(lot.objects).find((o) => o.defId === 'tv-stand-low');
const tv = Object.values(lot.objects).find((o) => o.supportId === stand.id);
s.households[s.activeHouseholdId].funds = 3800000;
game.setMode('build');
game.setMode('buy');
const seat = Object.values(lot.objects).find((o) => o.defId.includes('sofa'));
const region = db.objects[seat.defId].finishes[0];
const layer = { part: 0, ink: '#7a9879', cm: 75, zone: region.id, pixels: '98abedaa0431'.repeat(72) };
const foot = { part: 1, ink: '#503824', cm: 80, mirror: true };
const stamp = (layers) => game.manage({ kind: 'facing', id: seat.id, layers });
for (const bad of [
  { cm: 0 },
  { cm: 100.1 },
  { part: -1 },
  { part: 31 },
  { pixels: 'abcdef00' },
  { ink: 'red' },
  { mirror: '1' },
  { zone: '<b>' },
]) {
  assert(!stamp([{ ...layer, ...bad }]).ok);
}
assert(!stamp([layer, layer]).ok);
ok(stamp([layer, foot]));
assert.deepEqual(seat.facings, [layer, foot]);
game.undo();
assert(!seat.facings);
game.redo();
assert.deepEqual(seat.facings, [layer, foot]);
ok(game.setObjectFinish(seat.id, region.id, region.swatches[0].id));
assert.deepEqual(seat.facings, [foot]);
game.undo();
assert.deepEqual(seat.facings, [layer, foot]);
game.redo();
assert.deepEqual(seat.facings, [foot]);
game.undo();
const reloaded = new GameCore({ content: db, saves: null });
ok(await reloaded.importWorld(game.exportWorld()));
assert.deepEqual(reloaded.state().lots[lot.id].objects[seat.id].facings, [layer, foot]);
console.log('PASS print validation, separate zones, finish swatch, undo and save round trip');
const full = api.captureHouse(lot, db, 'Hem');
const sanitised = api.cleanPlan(db, full);
const printed = sanitised.objects.find((o) => o.facings);
assert.deepEqual(printed.facings, [layer, foot]);
const privateDesign = api.designFile(db, full);
ok(privateDesign);
assert(privateDesign.text.includes(layer.pixels));
const shared = api.designFile(db, { ...full, objects: full.objects.map(api.unprinted) });
ok(shared);
assert(!shared.text.includes(layer.pixels));
assert(shared.text.includes(layer.ink));
s.journal.designs = [full];
const publicLibrary = api.collectionFile(s, db);
ok(publicLibrary);
assert(!publicLibrary.text.includes(layer.pixels));
const privateLibrary = api.collectionFile(s, db, true);
ok(privateLibrary);
assert(privateLibrary.text.includes(layer.pixels));
assert.equal(printed.facings[0].pixels, layer.pixels);
assert.equal(seat.facings[0].pixels, layer.pixels);
const restored = api.readDesign(db, shared.text);
ok(restored);
console.log('PASS share without pixels, preserve custom colour, household data unchanged, opt-in collection');
