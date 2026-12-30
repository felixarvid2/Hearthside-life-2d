import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents: `export {cafeRooms,roomCode} from './src/life/cafe'
       export {drawRoom,emptyPlan} from './src/life/studio/draw'
       export {propose} from './src/life/studio/build'
       export {upperFloor} from './src/life/studio/district'
       export {setStageBodyAvailability} from './src/characters/creator'
       export {GameCore} from './src/game/GameCore'
       export {content} from './src/content/index'`,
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
s.schedule = s.schedule.filter((e) => e.kind !== 'visitArrive');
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
const person = (id) => s.people[id];
const pos = (id) => person(id).location;
const leftCafe = (id) => {
  assert(!person(id).cafeVisit);
  assert.notEqual(pos(id).lotId, lot().id);
  const home=s.households[person(id).householdId].homeLotId;
  assert(pos(id).lotId===home || s.lots[pos(id).lotId]?.kind==='venue');
  if(pos(id).kind!=='lot')assert(Object.values(s.passages).some(r=>r.people.includes(id)));
};
const place = (id, x, z, level = 0) =>
  Object.assign(pos(id), { x: x + 0.5, z: z + 0.5, level, posture: 'standing' });
function storey() {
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
  ground.lot.objects.steps = {
    ...Object.values(lot().objects)[0],
    purchasePrice: 12000,
    boughtAt: 0,
    id: 'steps',
    level: 0,
    x: 6,
    z: 6,
    rot: 0,
    defId: 'stair-oak-open',
    finishes: {},
    condition: { dirt: 0, broken: false },
  };
  const built = propose(state, db, upperFloor(ground.lot, db, 0, false), { x: 0, z: 0 });
  ok(built);
  const furniture = Object.values(lot().objects);
  s.lots[id] = built.lot;
  s.nextId = built.nextId;
  lot().entry = { x: 4, z: 11, level: 0 };
  place(lo, 3, 3);
  place(liv, 4, 3);
  function put(prefix, key, x, z, level, rot = 0) {
    const base = furniture.find((o) => o.defId.startsWith(prefix));
    assert(base, prefix);
    lot().objects[key] = { ...base, id: key, x, z, level, rot };
  }
  for (const l of [0, 1]) {
    put('table-dining', 'table' + l, 9, 7, l);
    put('chair-dining', 'chair' + l, 9, 8, l, 2);
  }
  lot().objects.station = {
    ...lot().objects.steps,
    id: 'station',
    defId: 'dishwasher',
    level: 0,
    x: 10,
    z: 3,
  };
}
const key = ({ level, x, z }) => [level, Math.floor(x), Math.floor(z)].join(':');
const assertApart = (...ids) => {
  const places = ids
    .map(pos)
    .filter((p) => p.kind === 'lot')
    .map(key);
  assert.equal(new Set(places).size, places.length, JSON.stringify(places));
};
storey();
ok(biz('new', { value: 'Utsikten' }));
const upper = c.exports.cafeRooms(lot()).find((r) => r.level === 1 && !r.outdoor);
const zone = () => biz('zone', { value: c.exports.roomCode(upper) });
ok(zone());
assert(!biz('in', { other: guest.id, value: '1' }).ok);
ok(zone());
assert(!biz('in', { other: guest.id, value: '1' }).ok);
ok(zone());
ok(biz('in', { other: guest.id, value: '1' }));
ok(biz('in', { other: host.id, value: '0' }));
const [a, b] = cafe().tabs.map((t) => t.walk.at(-1));
assert.equal(a.level, 1);
assert.equal(b.level, 0);
assert.equal(a.x, b.x);
assert.equal(a.z, b.z);
let crossed = false;
for (let i = 0; i < 78; i++) {
  game.advanceTicks(1);
  assertApart(lo, liv, guest.id, host.id);
  if (pos(guest.id).rise && !crossed) {
    crossed = true;
    await load();
    assert(person(guest.id).cafeVisit.crossing.length);
  }
}
assert(crossed);
assert.equal(person(guest.id).cafeVisit.seatObj, 'chair1');
assert.equal(person(host.id).cafeVisit.seatObj, 'chair0');
// A crossing can delay one party. The minimum stay starts on arrival.
const guestTab=cafe().tabs.find(t=>t.guest===guest.id);
assert(guestTab && guestTab.away>0);
const missing=5-(s.clock.minutes-guestTab.start-guestTab.away);
if(missing>0) {
  assert(!biz('out',{other:guest.id}).ok);
  step(Math.ceil(missing*4)/4);
}
ok(biz('out', { other: guest.id }));
step(25);
leftCafe(guest.id);
console.log('PASS zone access, same coordinates on two levels, reload mid-stair, seating and exit');

await reset();
storey();
ok(biz('new', { value: 'Balkongen' }));
ok(biz('staff', { other: host.id }));
ok(biz('shift', { other: host.id, value: '0,0,-1' }));
ok(biz('in', { other: guest.id, value: '1' }));
world().homes[hh].batches = [{ left: 4, flavour: 0, quality: 1, expires: s.clock.minutes + 480 }];
for (let i = 0; i < 96; i++) {
  game.advanceTicks(1);
  assertApart(lo, liv, guest.id, host.id);
  if (i === 59) assert.equal(pos(host.id).level, 1);
}
assert.equal(cafe().tabs[0].table, 'table1');
assert.equal(cafe().tabs[0].served, 1);
assert.equal(cafe().tabs[0].eaten, 1);
ok(biz('pause', { other: guest.id }));
step(24);
leftCafe(guest.id);
leftCafe(host.id);
ok(biz('pause', { other: guest.id }));
step(20);
assert.equal(pos(guest.id).level, 1);
console.log('PASS upstairs service, eating, staff departure, and guest pause/resume');
ok(biz('out', { other: guest.id }));
const dish = Object.values(s.items).find((t) => t.recipeId === 'cafe');
assert.equal(dish.position.level, 1);
ok(biz('shift', { other: host.id, value: '2,0,-1' }));
const extra = Object.values(s.people).find(
  (u) =>
    u.householdId !== hh &&
    ![guest.id, host.id].includes(u.id) &&
    u.lifeStage === 'adult' &&
    u.location.lotId===s.households[u.householdId]?.homeLotId,
);
ok(biz('in', { other: extra.id, value: '0' }));
let carried = false;
for (let i = 0; i < 180; i++) {
  game.advanceTicks(1);
  if (!carried && cafe().routes?.[host.id]?.plate === dish.id) {
    carried = true;
    assert.equal(pos(host.id).level, 1);
    await load();
  }
}
assert(carried);
assert(!s.items[dish.id]);
console.log('PASS dish pickup upstairs and washing downstairs after reload');

await reset();
game.setMode('build');
ok(game.manage({ kind: 'landscape', tool: 'dig', level: 0, ends: [6, 6, 16, 16] }));
game.setMode('live');
ok(biz('new', { value: 'Källaren' }));
ok(biz('in', { other: guest.id, value: '4' }));
step(22);
assert.equal(pos(guest.id).level, 4);
await load();
ok(biz('out', { other: guest.id }));
step(22);
leftCafe(guest.id);
console.log('PASS basement visit, save and return via cellar stairs');

await reset();
storey();
ok(biz('new', { value: 'Mötet' }));
ok(biz('settings', { value: 'class,all,0,10' }));
ok(biz('in', { other: guest.id, value: '1' }));
place(lo, 6, 4, 1);
ok(game.goTo(lo, { x: 4, z: 10, level: 0 }));
for (let i = 0; i < 126; i++) {
  game.advanceTicks(1);
  assertApart(lo, guest.id);
  assert(!(pos(lo).rise && pos(guest.id).rise), 'two people in a single flight');
}
assert.equal(key(pos(lo)), '0:4:10');
assert.equal(pos(guest.id).level, 1);
console.log('PASS meeting on opposite sides of a single-lane stair');

await reset();
storey();
ok(biz('new', { value: 'Genomfart' }));
ok(biz('settings', { value: 'class,all,0,10' }));
ok(biz('in', { other: guest.id, value: '0' }));
const tab = cafe().tabs[0];
tab.walk = [lot().entry, { x: 7, z: 10, level: 0 }];
for(let i=0;i<100 && key(pos(guest.id))!=='0:7:10';i++) game.advanceTicks(1);
assert.equal(key(pos(guest.id)), '0:7:10');
place(lo, 5, 10);
ok(game.goTo(lo, { x: 9, z: 10, level: 0 }));
for (let i = 0; i < 50; i++) {
  game.advanceTicks(1);
  assertApart(lo, guest.id);
}
assert.equal(key(pos(lo)), '0:9:10');
console.log('PASS passer-by detours around a standing customer');

await reset();
storey();
const door = Object.values(db.openings).find((o) => o.kind === 'door');
for (let z = 3; z < 12; z++) {
  const id = '0:v:8:' + z;
  lot().walls[id] = { ...Object.values(lot().walls)[0], dir: 'v', x: 8, z, level: 0, id };
}
lot().openings.door = { defId: door.id, id: 'door', wallId: '0:v:8:10', flip: false, purchasePrice: 0 };
ok(biz('new', { value: 'Entrén' }));
ok(biz('in', { other: guest.id, value: '0' }));
place(lo, 9, 10);
ok(game.goTo(lo, { x: 4, z: 10, level: 0 }));
for (let i = 0; i < 100; i++) {
  game.advanceTicks(1);
  assertApart(lo, guest.id);
}
assert.equal(key(pos(lo)), '0:4:10');
assert.equal(person(guest.id).cafeVisit.seatObj, 'chair0');
console.log('PASS opposing customer and household member share a one-tile doorway');

await reset();
storey();
for (const level of [0, 1]) {
  const id = 'pool' + level;
  lot().objects[id] = { ...lot().objects.steps, id, level, x: 4, z: 4, defId: 'billiard-table' };
}
ok(biz('new', { value: 'Spelrummet' }));
ok(biz('settings', { value: 'pool,all,0,10' }));
for (const id of [guest.id, host.id]) ok(biz('in', { other: id, value: '1' }));
step(40);
assert.equal(cafe().match?.table, 'pool1');
assert.equal(pos(guest.id).level, 1);
assert.equal(pos(host.id).level, 1);
console.log('PASS identical pool table positions on different floors do not share a match');
