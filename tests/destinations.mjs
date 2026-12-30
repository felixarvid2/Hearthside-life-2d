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
s.clock.minutes = 5 * 1440 + 600;
const getOption = (lotId, id, action) =>
  game
    .options(lo, { lotId, kind: 'object', objectId: id })
    .find((o) => o.interactionId === action && o.enabled);
const lots = Object.values(s.lots);
const [a, tv] = lots.flatMap((l) =>
  l.id === home
    ? []
    : Object.values(l.objects)
        .filter((o) => o.defId === 'tv-flatscreen' && getOption(l.id, o.id, 'watchTv'))
        .map((o) => [l.id, o.id]),
)[0];
const before = JSON.stringify(s);
const choice = getOption(a, tv, 'watchTv');
assert.equal(before, JSON.stringify(s));
ok(game.queue(lo, { ...choice, token: { ...choice.token, data: { programme: 'reef' } } }));
assert.equal(travelFor(s, lo).data.goalObject, tv);
await load();
until(() => ride());
assert.equal(ride().target.data.programme, 'reef');
step(0.5);
await load();
until(() => !travelFor(s, lo));
assert.equal(get().location.lotId, a);
assert.equal(get().queue[0]?.interactionId, 'watchTv');
assert.equal(get().queue[0]?.data.programme, 'reef');
until(() => get().location.posture === 'seated', 40);
console.log('PASS remote TV menu preserves the show, chair, two loads and the normal arrival action');
const bench = Object.values(s.lots[park].objects).find((o) => o.defId === 'bench-garden');
const sit = getOption(park, bench.id, 'sit');
assert(sit);
ok(game.queue(lo, sit));
until(() => ride());
delete s.lots[park].objects[bench.id];
until(() => !travelFor(s, lo));
assert.equal(get().location.lotId, park);
assert.equal(
  get().queue.some((q) => q.target.objectId === bench.id),
  false,
);
assert(!game.queue(lo, sit).ok);
console.log('PASS arrival revalidates the target if a park bench is removed');
