import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';export {bakery} from './src/life/atelier';export {previewPlot as plot,modelHome} from './src/life/studio/district';",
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
const until = (t) => game.advanceTicks(Math.round(4 * (t - s.clock.minutes)));
const kin = (action, a = {}) =>
  game.manage({ kind: 'kinship', action, personId: kid, other: grandparent, ...a });
const visit = { start: 1020, end: 1920 };
ok(kin('rights', { n: 7 }));
ok(kin('stay', visit));
assert(!kin('stay', visit).ok);
ok(kin('cancel'));
ok(kin('stay', visit));
until(1060);
assert.equal(s.people[kid].location.lotId, second);
const grandma = s.people[grandparent].householdId;
ok(game.switchHousehold(grandma));
until(1410);
assert.equal(s.people[kid].queue[0]?.interactionId, 'sleep');
await reload();
assert.equal(s.people[kid].householdId, first);
assert.equal(s.journal.family.stays.length, 1);
ok(game.switchHousehold(first));
until(2040);
assert.equal(s.people[kid].location.place, 'school');
until(2470);
assert.equal(s.people[kid].location.lotId, home);
assert.equal(s.journal.family.stays.length, 0);
if(s.people[parent].location.kind!=='lot'){
  assert(!kin('recipe',{other:parent,value:'Äppelkaka'}).ok);
  const ride=Object.values(s.passages).find(r=>r.people.includes(parent));
  assert(ride?.purpose==='return'&&ride.to===home);
  until(ride.end+1);
}
assert.equal(s.people[parent].location.lotId,home);
ok(kin('recipe', { other: parent, value: 'Äppelkaka' }));
console.log('PASS family, school and recipe');
const biz = (action, index = 0, choice = 0, value = '') =>
  game.manage({ kind: 'trade', personId: parent, action, index, choice, value });
ok(biz('open', 0, 1, 'Fika'));
ok(biz('open', 0, 3, 'Bullar'));
ok(biz('supervise', 0, 25, 'Lotta'));
assert(!biz('supervise', 1, 35, 'Lotta').ok);
ok(biz('supervise', 1, 30, 'Erik'));
ok(biz('make'));
ok(biz('prepare', 1));
for (let i = 4; i <= 10; i++) ok(biz('open', 0, i, 'Test ' + i)); // allow more than eight
const shore = (action, params = {}) => game.manage({ kind: 'coast', action, personId: parent, ...params });
ok(shore('create'));
ok(shore('buy'));
ok(shore('share', { target: grandma }));
const start = 1440 * 5 + 540,
  back = 1440 * 6 + 960;
ok(shore('reserve', { people: [parent, kid], start, back, bikes: true, sitter: true }));
await reload();
until(start + 90);
ok(game.switchHousehold(grandma));
game.advanceTicks(60);
ok(game.switchHousehold(first));
assert.equal(s.activeLotId, s.journal.coast.lots[0]);
ok(shore('repair', { choice: 2, target: '1' }));
const pane = Object.values(s.lots[s.activeLotId].openings).find(
  (o) => db.openings[o.defId].kind === 'window',
);
ok(game.manage({ kind: 'detail', part: 'window', id: pane.id, n: 3 }));
assert.equal(pane.trim, 3);
ok(shore('pier', { choice: 5 }));
ok(shore('fish', { target: kid }));
ok(shore('grill'));
ok(shore('party'));
ok(biz('prepare', 5));
ok(biz('prepare', 7));
assert(!biz('service', 7).ok);
await reload();
until(back + 90);
assert.equal(s.activeLotId, home);
assert.equal(s.journal.trades[first].shops.length, 9);
assert(s.journal.trades[first].shops[1].sales > 0);
console.log('PASS ferry, cottages, booking conflict, nine shops, fishing, swimming pier, reload, return');
