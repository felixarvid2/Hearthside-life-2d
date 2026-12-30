import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/life/modules';export * from './src/sim/city/rightOfWay';export * from './src/sim/city/connections';export * from './src/world/city/itinerary';export * from './src/world/city/blocks';export * from './src/world/free/math';export * from './src/life/workshop';export {journey,toggleJourney,following} from './src/sim/journey';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
const hh = s.activeHouseholdId;
s.settings.autonomy = false;
s.settings.autoPayBills = true;
s.settings.visitors = false;
s.settings.aging = 'off';
const act = (page, action, data = {}) =>
  game.manage({ kind: 'chapter', page, action, personId: lo, ...data });
const camp = (a, d) => act('camp', a, d),
  shop = (a, d) => act('shop', a, d),
  week = (a, d) => act('week', a, d);
const K = () => s.journal.chapters.camps[hh],
  W = () => s.journal.chapters.weeks[hh],
  B = () => s.journal.chapters.shops[hh];
s.clock.minutes = 5 * 1440 + 480;
for (const id of s.households[hh].memberIds) s.people[id].career = null;
const orig = game.exportWorld();
const reset = async () => {
  ok(await game.importWorld(orig));
  s = game.state();
};
const world = () => s.journal.chapters;
const tile = (x, z) => ({ x, z, level: 0 });
const funds = () => s.households[hh].funds;
const refresh = () => {
  for (const p of Object.values(s.people)) for (const k of Object.keys(p.needs)) p.needs[k] = 100;
};
ok(camp('book'));
step(82);
assert.equal(c.exports.journey(s).mode, 4);
await load();
assert.equal(c.exports.journey(s).people.length, 2);
step(105);
assert.equal(K().trip.phase, 'stay');
assert.equal(s.activeLotId, world().island);
const { sample, passageFor, conflict, channel, cityOf, worldPoint, dist, CANOE, validPassage } = c.exports;
const clock = () => s.clock.minutes;
const wait = (pred, max = 90) => {
  for (let i = 0; i < max * 4 && !pred(); i++) step(0.25);
  assert(pred(), 'timed out ' + JSON.stringify([clock(), K().booking, K().paddle, s.people[lo].location]));
};
const paddle = () => passageFor(s, lo),
  where = () => sample(paddle().stops, clock());
const here = () => cityOf(s).plots.get(world().island);
const set = () => {
  s.weather.current = 'clear';
  refresh();
};
const check = () => {
  const r = paddle();
  assert(r && r.purpose === 'paddle' && validPassage(r));
  assert.equal(r.id, K().paddle.occurrence);
  assert.equal(r.end, K().paddle.at);
  assert(r.people.every((id) => s.people[id].location.kind === 'offlot' && passageFor(s, id) === r));
  assert(dist(r.stops[0], r.stops.at(-1)) < 0.001);
  assert(r.stops.some((q) => q.by === CANOE && channel(q)));
  for (const p of Object.values(s.passages)) if (p !== r) assert(!conflict(r, p), p.id);
};
const arrive = () => {
  wait(() => !paddle() && !K().paddle, 92);
  for (const id of [lo, liv]) {
    const q = s.people[id].location;
    assert.equal(q.kind, 'lot');
    assert.equal(q.lotId, world().island);
  }
  assert(
    Math.hypot(
      s.people[lo].location.x - s.people[liv].location.x,
      s.people[lo].location.z - s.people[liv].location.z,
    ) > 0.4,
  );
};
let start = funds();
set();
ok(camp('paddle', { n: 1 }));
wait(() => paddle());
check();
assert.equal(funds(), start - 1500);
wait(() => where().by === CANOE && channel(where()) && where().moving);
step(1);
const a = where(),
  end = paddle().end;
await load();
assert.deepEqual(a, where());
ok(camp('cancel'));
assert(K().paddle.data.turning);
assert(paddle().end <= end);
assert(dist(a, where()) < 0.01);
await load();
arrive();
assert.equal(funds(), start - 1500);
console.log(
  'PASS sheltered circuit, correct boarding positions, save on the water, return early from exact position',
);
const calm = () => {
  const n = Math.floor(clock() / 360);
  if (n % 5 === 3) step((n + 1) * 360 - clock() + 0.25);
  set();
};
calm();
ok(camp('paddle', { n: 0 }));
wait(() => paddle());
check();
const far = paddle().stops.filter((q) => q.by === CANOE);
assert(Math.max(...far.map((q) => q.x)) - Math.min(...far.map((q) => q.x)) > 29);
arrive();
step(30);
console.log('PASS headland circuit, safe crossing and walking back to land');
ok(camp('company'));
ok(camp('hire', { other: lo }));
ok(camp('rental'));
calm();
start = funds();
ok(camp('tour', { n: 1 }));
wait(() => paddle());
check();
wait(() => channel(where()));
assert.equal(K().tours, 0);
assert.equal(funds(), start);
await load();
arrive();
assert.equal(K().tours, 1);
assert.equal(funds(), start + 5500);
await load();
step(5);
assert.equal(K().tours, 1);
assert.equal(funds(), start + 5500);
console.log('PASS guide and party, revenue only on landing, no repeat following save and reload');
