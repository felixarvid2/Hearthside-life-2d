import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export {available} from './src/life/cafePeople';export {defaultRoofSpec} from './src/building/exteriorPlans';export {gait} from './pixel/ageMotion.js';export {fullName} from './src/core/state';export {linePlan} from './src/building/curves';export {rotatePlan} from './src/life/studio/draw';export {drawRoom,emptyPlan} from './src/life/studio/draw';export {propose} from './src/life/studio/build';export {upperFloor,captureHouse} from './src/life/studio/district';export {levelProblems} from './src/world/levels';export {validatePlacement} from './src/world/placement';export {applyRelDelta} from './src/sim/relationships';export {computeRooms} from './src/world/rooms';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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

const [guest, host] = Object.values(s.people).filter(
  (u) => u.householdId !== hh && u.lifeStage === 'adult' && s.households[u.householdId],
);
const biz = (name, data = {}) => use('biz.' + name, data);
ok(biz('new', { value: 'Stjärnan' }));
ok(biz('buy'));
const id = cafe().lot;
assert(id);
assert(!biz('in', { other: guest.id }).ok);
ok(biz('go'));
step(90);
assert.equal(lot().id, id);
ok(biz('settings', { value: 'class,all,4,12' }));
ok(biz('filters', { value: 'logic,,' }));
ok(biz('hours', { value: '6,12,0' }));
ok(biz('staff', { other: host.id }));
ok(biz('shift', { other: host.id, value: '3,0,-1' }));
ok(biz('in', { other: guest.id }));
ok(biz('serve', { other: guest.id }));
step(16);
assert(cafe().tabs[0].welcomed);
await load();
assert.equal(cafe().lot, id);
step(35);
assert(s.people[guest.id].skills.logic.xp > 0);
const wallet = home().funds;
ok(biz('out', { other: guest.id }));
assert.equal(home().funds, wallet);
assert(cafe().ledger > 0);
const net = cafe().ledger;
ok(biz('bank'));
assert.equal(home().funds, wallet + net);
assert(!biz('bank').ok);
console.log('PASS acquired café, separate account, host, lesson skill and settlement');
ok(biz('in', { other: guest.id }));
const obj = Object.values(lot().objects).find(
  (o) => /chair/.test(o.defId) && biz('list', { value: o.id }).ok,
);
assert(obj);
s.households[guest.householdId].funds = 800000;
step(14);
ok(biz('sell', { other: guest.id }));
assert(!lot().objects[obj.id]);
assert(s.households[guest.householdId].inventory.some((i) => i.object.id === obj.id));
await load();
ok(biz('restock'));
assert.equal(lot().objects[cafe().forSale].defId, obj.defId);
assert(!biz('restock').ok);
step(140);
assert.equal(cafe().tabs.length, 0);
assert(!biz('in', { other: guest.id }).ok);
console.log('PASS customer purchase, inventory transfer, restock after reload, closing time');

ok(biz('hours', { value: '0,24,0' }));
for(let i=0;i<180 && !c.exports.available(s,s.people[guest.id]);i++) game.advanceTicks(1);
const workers = Object.values(s.people).filter(
  (u) => u.householdId !== hh && ![host.id, guest.id].includes(u.id) && u.lifeStage === 'adult',
);
const busy = workers.find((u) => u.location.place === 'work');
assert(busy && !biz('in', { other: busy.id }).ok);
const extra = workers.find((u) => c.exports.available(s,u)&&u.location.kind==='lot' && (u.location.lotId===s.households[u.householdId]?.homeLotId||s.lots[u.location.lotId]?.kind==='venue') && !u.cafeVisit);
assert(extra);
for (const u of [guest, extra]) ok(biz('in', { other: u.id }));
let worked=0;
for(let i=0;i<4*34;i++){
  game.advanceTicks(1);
  const onFloor=s.people[host.id].cafeVisit?.lot===lot().id;
  if(onFloor&&Number.isInteger(s.clock.minutes))worked++;
}
assert(worked>=9);
assert.equal(cafe().tabs.reduce((a,t)=>a+(t.wages||0),0),worked*12);
for (const u of [guest, extra]) ok(biz('out', { other: u.id }));
const firstBalance = cafe().ledger;
ok(biz('go'));
step(90);
assert.equal(lot().id, home().homeLotId);
ok(biz('new', { value: 'Bergs kursgård' }));
const second = () => world().cafes[hh][1];
ok(biz('bank', { n: 1 }));
ok(biz('settings', { n: 1, value: 'cafe+class,all,8,0' }));
for (let i = 0; i < 4; i++) {
  ok(biz('in', { n: 1, other: guest.id }));
  ok(biz('teach', { n: 1, other: guest.id }));
  step(15);
  ok(biz('out', { n: 1, other: guest.id }));
}
ok(biz('perk', { n: 1, value: '2' }));
assert(!biz('perk', { n: 1, value: '1' }).ok);
await load();
assert.deepEqual(second().perks, [0, 1, 0]);
assert.equal(cafe().ledger, firstBalance);
const before = home().funds,
  amount = second().ledger;
assert(amount > 0);
ok(biz('bank', { n: 1 }));
assert.equal(home().funds, before + amount);
assert.equal(cafe().ledger, firstBalance);
console.log('PASS independent account balances, mixed activities and perk points');

await reset();
s.clock.minutes = 480;
ok(use('timetable', { value: '20120' }, liv));
ok(use('paintLocker', { n: 2 }, liv));
step(140);
ok(use('skip', {}, liv));
assert(!use('skip', {}, liv).ok);
await load();
step(400);
assert(!world().people[liv].score.grade2);
step(1440);
assert(world().people[liv].score.grade0 >= 1);
assert.equal(world().people[liv].score.paint, 2);
console.log('PASS weekly school choice, skipping class, no double credit and locker persistence');
await reset();
ok(use('course'));
s.journal.trades[hh].courses[lo].credits = 6;
assert(!use('exam').ok);
for (const n of [0, 1]) {
  ok(use('assignment', { n }));
  step(58);
}
ok(use('planExam', { n: 1 }));
const when = world().people[lo].score.examAt;
await load();
step(when - s.clock.minutes + 81);
assert.equal(world().people[lo].score.degree, 1);
assert(!use('exam').ok);
console.log('PASS scheduled final exam, coursework and one degree');

await reset();
const sofa = Object.values(lot().objects).find((o) => o.defId.includes('sofa'));
const rug = Object.values(lot().objects).find((o) => o.defId.includes('rug'));
game.setMode('build');
const adjust = (id, opts = {}) =>
  game.manage({ kind: 'adjust', id, dx: 25, dz: -5, angle: 15, lift: 0, size: 110, flip: false, ...opts });
ok(adjust(sofa.id));
assert(!adjust(sofa.id, { lift: 1 }).ok);
const pixels = '835fad'.repeat(144);
ok(adjust(rug.id, { pixels }));
game.undo();
assert(!lot().objects[rug.id].trim);
game.redo();
const plan = c.exports.captureHouse(lot(), db, 'Living room');
assert(plan.objects.some((o) => o.trim?.pixels === pixels));
game.setMode('live');
await load();
assert.equal(lot().objects[sofa.id].trim.angle, 15);
assert.equal(lot().objects[rug.id].trim.pixels, pixels);
console.log('PASS seat angle, imported rug image, undo, blueprint and reload');
await reset();
ok(use('groceries'));
ok(use('machine', { n: 0 }));
const appliance = world().homes[hh].choice.station0;
assert.equal(lot().objects[appliance].defId, 'counter-basic');
ok(use('bake', { n: 1 }));
step(5);
await load();
step(45);
assert.equal(world().homes[hh].batches[0].flavour, 1);
assert.equal(s.journal.trades[hh].produce, 2);
console.log('PASS countertop appliance and batch after reload');
ok(use('bake'));
step(55);
ok(use('reserveCake', { n: 0 }));
const reserved = world().homes[hh].batches[0].flavour;
ok(biz('new', { value: 'Bergs meny' }));
ok(biz('menu', { value: String(reserved) }));
ok(biz('in', { other: guest.id }));
assert(!biz('serve', { other: guest.id }).ok);
assert(!biz('menu', { value: '0,1' }).ok);
step(25);
ok(biz('out', { other: guest.id }));
ok(biz('menu', { value: '0,1' }));
ok(biz('in', { other: guest.id }));
step(9);
await load();
const ordered = cafe().tabs[0].requested;
assert.equal(ordered, 1 - reserved);
ok(biz('serve', { other: guest.id }));
assert.equal(world().homes[hh].batches.find((t) => t.flavour === reserved).left, 4);
assert.equal(world().homes[hh].batches.find((t) => t.flavour === ordered).left, 3);
ok(biz('out', { other: guest.id }));
console.log('PASS guest choice, menu and reserved wedding food across reload');
await reset();
ok(use('imaginary', { value: 'Blixt' }, liv));
ok(use('playFriend', { n: 1 }, liv));
step(50);
assert.equal(world().people[liv].score.imagination, 2);
console.log('PASS imaginary friend activity');

await reset();
ok(use('groceries'));
ok(use('bake'));
step(55);
ok(use('reserveCake', { n: 0 }));
assert(!use('stand').ok);
await load();
assert(!use('stand').ok);
ok(use('reserveCake', { n: 0 }));
ok(use('stand'));
assert.equal(world().homes[hh].batches[0].left, 3);
console.log('PASS saved wedding order protected from stall sales');
await reset();
ok(use('meal', { ids: [] }));
step(140);
const left = Object.values(s.items).find((o) => o.kind === 'meal');
assert(left);
ok(use('cool', { value: left.id }));
assert(left.stored);
assert(lot().objects[left.position.onObjectId].defId.includes('fridge'));
await load();
ok(use('unpack', { value: left.id }));
assert(!s.items[left.id].stored);
assert(!use('cool', { value: left.id }).ok);
console.log('PASS physical fridge, leftovers, one shelf life extension');
await reset();
const student = structuredClone(draft);
student.members[1].lifeStage = 'teen';
student.members[1].careerId = 'babysit';
game = newGame();
ok(game.startNewGame('create', student, 556));
s = game.state();
s.clock.minutes = 5 * 1440 + 960;
s.settings.autonomy = false;
const teenager = s.households[s.activeHouseholdId].memberIds[1];
ok(use('hall', {}, teenager));
step(100);
assert.equal(s.activeLotId, world().homes[s.activeHouseholdId].choice.hall);
ok(use('prom', {}, teenager));
step(60);
ok(use('afterparty', {}, teenager));
step(70);
assert(world().people[teenager].score.afterparty);
console.log('PASS travel to school ball, solo prom and afterparty');

await reset();
game.setMode('build');
const arcPlan = (ends, bend = 0) => c.exports.linePlan(s, db, { level: 0, ends, bend, kind: 'curve' });
const diag = [0, 0, 3, 3];
const straight = arcPlan([0, 0, 3, 0]);
const forward = arcPlan(diag);
const back = arcPlan([3, 3, 0, 0]);
assert.deepEqual([...forward.keys].sort(), [...back.keys].sort());
assert(Math.abs(forward.plan.cost - Math.sqrt(2) * straight.plan.cost) < 6);
ok(game.manage({ kind: 'curve', level: 0, ends: diag, bend: 0 }));
const design = c.exports.captureHouse(lot(), db, 'Corner');
let rotated = design;
for (let n = 0; n < 4; n++) rotated = c.exports.rotatePlan(db, rotated);
for (const [i, w] of design.walls.entries())
  if (w.path) assert(rotated.walls[i].path.every((n, j) => Math.abs(n - w.path[j]) < 1e-6));
console.log('PASS diagonal price, reversal and blueprint rotation');

await reset();
const screen = Object.values(lot().objects).find((o) => db.objects[o.defId].interactions.includes('watchTv'));
ok(use('exerciseTV', { ids: [liv], value: screen.id }));
step(16);
assert(
  s.journal.chapters.jobs.some((job) => job.key === 'arc.exercise' && job.started && job.id === screen.id),
);
await load();
step(50);
for (const who of [liv, lo]) assert.equal(world().people[who].score.habit3, 1);
console.log('PASS two people exercising to the same screen across reload');

await reset();
s.clock.minutes = 490;
ok(use('budget', { value: '1300' }));
assert.equal(home().funds, 130000);
await load();
assert(!use('budget', { value: '15000' }).ok);
s.clock.minutes = 5 * 1440 + 480;
s.people[lo].career = null;
step(20);
s.people[lo].lifeStage = 'adult';
s.people[lo].stageDays = 12;
ok(use('renew', { n: 1 }));
assert(!use('renew', { n: 2 }).ok);
for (let k = 0; k < 5; k++) {
  ok(use('growth', { n: 1 }));
  step(40);
  if (k === 2) await load();
}
assert.equal(world().people[lo].score.reinvented, 2);
assert.equal(world().people[lo].score.renewCount, 5);
console.log('PASS starting funds once, midlife challenge and permanent skill advantage');
await reset();
const kid = () => s.people[liv];
kid().lifeStage = 'child';
kid().stageDays = 7;
step(20);
for (let k = 0; k < 3; k++) {
  ok(use('childGoal', { n: 1 }, liv));
  step(40);
}
ok(use('childGoal', { n: 1, value: 'project' }, liv));
step(6);
await load();
step(70);
assert.equal(world().people[liv].score.project1, 1);
assert.equal(world().people[liv].score.preteen, 1);
assert(!use('crush', { other: lo }, liv).ok);
console.log('PASS preteen goal unlock and save during project');

await reset();
{
  const { drawRoom, emptyPlan, propose, upperFloor } = c.exports;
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
  const id = bare.id,
    state = { ...s, lots: { [id]: bare }, people: {}, items: {} };
  const a = emptyPlan('Loftet', 20);
  ok(drawRoom(a, { x: 2, z: 2 }, { x: 11, z: 11 }, 0));
  const ground = propose(state, db, a, { x: 1, z: 1 });
  ok(ground);
  state.lots[id] = ground.lot;
  state.nextId = ground.nextId;
  assert(!propose(state, db, upperFloor(ground.lot, db, 0, false), { x: 0, z: 0 }).ok);
  ground.lot.objects.steps = {
    id: 'steps',
    level: 0,
    x: 6,
    z: 6,
    rot: 0,
    defId: 'stair-oak-open',
    finishes: {},
    condition: { dirt: 0, broken: false },
  };
  const upper = upperFloor(ground.lot, db, 0, false);
  const built = propose(state, db, upper, { x: 0, z: 0 });
  ok(built);
  assert.equal(built.lot.levels, 2);
  assert(!built.lot.floors['1:6:6']);
  assert(built.lot.floors['1:4:4']);
  assert.deepEqual(c.exports.levelProblems(built.lot, db), []);
}
console.log('PASS aligned storey copy requires stairs and preserves stairwell');

await reset();
ok(use('names', { n: 1, value: 'Eli' }));
ok(use('look', { n: 9, value: 'Lolo' }));
ok(use('style', { n: 2 }));
ok(use('style', { n: 3 }));
ok(use('style', { n: 4 }));
for (const [n, value] of ['#fb2311', '#ff87a2', '#e20789', '#279821', '#112287'].entries())
  ok(use('tone', { n, value }));
await load();
const styled = s.people[lo];
assert.equal(c.exports.fullName(styled), styled.lastName + ' ' + styled.firstName + ' Eli');
assert.equal(styled.nickname, 'Lolo');
assert.equal(styled.appearance.leftSock, '#e20789');
assert.equal(styled.appearance.rightSock, '#279821');
assert.equal(styled.appearance.face.eyeColor, '#112287');
assert.equal(styled.appearance.face.rightEye, '#ff87a2');
assert(styled.appearance.wristband && styled.appearance.bodyHair && styled.appearance.ostomy);
console.log('PASS name order, nickname, different eyes, socks and medical accessories after reload');

await reset();
game.setMode('build');
game.setBuildTool({ kind: 'roof', shape: 'auto', spec: c.exports.defaultRoofSpec('gable', db) });
ok(game.buildApply({ from: { x: 0, z: 0 } }));
const roof = Object.values(lot().roofs)[0];
const edit = { kind: 'roofEdit', id: roof.id, pitch: 40, eaves: 35 };
assert(!game.manage({ ...edit, eaves: 81 }).ok);
ok(game.manage(edit));
assert.equal(lot().roofs[roof.id].pitch, 40);
game.undo();
assert.equal(lot().roofs[roof.id].pitch, roof.pitch);
game.redo();
const housePlan = c.exports.captureHouse(lot(), db, 'Gables');
assert(housePlan.roofs.some((r) => r.eaves === 35));
game.setMode('live');
await load();
assert.equal(lot().roofs[roof.id].eaves, 35);
console.log('PASS roof pitch, eaves, undo, blueprint and reload');

await reset();
ok(biz('new', { value: 'Bageriet' }));
ok(use('groceries'));
ok(use('bake'));
step(55);
const diners = [guest.id, host.id];
for (const id of diners) {
  s.people[id].needs.hunger = 39;
  ok(biz('in', { other: id }));
  ok(biz('serve', { other: id }));
}
const balance = s.households[guest.householdId].funds;
for (let i=0;i<120 && !diners.every(id=>s.people[id].cafeVisit?.seatObj);i++) {
  game.advanceTicks(1);
  const coords = diners
    .map((id) => s.people[id].location)
    .filter((l) => l.kind === 'lot')
    .map((l) => Math.floor(l.x) + ',' + Math.floor(l.z));
  assert.equal(new Set(coords).size, coords.length);
  if (i === 6) await load();
}
for (const id of diners) assert(s.people[id].cafeVisit?.seatObj, JSON.stringify(s.people[id].cafeVisit));
assert.notEqual(s.people[guest.id].cafeVisit.seatObj, s.people[host.id].cafeVisit.seatObj);
await load();
step(13);
for (const id of diners) {
  assert(s.people[id].needs.hunger > 65);
  assert.equal(cafe().tabs.find((t) => t.guest === id).eaten, 1);
  ok(biz('out', { other: id }));
}
assert(s.households[guest.householdId].funds < balance);
step(25);
for (const id of diners) {
  assert(!s.people[id].cafeVisit);
  assert.notEqual(s.people[id].location.lotId,lot().id);
  assert(s.people[id].location.kind==='lot'||Object.values(s.passages).some(r=>r.people.includes(id)));
}
console.log(
  'PASS two real guests, collision checks, shared table, eating, bills and departures across reload',
);

await reset();
for (const x0 of [1, 19]) {
  game.setMode('buy');
  ok(game.startPlacement('billiard-table'));
  outer: for (let z = 1; z < 21; z++)
    for (let x = x0; x < x0 + 3; x++) {
      game.placementTile(x, z);
      if (game.placement()?.ok) break outer;
    }
  ok(game.confirmPlacement());
  game.setMode('live');
}
ok(biz('new', { value: 'Dubbelstöten' }));
ok(biz('settings', { value: 'pool,all,1,1' }));
const players = Object.values(s.people)
  .filter(
    (u) =>
      u.householdId !== hh &&
      u.lifeStage === 'adult' &&
      u.location.lotId===s.households[u.householdId]?.homeLotId &&
      s.households[u.householdId]?.funds >= 100 &&
      !s.schedule.some((e) => e.kind === 'visitArrive' && e.personId === u.id),
  )
  .slice(0, 4);
assert.equal(players.length, 4);
for (const u of players) ok(biz('in', { other: u.id }));
step(20);
await load();
step(100);
const matches = [cafe().match, ...(cafe().moreMatches || [])];
assert.equal(matches.length, 2, JSON.stringify(cafe()));
assert.equal(new Set(matches.flatMap((m) => m.players)).size, 4);
assert.equal(cafe().wins, 2);
assert(matches.every((m) => m.winner));
console.log('PASS four customers play two separate pool matches through reload');

const cycles = ['toddler', 'child', 'preteen', 'teen', 'youngAdult', 'adult', 'elder'].map((age) => {
  const walk = (t) => c.exports.gait(age, t, true, false, false, false);
  assert.equal(c.exports.gait(age, 1, true, false, false, true).lift, 0);
  return JSON.stringify(Array.from({ length: 16 }, (_, i) => walk(i / 15)));
});
assert.equal(new Set(cycles).size, 7);
console.log('PASS distinct gait and reduced motion for each walking age');
