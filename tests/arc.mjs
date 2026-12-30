import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export {applyRelDelta} from './src/sim/relationships';export {computeRooms} from './src/world/rooms';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
const reset = async () => {
  ok(await game.importWorld(original));
  s = game.state();
};
ok(use('promise', { other: liv, n: 0 }));
ok(use('fulfil', { other: liv }));
step(5);
await load();
step(40);
assert.equal(world().people[lo].score['kept.' + liv], 1);
ok(use('promise', { other: liv, n: 2 }));
step(370);
assert.equal(world().people[lo].score['missed.' + liv], 1);
console.log('PASS family promises and consequences');
await reset();
const bed = Object.values(s.lots[s.activeLotId].objects).find((o) => o.defId === 'bed-double-oak');
ok(use('bed', { value: bed.id, n: 0 }));
s.people[lo].needs.energy = 65;
ok(use('rest'));
step(15);
assert(s.people[lo].queue[0].data.bedtimeBook);
await load();
step(40);
assert.equal(s.people[lo].queue[0].interactionId, 'sleep');
assert(!s.people[lo].queue[0].data.bedtimeBook);
assert(s.people[lo].queue[0].data.xp > 0);
step(500);
assert(s.people[lo].skills.logic.xp > 0);
console.log('PASS reading to sleep');
await reset();
ok(use('groceries'));
ok(use('fresh'));
ok(use('bake'));
step(3);
await load();
step(50);
assert.equal(world().homes[hh].score.pies, 4);
assert.equal(s.journal.trades[hh].produce, 2);
const guests = Object.values(s.people).filter((p) => p.householdId !== hh && p.lifeStage === 'adult');
ok(use('biz.new', { value: 'Berg' }));
ok(use('biz.settings', { value: 'cafe,all,3,12' }));
for (const g of guests.slice(0, 2)) ok(use('biz.in', { other: g.id }));
assert.equal(cafe().tabs.length, 2);
ok(use('biz.serve', { other: guests[0].id }));
step(1);
assert(cafe().tabs.every(t=>t.away>0));
await load();
step(26);
const due=cafe().tabs.reduce((n,t)=>n+t.entry*100+Math.ceil(t.rate*100*(s.clock.minutes-t.start-t.away)/60)+t.items,0);
const money = home().funds;
for (const g of guests.slice(0, 2)) ok(use('biz.out', { other: g.id }));
assert.equal(home().funds - money, due);
assert(due>=2*300+800+2*100);
assert.equal(world().homes[hh].score.pies, 3);
assert(!use('biz.out', { other: guests[0].id }).ok);
const companion = Object.values(s.people).find(
  (u) =>
    u.id !== guests[0].id &&
    u.householdId === guests[0].householdId &&
    ['teen', 'adult', 'youngAdult', 'child', 'elder'].includes(u.lifeStage),
);
if (!companion) {
  const other = s.people[guests[1].id];
  c.exports.applyRelDelta(s, guests[0].id, other.id, { friendship: 5 }, s.clock.minutes);
}
ok(use('biz.return', { other: guests[0].id }));
assert.equal(new Set(cafe().tabs.map((t) => t.guest)).size, 2);
step(10);
for (const tab of [...cafe().tabs]) ok(use('biz.out', { other: tab.guest }));
console.log('PASS return visit with companion and independent tabs');
ok(use('biz.settings', { value: 'class,all,1,6' }));
ok(use('biz.in', { other: guests[0].id }));
ok(use('biz.serve', { other: guests[0].id }));
for(let i=0;i<120 && cafe().tabs[0].lesson===undefined;i++)game.advanceTicks(1);
assert.equal(cafe().tabs[0].lesson,s.clock.minutes);
step(10);
ok(use('biz.pause', { other: guests[0].id }));
step(20);
await load();
ok(use('biz.pause', { other: guests[0].id }));
step(25);
const before = home().funds;
const lessonTab=cafe().tabs[0];
assert.equal(lessonTab.items,500);
const minutes=s.clock.minutes-lessonTab.start-lessonTab.away;
assert(minutes>10 && minutes<=65 && lessonTab.away>20);
ok(use('biz.out', { other: guests[0].id }));
assert.equal(home().funds - before, 600+Math.ceil(10*minutes));
console.log('PASS lesson minutes, pause and re-entry');
console.log('PASS pie, produce, two concurrent bills and one-time settlement');
ok(use('biz.settings', { value: 'pool,all,2,12' }));
assert(!use('biz.in', { other: guests[0].id }).ok);
game.setMode('buy');
ok(game.startPlacement('billiard-table'));
outer: for (let z = 4; z < 20; z++)
  for (let x = 5; x < 20; x++) {
    game.placementTile(x, z);
    if (game.placement()?.ok) break outer;
  }
ok(game.confirmPlacement());
game.setMode('live');
const property = s.lots[s.activeLotId];
for (const room of c.exports.computeRooms(property, 0).filter((r) => !r.outdoor)) {
  ok(use('biz.zone', { value: [0, room.tiles[0].x, room.tiles[0].z, room.tiles.length].join('.') }));
}
for (const g of guests.slice(0, 2)) ok(use('biz.in', { other: g.id }));
for (const t of cafe().tabs)
  for (const point of t.walk) {
    assert(
      c.exports
        .computeRooms(property, 0)
        .find((room) => room.tiles.some((a) => a.x === point.x && a.z === point.z)).outdoor,
    );
  }
step(30);
await load();
step(90);
assert(cafe().match?.winner, JSON.stringify(cafe()));
assert(cafe().match.score.includes(3));
await load();
assert.equal(cafe().wins, 1);
for (const g of guests.slice(0, 2)) ok(use('biz.out', { other: g.id }));
console.log('PASS purchased pool table with two customers and private home');
await reset();
s.clock.minutes = 480;
step(140);
assert.equal(s.people[liv].location.place, 'school');
ok(use('subject', { n: 2 }, liv));
ok(use('lesson', { n: 2 }, liv));
assert(!use('lesson', { n: 3 }, liv).ok);
step(45);
await load();
ok(use('lesson', { n: 2 }, liv));
ok(use('benefit', { n: 1 }, liv));
step(45);
ok(use('lesson', { n: 3 }, liv));
assert.equal(s.people[liv].needs.hunger, 100);
console.log('PASS school subject, cooldown, benefit and lunch');
await reset();
ok(use('meal', { ids: [liv] }));
step(15);
await load();
step(150);
assert(s.journal.dinners[0].diners.every((d) => d.status === 'done'));
assert(s.journal.dinners[0].finished);
await reset();
ok(use('sunday', { value: 'grilled-cheese', ids: [liv] }));
s.clock.minutes = 6 * 1440 + 1019;
step(2);
await load();
step(150);
assert.equal(s.journal.dinners[0].start, 6 * 1440 + 1020);
assert(s.journal.dinners[0].finished);
console.log('PASS weekly dinner across reload');
await reset();
ok(use('expect', { value: 'Ava,Kim,Nils', n: 1 }));
step(1440);
await load();
step(2890);
assert.equal(home().memberIds.length, 5);
await load();
assert.equal(home().memberIds.length, 5);
console.log('PASS birth of three siblings once');
await reset();
ok(use('meetPeer', {}, liv));
const buddy = world().people[liv].choice.peer;
assert.equal(s.people[buddy].lifeStage, s.people[liv].lifeStage);
ok(use('inviteFriend', { other: buddy }, liv));
step(60);
assert.equal(s.people[buddy].location.kind, 'lot');
console.log('PASS classmate visit');
await reset();
const persons = [lo, liv];
for (const id of persons) {
  const u = s.people[id];
  u.lifeStage = 'teen';
  u.parentIds = [];
  u.stageDays = 1;
  u.career = null;
}
assert(!use('crush', { other: liv }).ok);
const tie = Object.values(s.bonds).find((b) => persons.includes(b.a) && persons.includes(b.b));
tie.familyAtoB = 'roommate';
const match = { other: liv };
ok(use('crush', match));
ok(use('steady', match));
ok(use('decline', { other: lo }, liv));
assert(!use('steady', match).ok);
ok(use('reopen', { other: lo }, liv));
ok(use('steady', match));
ok(use('yes', { other: lo }, liv));
step(35);
assert.equal(world().pairs[0].together, true);
ok(use('hands', match));
ok(use('yes', { other: lo }, liv));
s.people[liv].lifeStage = 'youngAdult';
step(5);
assert.equal(world().pairs[0].together, false);
assert(!use('crush', match).ok);
console.log('PASS invitations, refusal, age transition');
await reset();
game.setMode('build');
const lot = () => s.lots[s.activeLotId];
const room = c.exports.computeRooms(lot(), 0).find((r) => !r.outdoor);
ok(game.manage({ kind: 'roomUse', room: room.id, level: 0 }));
const study = () => world().designs[lot().id].choice.study;
assert(study());
game.undo();
assert(!study());
game.redo();
assert(study());
const roomDesign = { kind: 'roomUse', level: 0, room: room.id };
ok(game.manage({ ...roomDesign, ceiling: '#ffdeea' }));
assert.equal(Object.keys(lot().ceilings).length, room.tiles.length);
game.undo();
assert(!lot().ceilings);
game.redo();
ok(game.manage({ ...roomDesign, specialty: 'compact' }));
assert.equal(lot().specialty, 'compact');
game.undo();
assert(!lot().specialty);
game.redo();
const rug = Object.values(lot().objects).find((o) => o.defId.includes('rug'));
ok(
  game.manage({
    kind: 'adjust',
    id: rug.id,
    dx: 10,
    dz: 5,
    lift: 0,
    size: 110,
    flip: true,
    pattern: '10'.repeat(18),
    ink: '#ffddee',
  }),
);
game.undo();
assert(!lot().objects[rug.id].trim);
game.redo();
const funds = home().funds;
const shape = { kind: 'curve', level: 0, ends: [1, 1, 7, 1], bend: 1 };
ok(game.manage(shape));
const curved = () => Object.values(s.lots[s.activeLotId].walls).filter((w) => w.path);
assert(curved().length > 0);
game.undo();
assert.equal(curved().length, 0);
assert.equal(home().funds, funds);
game.redo();
assert(curved().length > 0);
game.setMode('live');
await load();
assert(curved().length > 0);
assert.equal(lot().objects[rug.id].trim.pattern, '10'.repeat(18));
assert(study());
assert.equal(lot().specialty, 'compact');
assert.equal(Object.keys(lot().ceilings).length, room.tiles.length);
console.log('PASS rug pattern, ceiling, lot trait and study');
console.log('PASS shaped wall paid, undone, redone and reloaded');

game = newGame();
const student = structuredClone(draft);
student.members[1].lifeStage = 'teen';
student.members[1].careerId = 'babysit';
ok(game.startNewGame('create', student, 556));
s = game.state();
s.clock.minutes = 5 * 1440 + 480;
s.settings.autonomy = false;
s.settings.aging = 'off';
const pupil = s.households[s.activeHouseholdId].memberIds[1];
ok(use('meetPeer', {}, pupil));
const kid = world().people[pupil].choice.peer;
assert.equal(s.people[kid].lifeStage, 'teen');
ok(use('inviteFriend', { other: kid }, pupil));
step(55);
ok(use('crush', { other: kid }, pupil));
assert(!use('adultDate', { other: kid }, pupil).ok);
for (let i = 0; i < 3; i++) {
  ok(use('topic', { other: kid, n: 0 }, pupil));
  step(15);
}
for (let i = 0; i < 60 && s.people[kid].queue.some((a) => a.source !== 'autonomy'); i++) step(1);
ok(use('fika', { other: kid }, pupil));
step(2);
await load();
step(35);
assert.equal(world().pairs.find((x) => x.a === pupil).visits, 1);
ok(use('toggleLove', {}, pupil));
assert(!use('steady', { other: kid }, pupil).ok);
ok(use('club', { value: 'Stil', n: 0 }, pupil));
assert(!use('outfit', {}, pupil).ok);
for (let i = 0; i < 36 && s.people[kid].queue.some((a) => a.source !== 'autonomy'); i++) step(1);
ok(use('meeting', { other: kid }, pupil));
step(40);
ok(use('outfit', {}, pupil));
assert(!use('outfit', {}, pupil).ok);
console.log('PASS club attendance, one outfit sale');
console.log('PASS teen classmate, visit, café date, world setting');
