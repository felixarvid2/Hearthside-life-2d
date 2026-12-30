import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export {journey} from './src/sim/journey';export {ensureRel} from './src/sim/relationships';export {movePiece} from './src/life/publicSpace';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
const { ensureRel, passageFor, travelFor } = c.exports,
  home = s.activeLotId,
  park = Object.values(s.lots).find((a) => a.venueType === 'park').id,
  guest = Object.values(s.people).find((a) => a.firstName === 'Harriet').id,
  hostH = s.people[guest].householdId,
  guestHome = s.people[guest].location.lotId,
  other = Object.values(s.people).find((a) => ![hostH, hh].includes(a.householdId)).householdId;
s.schedule = s.schedule.filter((e) => e.kind !== 'visitArrive');
for (let p of Object.values(s.people)) p.career = null;
for (let [a, b] of [
  [lo, guest],
  [guest, lo],
])
  Object.assign(ensureRel(s, a, b), { friendship: 65, familiarity: 80 });
const now = () => s.clock.minutes,
  at = (id) => s.people[id].location,
  ride = (id) => passageFor(s, id),
  status = () => [
    now(),
    s.activeHouseholdId,
    s.activeLotId,
    s.homeEvents.map((e) => [e.status, e.arrivedIds, e.lotId].join('/')),
    ...[lo, guest].map((id) =>
      [id, at(id).lotId, at(id).place, ride(id)?.to, s.people[id].queue[0]?.interactionId].join('/'),
    ),
  ];
const plan = (lotId) => {
  const r = game.planEvent({
    type: 'celebration',
    hostId: lo,
    guestIds: [guest],
    startAt: now() + 90,
    lotId,
  });
  ok(r);
  return () => s.homeEvents.find((e) => e.id === r.eventId);
};
const until = (pred, max = 90) => {
  let end = now() + max;
  while (!pred() && now() < end) step(0.25);
  assert(pred(), JSON.stringify(status()));
};
const ev = plan();
assert.deepEqual(ev().arrivedIds, []);
ok(game.switchHousehold(other));
const otherLot = s.activeLotId;
until(() => ride(guest)?.to === home, 100);
await load();
assert(!ev().arrivedIds.length);
until(() => ev().arrivedIds.length === 1);
assert.equal(at(guest).lotId, home);
assert.equal(at(guest).kind, 'lot');
assert.equal(ev().householdId, hh);
until(() => ev().status === 'done', 190);
assert.equal(s.activeLotId, otherLot);
until(() => ride(guest)?.to === guestHome);
until(() => at(guest).lotId === guestHome && at(guest).kind === 'lot');
console.log('PASS home party at another address, no phantom guests, reload on both sides of the doorstep');
ok(game.switchHousehold(hh));
const event = plan(park);
ok(game.switchHousehold(other));
until(() => ride(lo)?.to === park);
await load();
until(() => event().status === 'running');
until(
  () =>
    event().arrivedIds.includes(guest) &&
    [guest, lo].every((id) => at(id).kind === 'lot' && at(id).lotId === park),
);
assert.equal(s.activeLotId, otherLot);
ok(game.switchHousehold(hh));
assert.equal(s.activeLotId, park);
ok(game.switchHousehold(other));
await load();
until(() => event().status === 'done', 180);
until(() => ride(lo)?.to === home);
until(() => at(lo).kind === 'lot' && at(lo).lotId === home);
until(() => at(guest).kind === 'lot' && at(guest).lotId === guestHome);
assert.equal(s.activeLotId, otherLot);
console.log(
  'PASS venue celebration, autonomous travel both ways, visit the host and return without missing the party',
);
