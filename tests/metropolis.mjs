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
const { travelFor, passageFor, sample, cityOf, point, worldPoint, dist, WALK, BLOCK } = c.exports;
const home = s.activeLotId,
  park = Object.values(s.lots).find((l) => l.venueType === 'park').id;
const neighbor = Object.values(s.lots).find((l) => l.kind === 'residential' && l.id !== home).id;
const plot = (id) => cityOf(s).plots.get(id),
  time = () => s.clock.minutes;
const move = (lotId, extra = {}) =>
  game.manage({ kind: 'streetMove', personId: lo, lotId, walk: true, ...extra });
const get = (id = lo) => s.people[id],
  ride = (id = lo) => passageFor(s, id);
const until = (pred, max = 75) => {
  for (let j = 0; j < max * 4; j++) {
    if (pred()) return;
    step(0.25);
  }
  assert(
    pred(),
    'timed out ' +
      JSON.stringify([
        time(),
        get().location,
        ride(),
        get().queue.map((a) => [a.interactionId, a.phase, a.failureReason]),
      ]),
  );
};
s.clock.minutes = 5 * 1440 + 540;
const childHome = get(liv).location.lotId;
ok(move(park));
assert(travelFor(s, lo));
assert(!ride());
until(() => ride());
let points = ride().stops;
assert(dist(points[0], plot(home).entry) < 0.001);
assert(dist(points.at(-1), plot(park).entry) < 0.001);
step(Math.round((ride().end - time()) * 0.35 * 4) / 4);
let current = sample(points, time());
assert(current.moving);
const progress = time();
await load();
assert.equal(time(), progress);
assert.deepEqual(ride().stops, points);
assert.deepEqual(sample(ride().stops, time()), current);
ok(move(neighbor));
assert(dist(sample(ride().stops, time()), current) < 0.001);
assert.equal(ride().to, neighbor);
until(() => !travelFor(s, lo));
assert.equal(get().location.lotId, neighbor);
assert.equal(s.activeLotId, neighbor);
assert.equal(get(liv).location.lotId, childHome);
assert.equal(get(liv).location.kind, 'lot');
game.select(liv);
assert.equal(s.activeLotId, childHome);
step(69);
assert.equal(get().location.kind, 'lot');
assert.equal(get().location.lotId, neighbor);
game.select(lo);
assert.equal(s.activeLotId, neighbor);
console.log(
  'PASS physical walk after exit, exact in-transit save, reroute, resident left at home and two addresses beyond hourly check',
);
const q = plot(home);
const stop = point(q.entry.x + 6.8, q.front - WALK);
ok(move(undefined, { stop }));
until(() => ride()?.stand && ride().end <= time());
assert(!travelFor(s, lo));
assert(dist(sample(ride().stops, time()), stop) < 0.001);
await load();
assert(dist(sample(ride().stops, time()), stop) < 0.001);
const goal = { x: 11, z: 22, level: 0 };
ok(move(home, { target: goal }));
assert(dist(ride().stops[0], stop) < 0.001);
until(() => get().location.kind === 'lot' && get().location.lotId === home);
until(() => get().queue.length === 0);
assert.equal(Math.floor(get().location.x), goal.x);
assert.equal(Math.floor(get().location.z), goal.z);
console.log('PASS choose sidewalk position, wait, save, resume to the selected tile inside another lot');
ok(game.travel([lo], neighbor));
ok(game.travel([liv], park));
assert(!game.travel([lo], park).ok);
assert.equal(s.schedule.filter((e) => e.kind === 'travelArrive').length, 2);
until(() => ride() && ride(liv));
const remote = get(liv).location;
await load();
assert.deepEqual(remote, get(liv).location);
until(() => !travelFor(s, lo) && !travelFor(s, liv));
assert.equal(get().location.lotId, neighbor);
assert.equal(get(liv).location.lotId, park);
console.log('PASS different members in simultaneous independent journeys, both destinations preserved');
