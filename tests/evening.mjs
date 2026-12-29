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
}
const event = (action, payload = {}) =>
  game.manage({ kind: 'evening', personId: worker, action, ...payload });
const table = (id) => Object.values(lot.objects).find((o) => o.defId === id).id;
const id = table('billiard-table'),
  rail = table('model-railway');
const state = () => game.state().journal.evening;
const reload = async () => {
  const v = game.exportWorld();
  game = newGame();
  ok(await game.importWorld(v));
  s = game.state();
};
ok(event('club', { value: 'Ek', ids: [kid], id: '0010001110111110111000100', n: 6 }));
ok(event('party'));
ok(event('pool', { id, value: kid, flag: true }));
game.advanceTicks(4 * 20);
assert(state().pairs[0]?.start, JSON.stringify([state().pairs, s.people[kid].queue, s.feed.slice(-3)]));
ok(event('shot', { id, n: 67, m: 55 }));
await reload();
assert.equal(state().pairs[0].score[0], 1);
for (let i = 0; i < 4; i++) {
  game.advanceTicks(24);
  ok(event('shot', { id, n: 24, m: 82, flag: true }));
}
game.advanceTicks(16);
assert.equal(state().pairs.length, 0);
assert.equal(state().clubs[hh.id].champ, worker);
console.log('PASS paired match, manual bank shots, mid-match reload');
ok(event('dance', { value: kid }));
game.advanceTicks(80);
assert(state().pairs[0]?.start);
game.cancel(kid, s.people[kid].queue[0].id);
game.advanceTicks(12);
assert(!state().pairs.length && !s.people[worker].queue.some((a) => a.data.duet));
assert(!event('rails', { id: rail, value: '0'.repeat(36) }).ok);
ok(event('rails', { id: rail, value: '411115200002311116100000000000000000' }));
ok(event('train', { id: rail, value: kid }));
const before = s.households[hh.id].funds;
game.advanceTicks(240);
assert.equal(s.households[hh.id].funds - before, 1500);
console.log('PASS paired cancellation, rails, delivery');
const open = (choice, value) =>
  game.manage({ kind: 'trade', personId: worker, action: 'open', choice, value });
ok(open(11, 'Train shop'));
ok(open(12, 'Pool hall'));
ok(open(3, 'Bakery'));
for (let n = 0; n < 3; n++) ok(event('bank', { n, m: 200 }));
const stores = () => s.journal.trades[hh.id].shops;
ok(game.manage({ kind: 'trade', personId: worker, action: 'prepare', index: 2 }));
const cash = () => stores().reduce((a, c) => a + c.branch.cash, 0);
const saved = cash();
ok(event('orderCoffee', { n: 1, m: 2 }));
assert.equal(cash(), saved);
ok(event('plan', { ids: ['business'], id: 'shop0', n: 0, value: hh.memberIds[0] }));
await reload();
assert.equal(cash(), saved);
ok(event('confirm'));
assert.equal(stores()[0].owner, hh.memberIds[0]);
assert(!event('confirm').ok);
console.log('PASS new businesses, funds, internal sales, confirmed handover');
const bench = Object.values(s.lots[s.activeLotId].objects).find((o) =>
  ['counter', 'dining', 'games', 'desk', 'end', 'coffee'].includes(db.objects[o.defId].subcategory),
);
assert(bench);
for (let step = 0; step < 3; step++) {
  ok(event('craft', { value: 'Blå loket', id: bench.id, n: 1 }));
  assert(!event('exhibit', { id: rail }).ok);
  game.advanceTicks(4 * 46);
}
ok(event('exhibit'));
ok(event('vote', { personId: kid, value: worker }));
await reload();
assert.equal(state().clubs[hh.id].votes[kid], worker);
assert(!event('sell').ok);
ok(event('return'));
ok(event('gift', { value: kid }));
assert.equal(state().legacy.projects[kid].model, 'Blå loket');
assert.equal(state().legacy.projects[worker].step, 0);
console.log('PASS timed model project, exhibition, loan protection, voting, reload, return and gift');
