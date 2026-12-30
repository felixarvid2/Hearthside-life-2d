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

assert(pet());
const treat = () => family().pets[0];
const inScene = () => s.journal.chapters.jobs.find((j) => j.key?.startsWith('pet.'));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const thought = () => [
  pet().task,
  pet().term,
  pet().route.length,
  pet().x,
  pet().z,
  pet().waiting,
  inScene()?.started,
  person().queue[0]?.phase,
];
ok(act('train'));
assert(!act('train').ok);
assert.equal(treat().skill, 0);
for (let i = 0; i < 200 && !inScene()?.started; i++) {
  const before = { ...pet() };
  step(0.25);
  assert(dist(before, pet()) <= 0.52);
}
assert(inScene()?.started, JSON.stringify(thought()));
assert(dist(pet(), person().location) < 1.76);
step(5);
const kept = { ...pet() };
await load();
assert.deepEqual(pet(), kept);
step(25);
assert.equal(treat().skill, 1);
assert.equal(treat().bond, 21);
assert(!inScene());
assert(!act('play').ok);
step(65);
ok(act('play'));
step(1);
game.cancel(lo, person().queue[0].id);
step(25);
assert.equal(treat().bond, 21);
assert(!inScene());
console.log(
  'PASS the dog walks up to a trainer, learns once on completion and earns nothing from a cancelled game',
);
const site = s.lots[home],
  bed = Object.values(site.objects).find((o) => /rug/.test(o.defId));
const book = (s.journal.square.books[hh] ??= { n: {}, t: {} });
assert(bed);
book.t.pet0bed = bed.id;
pet().energy = 10;
pet().change = s.clock.minutes;
for (let i = 0; i < 160 && pet().posture !== 'lying'; i++) step(0.25);
assert.equal(pet().posture, 'lying', JSON.stringify(thought()));
assert(Math.hypot(pet().x - bed.x, pet().z - bed.z) < 4);
const low = pet().energy;
step(10);
assert(pet().energy > low);
pet().hunger = 20;
ok(act('eat'));
step(42);
assert(pet().hunger > 94, JSON.stringify(thought()));
console.log('PASS rest on the assigned bed and call the pet over to feed it');
