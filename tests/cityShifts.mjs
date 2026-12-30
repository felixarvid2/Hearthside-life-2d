import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export {journey} from './src/sim/journey';export {edgeKey} from './src/core/ids';export {shiftOn} from './src/sim/careers';export {movePiece} from './src/life/publicSpace';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
const person = (name) => Object.values(s.people).find((p) => p.firstName === name);
const schedule = ['Kofi', 'Nico', 'Amara', 'Beatriz', 'Zara'];
const wages = (name) =>
  s.households[person(name).householdId].ledger.filter((e) => e.kind === 'wage' && e.label.includes(name))
    .length;
s.clock.minutes = 450;
const { shiftOn, passageFor, edgeKey } = c.exports;
const workers = schedule.slice(0, 4);
const shifts = workers.map((n) => shiftOn(db, person(n), 0));
const towards = (t) => step(t - s.clock.minutes);
const guard = () => s.people[lo];
const saved = game.exportWorld();
towards(660);
for (const [i, name] of workers.entries()) {
  const p = person(name),
    w = shifts[i];
  assert.equal(p.career.shift.status, 'atWork');
  assert.equal(p.career.shift.workedMinutes, 660 - w.start);
  assert.equal(p.location.post.type, 'work');
  assert(s.lots[p.location.post.lotId]);
}
assert(person('Zara').location.post);
ok(game.switchHousehold(person('Nico').householdId));
towards(710);
const work = person('Nico').career.shift.workedMinutes;
assert.equal(work, 170);
ok(game.switchHousehold(hh));
await load();
assert.equal(person('Nico').career.shift.workedMinutes, work);
towards(1145);
for (const [i, name] of workers.entries()) {
  const p = person(name),
    w = shifts[i];
  assert.equal(p.career.shift.status, 'done');
  assert.equal(wages(name), 1);
  const ledger = s.households[p.householdId].ledger.find((e) => e.kind === 'wage' && e.label.includes(name));
  assert.equal(ledger.amount, Math.round((p.career.shift.workedMinutes * w.level.hourlyWage) / 60));
}
assert.equal(person('Zara').school.attended, 1);
console.log('PASS wages and attendance use actual time on site through a household switch and reload');
game = newGame();
ok(await game.importWorld(saved));
s = game.state();
const wall = (name) => {
  const site = s.lots[person(name).location.lotId],
    z = site.depth;
  site.fences = {};
  for (let x = 0; x < site.width; x++)
    site.fences[edgeKey(0, 'h', x, z)] = { id: 'f' + x, x, z, dir: 'h', level: 0, defId: 'picket-white' };
  game.sim.onLotChanged(site.id);
};
wall('Nico');
wall('Zara');
towards(670);
assert.notEqual(person('Nico').career.shift?.status, 'atWork');
assert.notEqual(person('Zara').location.place, 'school');
await load();
towards(1145);
assert.equal(wages('Nico'), 0);
assert.equal(person('Zara').school.attended, 0);
assert.equal(person('Zara').school.missed, 1);
console.log('PASS a neighbour stranded inside receives neither a phantom salary nor school credit');
