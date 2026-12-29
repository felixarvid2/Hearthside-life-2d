// 3.0 campaign: start empty, age up, build, settle, host a reunion and share two ways.
import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export {drawRoom,chamfer,emptyPlan,rotatePlan} from './src/life/studio/draw';export {staircase,cover,walkPreview} from './src/life/studio/storeys';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';export {pruneProcessed} from './src/core/state';export * from './src/life/studio/district';export * from './src/life/studio/neighbourhoodFile';export {quarterStatus} from './src/life/quarter';export {familyGoals} from './src/life/generations';export {belongings} from './src/life/moving';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  write: false,
});
const c = {};
Function('module', bundle.outputFiles[0].text)(c);
const { GameCore, content, familyGoals, belongings } = c.exports,
  db = content();
const ok = (r) => assert(r.ok, r.reason);
const newGame = () => new GameCore({ content: db, saves: null });
c.exports.setStageBodyAvailability(() => true);
let game = newGame();
const draft = game.premadeHouseholds().find((h) => h.name === 'Ek');
ok(game.startNewGame('create', { ...draft, scenario: 'neighbourhood' }, 735));
let s = game.state();
s.settings.autoPayBills = true;
const home = s.households[s.activeHouseholdId].homeLotId;
const [grandparent, parent, kid] = s.households[s.activeHouseholdId].memberIds;
const city = (action, choice = 0, value = '', index = 0) =>
  ok(game.manage({ kind: 'city', personId: parent, action, choice, value, index }));
city('mode', 1);
const plan = c.exports.emptyPlan('Tower');
for (let level = 0; level < 5; level++) {
  ok(c.exports.drawRoom(plan, { x: 2, z: 2 }, { x: 11, z: 11 }, level));
  ok(c.exports.chamfer(plan, { x: 2, z: 2 }, level));
}
for (let level = 0; level < 4; level++)
  ok(c.exports.staircase(db, plan, { x: 4 + (level % 2) * 4, z: 4 }, level, 0, 'stair-oak-open'));
ok(c.exports.cover(db, plan, { x: 2, z: 2 }, { x: 11, z: 11 }, 4, 'gable', 'cedar-shake', 12));
const preview = c.exports.walkPreview(s, db, plan);
ok(preview);
assert.equal(preview.goal.level, 4);
let rotated = plan;
for (let k = 0; k < 4; k++) rotated = c.exports.rotatePlan(db, rotated);
assert.deepEqual(rotated.walls, plan.walls);
ok(
  game.manage({
    kind: 'develop',
    districtId: s.journal.districts[0].id,
    index: 8,
    name: 'Tower',
    source: { plan, tenure: 'sale' },
  }),
);
city('needs');
city('cellar');
city('garage');
city('vehicle', 3);
for (let d = 0; d < 4; d++) {
  if (d) city('district', d, 'Sol ' + d);
  for (let i = 0; i < 5; i++) {
    city('build', i, '8', d);
    city('settleFamily', i, 'Ek' + d + i, d);
  }
  city('build', 5, String(d), d);
  if (d === 0) city('build', 6, '10', d);
}
for (let i = 0; i < 5; i++)
  ok(game.manage({ kind: 'trade', personId: parent, action: 'open', choice: i % 3, value: 'Shop ' + i }));
city('mode', 2);
city('vote', 1);
game.advanceTicks(5760);
const data = game.exportWorld();
game = newGame();
ok(await game.importWorld(data));
s = game.state();
assert(s.journal.districts.length === 4);
assert.equal(s.lots[s.journal.districts[0].plots[8]].levels, 5);
assert(s.lots[s.journal.city.cellars[home]]);
assert.equal(Object.values(s.journal.city.apartments).flat().length, 3);
assert(Object.keys(s.households).length >= 20);
assert(s.journal.trades[s.activeHouseholdId].shops.length === 5);
assert.equal(s.journal.city.vehicles[s.activeHouseholdId], 3);
assert.equal(s.people[kid].parentIds.includes(parent), true);
assert.equal(s.people[parent].parentIds.includes(grandparent), true);
console.log('City roundtrip', Object.keys(s.households).length, Object.keys(s.people).length, data.length);
