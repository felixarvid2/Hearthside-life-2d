import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export {journey} from './src/sim/journey';export * from './src/world/city/body';export {nextShift} from './src/sim/careers';export {workplace} from './src/world/city/employers';export {movePiece} from './src/life/publicSpace';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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

const { passageFor, bodyOf, nextShift, postOf, journey, cityOf, worldPoint, sample, dist } = c.exports;
const person = (id = lo) => s.people[id],
  clock = () => s.clock.minutes;
const route = (id) => passageFor(s, id ?? lo),
  post = (id) => postOf(person(id));
const wait = (pred, limit = 60) => {
  for (let n = 0; n < limit * 4 && !pred(); n++) step(0.25);
  assert(pred(), JSON.stringify([clock(), person().location, person(liv).location]));
};
const fresh = game.exportWorld();
const reset = async () => {
  ok(await game.importWorld(fresh));
  s = game.state();
};
const station = (which, n, careful = false) =>
  game.manage({ kind: 'workday', personId: which, action: 'station', index: n, careful });
s.clock.minutes = 400;
for (const a of [person(), person(liv)]) {
  a.lifeStage = 'adult';
  a.school = null;
  if (a.career) ok(game.quitCareer(a.id));
  ok(game.joinCareer(a.id, 'baker'));
}
const shift = nextShift(s, db, person(), clock());
s.clock.minutes = shift.start - 48;
wait(() => route());
assert.equal(route().purpose, 'job');
assert(!bodyOf(person()));
assert.equal(person().career.shift.status, 'commuting');
assert(!station(lo, 0).ok);
const job = route().to,
  from = route().from;
const end = route().end;
const loc = sample(route().stops, clock());
assert(journey(s).events.some((e) => e.occurrence === route().id));
await load();
assert.deepEqual(sample(route().stops, clock()), loc);
assert.equal(route().end, end);
step(end - clock());
assert.equal(post().lotId, job);
assert.equal(person().career.shift.status, 'atWork');
assert.notEqual(person().career.shift.workedMinutes, 1);
wait(() => post(liv)?.lotId === job);
step(shift.start - clock() + 2);
ok(station(lo, 0, true));
ok(station(liv, 0));
let num = 0;
for (let i = 0; i < 500; i++) {
  const a = post(lo),
    b = post(liv);
  assert(a && b && a.lotId === b.lotId);
  if (a.tool && a.tool === b.tool) assert.fail('two workers at one tool');
  if (a.key === 'station:0' && a.reached) num++;
  assert(
    Math.floor(a.x) !== Math.floor(b.x) || Math.floor(a.z) !== Math.floor(b.z),
    'double occupancy ' + [i, a.x, a.z, b.x, b.z],
  );
  if (i === 14 || i === 234) await load();
  step(0.25);
}
assert(num >= 36 * 4);
assert.deepEqual(person(lo).career.site.done, [0]);
assert.deepEqual(person(liv).career.site.done, [0]);
assert.equal(s.households[hh].ledger.filter((e) => e.occurrence?.startsWith('station:')).length, 2);
console.log(
  'PASS real commute and competing stations across three saves, two workers take turns with the oven',
);
step(shift.end - clock() - 0.25);
const before = post(),
  here = worldPoint(cityOf(s).plots.get(job), before.back ?? before);
step(0.25);
const returning = route();
assert.equal(returning.purpose, 'return');
assert.equal(returning.to, from);
assert(dist(here, returning.stops[0]) < 0.001);
assert(!post());
await load();
wait(() => person().location.kind === 'lot' && person(liv).location.kind === 'lot');
assert.equal(person().location.lotId, from);
assert.equal(person(liv).location.lotId, from);
assert.equal(s.households[hh].ledger.filter((e) => e.kind === 'wage').length, 2);
console.log('PASS two workers leave from their exact final stations and come home, paid once each');
await reset();
if (person().career) ok(game.quitCareer(lo));
ok(game.joinCareer(lo, 'baker'));
s.clock.minutes = nextShift(s, db, person(), clock()).start - 48;
wait(() => route());
step(6);
const beforeQuit = sample(route().stops, clock());
ok(game.quitCareer(lo));
assert.equal(route().purpose, 'return');
assert(dist(sample(route().stops, clock()), beforeQuit) < 0.001);
wait(() => person().location.kind === 'lot');
assert.equal(person().location.lotId, s.households[hh].homeLotId);
assert(!s.households[hh].ledger.some((e) => e.kind === 'wage'));
console.log('PASS quitting during a commute reroutes from current street location without phantom wages');
await reset();
s.clock.minutes = 405;
s.journal.chapters.schoolModes[liv] = 1;
wait(() => route(liv), 150);
const travel = route(liv),
  campus = travel.to;
assert.equal(travel.purpose, 'school');
assert(travel.stops.some((q) => q.by === 1));
assert.equal(s.lots[campus].venueType, 'school');
await load();
step(travel.end - clock());
assert.equal(post(liv).type, 'school');
wait(() => post(liv).reached !== undefined);
assert(post(liv).slot?.slotId);
const activities = new Set(),
  schoolSeat = post(liv).slot;
await load();
assert.deepEqual(post(liv).slot, schoolSeat);
while (clock() < 1040 && post(liv)) {
  const child = post(liv);
  if (child.reached !== undefined) activities.add(child.activity);
  const seats = new Set();
  for (const a of Object.values(s.people)) {
    const d = postOf(a);
    if (d?.lotId !== campus || !d.slot) continue;
    const key = d.slot.objectId + ':' + d.slot.slotId;
    assert(!seats.has(key));
    seats.add(key);
  }
  step(0.25);
}
assert(activities.size >= 4, Array.from(activities));
assert(activities.has('school.lunch'));
assert(route(liv));
assert.equal(route(liv).from, campus);
step(route(liv).end - clock());
assert.equal(person(liv).location.kind, 'lot');
assert.equal(person(liv).location.lotId, s.households[hh].homeLotId);
assert.equal(person(liv).school.attended, 1);
console.log('PASS school bus, actual desks, distinct periods, lunch and route from classroom to home');
