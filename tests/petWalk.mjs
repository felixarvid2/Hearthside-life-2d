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

s.clock.minutes = 5 * 1440 + 480.25;
const family = () => s.journal.years[hh];
const act = (action, value, choice = 0, index = 0) =>
  game.manage({ kind: 'year', personId: lo, action, value, choice, index });
const home = s.households[hh].homeLotId;
ok(act('pet', 'Luna', 1, 3));
const { passenger, validPassage, cityOf, worldPoint } = c.exports;
const pet = () => Object.values(s.animals).find((a) => a.house === hh);
const person = () => s.people[lo];
const ride = () => s.passages?.[pet().bound];
const pos = (i) => passenger(ride(), s.clock.minutes, i);
const near = (p, q) => Math.hypot(p.x - q.x, p.z - q.z) < 0.001;
const onMap = (p) => worldPoint(cityOf(s).plots.get(p.lotId), p);
const start = onMap(person().location);
ok(act('walk'));
assert(ride());
assert(validPassage(ride()));
assert(near(pos(0), start));
assert(near(pos(1), onMap(pet())));
assert(!act('walk').ok);
const park = cityOf(s).plots.get(pet().goal);
assert.equal(park.lot.venueType, 'park');
let atPark = false;
const mid = ride().start + Math.floor((ride().end - ride().start) * 0.32);
step(mid - s.clock.minutes);
const keep = [pos(0), pos(1)];
await load();
assert.deepEqual(keep, [pos(0), pos(1)]);
for (let i = 0; i < 800 && ride(); i++) {
  const q = pos(0);
  if (Math.abs(q.x - park.x - park.lot.entry.x) < 5 && q.z < park.z + park.lot.depth - 8 && q.z > park.z)
    atPark = true;
  step(0.25);
}
assert(!ride());
assert(atPark);
assert.equal(person().location.kind, 'lot');
assert.equal(person().location.lotId, home);
assert(near(onMap(person().location), start));
assert.equal(family().pets[0].bond, 21);
console.log(
  'PASS walk together, reach park, save on the street and arrive back at separate starting positions',
);
step(12);
for (const n of [0.5, 9]) {
  ok(act('walk'));
  step(n);
  const before = [pos(0), pos(1)];
  ok(act('turnBack'));
  assert(near(before[0], pos(0)) && near(before[1], pos(1)));
  assert(validPassage(ride()));
  await load();
  step(18);
  assert(!ride());
  assert.equal(person().location.lotId, home);
  assert.equal(person().location.kind, 'lot');
}
assert.equal(family().pets[0].bond, 21);
console.log('PASS turn back before or after reaching the gate, no duplicate bond award');
