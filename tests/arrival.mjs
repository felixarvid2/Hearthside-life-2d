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
const { frontage, exitPath, edgeKey, cityOf, passageFor, validPassage, passenger, travelFor } = c.exports,
  home = s.activeLotId,
  park = Object.values(s.lots).find((a) => a.venueType === 'park').id,
  lot = () => s.lots[park],
  col = lot().entry.x + 4;
for (const p of Object.values(s.people)) p.career = null;
const seal = (openAt) => {
  const a = lot();
  a.fences = {};
  for (let x = 0; x < a.width; x++) {
    const z = a.depth,
      k = edgeKey(0, 'h', x, z);
    a.fences[k] = {
      id: 'f' + x,
      x,
      z,
      dir: 'h',
      level: 0,
      defId: x === openAt ? 'gate-picket' : 'picket-white',
    };
  }
  game.sim.onLotChanged(park);
};
const ride = () => passageFor(s, lo),
  now = () => s.clock.minutes;
ok(game.travel([lo, liv], park));
for (let i = 0; i < 130 && !ride(); i++) step(0.25);
step(1);
assert(ride());
const start = passenger(ride(), now(), 0),
  plot = cityOf(s).plots.get(park),
  end = ride().end;
seal();
assert(ride().outside && validPassage(ride()));
assert.deepEqual(passenger(ride(), now(), 0), start);
step(Math.ceil(end - now()) + 4);
assert(ride().outside && validPassage(ride()));
assert(ride().people.every((id, i) => passenger(ride(), now(), i).z >= plot.bottom));
await load();
assert(ride()?.outside);
const p = passenger(ride(), now(), 0);
seal(col);
assert(!ride().outside && validPassage(ride()));
assert(Math.hypot(p.x - passenger(ride(), now(), 0).x, p.z - passenger(ride(), now(), 0).z) < 0.001);
assert(ride().stops.some((q) => q.x === plot.x + col + 0.5 && q.z > plot.bottom));
assert.equal(ride().end, travelFor(s, lo).at);
step(Math.ceil(ride().end - now()) + 1);
assert(!ride());
assert([lo, liv].every((id) => s.people[id].location.kind === 'lot' && s.people[id].location.lotId === park));
console.log('PASS family waits outside a closed destination, reload and continue via the newly opened gate');
