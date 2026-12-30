import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export {journey} from './src/sim/journey';export {neighbourTrip} from './src/sim/city/residents';export {frontage} from './src/sim/city/gates'; export {exitPath} from './src/sim/city/assembly';export {edgeKey} from './src/core/ids';export {movePiece} from './src/life/publicSpace';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
const { neighbourTrip, edgeKey, cityOf, passageFor, passenger, validPassage } = c.exports,
  home = s.activeLotId,
  park = Object.values(s.lots).find((o) => o.venueType === 'park').id;
s.clock.minutes = 1050;
const rider = () => s.people[lo],
  ride = () => passageFor(s, lo);
rider().career = null;
function fence(id, on) {
  const lot = s.lots[id],
    z = lot.depth;
  lot.fences = {};
  if (on)
    for (let x = 0; x < lot.width; x++) {
      lot.fences[edgeKey(0, 'h', x, z)] = { id: 'test' + x, x, z, dir: 'h', level: 0, defId: 'picket-white' };
    }
  game.sim.onLotChanged(id);
}
const until = (pred, max = 75) => {
  for (let i = 0; i < max * 4 && !pred(); i++) step(0.25);
  assert(pred(), JSON.stringify(rider().location));
};
fence(home, true);
const original = rider().location,
  site = cityOf(s).plots.get(home);
assert(neighbourTrip(game.sim.ctx(), rider(), home, park, 'visiting', original));
assert(ride().waitingExit);
const loc = passenger(ride(), s.clock.minutes, 0);
assert.equal(loc.x, site.x + original.x);
assert.equal(loc.z, site.z + original.z);
step(8.5);
assert(ride().waitingExit);
assert(validPassage(ride()));
await load();
assert(ride().waitingExit);
fence(home, false);
step(0.25);
assert(!ride().waitingExit && ride().end > s.clock.minutes);
assert.equal(ride().stops[0].x, loc.x);
until(() => !ride());
assert.equal(rider().location.kind, 'lot');
assert.equal(rider().location.lotId, park);
console.log('PASS someone behind a blocked gate remains inside and resumes from that point after reload');
fence(home, true);
assert(neighbourTrip(game.sim.ctx(), rider(), park, home, 'home', rider().location));
assert(ride().outside);
step(ride().end - s.clock.minutes + 4);
assert(ride().outside && rider().location.kind === 'offlot');
let q = passenger(ride(), s.clock.minutes, 0);
assert.equal(q.z, site.curb.z);
await load();
assert(validPassage(ride()));
fence(home, false);
assert(!ride().outside);
until(() => !ride());
assert.equal(rider().location.lotId, home);
assert.equal(rider().location.kind, 'lot');
console.log('PASS return trips wait on the kerb if the destination was sealed before departure');
