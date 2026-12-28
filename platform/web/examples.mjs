// Fresh, fictional saves made with public game commands. Never read a player's world.
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';

const bundle = await build({
  stdin: {
    contents: [
      "export { setStageBodyAvailability } from './src/characters/creator';",
      "export { GameCore } from './src/game/GameCore';",
      "export { content } from './src/content/index';",
      "export { modelHome } from './src/life/studio/district';",
      "export { layoutFile, familyFile, readDistrict } from './src/life/studio/neighbourhoodFile';",
    ].join('\n'),
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  write: false,
});
const mod = {};
Function('module', bundle.outputFiles[0].text)(mod);
const { GameCore, content, setStageBodyAvailability, layoutFile, readDistrict, familyFile, modelHome } =
  mod.exports;
setStageBodyAvailability(() => true);
const db = content();
const newGame = () => new GameCore({ content: db, saves: null, now: () => '2026-12-28T00:00:00.000Z' });
const ok = (r) => assert(r.ok, r.reason);
const game = newGame();
const draft = game.premadeHouseholds().find((h) => h.name === 'Ek');
ok(game.startNewGame('create', { ...draft, scenario: 'neighbourhood' }, 735));
const s = game.state();
const d = s.journal.districts[0];
ok(game.manage({ kind: 'district', id: d.id, name: 'Sommarängen' }));
function plot(index, name, source) {
  ok(game.manage({ kind: 'develop', index, name, source, districtId: d.id }));
}
plot(0, 'Villan', { plan: modelHome(s, db, 'Villan', true), tenure: 'sale' });
plot(2, 'Rosenhuset', { plan: modelHome(s, db, 'Rosenhuset', false), tenure: 'rent' });
plot(4, 'Lyckans kafé', { venue: 'cafe' });
plot(6, 'Rosparken', { venue: 'park' });
plot(7, 'Bokhörnan', { venue: 'library' });
plot(8, 'Sommarbadet', { venue: 'pool' });
const family = familyFile(s, d, game.exportWorld());
const buildings = layoutFile(s, db, d);
ok(family);
ok(buildings);

const replay = newGame();
ok(await replay.importWorld(family.text));
assert.equal(replay.state().clock.minutes, 390);
assert.equal(replay.state().journal.districts[0].plots.filter(Boolean).length, 6);
assert.equal(replay.state().journal.districts[0].name, 'Sommarängen');
assert.equal(replay.state().journal.album.length, 0);
const other = newGame();
ok(other.startNewGame('create', { ...draft, scenario: 'neighbourhood' }, 540));
const read = readDistrict(db, buildings.text);
ok(read);
ok(other.manage({ kind: 'settle', layout: read.layout }));
assert.equal(other.state().journal.districts[1].plots.filter(Boolean).length, 6);
assert(!/householdId|Alva|Nils|memories|data:image|album|postcard/.test(buildings.text));

mkdirSync('docs/downloads', { recursive: true });
writeFileSync('docs/downloads/Sommarangen-familjen-Ek.json', family.text);
writeFileSync('docs/downloads/Sommarangen-byggnader.json', buildings.text);
console.log('PASS Sommarängen, two homes and four public places, with and without a family');
