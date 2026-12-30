import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export {journey} from './src/sim/journey';export * from './src/world/city/lines';export * from './src/sim/city/services';export * from './src/sim/city/rightOfWay';export * from './src/sim/city/interchange'; export * from './src/sim/city/boarding';export {movePiece} from './src/life/publicSpace';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
const { lineMap, cityOf, conflict, calls, sample, dist, travelFor, passageFor, departures } = c.exports,
  city = cityOf(s),
  home = s.activeLotId;
const get = (id = lo) => s.people[id],
  ride = (id = lo) => passageFor(s, id);
const lines = lineMap(city),
  line = lines.connections.get(home).find((q) => q.code === 'B0'),
  dest = line.stations[0].id;
const board = { kind: 'streetMove', personId: lo, lotId: dest, transit: { board: home, line: line.code } };
const time = () => s.clock.minutes;
const wait = (pred, max = 140) => {
  for (let i = 0; i < max * 4 && !pred(); i++) step(0.25);
  assert(pred(), 'timed out ' + JSON.stringify([get().location, time()]));
};
s.clock.minutes = 5 * 1440 + 538;
step(0.5);
const { connectionsFrom, tickets, aboard, lineJourney } = c.exports;
const startWorld = game.exportWorld();
const reset = async () => {
  game = newGame();
  ok(await game.importWorld(startWorld));
  s = game.state();
};
const people = Object.keys(s.people)
  .filter((k) => k !== lo && k !== liv)
  .slice(0, 10);
const ctx = game.sim.ctx();
assert.equal(people.length, 10);
const booking = { board: home, line: 'B0' };
const first = lineJourney(ctx, { id: 'party', from: home, to: dest, people, start: time() }, booking, {});
assert(first);
s.passages[first.id] = first;
const overflow = lineJourney(
  ctx,
  { id: 'later', from: home, to: dest, people: [lo], start: time() + 1 },
  booking,
  {},
);
assert(overflow && overflow.ticket.run !== first.ticket.run);
assert(overflow.ticket.start > first.ticket.start);
console.log('PASS a full bus leaves no phantom seat, next run picks up a waiting passenger');
await reset();
const all = connectionsFrom(s, home);
assert.equal(all.size, Object.keys(s.lots).length - 1);
const go = async (journey) => {
  const goal = journey.stop;
  ok(
    game.manage({
      ...board,
      lotId: goal,
      transit: { board: home, line: journey.legs[0].line, network: true },
    }),
  );
  wait(() => ride());

  const legs = tickets(ride());
  assert(legs.length >= 2);
  for (const t of legs) {
    const service = s.passages[t.run];
    for (let k = t.start + 0.01; k < t.end; k += 0.0625)
      assert(dist(sample(service.stops, k), sample(ride().stops, k)) < 0.001);
    wait(() => time() > t.start + 0.2, 210);
    assert.equal(aboard(ride(), time()).run, t.run);
    await load();
    assert.deepEqual(tickets(ride()), legs);
  }
  wait(() => !ride());
  assert.equal(get().location.lotId, goal);
  return legs;
};
const cityRoute = await go([...all.values()].filter((q) => q.legs.length > 1).at(-1));
assert(cityRoute.every((q) => q.line.startsWith('B')));
console.log('PASS every original address reachable, walking transfer and save on each bus');
await reset();
ok(game.manage({ kind: 'coast', action: 'create', personId: lo }));
step(0.5);
const goal = s.journal.coast.lots[0];
assert(!game.manage({ ...board, lotId: goal, transit: { board: home, line: 'B4', network: true } }).ok);
ok(
  game.manage({
    kind: 'coast',
    action: 'reserve',
    personId: lo,
    people: [lo],
    start: 5 * 1440 + 540,
    back: 5 * 1440 + 1200,
  }),
);
s.clock.minutes = 5 * 1440 + 540;
const sea = await go(connectionsFrom(s, home).get(goal));
assert(sea.some((q) => q.line.startsWith('F')));
assert(s.journal.coast.trips[hh].aboard);
console.log('PASS cabin reservation required, change from a bus to a ferry and restore on the water');
