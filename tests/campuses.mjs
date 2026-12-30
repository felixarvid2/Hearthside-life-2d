// Each pupil has one reachable, durable seat, also when the town has outgrown one building.
import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
const draft = game.premadeHouseholds().find((h) => h.name === 'Ek');
ok(game.startNewGame('create', { ...draft, scenario: 'neighbourhood' }, 735));
let s = game.state();
s.settings.autoPayBills = true;
const [, parent] = s.households[s.activeHouseholdId].memberIds;
const city = (action, choice = 0, value = '', index = 0) =>
  ok(game.manage({ kind: 'city', personId: parent, action, choice, value, index }));
city('mode', 1);
for (let d = 0; d < 4; d++) {
  if (d) city('district', d, 'Sol ' + d);
  for (let i = 0; i < 5; i++) {
    city('build', i, '8', d);
    city('settleFamily', i, 'Ek' + d + i, d);
  }
  city('build', 5, String(d), d);
  if (d === 0) city('build', 6, '10', d);
}
for (let i = 0; i < 5; i++)
  ok(game.manage({ kind: 'trade', personId: parent, action: 'open', choice: i % 3, value: 'Shop ' + i }));
city('mode', 2);
city('vote', 1);
s.clock.minutes = 420;
const year = () =>
  Object.values(s.people).filter((p) => p.school && (p.lifeStage === 'teen' || p.lifeStage === 'child'));

const to = (t) => game.advanceTicks(Math.round(4 * (t - s.clock.minutes)));
function seats() {
  const addresses = new Set(),
    places = new Set(),
    map = {};
  for (const p of year()) {
    const l = p.location,
      d = l.post,
      campus = p.school.campusId;
    assert.equal(l.place, 'school', p.id);
    assert.equal(l.lotId, campus);
    assert.equal(d.lotId, campus);
    assert.equal(d.type, 'school');
    assert(d.reached && d.slot, p.id + ' ' + s.clock.minutes);
    assert(s.lots[campus].objects[d.slot.objectId]);
    map[p.id] = [campus, d.slot.objectId, d.slot.slotId];
    places.add(map[p.id].join('/'));
    addresses.add(campus);
  }
  assert(year().length >= 21);
  assert(addresses.size >= 3);
  assert.equal(places.size, year().length);
  return map;
}
to(450);
const starting = year().filter((p) => p.departure?.plan.kind === 'school');
const appointments = starting.map((p) => [p.id, p.departure.at]);
assert(new Set(appointments.map(([, at]) => at)).size > 3);
const leaving = game.exportWorld();
game = newGame();
ok(await game.importWorld(leaving));
s = game.state();
for (const [id, at] of appointments) assert.equal(s.people[id].departure?.at, at);
to(565);
const first = seats();
const data = game.exportWorld();
game = newGame();
ok(await game.importWorld(data));
s = game.state();
assert.deepEqual(seats(), first);
to(650);
for (const [id, [campus]] of Object.entries(seats())) assert.equal(campus, first[id][0]);
to(960);
for (const p of year()) {
  assert.equal(p.school.missed, 0);
  assert.equal(p.school.attended, 1);
  assert.notEqual(p.location.post?.type, 'school');
}
console.log('PASS multiple schools share pupils across districts with durable seats and physical attendance');
