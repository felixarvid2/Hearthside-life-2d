import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents: ` export {scoreGame} from './src/life/square/outings'
       export {spread} from "./src/life/square"
       export {client} from './src/life/square/design'
       export {ageUp} from './src/sim/aging'
       export {restricted} from "./src/life/square/model"
       export {parsePack,familyTemplate} from "./src/life/square/studio"
       export {cafeRooms,roomCode} from './src/life/cafe'
       export {drawRoom,emptyPlan} from './src/life/studio/draw'
       export {propose} from './src/life/studio/build'
       export {readDesign,designFile} from './src/life/studio/share'
       export {upperFloor,captureHouse} from './src/life/studio/district'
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
const square = () => s.journal.square;
const b = (id = hh) => square().books[id];
const show = (n, p = lo) => c.exports.spread(s, db, s.people[p], n);
const choice = (n, key, p = lo) => show(n, p).actions.find((a) => a.key === key);
const go = (step, key, value = '', personId = lo) =>
  game.manage({ kind: 'square', step, key, value, personId });
const take = (n, k, p = lo) => choice(n, k, p)?.options?.[0]?.[0];
const run = (n, k, value = '', p = lo) => ok(go(n, k, value, p));
const finish = (n, k, value = '', p = lo) => {
  run(n, k, value, p);
  step(65);
  assert(b().n['chapter' + n], k + ' incomplete: ' + JSON.stringify(s.feed.slice(-3)));
};
const check = (name) => console.log('PASS ' + name);
for (let i = 0; i < 60; i++) {
  const page = show(i);
  assert.equal(new Set(page.actions.map((z) => z.key)).size, page.actions.length);
}
assert(!go(59, 'pass').ok);
assert(!go(20, 'newhen', '').ok);
assert(!go(30, '__proto__').ok);
check('60 chapter menus, unique actions and unavailable options');
const r = take(1, 'unit');
assert(r);
run(1, 'unit', r);
const unit = () => square().leases[0],
  id = unit().id,
  tenant = take(2, 'rent.' + id);
const baseArea = unit().tiles.length;
run(1, 'extend.' + id, take(1, 'extend.' + id));
const area = unit().tiles.length;
assert(area > baseArea);
run(2, 'rent.' + id, tenant);
assert(!choice(1, 'extend.' + id));
const before = s.households[tenant].funds;
assert(c.exports.restricted(s, s.people[lo], lot().id).size);
assert(!c.exports.restricted(s, s.people[s.households[tenant].memberIds[0]], lot().id));
await load();
assert.equal(unit().room, r);
assert.equal(unit().tiles.length, area);
s.clock.minutes = 6 * 1440 - 1;
step(1);
assert.equal(unit().condition, 99);
assert.deepEqual(
  s.households[tenant].ledger.filter((e) => e.label.startsWith('Rent ·')).map((e) => e.amount),
  [-6000],
);
run(3, 'issue.' + id);
run(3, 'fix.' + id);
assert(!go(3, 'fix.' + id).ok);
assert.equal(s.households[tenant].homeLotId, lot().id);
ok(game.switchHousehold(tenant));
await load();
assert.equal(s.activeHouseholdId, tenant);
assert.equal(s.activeLotId, unit().lot);
const tenantId = s.households[tenant].memberIds.find((i) =>
  ['adult', 'youngAdult', 'elder'].includes(s.people[i].lifeStage),
);
const old = unit().previous;
run(3, 'end.' + id, '', tenantId);
assert.equal(s.households[tenant].homeLotId, old);
check('rent, tenant keys, switch, return to old address and single maintenance invoice');
await reset();
const job = take(10, 'apply0');
run(10, 'apply0', job);
assert(!go(10, 'apply0', job).ok);
s.clock.minutes = 7 * 1440 + 359;
step(90);
await load();
step(91);
assert.equal(b(lo).n.xp0, 1);
await load();
assert.equal(b(lo).t.job0, job);
check('secondary contract, single pay and reload');
await reset();
run(12, 'intake', take(12, 'intake'));
finish(12, 'exam');
const diagnosis = b(lo).n.case12type;
assert(!go(12, 'diagnose', String(1 - diagnosis)).ok);
run(12, 'diagnose', String(diagnosis));
await load();
finish(12, 'prepare');
finish(12, 'resolve');
assert.equal(b(lo).n.skill12, 1);
check('patient identity and diagnosis across save');
await reset();
run(20, 'newhen', 'Fia');
run(20, 'care0');
step(8);
await load();
step(50);
assert.equal(b().n['🥚'], 1);
await load();
run(20, 'hatch');
s.clock.minutes = 7 * 1440 - 1;
step(1);
assert.equal(b().n.hen, 2);
check('mid-activity save, egg persistence and incubation');
await reset();
run(30, 'pack');
const card = take(30, 'trade');
run(30, 'trade', card);
assert(!go(30, 'trade', card).ok);
finish(31, 'bowl', '1');
assert.equal(b(lo).n.bowl, 1);
check('collectible ownership and bowling');
await reset();
for (let i = 0; i < 5; i++) run(40, 'move3');
for (let i = 0; i < 2; i++) run(40, 'move2');
assert(!b().n.temple)
step(23)
run(41, 'gate', 'sun');
finish(41, 'dig');
assert.equal(b().n.relic, 1);
check('boat navigation and temple discovery');
await reset();
const pack = JSON.stringify({
  format: 'hearthside-addon',
  version: 1,
  name: 'Design',
  type: 'job',
  author: 'A',
  tag: 'house',
  level: 0,
});
assert(!go(46, 'install', pack.replace('"job"', '"script"')).ok);
run(46, 'install', pack);
assert(!go(46, 'install', pack).ok);
run(48, 'addons');
assert(!go(46, 'pack1').ok);
run(48, 'addons');
run(46, 'pack1');
step(100);
assert.equal(b(lo).n.experience, 1);
check('data pack validation, duplicate protection, pause and earnings');
const template = c.exports.familyTemplate(s);
assert(!template.includes('journal') && !template.includes('ledger'));
const empty = Object.values(s.lots).find(
  (a) =>
    a.kind === 'residential' &&
    !a.ownerHouseholdId &&
    !a.buildSiteFor &&
    a.id !== s.activeLotId &&
    !Object.values(s.households).some((h) => h.homeLotId === a.id),
);
if (empty) {
  ok(game.manage({ kind: 'settleFamily', text: template, lot: empty.id }));
  assert(!game.manage({ kind: 'settleFamily', text: template, lot: empty.id }).ok);
  await load();
  assert.equal(s.households[s.lots[empty.id].ownerHouseholdId].memberIds.length, 2);
  check('separate household export and placement');
}
await reset();
assert(!go(53, 'form1').ok);
run(53, 'magic');
finish(53, 'form1');
assert.equal(b(lo).t.form, 'vampire');
const power = b(lo).n.power;
run(53, 'magic');
s.clock.minutes = 599;
step(1);
assert.equal(b(lo).n.power, power);
check('opt-in fantasy, frozen powers when disabled');
await reset();
const personCount = s.households[tenant].memberIds.length;
run(5, 'adopt.' + tenant);
run(5, 'pet.' + tenant);
s.clock.minutes = 8 * 1440 - 1;
step(1);
assert.equal(s.households[tenant].memberIds.length, personCount + 1);
assert.equal(s.journal.years[tenant].pets.length, 1);
await load();
assert.equal(s.households[tenant].memberIds.length, personCount + 1);
check('opt-in neighbour adoption, pet care and reload');
for (const magic of [false, true]) {
  await reset();
  for (let i = 0; i < 2; i++) ok(c.exports.ageUp(game.sim.ctx(), s.people[liv], 'time'));
  if (magic) run(50, 'magic');
  ok(use('biz.new', { value: 'Berg' }));
  run(59, 'promise', 'En plats vid bordet');
  run(59, 'heir', liv);
  run(59, 'firm', '0');
  run(59, 'recipe', take(59, 'recipe'));
  assert(!go(59, 'pass').ok);
  game.setMode('build');
  ok(game.manage({ kind: 'landscape', tool: 'dig', level: 0, ends: [6, 6, 16, 16] }));
  game.setMode('live');
  await load();
  run(59, 'pass');
  assert(!go(59, 'revoke').ok);
  step(15);
  await load();
  step(70);
  assert.equal(b().n.generation, 2);
  assert.equal(b(liv).t.business, 'Berg');
  assert.equal(cafe().manager, liv);
  const title = b(lot().id).t['heir.2'];
  assert(title.includes('En plats vid bordet'));
  game.setMode('build');
  ok(game.manage({ kind: 'landscape', tool: 'dig', level: 0, ends: [2, 2, 9, 9] }));
  game.setMode('live');
  const file = c.exports.designFile(db, c.exports.captureHouse(lot(), db, 'Torghuset'));
  ok(file);
  assert(
    !/pledge|heir|En plats vid bordet|ownerHouseholdId|manager|personId|account|journal|memories|portrait|photo|relationship/i.test(
      file.text,
    ),
  );
  const old = game.exportWorld();
  await reset();
  const plan = c.exports.readDesign(db, file.text);
  ok(plan);
  assert(plan.plan.objects.length > 10);
  ok(await game.importWorld(old));
  s = game.state();
  assert.equal(b(lot().id).t['heir.2'], title);
  assert(Object.keys(b(lot().id).t).some((k) => k.startsWith('change.')));
  assert.equal(b(liv).t.pledge, 'En plats vid bordet');
  assert(!go(59, 'pass').ok);
  check('succession after renovation, saved handover, fantasy ' + magic);
}
await reset();
const menus = choice(6, 'walk')
  .options.map(([id]) => s.lots[id])
  .filter((a) => a.kind === 'residential');
run(6, 'walk', menus[0].id);
step(1);
run(6, 'turn', menus[1].id);
await load();
step(70);
assert.equal(s.activeLotId, menus[1].id);
check('change destination on foot, reload before arrival');
await reset();
run(15, 'motif', '1'.repeat(64));
finish(15, 'ink', 'leg');
assert.equal(b(lo).t.placement, 'leg');
await load();
assert.equal(b(lo).t.ink, '1'.repeat(64));
check('tattoo bitmap and placement');
await reset();
run(17, 'hamster', 'Kim');
run(21, 'newllama', 'Moa');
finish(21, 'care2');
finish(21, 'knit');
run(21, 'scarf', liv);
assert(b(liv).n.warm);
check('wool to scarf to winter clothing');
await reset();
finish(7, 'fair');
run(8, 'give2');
assert.equal(b('town').n.find2, 1);
assert(!go(8, 'give2').ok);
check('museum receives one donation per object');
await reset();
const patron = s.households[tenant].memberIds.find((id) =>
  ['adult', 'youngAdult', 'elder'].includes(s.people[id].lifeStage),
);
run(19, 'clinic');
ok(game.switchHousehold(tenant));
ok(game.manage({ kind: 'year', personId: patron, action: 'pet', value: 'Rex', choice: 0, index: 1 }));
s.journal.years[tenant].pets[0].health = 47;
run(19, 'refer0', hh, patron);
ok(game.switchHousehold(hh));
run(19, 'intake', tenant + '.0');
finish(19, 'exam');
run(19, 'diagnose', '1');
finish(19, 'prepare');
await load();
const funds = s.households[tenant].funds;
const previous = new Set(s.households[tenant].ledger.map(e=>e.id));
finish(19, 'resolve');
const entries = s.households[tenant].ledger.filter(e=>!previous.has(e.id));
assert.deepEqual(entries.filter(e=>e.label==='Vet · Rex').map(e=>e.amount),[-6500]);
assert.equal(funds - s.households[tenant].funds, -entries.reduce((n,e)=>n+e.amount,0));
assert(!go(19, 'resolve').ok);
ok(game.switchHousehold(tenant));
await load();
assert.equal(s.journal.years[tenant].pets[0].health, 100);
assert(b(tenant).t.record0);
run(19, 'reschedule0', '1', patron);
ok(game.switchHousehold(hh));
const recheck = 'vetCheck.' + tenant + '.0';
assert(!go(19, recheck).ok);
s.clock.minutes = (1 + Math.floor(s.clock.minutes / 1440)) * 1440 + 600;
finish(19, recheck);
assert.equal(b().n.ratings, 1);
assert(!go(19, recheck).ok);
check('veterinary referral, cast, treatment and one payment across households');
await reset();
run(10, 'apply0', take(10, 'apply0'));
s.clock.minutes = 7 * 1440 + 359;
step(5);
game.cancel(lo, s.people[lo].queue[0].id);
step(176);
assert.equal(b(lo).n.warn0, 1);
assert(!b(lo).n.xp0);
check('aborted second job gives warning and no wage');
await reset();
run(13, 'intake', take(13, 'intake'));
finish(13, 'exam');
assert(!go(13, 'identify', b(lo).t.suspect).ok);
finish(13, 'lab');
await load();
finish(13, 'witness');
run(13, 'identify', b(lo).t.suspect);
finish(13, 'prepare');
finish(13, 'resolve');
assert.equal(b(lo).n.skill13, 1);
check('suspect requires lab evidence and interview');
await reset();
run(0, 'visit', take(0, 'visit'));
step(70);
const client = c.exports.client(s, db);
assert(client);
const base = home().funds,
  clientBase = client.owner.funds;
game.setMode('build');
const first = client.rooms[0],
  item = client.items.find((o) => o.id.startsWith('chair') && o.price <= 9000);
assert(item);
const place = (r, a) =>
  game.manage({ kind: 'commission', room: c.exports.roomCode(r), item: item.id, x: a.x, z: a.z, rot: 0 });
assert(!place(first, { x: 0, z: 0 }).ok);
const room = client.rooms.find((r) => r.tiles.some((a) => place(r, a).ok));
assert(room);
assert.equal(clientBase - client.owner.funds, item.price);
assert.equal(home().funds, base);
game.setMode('live');
const key = c.exports.roomCode(room);
finish(0, 'design.f9d692', key);
assert(b(lo).n.design > 0);
assert(!c.exports.client(s, db));
assert(!go(0, 'design.f9d692', key).ok);
check('customer site, buying inside one room, budget and final showing');
await reset();
for (let i = 0; i < 3; i++) finish(14, 'invent');
finish(14, 'robot', 'Milo');
const robot = b().t.machine;
run(14, 'sellMachine', tenant);
ok(game.switchHousehold(tenant));
await load();
assert.equal(b(tenant).t.machine, robot);
s.clock.minutes = 6 * 1440 - 1;
step(1);
assert(b(tenant).n.service < 100);
if(s.people[patron].location.lotId!==s.households[tenant].homeLotId){
 ok(game.goHome([patron]));
 step(90);
}
assert.equal(s.people[patron].location.lotId,s.households[tenant].homeLotId);
finish(14, 'mend', '', patron);
assert.equal(b(tenant).n.service, 100);
check('serialised cleaning robot, sale, wear and service');
await reset();
const park = Object.values(s.lots).find((l) => l.venueType === 'park');
assert(park);
run(37, 'site', park.id);
run(37, 'schedule', '5');
run(37, 'leader', lo);
run(37, 'program12', 'songs');
s.clock.minutes = b().n.nextCamp * 1440 + 599;
step(71);
assert.equal(s.activeLotId, park.id);
await load();
step(105);
assert(b(lo).n['music34.0'] > 0);
s.clock.minutes = b().n.campBack * 1440 + 959;
step(70);
assert.equal(s.activeLotId, home().homeLotId);
check('calendar, two-day camp agenda and automatic return');
await reset();
run(50, 'magic');
run(53, 'form2');
step(50);
const baby = game.sim.welcomeBaby(lo, 'Leo', 'boy');
ok(baby);
assert.equal(b(baby.personId).t.form, 'wolf');
await load();
assert.equal(b(baby.personId).t.ancestor, s.people[lo].firstName);
check('fantasy inheritance after birth and reload');
await reset();
run(26, 'will', patron);
for (let i = 0; i < 2; i++) ok(c.exports.ageUp(game.sim.ctx(), s.people[liv], 'time'));
run(26, 'guard', liv);
run(26, 'heir', liv);
const estate = Math.floor(home().funds / 400) * 100,
  prior = s.households[tenant].funds;
assert(game.sim.accident(s.people[lo]));
assert.equal(s.households[tenant].funds - prior, estate);
assert.equal(b().t.leader, liv);
assert(b(liv).n.grief);
await load();
assert.equal(s.households[tenant].funds - prior, estate);
run(50, 'magic', '', liv);
run(52, 'soul', lo, liv);
finish(52, 'journey', '', liv);
run(52, 'reborn', 'Linn', liv);
const reborn = home().memberIds.find((id) => s.people[id].lifeStage === 'baby');
assert(reborn && reborn !== lo && b(reborn).t.past);
assert.equal(show(53, reborn).actions.length, 0);
assert(!b(reborn).t.business);
await load();
assert(b(reborn).t.past);
check('will, leadership, bereavement, single inheritance');
for (const def of Object.values(db.objects).filter((o) => o.id.startsWith('square-'))) {
  await reset();
  game.setMode('buy');
  ok(game.startPlacement(def.id));
  outer: for (let z = 2; z < 20; z++)
    for (let x = 1; x < 4; x++) {
      game.placementTile(x, z);
      if (game.placement()?.ok) break outer;
    }
  ok(game.confirmPlacement());
  game.setMode('live');
  const obj = Object.values(lot().objects).find((o) => o.defId === def.id);
  assert(obj);
  const opt = game.sim
    .options(lo, { kind: 'object', objectId: obj.id, slotId: null })
    .find((o) => o.interactionId === def.interactions[0]);
  assert(opt?.enabled, def.id + ' ' + opt?.reason);
  ok(
    game.sim.queue(lo, {
      interactionId: opt.interactionId,
      target: opt.target,
      source: 'player',
      data: opt.data,
    }),
  );
  step(15);
  await load();
  step(70);
  assert(
    square().history.some((a) => a.text === db.interactions[opt.interactionId].name),
    def.id,
  );
  check('placement, path and practice after reload · ' + def.id);
}
await reset();
run(50, 'magic');
run(58, 'sail');
step(75);
assert.equal(lot().name, 'Solsund');
const sol = lot().id;
run(58, 'side', '☀');
finish(58, 'quest');
assert.equal(b(lo).n.quest, 1);
run(58, 'return');
step(75);
assert.equal(lot().id, home().homeLotId);
await load();
run(58, 'sail');
step(75);
assert.equal(lot().id, sol);
assert(!choice(58, 'side'));
finish(58, 'quest');
finish(58, 'quest');
assert.equal(b().n.sun, 3);
await load();
run(58, 'side', '☽');
finish(58, 'quest');
assert.equal(choice(58, 'quest').cost, 22);
run(58, 'magic');
assert(!choice(58, 'quest'));
run(58, 'return');
step(75);
assert.equal(lot().id, home().homeLotId);
check('Solsund, return between stages, trading terms and fantasy switched off');
await reset();
step(65);
run(12, 'office');
step(70);
assert.equal(lot().name, 'Torghuset');
const patientId = choice(12, 'intake')
  .options.map((o) => o[0])
  .find((id) => {
    const q = s.people[id];
    return (
      q.location.kind === 'lot' && q.location.lotId!==lot().id && !q.cafeVisit &&
      q.lifeStage !== 'baby' &&
      q.householdId !== hh
    );
  });
assert(patientId);
run(12, 'intake', patientId);
assert(!go(12, 'exam').ok);
run(12, 'callIn');
step(40);
assert.equal(s.people[patientId].location.lotId, lot().id);
assert.equal(choice(12, 'exam').group[0].id, patientId);
finish(12, 'exam');
assert.equal(b(lo).n.case12, 2);
run(12, 'diagnose', String(b(lo).n.case12type));
finish(12, 'prepare');
await load();
finish(12, 'resolve');
assert.equal(b(patientId).t.treatment?.split(' · ')[0], s.people[lo].firstName);
check('Torghuset, real patient arrives, attends exam and receives treatment after reload');
await reset();
finish(36, 'astro');
finish(57, 'report');
assert.equal(b(lo).n.findings, 1);
assert(!choice(57, 'decode'));
run(57, 'magic');
for (const word of ['Vela', 'Tari', 'Oru']) run(57, 'decode', word);
run(57, 'welcome', take(57, 'welcome'));
await load();
const velas = s.households[b('town').t.visitors];
assert.equal(velas.memberIds.length, 2);
assert(velas.memberIds.every((id) => b(id).t.form === 'alien'));
assert(!choice(57, 'welcome'));
check('scientific findings, telescope signal, alien family with own address and reload');
await reset();
finish(7, 'fair');
run(8, 'give' + (Math.floor(s.clock.minutes / 1440) % 3));
run(56, 'magic');
run(56, 'sail');
step(70);
finish(56, 'clue');
finish(56, 'museum');
await load();
finish(56, 'clue');
assert.equal(b().n.mystery, 4);
assert.equal(b().t.solution, '🏛');
assert(!b(lo).n.wish);
check('Solsund museum path and ending without wishing well');
// Full release
for (const [ch, name] of [
  [8, 'Torgets museum'],
  [39, 'Lindvallen'],
  [40, 'Solvik'],
  [31, 'Tegelbruket'],
  [36, 'Stjärnberget'],
]) {
  await reset();
  step(190);
  run(ch, 'visit');
  step(100);
  assert.equal(lot().name, name);
  for (const id of ['toilet-basic', 'fridge-standard'])
    assert(Object.values(lot().objects).some((o) => o.defId === id));
  await load();
  if (ch === 40) {
    for (let i = 0; i < 5; i++) run(40, 'move3');
    for (let i = 0; i < 2; i++) run(40, 'move2');
    step(23)
    for (const k of ['1', '2', '0']) run(41, 'seal', k);
    assert.equal(b().n.seals, 3);
    await load();
    assert.equal(b().n.boatX, 5);
    assert.equal(b().n.seals, 3);
  }
  if (ch === 31) {
    run(ch, 'series');
    assert(!go(ch, 'bowl', '1', liv).ok);
    run(ch, 'withdraw', '', liv);
    assert.equal(b().t.lane, lo);
  }
  run(ch, 'return');
  step(90);
  assert.equal(lot().id, home().homeLotId);
  check(name + ' outbound, persistence and return');
}
assert.equal(c.exports.scoreGame(Array(12).fill(10)).total, 300);
assert.equal(c.exports.scoreGame(Array(21).fill(5)).total, 150);
assert.equal(c.exports.scoreGame(Array(20).fill(0)).over, true);
check('Bowling bonus rolls');
await reset();
const chair = {
  format: 'hearthside-addon',
  version: 1,
  type: 'chair',
  name: 'Test',
  author: 'A',
  tag: 'home',
  level: 0,
  revision: 1,
  base: 'chair-dining-oak',
  colour: '#335566',
  cost: 120,
};
run(45, 'install', JSON.stringify(chair));
run(45, 'craft.pack1');
const piece = home().inventory.at(-1).object;
assert.equal(piece.dyes.body, chair.colour);
run(45, 'install', JSON.stringify({ ...chair, revision: 2, scope: 'adult', dependency: 'Base' }));
assert(!choice(45, 'craft.pack1'));
run(45, 'install', JSON.stringify({ ...chair, name: 'Base' }));
assert(choice(45, 'craft.pack1'));
assert(!choice(45, 'craft.pack1', liv));
await load();
run(48, 'disable.pack2');
assert(!choice(45, 'craft.pack1'));
run(48, 'rollback.pack1');
assert(choice(45, 'craft.pack1'));
run(48, 'remove.pack1');
assert(home().inventory.some((e) => e.object.id === piece.id));
check('custom seating, age gates, dependencies, update, rollback and preservation');
await reset();
step(80);
const beforeBath = s.people[lo].outfits.current.category;
run(35, 'tub');
step(12);
assert.equal(s.people[lo].outfits.current.category, 'swim');
game.cancel(lo, s.people[lo].queue[0].id);
step(6);
assert.equal(s.people[lo].outfits.current.category, beforeBath);
check('outfit on cancelled swimming group');
await reset();
s.clock.minutes = 5 * 1440 + 20 * 60;
s.people[lo].career = null;
const nightJob = JSON.stringify({ ...chair, name: 'Nattpass', type: 'job', days: '5', hour: 20 });
run(46, 'install', nightJob);
ok(c.exports.ageUp(game.sim.ctx(), s.people[liv], 'time'));
assert.equal(s.people[liv].lifeStage, 'teen');
assert(!choice(46, 'pack1', liv));
run(46, 'pack1');
step(280);
const balanceAtMidnight = home().funds;
await load();
step(210);
assert.equal(b(lo).n['worked.pack1'], 6);
assert.equal(home().funds - balanceAtMidnight, 8000);
check('shift across midnight uses start day, preserves age limits and pays once');
await reset();
run(45, 'install', JSON.stringify(chair));
run(45, 'craft.pack1');
const chairId = home().inventory.at(-1).object.id;
const successor = take(26, 'will');
const acct = s.people[successor].householdId;
run(26, 'will', successor);
run(26, 'shareWill', '50');
run(26, 'bequest', chairId);
for (let i = 0; i < 2; i++) ok(c.exports.ageUp(game.sim.ctx(), s.people[liv], 'time'));
const expected = s.households[acct].funds + Math.floor(home().funds / 200) * 100;
assert(game.sim.accident(s.people[lo]));
await load();
assert.equal(s.households[acct].funds, expected);
assert.equal(s.households[acct].inventory.filter((o) => o.object.id === chairId).length, 1);
assert(!home().inventory.some((o) => o.object.id === chairId));
check('custom furniture and 50 percent legacy survive transfer and reload');
await reset();
finish(4, 'party');
assert(!choice(50, 'publish'));
finish(4, 'listen');
run(50, 'court');
run(50, 'publish');
assert(!choice(50, 'publish'));
assert(choice(50, 'audience').why);
finish(50, 'apology');
assert(!choice(50, 'audience').why);
check('private conversation, publication, scandal and reconciliation');
