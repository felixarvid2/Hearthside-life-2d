import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
const draft = game.premadeHouseholds().find((h) => h.name === 'Ek');
ok(game.startNewGame('create', { ...draft, scenario: 'neighbourhood' }, 735));
let s = game.state();
s.settings.autonomy = false;
s.clock.minutes = 5 * 1440 + 480;
s.settings.aging = 'off';
const hh = s.households[s.activeHouseholdId],
  worker = hh.memberIds[1],
  kid = hh.memberIds[2],
  lot = s.lots[s.activeLotId];
for (const [id, activity, price] of [
  ['model-railway', 'runTrain', 325],
  ['billiard-table', 'playBilliards', 650],
]) {
  const money = hh.funds;
  game.setMode('buy');
  ok(game.startPlacement(id));
  outer: for (let z = 4; z < lot.depth; z++)
    for (let x = 5; x < lot.width; x++) {
      game.placementTile(x, z);
      if (game.placement()?.ok) break outer;
    }
  const result = game.confirmPlacement();
  ok(result);
  assert.equal(money - hh.funds, price * 100);
  game.setMode('live');
  const opt = game
    .options(kid, { kind: 'object', objectId: result.objectId })
    .find((x) => x.interactionId === activity);
  assert(opt?.enabled, opt?.reason || id);
  s.people[kid].needs.fun = 40;
  ok(game.queue(kid, opt));
  game.advanceTicks(4 * 60);
  assert(s.people[kid].needs.fun > 46, activity);
  console.log('PASS', id, price, activity);
}
const trade = (action, choice = 0, value = '') =>
  game.manage({ kind: 'trade', personId: worker, action, value, choice });
ok(trade('open', 3, 'Familjebageri'));
const stations = ['counter', 'stove', 'sink', 'dining'];
for (let i = 0; i < 4; i++) {
  let obj = Object.values(lot.objects).find((o) => db.objects[o.defId].subcategory === stations[i]);
  if (!obj) obj = Object.values(lot.objects).find((o) => db.objects[o.defId].subcategory === 'counter');
  if (!obj) obj = Object.values(lot.objects).find((o) => db.objects[o.defId].subcategory === 'dining');
  assert(obj, stations[i]);
  ok(trade('station', i, obj.id));
}
const shop = () => s.journal.trades[hh.id].shops[0];
for (let i = 0; i < 4; i++) {
  ok(trade('bake'));
  game.advanceTicks(4 * 10);
  if (i === 2) {
    const data = game.exportWorld();
    game = newGame();
    ok(await game.importWorld(data));
    s = game.state();
  }
  game.advanceTicks(4 * 45);
  assert.equal(shop().branch.phase, (i + 1) % 4);
}
assert.equal(shop().stock, 4);
console.log('PASS bakery, four timed tasks with mid-shift reload');
