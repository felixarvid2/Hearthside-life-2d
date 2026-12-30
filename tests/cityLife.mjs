import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export {journey} from './src/sim/journey';export {available} from './src/life/cafePeople';export {movePiece} from './src/life/publicSpace';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
s.clock.minutes = 5 * 1440 + 480;
s.schedule = s.schedule.filter((e) => e.kind !== 'visitArrive');
s.households[hh].funds = 5e6;
const home = s.activeLotId;
const neighbours = Object.values(s.people).filter((u) => u.householdId !== hh && u.lifeStage === 'adult');
const [cook, second] = neighbours;
const biz = (action, n = 0, other = '', value = '') =>
  game.manage({ kind: 'arc', action: 'biz.' + action, personId: lo, n, other, value });
const shop = (n) => s.journal.arc.cafes[hh][n];
const person = (p) => s.people[p.id];
const route = (p) => Object.values(s.passages).find((r) => r.people.includes(p.id));
const original = game.exportWorld();
ok(biz('new', 0, '', 'Havet'));
ok(biz('settings', 0, '', 'cafe,all,15,12'));
ok(biz('staff', 0, cook.id));
ok(biz('shift', 0, cook.id, '0,0,-1'));
ok(biz('buy'));
const remote = shop(0).lot;
ok(biz('new', 1, '', 'Hemkaféet'));
ok(biz('settings', 1, '', 'cafe,all,10,14'));
ok(biz('staff', 1, second.id));
ok(biz('shift', 1, second.id, '0,0,-1'));
ok(biz('bank', 1));
s.journal.arc.homes[hh].batches = Array.from({ length: 4 }, () => ({
  left: 4,
  flavour: 0,
  quality: 2,
  expires: s.clock.minutes + 440,
}));
ok(biz('go'));
step(68);
assert.equal(s.activeLotId, remote);
function open(n, who) {
  ok(biz('in', n, who.id));
  ok(biz('hours', n, '', '0,24,1'));
}
const guest=neighbours.find(p=>p.id!==cook.id&&p.id!==second.id&&c.exports.available(s,person(p)));
assert(guest);
open(0, guest);
assert(!biz('in', 1, guest.id).ok);
game.advanceTicks(1);
assert(route(guest) && route(guest).to === remote);
await load();
assert(route(guest) && route(guest).to === remote);
ok(game.goHome([lo]));
while (s.activeLotId !== home && s.clock.minutes < 5 * 1440 + 635) game.advanceTicks(1);
assert.equal(s.activeLotId, home);
const local = neighbours.find(
  (p) =>
    p.id !== guest.id &&
    p.id !== cook.id &&
    p.id !== second.id &&
    c.exports.available(s, person(p)) &&
    !shop(0).tabs.some((t) => t.guest === p.id),
);
assert(local);
open(1, local);
const park = Object.values(s.lots).find((l) => l.venueType === 'park');
ok(game.travel([lo], park.id));
const seen = new Set(),
  staff = new Set();
let sim = 0;
for (let i = 0; i < 4 * 161; i++) {
  game.advanceTicks(1);
  if (i === 41 || i === 266) await load();
  const booked = [...shop(0).tabs, ...shop(1).tabs].map((t) => t.guest);
  assert.equal(new Set(booked).size, booked.length);
  for (const p of Object.values(s.people)) {
    if (route(p)) assert.equal(p.location.kind, 'offlot');
    const v = p.cafeVisit;
    if (v) {
      assert.equal(p.location.lotId, v.lot);
      if (v.staff) staff.add(p.id);
      else if (v.seatObj) seen.add(p.id);
    }
  }
  if (s.activeLotId === park.id && shop(0).tabs.some((t) => t.eaten) && shop(1).tabs.some((t) => t.eaten))
    sim++;
}
assert(
  sim > 0,
  JSON.stringify({
    staff: [...staff],
    seen: [...seen],
    closed: [shop(0).closed, shop(1).closed],
    rooms: [
      shop(0).tabs.map((t) => [t.guest, t.served, t.eaten, t.paused]),
      shop(1).tabs.map((t) => [t.guest, t.served, t.eaten, t.paused]),
    ],
  }),
);
for (const [n, p, worker] of [
  [0, guest, cook],
  [1, local, second],
]) {
  const sh = shop(n);
  assert(sh.closed > 0 && sh.receipts.length > 0 && sh.ledger !== 0);
  assert(staff.has(worker.id));
  assert(seen.has(p.id));
  const salary = s.households[worker.householdId].ledger.filter(
    (e) => e.kind === 'wage' && e.label === sh.name,
  );
  assert(salary.length > 0 && salary.every((e) => e.amount === 12));
  assert(!sh.tabs.some((t) => t.guest === p.id));
}
assert.equal(s.activeLotId, park.id);
console.log(
  'PASS two staffed cafés at different addresses continue dining, payroll and checkout across two reloads while the owner visits a park',
);

// The same family can separate. A meal being prepared is never finished by
// camera activation, and its diners are never sent back to an entrance.
ok(await game.importWorld(original));
s = game.state();
assert(Object.values(s.lots).every((l) => l.built !== false));
const residents = Object.values(s.people).filter((p) => p.isNpc && p.location.kind === 'lot');
assert(residents.length > 7);
assert(residents.every((p) => s.lots[p.location.lotId]?.objects));
s.people[lo].needs.hunger = 5;
s.people[lo].career = null;
s.people[liv].needs.hunger = 19;
ok(game.manage({ kind: 'dinner', personId: lo, recipeId: 'pancakes' }));
const cookId = s.people[lo].queue[0].id;
const otherHome = s.households[cook.householdId]?.homeLotId;
step(3);
const at = structuredClone(s.people[lo].location);
ok(game.switchHousehold(cook.householdId));
assert.deepEqual(s.people[lo].location, at);
assert.equal(s.people[lo].queue[0].id, cookId);
assert.equal(s.activeLotId, otherHome);
step(12);
await load();
step(115);
const dinner = s.journal.dinners.find((d) => d.householdId === hh);
assert(dinner.finished && dinner.diners.length === 2);
assert(
  dinner.diners.every((q) => q.status === 'done'),
  JSON.stringify(dinner),
);
assert.equal(s.households[hh].ledger.filter((e) => e.occurrence === 'cook:' + cookId).length, 1);
assert.equal(s.activeLotId, otherHome);
console.log(
  'PASS actual household dinner, both diners and a single grocery purchase survive a switch to an unrelated address and reload during cooking',
);
