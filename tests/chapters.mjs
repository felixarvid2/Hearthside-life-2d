import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/life/modules';export * from './src/life/workshop';export {journey,toggleJourney,following} from './src/sim/journey';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
const hh = s.activeHouseholdId;
s.settings.autonomy = false;
s.settings.autoPayBills = true;
s.settings.visitors = false;
s.settings.aging = 'off';
const act = (page, action, data = {}) =>
  game.manage({ kind: 'chapter', page, action, personId: lo, ...data });
const camp = (a, d) => act('camp', a, d),
  shop = (a, d) => act('shop', a, d),
  week = (a, d) => act('week', a, d);
const K = () => s.journal.chapters.camps[hh],
  W = () => s.journal.chapters.weeks[hh],
  B = () => s.journal.chapters.shops[hh];
s.clock.minutes = 5 * 1440 + 480;
for (const id of s.households[hh].memberIds) s.people[id].career = null;
const orig = game.exportWorld();
const reset = async () => {
  ok(await game.importWorld(orig));
  s = game.state();
};
const world = () => s.journal.chapters;
const tile = (x, z) => ({ x, z, level: 0 });
const funds = () => s.households[hh].funds;
const refresh = () => {
  for (const p of Object.values(s.people)) for (const k of Object.keys(p.needs)) p.needs[k] = 100;
};
ok(camp('book'));
step(82);
assert.equal(c.exports.journey(s).mode, 4);
await load();
assert.equal(c.exports.journey(s).people.length, 2);
step(105);
assert.equal(K().trip.phase, 'stay');
assert.equal(s.activeLotId, world().island);
ok(camp('build', { point: tile(24, 7), n: 3 }));
assert.equal(K().kitchen.x, 24);
assert(!camp('build', { point: tile(24, 7), n: 3 }).ok);
ok(camp('build', { point: tile(4, 11), n: 0 }));
ok(camp('test', { n: 1 }));
step(65);
ok(camp('pitch', { n: 1 }));
step(60);
assert(K().trip.tent);
ok(camp('bags'));
step(20);
ok(camp('swim'));
step(60);
assert.equal(s.people[lo].outfits.current.category, 'swim');
assert(K().swims.includes(liv));
ok(camp('dry'));
step(60);
assert.notEqual(s.people[lo].outfits.current.category, 'swim');
ok(camp('paddle', { n: 1 }));
step(25);
assert(c.exports.journey(s).event.data.canoe);
await load();
assert(c.exports.journey(s).event.data.canoe);
step(75);
ok(camp('open', { days: [0, 1, 2, 3, 4, 5, 6], n: 65 }));
const before = funds();
ok(camp('invite'));
step(70);
assert(K().guests[0].tent);
assert.notEqual(K().guests[0].site, K().trip.site);
assert.equal(funds(), before + 6500);
await load();
step(5);
assert.equal(funds(), before + 6500);
ok(camp('company'));
ok(camp('hire', { other: lo }));
ok(camp('rental'));
ok(camp('tour', { n: 1 }));
ok(camp('cancel'));
assert(!K().booking);
ok(camp('tour', { n: 0 }));
step(115);
assert.equal(K().tours, 1);
ok(camp('close'));
ok(camp('company'));
refresh();
ok(camp('sleep'));
step(80);
await load();
step(430);
assert(K().guests[0].people.every((id) => s.people[id].location.lotId === world().island));
assert(s.people[lo].needs.energy > 90);
ok(camp('home'));
step(125);
assert.equal(s.activeLotId, s.households[hh].homeLotId);
assert(!K().trip);
const regular = K().regulars[0];
s.clock.minutes = regular.next * 1440 + 480;
refresh();
ok(camp('book'));
step(185);
assert.equal(K().visits, 2);
ok(camp('open', { days: [0, 1, 2, 3, 4, 5, 6], n: 65 }));
ok(camp('invite'));
step(65);
assert.equal(K().guests[0].site, regular.site);
assert.equal(s.people[K().guests[0].people[0]].householdId, regular.family);
ok(camp('close'));
s.clock.minutes += 6 * 1440;
step(5);
refresh();
ok(camp('party'));
step(100);
assert(K().week);
ok(camp('home'));
step(120);
assert(!K().trip);
console.log(
  'PASS ferry, kitchen, pitches, tent, swimwear, canoe, real guest, one payment, guide, overnight and return',
);
await reset();
const plan = c.exports.basic;
function design(index) {
  const layout = c.exports.nook(index);
  return { ...plan, kind: 1, layout, seats: layout.filter(c.exports.isSeat).length };
}
for (let i = 0; i < 3; i++) {
  const a = design(i);
  assert(c.exports.validPlan(a));
  assert.deepEqual(c.exports.readSeries(c.exports.seriesFile([a])), [a]);
  for (let r = 0; r < 4; r++) ok(c.exports.fitting(s, db, s.lots[s.activeLotId], a, tile(2, 2), r));
}
assert(
  !c.exports.validPlan({
    ...design(1),
    layout: design(1).layout.concat({ part: 'table', x: 0, z: 5, r: 0 }),
  }),
);
assert(!c.exports.validPlan({ ...design(1), layout: design(1).layout.concat(design(1).layout[0]) }));
for (let kind = 0; kind < 5; kind++)
  for (let r = 0; r < 4; r++)
    for (const state of [false, true]) {
      const l = s.lots[s.activeLotId],
        a = c.exports.fitting(s, db, l, { ...plan, kind }, tile(1, 1), r, state);
      ok(a);
    }
assert(!c.exports.seriesFile([{ ...plan, stored: 'rod', maker: lo }]).includes(lo));
assert(!c.exports.readSeries(c.exports.seriesFile([{ ...plan, seats: 999 }])).length);
ok(shop('library', { plan }));
ok(shop('import', { plans: [plan] }));
assert.equal(B().library.length, 1);
const make = async (plan) => {
  ok(shop('start', { plan }));
  for (let i = 0; i < 4; i++) {
    ok(shop('work'));
    step(40);
  }
  assert(B().stock.length);
};
ok(shop('start', { plan }));
ok(shop('work'));
step(5);
ok(shop('pause'));
step(5);
assert.equal(B().step, 0);
for (let i = 0; i < 4; i++) {
  ok(shop('work', { personId: i === 2 ? liv : lo }));
  step(40);
}
ok(shop('place', { point: tile(1, 1) }));
assert(!B().stock.length);
const id = B().placed[0].ids[0];
ok(shop('drawer', { id }));
step(33);
assert(B().placed[0].open);
ok(shop('store', { id }));
ok(shop('drawer', { id }));
step(45);
await load();
assert.equal(B().placed[0].stored, 'rod');
ok(shop('display', { id }));
ok(shop('shop'));
ok(shop('invite'));
step(18);
ok(shop('order'));
step(45);
ok(shop('visit'));
step(85);
ok(shop('measure', { point: tile(1, 1) }));
ok(shop('quote', { n: 90 }));
ok(game.goHome());
step(85);
await make(B().order.plan);
ok(shop('visit'));
step(85);
ok(shop('deliver'));
assert(!shop('deliver').ok);
const price = funds();
ok(shop('inspect'));
step(10);
await load();
step(105);
assert.equal(B().sold, 1);
assert.equal(funds(), price + 9000);
assert(!B().order);
ok(game.goHome());
step(85);
refresh();
for (const kind of [1, 2, 3, 4]) {
  await make(kind === 1 ? design(1) : { ...plan, kind });
  ok(shop('place', { point: tile(2, 3) }));
  const piece = B().placed.at(-1);
  if ([2, 3].includes(kind)) {
    ok(shop('fold', { id: piece.ids[0] }));
    for (let i = 0; i < 60 && !s.people[lo].queue[0]?.data.ready; i++) step(1);
    assert(s.people[lo].queue[0].data.ready);
    game.cancel(lo, s.people[lo].queue[0].id);
    step(9);
    assert(!piece.extended);
    ok(shop('fold', { id: piece.ids[0] }));
    step(60);
    assert.equal(
      s.lots[s.activeLotId].objects[piece.ids[0]].defId,
      kind === 2 ? 'bed-double-oak' : 'table-dining-drop-leaf',
    );
    ok(shop('fold', { id: piece.ids[0] }));
    step(60);
  }
  if (kind === 1) {
    ok(shop('rebuild', { id: piece.ids[0], plan: design(0), point: tile(2, 3), rot: 1 }));
    assert.equal(piece.ids.length, 6);
    ok(shop('try', { id: piece.ids[0] }));
    assert.notEqual(s.people[lo].queue[0].target.objectId, s.people[liv].queue[0].target.objectId);
    step(130);
  }
  ok(shop('undo', { id: piece.ids[0] }));
  assert(!piece.ids.length);
  ok(shop('place', { point: tile(1 + 5 * kind, 1) }));
}
console.log(
  'PASS four rotations, fold clearance, private series, shared craft, drawer, showroom, measuring and paid delivery',
);
await reset();
ok(week('breakfast'));
step(2);
game.cancel(liv, s.people[liv].queue[0].id);
step(3);
await load();
step(95);
assert(W().breakfast);
assert.equal(s.journal.dinners[0].diners.filter((x) => x.status === 'done').length, 2);
for (const a of ['help', 'learn', 'learn', 'pack']) {
  ok(week(a, { id: liv, other: lo, n: 0, ids: ['toy', 'clothes'] }));
  step(10);
  await load();
  step(40);
}
assert.equal(W().skills[liv][0], 2);
assert.equal(W().helped.length, 1);
assert.deepEqual(W().bag[liv].contents, ['toy', 'clothes']);
ok(week('night', { ids: [liv], n: 15 }));
step(180);
assert(W().evening);
ok(week('saveRule', { id: 'night', days: [0, 2], ids: [liv], other: lo, n: 1200 }));
ok(week('pause', { n: 0 }));
assert(W().rules[0].paused);
ok(week('pickup', { id: liv, other: lo }));
for (const q of Object.values(s.people)) {
  if (q.householdId !== hh && week('pickup', { id: liv, other: q.id }).ok) break;
}
assert.equal(s.journal.family.stays.length, 1);
s.clock.minutes = Math.floor(W().pickup.at / 1440) * 1440 + 420;
ok(week('schoolMode', { id: liv, n: 1 }));
for (let i = 0; i < 130 && !world().rides.length; i++) step(1);
assert.equal(c.exports.journey(s).event.data.leg, 'out');
assert.equal(c.exports.journey(s).mode, 1);
const bus = c.exports.journey(s).event;
const bike = { ...bus, occurrence: 'parallel', data: { ...bus.data, mode: 2, personIds: lo } };
world().rides.push(bike);
c.exports.toggleJourney(bus, s);
assert.equal(c.exports.journey(s).event, bike);
c.exports.toggleJourney(bike, s);
assert(!c.exports.following(bike));
c.exports.toggleJourney(bike, s);
assert.equal(c.exports.journey(s).event, bus);
world().rides.pop();
await load();
step(30);
assert.equal(s.people[liv].location.lotId, world().school);
assert.equal(s.lots[world().school].venueType, 'school');
step(W().pickup.at - 11 - s.clock.minutes);
assert.equal(c.exports.journey(s).event.data.leg, 'meet');
await load();
step(10);
step(5);
assert.equal(c.exports.journey(s).event.data.leg, 'back');
assert.equal(c.exports.journey(s).people.length, 2);
assert.equal(c.exports.journey(s).event.kind, 'custom');
await load();
step(25);
assert(s.journal.family.stays[0].here);
ok(game.travel([lo], W().pickup.to));
step(65);
ok(week('unpack', { id: liv, ids: ['toy'] }));
step(65);
assert.deepEqual(W().bag[liv].left, ['toy']);
ok(week('collect', { id: liv }));
step(42);
assert.deepEqual(W().bag[liv].contents, ['toy']);
s.clock.minutes = 8 * 1440;
step(3);
assert(W().overnight);
ok(game.goHome());
step(65);
s.clock.minutes = 11 * 1440 + 340;
step(3);
refresh();
ok(week('breakfast'));
step(100);
assert(W().complete);
console.log(
  'PASS cancellation, late plate, handover, lessons, bedtime, rebooking, overnight, bag and week finale',
);
