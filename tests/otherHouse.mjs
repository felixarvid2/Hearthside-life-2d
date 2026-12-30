import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export {journey} from './src/sim/journey';export {movePiece} from './src/life/publicSpace';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  write: false,
});
const c = {};
Function('module', bundle.outputFiles[0].text)(c);
const { GameCore, content } = c.exports,
  db = content();
const ok = (r) => assert(r.ok, r.reason);
const newGame = () => new GameCore({ content: db, saves: null });
c.exports.setStageBodyAvailability(() => true);
let game = newGame();
const draft = game.premadeHouseholds().find((h) => h.name === 'Berg');
ok(game.startNewGame('create', draft, 556));
let s = game.state();
const [lo, liv] = s.households[s.activeHouseholdId].memberIds;
const run = (action, data = {}) => game.manage({ kind: 'village', personId: lo, action, ...data });
const step = (n) => game.advanceTicks(n * 4);
const load = async () => {
  const backup = game.exportWorld();
  game = newGame();
  ok(await game.importWorld(backup));
  s = game.state();
};
const v = () => s.journal.village;
const hh = s.activeHouseholdId;
s.settings.autonomy = false;
s.settings.visitors = false;
s.settings.aging = 'off';

s.clock.minutes = 5 * 1440 + 480.25;
const family = () => s.journal.years[hh];
const act = (action, value, choice = 0, index = 0) =>
  game.manage({ kind: 'year', personId: lo, action, value, choice, index });
const home = s.households[hh].homeLotId;
ok(act('pet', 'Luna', 1, 3));
ok(act('expect', 'Iris', 0));
await load();
assert.equal(family().expected.due, s.clock.minutes + 4320);
family().expected.due = s.clock.minutes + 7;
s.journal.arc.homes[hh] ??= { score: {}, choice: {} };
s.journal.arc.homes[hh].choice.more = 'Ivar';
const other = Object.values(s.households).find(
  (x) => x.id !== hh && x.memberIds.some((id) => s.people[id].lifeStage === 'adult'),
);
ok(game.switchHousehold(other.id));
step(4);
await load();
const before = s.activeLotId;
step(20);
assert.equal(s.activeHouseholdId, other.id);
assert.equal(s.activeLotId, before);
const infants = () =>
  s.households[hh].memberIds.map((id) => s.people[id]).filter((p) => p.lifeStage === 'baby');
assert.equal(infants().length, 2);
assert.deepEqual(
  infants().map((x) => x.firstName),
  ['Iris', 'Ivar'],
);
for (const u of infants()) {
  assert(u.parentIds.includes(lo));
  assert.equal(u.location.kind, 'lot');
  assert.equal(u.location.lotId, home);
}
assert(family().leave[lo] > s.clock.minutes);
s.clock.minutes = 6 * 1440 - 1;
step(3);
ok(game.switchHousehold(hh));
await load();
assert.equal(family().pets[0].health, 98);
assert.equal(infants().length, 2);
assert(!family().expected);
console.log(
  'PASS births, sibling links, parental leave and pet care advance while looking after the other family',
);
