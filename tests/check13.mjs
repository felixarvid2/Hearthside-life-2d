import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';export {stationHouse as bakery} from './src/life/atelier';export {previewPlot as plot,modelHome} from './src/life/studio/district';",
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
s.settings.autoPayBills = true;
const home = s.households[s.activeHouseholdId].homeLotId;
const [grandparent, parent, kid] = s.households[s.activeHouseholdId].memberIds;
s.settings.aging = 'off';
const first = s.activeHouseholdId;
const shopplan = c.exports.bakery(db, 'Bageri');
const check = c.exports.plot(s, db, 'Bageri', { plan: shopplan, tenure: 'sale' });
ok(check);
s.households[first].funds = 10000000;
const district = s.journal.districts[0];
ok(
  game.manage({
    kind: 'develop',
    districtId: district.id,
    index: 0,
    name: 'Maj',
    source: { plan: c.exports.modelHome(s, db, 'Torpet', false), tenure: 'sale' },
  }),
);
const second = district.plots[0];
ok(game.manage({ kind: 'moveOut', people: [grandparent], objects: [], destination: second }));
const reload = async () => {
  const data = game.exportWorld();
  game = newGame();
  ok(await game.importWorld(data));
  s = game.state();
};
const grandma = s.people[grandparent].householdId;
s.settings.autonomy = false;
s.clock.minutes = 5 * 1440 + 555;
const doEvent = (action, m = {}) => game.manage({ kind: 'evening', personId: parent, action, ...m });
const own = () => s.journal.trades[first].shops;
const trade = (action, m = {}) => game.manage({ kind: 'trade', personId: parent, action, ...m });
ok(trade('open', { choice: 11, value: 'Ek' }));
ok(doEvent('bank', { m: 200 }));
ok(doEvent('associate', { m: 25, value: grandparent }));
ok(doEvent('dividend', { m: 100 }));
ok(doEvent('roommate', { value: grandparent, n: 50 }));
game.advanceTicks(12);
assert.equal(s.people[grandparent].location.lotId, home);
ok(doEvent('endRent'));
game.advanceTicks(100);
ok(doEvent('plan', { ids: ['business'], value: grandparent, id: 'shop0', n: 0 }));
ok(doEvent('decline', { n: 0 }));
assert.equal(own().length, 1);
ok(doEvent('plan', { ids: ['business'], value: grandparent, id: 'shop0', n: 0 }));
ok(doEvent('confirm'));
await reload();
assert.equal(own().length, 0);
assert.equal(s.journal.trades[grandma].shops[0].branch.cash, 100);
assert.equal(s.journal.trades[grandma].shops[0].owner, grandparent);
console.log(
  'PASS station house placement, shared accommodation, independent cash and transfer across households',
);
game.setMode('buy');
ok(game.startPlacement('billiard-table'));
outer: for (let z = 4; z < 20; z++)
  for (let x = 5; x < 20; x++) {
    game.placementTile(x, z);
    if (game.placement()?.ok) break outer;
  }
const result = game.confirmPlacement();
ok(result);
const id = result.objectId;
game.setMode('live');
game.advanceTicks(4 * 90);
// The new tenant can still be greeting both players.
for(let i=0;i<240 && [kid,parent].some(id=>s.people[id].queue.length);i++)game.advanceTicks(1);
ok(doEvent('pool', { value: kid, id, flag: true }));
game.advanceTicks(4 * 30);
ok(doEvent('shot', { id, n: 67, m: 55 }));
ok(game.switchHousehold(grandma));
game.advanceTicks(8);
await reload();
ok(game.switchHousehold(first));
game.advanceTicks(4 * 45);
const pair = s.journal.evening.pairs[0];
assert.equal(pair.score[0], 1);
assert(pair.start && !pair.suspended);
assert.equal(pair.turn, 1);
console.log('PASS match continues through switch and reload with turn and score intact');
