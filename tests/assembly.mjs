import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export * from './src/world/city/body';export * from './src/sim/city/assembly';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
s.clock.minutes = 420;
s.settings.autoPayBills = true;
const week = (action, params = {}) =>
  game.manage({ kind: 'chapter', page: 'week', action, personId: lo, ...params });
const { passageFor, bodyOf, sample, passenger, cityOf, worldPoint, dist, validPassage } = c.exports;
const self = (id) => s.people[id],
  W = () => s.journal.chapters.weeks[hh],
  r = (id = liv) => passageFor(s, id),
  local = (id) => bodyOf(self(id));
for (const i of [lo, liv]) self(i).career = null;
ok(week('pickup', { id: liv, other: lo }));
const t = W().pickup.at;

ok(week('schoolMode', { id: liv, n: 1 }));
step(180);

step(t - 0.25 - s.clock.minutes);
const prior = structuredClone(local(liv));
const campus = cityOf(s).plots.get(prior.lotId),
  start = worldPoint(campus, prior);
const meet = r(lo);
const adult = passenger(meet, meet.end, 0);
assert.equal(meet.purpose, 'pickup');
step(0.25);
assert(r() && r().purpose === 'pickup' && r().people.length === 2);
assert(r() === r(lo));
assert(validPassage(r()));
const arrival = r().end;
assert(dist(passenger(r(), t, 1), adult) < 0.01);
assert(dist(passenger(r(), t, 0), start) < 0.01);
assert(dist(adult, start) > 3);
console.log('PASS pupil leaves the desk while helper waits at the entrance');
let foot = 0,
  ride = 0;
for (let a = r().start; a < r().end - 0.001; a += 0.003) {
  const one = passenger(r(), a, 0),
    two = passenger(r(), a, 1);
  if (one.by === 0 || two.by === 0) {
    assert(dist(one, two) > 0.51);
    foot++;
  } else {
    assert(dist(one, two) < 0.001);
    ride++;
  }
}
assert(foot > 100 && ride > 450);
const legs = r().approaches;
for (const [i, id] of r().people.entries()) {
  const { leave, arrive } = legs[id];
  for (const k of [leave.at(-1).at, arrive[0].at])
    assert(dist(passenger(r(), k - 0.00001, i), passenger(r(), k + 0.00001, i)) < 0.003);
}
console.log('PASS personal approaches, meet at the stop, same bus and separate landing positions');
const at = legs[liv].leave.at(-1).at - 0.25;
step(Math.floor((at - s.clock.minutes) * 4) / 4);
const before = passenger(r(), s.clock.minutes, 1);
await load();
assert.deepEqual(legs, r().approaches);
assert.deepEqual(before, passenger(r(), s.clock.minutes, 1));
step(arrival - s.clock.minutes);
assert(!r(lo) && !r(liv));
for (const id of [lo, liv]) {
  const loc = local(id),
    plot = cityOf(s).plots.get(loc.lotId);
  assert(dist(worldPoint(plot, loc), legs[id].arrive.at(-1)) < 0.01);
}
console.log('PASS resume a saved pickup and walk into the home without jumping positions');
const from = cityOf(s).plots.get(s.activeLotId);
const target = Object.values(s.lots).find((l) => l.venueType === 'park' && l.id !== from.id);
ok(game.travel([lo, liv], target.id));
for (let i = 0; i < 80 && !r(); i++) step(0.25);
assert(r() && r() === r(lo) && r().approaches);
assert(validPassage(r()));
for (const id of r().people) {
  const d = self(id).location.boarding;
  assert(d && d.lotId === from.id);
  assert(dist(worldPoint(from, d), r().approaches[id].leave[0]) < 0.001);
}
assert(dist(passenger(r(), r().start, 0), passenger(r(), r().start, 1)) > 0.5);
await load();
step(r().end - s.clock.minutes);
assert(dist(local(lo), local(liv)) > 0.8);
console.log('PASS family waits at separate gate positions and stays together on arrival at a park');
