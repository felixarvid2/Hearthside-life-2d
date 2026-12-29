import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';export {setStageBodyAvailability} from './src/characters/creator'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  write: false,
});
const c = {};
Function('module', bundle.outputFiles[0].text)(c);
const { GameCore, content, setStageBodyAvailability } = c.exports;
setStageBodyAvailability(() => true);
const db = content(),
  newGame = () => new GameCore({ content: db, saves: null });
const ok = (r) => assert(r.ok, r.reason);
let game = newGame();
const draft = game.premadeHouseholds().find((h) => h.name === 'Berg');
const world = () => game.state(),
  owner = () => world().households[world().activeHouseholdId],
  here = () => world().lots[world().activeLotId];
for (const size of [24, 32, 48]) {
  ok(game.startNewGame('create', { ...draft, emptyPlot: size }, 556));
  assert.equal(game.mode(), 'build');
  assert.equal(here().width, size);
  assert.equal(here().depth, size);
  for (const key of ['walls', 'objects', 'floors']) assert.equal(Object.keys(here()[key]).length, 0);
  assert.equal(owner().funds, 1200000);
}
ok(game.startNewGame('create', draft, 556));
const home = here().id,
  initial = owner().funds,
  objects = Object.keys(here().objects);
assert(objects.length);
assert(!game.editSite(32, 'Construction').ok);
game.setMode('build');
ok(game.editSite(32, 'Construction'));
const plot = here().id;
assert.notEqual(plot, home);
assert.equal(owner().funds, initial);
game.setBuildTool({ kind: 'room' });
ok(game.buildApply({ level: 0, from: { x: 4, z: 4 }, to: { x: 10, z: 10 } }));
const after = owner().funds;
assert(after < initial);
assert(game.undo());
assert.equal(owner().funds, initial);
assert(game.redo());
assert.equal(owner().funds, after);
const file = game.exportWorld();
game = newGame();
ok(await game.importWorld(file));
assert.equal(here().id, home);
assert.deepEqual(Object.keys(here().objects).sort(), objects.sort());
assert.equal(owner().funds, after);
game.setMode('build');
ok(game.editSite(32));
assert.equal(here().id, plot);
assert.equal(Object.keys(here().walls).length, 24);
game.setMode('buy');
assert.equal(here().id, plot);
game.setMode('live');
assert.equal(here().id, home);
const quote = game.movePreview(plot);
ok(quote);
assert.equal(quote.cost, 500000);
ok(game.moveHousehold(plot));
assert.equal(owner().homeLotId, plot);
assert.equal(owner().funds, after + quote.proceeds - quote.cost);
assert(!world().lots[plot].buildSiteFor);
console.log('PASS empty homes, project budget, undo, save, reload, move and land price');
