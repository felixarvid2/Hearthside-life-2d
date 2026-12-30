import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents: `
       export {spread} from "./src/life/square"
       export {restricted} from "./src/life/square/model"
       export {setStageBodyAvailability} from './src/characters/creator'
       export {GameCore} from './src/game/GameCore'
       export {content} from './src/content/index'`,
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

const step = (n) => game.advanceTicks(n * 4);
const load = async () => {
  const backup = game.exportWorld();
  game = newGame();
  ok(await game.importWorld(backup));
  s = game.state();
};
const hh = s.activeHouseholdId;
s.settings.autonomy = false;
s.settings.autoPayBills = true;
s.settings.visitors = false;
s.settings.aging = 'off';
const use = (action, data = {}, personId = lo) => game.manage({ kind: 'arc', personId, action, ...data });
const home = () => s.households[hh];
const world = () => s.journal.arc;
const cafe = () => world().cafes[hh][0];
s.clock.minutes = 5 * 1440 + 480;
s.schedule = s.schedule.filter((e) => e.kind !== 'visitArrive');
const original = game.exportWorld();
const lot = () => s.lots[s.activeLotId];
const reset = async () => {
  ok(await game.importWorld(original));
  s = game.state();
};
const square = () => s.journal.square;
const b = (id = hh) => square().books[id];
const show = (n, p = lo) => c.exports.spread(s, db, s.people[p], n);
const choice = (n, key, p = lo) => show(n, p).actions.find((a) => a.key === key);
const go = (step, key, value = '', personId = lo) =>
  game.manage({ kind: 'square', step, key, value, personId });
const take = (n, k, p = lo) => choice(n, k, p)?.options?.[0]?.[0];
const run = (n, k, value = '', p = lo) => ok(go(n, k, value, p));
const finish = (n, k, value = '', p = lo) => {
  run(n, k, value, p);
  step(65);
  assert(b().n['chapter' + n], k + ' incomplete: ' + JSON.stringify(s.feed.slice(-3)));
};
const check = (name) => console.log('PASS ' + name);
for (let i = 0; i < 60; i++) {
  const page = show(i);
  assert.equal(new Set(page.actions.map((z) => z.key)).size, page.actions.length);
}
assert(!go(59, 'pass').ok);
assert(!go(20, 'newhen', '').ok);
assert(!go(30, '__proto__').ok);
check('60 chapter menus, unique actions and unavailable options');
const r = take(1, 'unit');
assert(r);
run(1, 'unit', r);
const unit = () => square().leases[0],
  id = unit().id,
  tenant = take(2, 'rent.' + id);
const baseArea = unit().tiles.length;
run(1, 'extend.' + id, take(1, 'extend.' + id));
const area = unit().tiles.length;
assert(area > baseArea);
run(2, 'rent.' + id, tenant);
const tenants = s.households[tenant].memberIds,
  members = () => tenants.map((id) => s.people[id]);
const onRoad = () => Object.values(s.passages).find((r) => r.people.includes(tenants[0]));
const previous = unit().previous,
  assigned = unit().lot;
const loc = (p) => p.location;
const until = (pred, n = 80) => {
  for (let i = 0; i < 4 * n && !pred(); i++) step(0.25);
  assert(
    pred(),
    JSON.stringify(members().map((p) => [p.moveOrder, p.location, p.queue.map((a) => a.interactionId)])),
  );
};
assert(members().every((p) => loc(p).lotId === previous && p.moveOrder.dest === assigned));
until(() => onRoad());
assert.deepEqual(new Set(onRoad().people), new Set(tenants));
assert.equal(onRoad().from, previous);
assert.equal(onRoad().to, assigned);
step(0.5);
const before = onRoad().stops;
await load();
assert.deepEqual(onRoad().stops, before);
until(() => !onRoad());
assert(members().every((p) => loc(p).kind === 'lot' && loc(p).lotId === assigned));
for (const p of members()) {
  const tile = p.queue[0]?.target;
  assert(tile && unit().tiles.includes([tile.level ?? 0, tile.x, tile.z].join(':')), JSON.stringify(tile));
}
until(() => members().every((p) => !p.moveOrder));
const key = (p) => [p.location.level, Math.floor(p.location.x), Math.floor(p.location.z)].join(':');
assert.equal(new Set(members().map(key)).size, tenants.length);
assert(members().every((p) => unit().tiles.includes(key(p))));
console.log('PASS tenants carry their orders across save, walk to their own flat and use separate tiles');
ok(game.switchHousehold(tenant));
assert.equal(s.activeLotId, assigned);
const adult = members().find((p) => ['adult', 'youngAdult', 'elder'].includes(p.lifeStage));
run(3, 'end.' + id, '', adult.id);
assert.equal(s.households[tenant].homeLotId, previous);
assert(members().every((p) => p.location.lotId === assigned));
until(() => onRoad());
assert.equal(onRoad().to, previous);
assert.equal(onRoad().from, assigned);
await load();
until(() => !onRoad());
assert(members().every((p) => p.location.kind === 'lot' && p.location.lotId === previous));
console.log('PASS ending the lease starts a second actual journey back to the original home');
