import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export {journey} from './src/sim/journey';export {book} from './src/life/square/model';export {movePiece} from './src/life/publicSpace';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
const { book } = c.exports,
  home = s.activeLotId,
  lot = () => s.lots[home],
  other = Object.keys(s.households).find((h) => h !== hh),
  b = () => book(s.journal.square, hh),
  bot = () => s.cleaners?.[hh],
  now = () => s.clock.minutes;
const tickUntil = (pred, max = 90) => {
  let end = now() + max;
  while (!pred() && now() < end) step(0.25);
  assert(pred(), JSON.stringify([now(), bot(), b().n]));
};
for (let p of Object.values(s.people)) p.career = null;
const id = Object.values(lot().objects).find((o) => /toilet/.test(o.defId)).id;
const dirt = () => lot().objects[id].condition.dirt;
Object.assign(b().n, { robot: 1, service: 100, dust0: 92 });
Object.assign(b().t, { machine: 'obj_robot', serial: 'Milo' });
lot().objects[id].condition.dirt = 0.88;
step(0.75);
tickUntil(() => bot().task === id, 120);
ok(game.switchHousehold(other));
step(0.5);
const backup = JSON.parse(JSON.stringify(bot()));
await load();
assert.deepEqual(bot(), backup);
let last = bot(),
  moves = 0;
while (!bot().remaining && moves < 150) {
  const before = { ...last };
  step(0.25);
  last = bot();
  moves++;
  assert(Math.hypot(last.x - before.x, last.z - before.z) <= 0.339);
}
assert.equal(bot().task, id);
assert(dirt() > 0.6);
await load();
tickUntil(() => dirt() === 0, 6);
assert(b().n.scrubbed >= 1 && b().n.dust0 < 92);
console.log(
  'PASS autonomous cleaning in the original home, physical path and reload during both motion and cleaning',
);
lot().objects[id].condition.dirt = 0.96;
s.clock.minutes = 1439;
step(1);
assert(dirt() >= 0.9);
assert(b().n.service === 88);
console.log('PASS missing a spot at midnight does not clean it');
