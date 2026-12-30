import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export {journey} from './src/sim/journey';export {frontage} from './src/sim/city/gates'; export {exitPath} from './src/sim/city/assembly';export {edgeKey} from './src/core/ids';export {movePiece} from './src/life/publicSpace';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
const { frontage, exitPath, edgeKey, cityOf, passageFor } = c.exports,
  home = s.activeLotId,
  lot = s.lots[home],
  plot = cityOf(s).plots.get(home),
  park = Object.values(s.lots).find((a) => a.venueType === 'park').id,
  ctx = game.sim.ctx(),
  col = lot.entry.x + 4;
s.people[lo].career = null;
lot.fences = {};
const fence = (x, defId) => {
  const z = lot.depth,
    key = edgeKey(0, 'h', x, z);
  lot.fences[key] = { id: 'test' + x, x, z, dir: 'h', level: 0, defId };
};
const seal = () => {
  for (let x = 0; x < lot.width; x++) fence(x, 'picket-white');
  ctx.nav.invalidate(home);
};
const open = () => {
  fence(col, 'gate-picket');
  ctx.nav.invalidate(home);
};
seal();
assert(!frontage(ctx, lot));
assert(!game.travel([lo, liv], park).ok);
assert(!s.schedule.some((e) => e.kind === 'travelArrive'));
assert(!exitPath(ctx, plot, s.people[lo].location, s.people[lo]).length);
open();
assert.equal(frontage(ctx, lot, s.people[lo].location, s.people[lo]).gate.x, col);
console.log('PASS closed frontage blocks travel and a side gate opens an alternative');
const finish = { designId: 'paper', paletteId: 'plain' };
lot.fences = {};
const stroke = (id, a, b, c) => ({
  id,
  points: [
    { x: a, z: lot.depth - 0.1 },
    { x: b, z: lot.depth - 0.34 },
    { x: c, z: lot.depth - 0.1 },
  ],
  level: 0,
  height: 2.8,
  sideA: finish,
  sideB: finish,
  insets: [],
  purchasePrice: 0,
  boughtAt: 0,
});
lot.strokes = {
  a: stroke('a', 0, col / 2, col),
  b: stroke('b', col + 1, (col + 1 + lot.width) / 2, lot.width),
};
ctx.nav.invalidate(home);
const walk = exitPath(ctx, plot, s.people[lo].location, s.people[lo]);

assert.equal(frontage(ctx, lot)?.gate.x, col);
assert.equal(walk.at(-1).x, plot.x + col + 0.5);
ok(game.travel([lo], park));
for (let i = 0; i < 120 && !passageFor(s, lo); i++) step(0.25);
let ride = passageFor(s, lo);

assert(ride?.stops[0].x === plot.x + col + 0.5);
step(60);
assert.equal(s.people[lo].location.lotId, park);
ok(game.travel([lo], home));
for (let i = 0; i < 120 && !passageFor(s, lo); i++) step(0.25);
ride = passageFor(s, lo);

assert(ride?.stops.at(-1)?.x === plot.entry.x);
assert(ride.stops.some((q) => q.x === plot.x + col + 0.5 && q.z > plot.bottom));
step(60);
assert.equal(s.people[lo].location.lotId, home);
console.log('PASS two quadratic walls across the property line, walk to the park through the gap and back');
