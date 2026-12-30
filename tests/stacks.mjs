import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export {journey} from './src/sim/journey';export * from './src/world/city/lines';export {movePiece} from './src/life/publicSpace';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
s.clock.minutes = 1030;
for (const id of [lo, liv]) s.people[id].career = null;
const city = (action, choice = 0, value = '', index = 0) =>
  game.manage({ kind: 'city', personId: lo, action, choice, value, index });
const home = s.activeLotId;
ok(city('cellar'));
const cellar = s.journal.city.cellars[home];
if (!s.journal.districts.length) ok(city('district', 0, 'Staden'));
const d = s.journal.districts[0],
  slot = d.plots.findIndex((x) => !x);
ok(city('build', slot, '10'));
const base = d.plots[slot],
  units = s.journal.city.apartments[base];
step(0.25);
const { passageFor, passenger, cityOf, validPassage, lineMap, flats, doorId } = c.exports,
  plot = (id) => cityOf(s).plots.get(id);
const who = () => s.people[lo],
  ride = () => passageFor(s, lo),
  clock = () => s.clock.minutes;
const move = (lotId, together = [liv], extras = {}) =>
  game.manage({ kind: 'streetMove', personId: lo, lotId, together, ...extras });
const until = (pred, minutes = 120) => {
  let i = 0;
  while (!pred() && i++ < minutes * 4) step(0.25);
  assert(pred(), JSON.stringify([who().location, s.feed.slice(-3)]));
};

const [a, b, c3] = units;
assert.equal(units.length, 3);
const site = plot(base);
const ls = flats(cityOf(s), site);
assert.deepEqual(
  ls.map((q) => q.id),
  [base, ...units],
);
assert.deepEqual(
  ls.map((q) => q.lift || 0),
  [0, 6, 9, 12],
);
assert.equal(doorId(s, cellar), home);
for (const unit of units) {
  const q = plot(unit);
  assert.equal(doorId(s, unit), base);
  assert.equal(q.curb, site.curb);
  assert.equal(q.steps, site.steps);
  assert.deepEqual(s.addresses[unit], s.addresses[base]);
}
const network = lineMap(cityOf(s));
for (const row of network.list) {
  assert(!row.stations.some((p) => units.includes(p.id) || p.id === cellar));
}
assert(network.connections.get(base)?.length);
assert.equal(network.stops.get(a), network.stops.get(c3));
assert.equal(network.connections.get(a), network.connections.get(base));
console.log(
  'PASS apartments, grade-level rooms and cellar share one physical entrance, mail round and bus stop',
);
for (const to of [cellar, home, a, c3, b, base, home]) {
  const from = who().location.lotId;
  const stairs = doorId(s, from) === doorId(s, to);
  ok(move(to));
  until(() => ride());
  let r = ride();
  assert.equal(r.people.length, 2);
  assert.equal(r.mode === 5, stairs);
  const low = plot(from).lift || 0,
    high = plot(to).lift || 0;
  assert.equal(r.stops[0].height ?? 0, low);
  assert.equal(r.stops.at(-1).height ?? 0, high);
  assert(validPassage(r));
  if (stairs) {
    assert(r.stops.length >= Math.abs(high - low) * 6);
    for (let i = 0; i < 2; i++) {
      const path = r.approaches[r.people[i]].leave;
      assert.equal(path.length >= 18, true);
      assert(
        path.every(
          (q, i) =>
            q.z <= plot(to).steps.z + 0.26 &&
            q.by === 0 &&
            (!i || Math.abs((q.height ?? 0) - (path[i - 1].height ?? 0)) < 0.2),
        ),
      );
      for (const q of path)
        assert((q.height || 0) >= Math.min(low, high) && (q.height || 0) <= Math.max(low, high));
    }
  }
  step(Math.floor((r.end - clock()) * 2) / 4);
  const middle = passenger(r, clock(), 0);
  if (stairs) assert(middle.height !== low && middle.height !== high);
  await load();
  assert(ride());
  assert.deepEqual(passenger(ride(), clock(), 0), middle);
  until(() => !ride());
  assert.equal(s.activeLotId, to);
  const [p, q] = [lo, liv].map((id) => s.people[id].location);
  assert.equal(p.kind, 'lot');
  assert.equal(q.kind, 'lot');
  assert.equal(q.lotId, to);
  assert.notEqual(p.x + ' ' + p.z, q.x + ' ' + q.z);
}
console.log(
  'PASS both residents keep their floor height and individual paths through seven journeys and reloads',
);
