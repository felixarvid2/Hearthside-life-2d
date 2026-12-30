import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export {cleanPlan} from './src/life/studio/share';export {rotatePlan} from './src/life/studio/draw';export {propose} from './src/life/studio/build';export {captureHouse} from './src/life/studio/district';export {levelProblems} from './src/world/levels';export {validatePlacement} from './src/world/placement';export {applyRelDelta} from './src/sim/relationships';export {computeRooms} from './src/world/rooms';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
s.settings.autoPayBills = true;
s.settings.visitors = false;
s.settings.aging = 'off';
const use = (action, data = {}, personId = lo) => game.manage({ kind: 'arc', personId, action, ...data });
const home = () => s.households[hh];
const world = () => s.journal.arc;
const cafe = () => world().cafes[hh][0];
s.clock.minutes = 5 * 1440 + 480;
const original = game.exportWorld();
const lot = () => s.lots[s.activeLotId];
const reset = async () => {
  ok(await game.importWorld(original));
  s = game.state();
};
const land = (tool, ends) => game.manage({ kind: 'landscape', tool, level: 0, ends });
game.setMode('build');
const wallet = home().funds;
assert(!land('dig', [0, 0, 2, 2]).ok);
ok(land('dig', [6, 6, 16, 16]));
assert(lot().basement);
game.undo();
assert.equal(home().funds, wallet);
assert(!lot().basement);
game.redo();
const b = lot().basement;
assert(b);
{
  const { captureHouse, cleanPlan, rotatePlan, propose } = c.exports;
  let design = cleanPlan(db, captureHouse(lot(), db, 'Test'));
  assert(design?.basement);
  assert(!cleanPlan(db, { ...design, basement: { ...design.basement, dx: 7 } }));
  const id = s.activeLotId;
  const bare = {
    ...lot(),
    levels: 1,
    objects: {},
    walls: {},
    openings: {},
    floors: {},
    pools: {},
    fences: {},
    roofs: {},
    basement: undefined,
  };
  const world = { ...s, lots: { ...s.lots, [id]: bare }, people: {}, items: {} };
  for (let i = 0; i < 4; i++) {
    const q = propose(world, db, design, { x: 1, z: 1 });
    ok(q);
    assert.equal(q.lot.basement.x, design.basement.x + 1);
    assert.equal(q.lot.basement.z, design.basement.z + 1);
    assert.equal(Object.keys(q.lot.floors).filter((k) => k.startsWith('4:')).length, 100);
    assert.deepEqual(c.exports.levelProblems(q.lot, db), []);
    design = rotatePlan(db, design);
  }
}
for (const [level, x, z] of [
  [0, b.x, b.z],
  [4, b.x + b.dx, b.z + b.dz],
]) {
  const floors = { ...lot().floors };
  const key = [level, x, z].join(':');
  delete floors[key];
  assert(c.exports.levelProblems({ ...lot(), floors }, db).some((r) => r.key === key));
  const placement = c.exports.validatePlacement(s, db, lot().id, {
    level,
    x,
    z,
    defId: 'chair-dining-oak',
    rot: 0,
  });
  assert(placement.reasons.includes('Keep the cellar stairs clear.'), JSON.stringify(placement));
}
for (let i = 0; i < 4; i++) ok(land('lower', [7, 7, 10, 9]));
assert.equal(lot().elevations['0:8:8'], -4);
game.setMode('live');
await load();
assert.deepEqual(lot().basement, b);
ok(game.goTo(lo, { x: 10, z: 10, level: 4 }));
step(25);
assert.equal(s.people[lo].location.level, 4, JSON.stringify(s.feed?.slice(-2)));
await load();
ok(game.goTo(lo, { x: b.x, z: b.z, level: 0 }));
step(25);
assert.equal(s.people[lo].location.level, 0);
console.log('PASS cellar and split level, payment, undo, reload and return upstairs');
await reset();
s.clock.minutes = 480;
step(140);
const school = (n, value) => use('schoolWalk', { n, value }, liv);
assert.equal(s.people[liv].location.place, 'school');
ok(school(0));
step(3);
await load();
step(24);
const marks = () => world().people[liv].score;
assert(marks().grade0 >= 1);
assert(!school(2).ok);
step(45);
ok(school(3));
step(17);
assert.equal(marks().period, 3);
step(45);
ok(school(4));
step(20);
assert.equal(marks().period, 4);
step(200);
assert.notEqual(s.people[liv].location.place, 'school');
console.log('PASS active school paths, classroom, lunch, recess and automatic dismissal');
await reset();
const single = Object.values(lot().objects).find((o) => o.defId === 'bed-single-pine');
assert(single);
game.setMode('build');
const fold = () => game.manage({ kind: 'fold', id: single.id });
ok(fold());
assert(lot().objects[single.id].foldedBed);
game.setMode('live');
await load();
game.setMode('build');
ok(fold());
assert.equal(lot().objects[single.id].defId, single.defId);
console.log('PASS single bed folds and unfolds after reload');
await reset();
const baby = s.people[liv],
  parent = s.people[lo];
baby.lifeStage = 'baby';
baby.school = null;
baby.location = { ...parent.location, posture: 'lying' };
baby.stageDays = 0;
assert(!use('crawl', { other: liv }).ok);
ok(use('nursery', { n: 0, other: liv }));
ok(use('nursery', { n: 1, other: liv, value: '#a29344' }));
ok(use('nursery', { n: 2, other: liv, value: 'social' }));
for (let i = 0; i < 4; i++) {
  ok(use('guide', { other: liv, n: 1 }));
  world().people[lo].score.guide = 0;
}
assert(world().people[liv].score.infant);
assert(world().people[liv].score.gate);
ok(use('crawl', { other: liv }));
const first = { ...baby.location };
step(2);
assert.notDeepEqual(first, baby.location);
step(30);
assert.equal(baby.location.posture, 'lying');
console.log('PASS supervised floor time and return to rest');
await reset();
ok(use('biz.new', { value: 'Äppelkaféet' }));
const [cook, waiter, guest] = Object.values(s.people).filter(
  (u) => u.householdId !== hh && u.lifeStage === 'adult',
);
ok(use('groceries'));
const stock = world().homes[hh];
stock.score['crop.apple'] = 3;
stock.score['quality.apple'] = 9;
ok(use('ingredient', { value: 'apple' }));
ok(use('sell'));
for (const u of [cook, waiter]) ok(use('biz.staff', { other: u.id }));
ok(use('biz.shift', { other: cook.id, value: '1,1' }));
ok(use('biz.shift', { other: waiter.id, value: '0,2' }));
ok(use('biz.in', { other: guest.id }));
let staffMinutes=0;
function work(n){
 for(let i=0;i<4*n;i++){
   game.advanceTicks(1);
   const here=[cook,waiter].filter(u=>s.people[u.id].cafeVisit?.staff);
   if(Number.isInteger(s.clock.minutes))staffMinutes+=here.length;
 }
}
work(16);
assert.equal(cafe().tabs[0].served, 0);
assert.equal(stock.batches[0].crop, 'apple');
assert.equal(stock.batches[0].quality, 3);
assert.equal(stock.score['crop.apple'], 0);
assert.equal(s.journal.trades[hh].produce, 1);
await load();
ok(use('biz.shift', { other: waiter.id, value: '0,1' }));
work(15);
assert.equal(cafe().tabs[0].served, 1);
assert.equal(cafe().tabs[0].items, 950);
assert(staffMinutes>=15 && staffMinutes<46);
assert.equal(cafe().tabs[0].wages,12*staffMinutes);
for(const u of [cook,waiter]){
 const wages=s.households[u.householdId].ledger.filter(e=>e.kind==='wage' && e.label==='Äppelkaféet');
 assert(wages.length>0&&wages.every(e=>e.amount===12));
}
ok(use('biz.out', { other: guest.id }));
console.log('PASS shift windows, wages, handoff and crop quality through the kitchen to service');
await reset();
ok(use('course', { n: 0 }));
ok(game.manage({ kind: 'trade', action: 'housing', personId: lo }));
ok(use('dorm'));
step(120);
assert.equal(s.activeLotId, world().homes[hh].choice.dorm);
await load();
ok(use('dorm'));
step(120);
assert.equal(s.activeLotId, home().homeLotId);
console.log('PASS student housing visit and travel back after reload');
s.journal.trades[hh].courses[lo].credits = 3;
ok(use('exam'));
step(24);
await load();
step(50);
assert.equal(world().people[lo].score.exam, 3);
assert(!use('exam').ok);
console.log('PASS exam survives reload and cannot be scored twice');

const friends = structuredClone(draft);
friends.ties = [];
friends.members[1] = structuredClone(friends.members[0]);
friends.members[1].firstName = 'Robin';
game = newGame();
ok(game.startNewGame('create', friends, 556));
s = game.state();
s.settings.autonomy = false;
s.clock.minutes = 5 * 1440 + 480;
const [a, b2] = s.households[s.activeHouseholdId].memberIds;
for (const id of [a, b2]) s.people[id].romance = { open: true, interestedIn: ['any'] };
const park = Object.values(s.lots).find((l) => l.venueType === 'park');
ok(use('tripDate', { other: b2, value: park.id }, a));
step(120);
assert.equal(s.activeLotId, park.id);
assert(world().people[a].score['couple.' + b2] > 0);
assert(world().people[b2].score['couple.' + a] > 0);
console.log('PASS park visit starts a date on arrival and rewards both adults');
