import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export {journey} from './src/sim/journey';export {book} from './src/life/square/model'; export {trade} from './src/life/enterprise'; export * from './src/sim/city/post';export {calls} from './src/world/city/lines';export {dispatch} from './src/sim/city/services';export {movePiece} from './src/life/publicSpace';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
const { book, trade, postService, eta, inbox, calls, dispatch } = c.exports,
  home = s.activeLotId,
  target = Object.values(s.people).find((a) => a.firstName === 'Harriet'),
  to = target.id,
  other = target.householdId,
  dest = target.location.lotId;
const now = () => s.clock.minutes,
  box = () => s.post ?? [],
  unit = (id) => book(s.journal.square, id).n,
  cmd = (action, opt = {}) => game.manage({ kind: 'post', personId: lo, action, ...opt });
for (let p of Object.values(s.people)) p.career = null;
const until = (pred, max = 90) => {
  let end = now() + max;
  while (!pred() && now() < end) step(0.25);
  assert(pred(), JSON.stringify([now(), box(), s.people[to].location]));
};
unit(lo).card2 = 1;
const stock = () => trade(s).produce,
  start = stock(),
  funds = s.households[hh].funds;
ok(cmd('produce'));
ok(cmd('send', { text: 'Hälsningar från familjen!', to, card: 2 }));
assert.equal(s.households[hh].funds, funds - 2700);
assert.equal(unit(lo).card2, 0);
assert(!cmd('send', { text: '', to, card: 2 }).ok);
assert(!cmd('send', { text: '', to, card: 19 }).ok);
assert(!cmd('collect').ok);
const route = postService(s, home),
  at = eta(s, home);
step(Math.floor(at - now()) - 5);
const atNow = eta(s, home);
await load();
assert.equal(box().length, 2);
assert.equal(eta(s, home), atNow);
until(() => inbox(s, hh).length === 1, 90);
const van = s.passages[box()[0].carriedBy];
assert.equal(van.publicRun.service, 'post');
const call = calls(van).find((b) => b.id === home);
assert(now() >= call.open && now() <= call.close);
assert.equal(box()[1].pickedBy, van.id);
assert.equal(stock(), start);
await load();
ok(cmd('collect'));
until(() => box()[0].opened !== undefined, 48);
assert.equal(stock(), start + 10);
assert(!cmd('collect').ok);
console.log('PASS order paid once, dispatched at stop, collect groceries at entrance and persist');
await load();
assert.equal(stock(), start + 10);
ok(game.switchHousehold(other));
until(() => !!box()[1].at, 1500);
ok(cmd('collect', { personId: to }));
until(() => box()[1].opened !== undefined, 90);
assert.equal(unit(to).card2, 1);
await load();
assert.equal(unit(to).card2, 1);
assert.equal(unit(lo).card2, 0);
assert(!cmd('collect', { personId: to }).ok);
console.log('PASS physical card, sorting between rounds, new household, reload and no duplication');
