import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export {activeTrip} from './src/sim/lotTravel';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
const step = (n) => game.advanceTicks(n * 4);
const load = async () => {
  const backup = game.exportWorld();
  game = newGame();
  ok(await game.importWorld(backup));
  s = game.state();
};
const hh = s.activeHouseholdId;
s.settings.autonomy = false;
s.settings.visitors = false;
s.settings.aging = 'off';
const { passageFor, travelFor, activeTrip, cityOf } = c.exports;
s.clock.minutes = 5 * 1440 + 480;
const start = 5 * 1440 + 540,
  back = 5 * 1440 + 960;
const family = () => s.households[hh];
const coast = (action, row = {}) => game.manage({ kind: 'coast', action, personId: lo, ...row });
const camp = (action, row = {}) =>
  game.manage({ kind: 'chapter', page: 'camp', action, personId: lo, ...row });
s.settings.weather = false;
s.settings.autoPayBills = true;
for (const p of Object.values(s.people)) p.career = null;
const good = (id) => s.people[id]?.lifeStage === 'adult' && s.people[id].location.kind === 'lot';
const second = Object.values(s.households).find((h) => h.id !== hh && h.homeLotId && h.memberIds.some(good));
const other = second.id,
  friend = second.memberIds.find(good);
const at = (t) => step(t - s.clock.minutes);
const wait = (pred, limit = 220) => {
  for (let i = 0; i < limit * 4 && !pred(); i++) step(0.25);
  assert(pred(), 'No arrival ' + s.clock.minutes);
};
const park = Object.values(s.lots).find((l) => l.venueType === 'park');
const trip = (id = lo) => travelFor(s, id);
const loc = (id = lo) => s.people[id].location;
const place = (id = lo) => loc(id).lotId;
const home = family().homeLotId;
const shore = () => s.journal.coast;
const flight = (id = lo) => passageFor(s, id);
const orig = game.exportWorld();
const reset = async () => {
  game = newGame();
  ok(await game.importWorld(orig));
  s = game.state();
};
ok(coast('create'));
const villa = shore().lots[0];
ok(coast('reserve', { people: [lo, liv], start, back, bikes: true, sitter: true }));
ok(game.switchHousehold(other));
ok(game.manage({ kind: 'outing', group: [friend], lotId: park.id, depart: start + 6, back: start + 135 }));
at(start + 10);
const outing = () => s.journal.outings.find((x) => x.householdId === other);
assert(trip() && trip(friend));
assert.equal(outing().phase, 'outbound');
assert(trip().data.background && !trip(friend).data.background);
assert(activeTrip(s, hh) !== activeTrip(s, other));
await load();
at(start + 87);
assert.equal(s.activeLotId, park.id);
assert.equal(place(), villa);
assert.equal(place(liv), villa);
assert.equal(outing().phase, 'visiting');
assert(shore().trips[hh].aboard);
console.log(
  'PASS the park and ferry depart concurrently, save on the way, reach both destinations and keep the selected view',
);
ok(game.switchHousehold(hh));
assert.equal(s.activeLotId, villa);
at(start + 140);
assert(trip(friend)?.data.background);
assert.equal(place(), villa);
await load();
wait(() => outing().phase === 'done');
assert.equal(place(friend), second.homeLotId);
assert.equal(place(), villa);
assert.equal(s.activeLotId, villa);
ok(game.switchHousehold(other));
at(back - 0.25);
assert.equal(place(), villa);
assert.equal(place(liv), villa);
assert(!s.schedule.some((a) => a.kind === 'visitLeave' && [lo, liv].includes(a.personId)));
const camera = s.activeLotId;
step(0.25);
assert(trip()?.data.background);
wait(() => flight()?.purpose === 'journey');
const id = flight().id;
await load();
assert.equal(flight()?.id, id);
wait(() => !trip());
assert.equal(place(), home);
assert.equal(place(liv), home);
assert.equal(s.activeLotId, camera);
assert(!shore().trips[hh]);
console.log('PASS guest eviction timer cannot end a booked stay, ferry home on schedule and no camera jump');
await reset();
ok(camp('book'));
wait(() => flight());
ok(game.switchHousehold(other));
assert(trip()?.data.background);
const active = s.activeLotId;
step(52);
assert.equal(s.activeLotId, active);
await load();
step(80);
const K = () => s.journal.chapters.camps[hh];
assert.equal(K().trip.phase, 'stay');
assert.equal(place(), s.journal.chapters.island);
assert.equal(s.activeLotId, active);
ok(game.switchHousehold(hh));
assert.equal(s.activeLotId, s.journal.chapters.island);
ok(camp('home'));
ok(game.switchHousehold(other));
wait(() => !K().trip);
assert.equal(place(), home);
assert.equal(place(liv), home);
assert.equal(s.activeLotId, active);
console.log(
  'PASS switch on the ferry, complete both legs in the background, visit Tallskär and follow the real return',
);
await reset();
s.clock.minutes = 420;
const b = (id = hh) => s.journal.square.books[id];
const runCamp = (key, value = '') => game.manage({ kind: 'square', step: 37, key, value, personId: lo });
ok(runCamp('site', park.id));
ok(runCamp('schedule', '5'));
ok(runCamp('leader', lo));
ok(runCamp('program12', 'songs'));
s.clock.minutes = b().n.nextCamp * 1440 + 580;
ok(game.switchHousehold(other));
const view = s.activeLotId;
step(94);
assert.equal(place(), park.id);
await load();
step(111);
assert(b(lo).n['music34.0'] > 0);
s.clock.minutes = b().n.campBack * 1440 + 959;
step(1);
wait(() => !trip());
assert.equal(s.activeLotId, view);
assert.equal(place(), home);
assert(!b().n.campBack);
console.log('PASS the recurring summer camp runs lessons on site after a household switch');
