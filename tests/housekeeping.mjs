import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export {journey} from './src/sim/journey';export {book} from './src/life/square/model';export {movePiece} from './src/life/publicSpace';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
const { book, passageFor } = c.exports,
  home = s.activeLotId,
  lot = () => s.lots[home],
  helper = Object.values(s.people).find((a) => a.firstName === 'Harriet'),
  worker = helper.id,
  other = helper.householdId,
  workerHome = helper.location.lotId,
  b = () => book(s.journal.square, hh),
  now = () => s.clock.minutes;
const p = () => s.people[worker],
  where = () => p().location,
  action = () => p().queue.find((a) => a.interactionId === 'housekeeping'),
  journey = () => passageFor(s, worker);
const snap = () => [
  now(),
  where().lotId,
  where().kind,
  journey()?.to,
  b().n.staffUntil,
  b().n.staffPaid,
  b().n.duties,
  b().n.laundry,
  b().n.wet,
  p().queue.map((a) => [a.interactionId, a.data?.duty, a.phase]),
];
const until = (pred, max = 90) => {
  let end = now() + max;
  while (!pred() && now() < end) step(0.25);
  assert(pred(), JSON.stringify(snap()));
};
for (let q of Object.values(s.people)) q.career = null;
const id = Object.values(lot().objects).find((o) => /toilet/.test(o.defId)).id;
const dirt = () => lot().objects[id].condition.dirt;
s.schedule = s.schedule.filter((e) => e.kind !== 'visitArrive');
Object.assign(b().n, { butler: 1, laundry: 6, dust0: 24 });
b().t.helper = worker;
const charges = (id, amount) =>
  s.households[id].ledger.filter((e) => e.label === 'Housekeeping' && e.amount === amount);
const side = Object.values(s.households).find(
  (q) => q.id !== hh && q.id !== other && q.memberIds.length > 1,
).id;
ok(game.switchHousehold(side));
until(() => journey()?.to === home, 200);
assert.equal(charges(hh, -2500).length, 0);
await load();
until(() => action()?.phase === 'perform', 80);
assert.equal(charges(hh, -2500).length, 1);
assert.equal(charges(other, 2500).length, 1);
assert.equal(where().lotId, home);

until(() => action()?.data.duty === 'wash' && action()?.phase === 'perform', 135);
const batch = b().n.laundry;
assert(batch >= 6);
await load();
until(() => b().n.wet === batch, 48);
assert.equal(b().n.laundry, 0);
until(() => b().n.wet === 0, 60);
assert(b().n.water >= 45);
assert.equal(charges(hh, -2500).length, 1);
assert.equal(charges(other, 2500).length, 1);
await load();
until(() => journey()?.to === workerHome, 260);
until(() => where().kind === 'lot' && where().lotId === workerHome);
assert.equal(charges(hh, -2500).length, 1);
assert(b().n.duties >= 2);
assert.equal(s.activeHouseholdId, side);
console.log(
  'PASS morning commute, pay at work only, washing and drying, proper return home after 14:00 while the family is in the background',
);
const bed = Object.values(lot().objects).find((o) => o.defId.startsWith('bed'));
b().t.staffBed = bed.id;
s.clock.minutes = 1440 + 570;
s.people[worker].needs.energy = 96;
until(() => journey()?.to === home, 90);
until(() => b().n.staffPaid > 1440, 80);
assert.equal(b().n.staffUntil, 1440 + 1860);
assert.equal(charges(other, 2500).length, 2);
assert.equal(charges(hh, -2500).length, 2);
await load();
s.clock.minutes = 1440 + 1317;
p().needs.energy = 27;
until(() => p().queue.some((q) => q.interactionId === 'sleep' && q.target.objectId === bed.id), 60);
until(
  () =>
    p().location.posture === 'lying' ||
    p().anim?.id === 'sleep' ||
    (p().queue[0]?.interactionId === 'sleep' && p().queue[0].phase === 'perform'),
  60,
);
assert.equal(where().lotId, home);
await load();
s.clock.minutes = 1440 * 2 - 1;
step(5);
assert.equal(charges(other, 2500).length, 2);
assert.equal(charges(hh, -2500).length, 2);
s.clock.minutes = 1440 * 2 + 417;
until(() => journey()?.to === workerHome, 65);
assert.equal(charges(other, 2500).length, 2);
console.log('PASS assigned bedroom after a late shift, no midnight charge and live return at 07:00');
