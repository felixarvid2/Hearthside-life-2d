import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export {journey} from './src/sim/journey';export * from './src/world/city/lines';export * from './src/sim/city/services';export * from './src/sim/city/rightOfWay';export {movePiece} from './src/life/publicSpace';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
const first = departures(s, line, home, time(), 3);
assert(first.length === 3 && first.every((o, i) => o.p.close >= (first[i - 1]?.p.close ?? time())));
assert(!game.manage({ ...board, transit: { board: home, line: 'B7-absent' } }).ok);
ok(game.manage({ ...board, together: [liv] }));
wait(() => ride());
const ticket = ride().ticket;
assert(ticket, 'no timetable');
const bus = s.passages[ticket.run];
assert.equal(ride(liv), ride());
assert.deepEqual(ride().people.sort(), [lo, liv].sort());
assert(ticket.start >= ride().start && ticket.end < ride().end);
assert(calls(bus).some((o) => o.id === ticket.board && ticket.start > o.open && ticket.start < o.close));
assert(calls(bus).some((o) => o.id === ticket.exit && ticket.end > o.open && ticket.end < o.close));
for (let t = ticket.start + 0.001; t < ticket.end; t += 0.04)
  assert(dist(sample(bus.stops, t), sample(ride().stops, t)) < 0.001, 'bus moved without its passengers');
for (const p of Object.values(s.passages))
  if (p !== ride()) assert(!conflict(ride(), p), 'path crossing ' + p.id);
wait(() => time() > ticket.start);
await load();
assert.deepEqual(bus, s.passages[ticket.run]);
assert.deepEqual(ticket, ride().ticket);
wait(() => time() > ticket.end);
const last = ride().end;
wait(() => !ride());
assert.equal(get().location.lotId, dest);
assert.equal(get(liv).location.lotId, dest);
assert(time() - last < 0.26);
console.log(
  'PASS scheduled service, walking, waiting, shared seats in a moving bus, saved live route, alighting and arrival',
);
const all = new Set(),
  modes = new Set();
for (let j = 0; j <= 96; j++) {
  const fleet = Object.values(s.passages);
  for (const [i, p] of fleet.entries()) {
    if (!p.publicRun) continue;
    all.add(p.id);
    modes.add(p.publicRun.service);
    assert(p.stops.every((q, i, t) => Number.isFinite(q.at) && (!i || t[i - 1].at <= q.at)));
    for (const q of fleet.slice(i + 1)) {
      if (q.ticket || p.ticket) continue;
      assert(!conflict(p, q), 'collision between ' + p.id + ' and ' + q.id);
    }
  }
  if (j < 96) step(2.5);
}
assert(all.size > 100 && ['bus', 'post', 'traffic'].every((k) => modes.has(k)));
console.log('PASS four hours, ' + all.size + ' real vehicle runs, junctions and opposite lanes kept clear');
