import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export {journey} from './src/sim/journey';export * from './src/world/city/lines';export * from './src/sim/city/services';export * from './src/sim/city/rightOfWay';export * from './src/world/city/shore';export {movePiece} from './src/life/publicSpace';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
const { voyage, sailClub, chart, indexOnChart, sample, conflict } = c.exports;
const cmd = (key, value = '', step = 40, personId = lo) =>
  game.manage({ kind: 'square', step, key, value, personId });
s.clock.minutes = 5 * 1440 + 600;
s.settings.weather = false;
const b = () => s.journal.square.books[hh].n;
const r = () => voyage(s);
for (let i = 0; i < 5; i++) ok(cmd('move3'));
for (let i = 0; i < 2; i++) ok(cmd('move2'));
const { dist, channel, CANOE, passageFor, validPassage } = c.exports;
const pos = () => sample(r().stops, s.clock.minutes);
const safe = () => {
  const boat = r();
  assert(validPassage(boat));
  for (const other of Object.values(s.passages))
    if (other !== boat) assert(!conflict(boat, other), boat.id + ' and ' + other.id);
};
const go = (goal, max = 1400) => {
  for (let i = 0; i < max && !goal(); i++) step(0.25);
  assert(goal());
};
assert(!cmd('chart','35').ok)
assert(!b().temple);
assert(!cmd('gate', 'sun', 41).ok);
assert(!r().people.length);
assert.equal(b().boatY, 2);
assert.equal(b().boatX, 5);
assert.equal(r().helm.crewed, false);
assert(!cmd('course', 'NaN,Infinity').ok);
safe();
step(1);
const radio = pos();
await load();
assert.deepEqual(radio, pos());
go(() => b().temple);
assert(dist(pos(), chart(sailClub(s), 5, 2)) <= 1.12);
ok(cmd('gate', 'sun', 41));
go(() => !r());
console.log('PASS remote steering, discovery on contact, route and position preserved on reload');
ok(cmd('visit'));
go(() => s.activeLotId === sailClub(s).id);
assert(!cmd('board', '', 40, liv).ok);
assert(!cmd('course', '102,NaN').ok);
ok(cmd('board'));
assert.equal(r().helm.crewed, true);
assert.equal(s.people[lo].location.kind, 'offlot');
assert.equal(r().people[0], lo);
assert(!cmd('board').ok);
go(() => pos().by === CANOE);
step(2);
const q = pos();
assert(channel(q));
const target = { x: q.x - 36, z: 189 };
ok(cmd('course', target.x + ',' + target.z));
assert(dist(q, pos()) < 0.00001);
assert(dist(target, r().helm.goal) < 0.00001);
assert(b().boatX < 0);
safe();
await load();
assert(r());
assert(dist(q, pos()) < 0.00001);
safe();
go(() => dist(pos(), target) < 0.3);
assert.equal(passageFor(s, lo), r());
console.log(
  'PASS walk to pier, pilot a boat beyond the chart, turn while underway around the ferry and resume',
);
b().island = 80;
const spot = chart(sailClub(s), 2, 3);
ok(cmd('course', spot.x + ',' + spot.z));
go(() => !!b().turtle);
const count = b().sightings;
step(2);
assert.equal(b().sightings, count);
const q2 = pos();
ok(cmd('dock'));
assert(dist(q2, pos()) < 0.00001);
safe();
assert(!cmd('move2').ok);
assert(!cmd('dock').ok);
go(() => !r());
assert.equal(s.people[lo].location.kind, 'lot');
assert.equal(s.people[lo].location.lotId, sailClub(s).id);
assert(!passageFor(s, lo));
console.log('PASS reef sightings once a day, dock, walk back and resume life in Solvik');
s.clock.minutes = 7 * 1440 + 600;
s.settings.weather = true;
s.weather.current = 'rain';
assert(!cmd('board').ok);
assert(!cmd('move1').ok);
console.log('PASS storm warning prevents launching from either interface');
