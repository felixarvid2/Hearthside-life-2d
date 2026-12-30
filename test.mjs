import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export {checksum} from './src/persistence/json';export {BUILTIN_INTERACTIONS} from './src/content/builtins';export {collectPersonRefs, MissingCollector} from './src/persistence/references';export {agenda} from './src/life/calendar';export {belongings} from './src/life/moving';export {timeline,familyCircle} from './src/life/history';export {familyGoals} from './src/life/generations';export {captureRoom,allRooms,costs,validBlueprint} from './src/life/studio/model';export {propose,findSite} from './src/life/studio/build';export {tinted,furnishings} from './src/life/studio/palettes';export {emptyPlan,trim,rotatePlan,drawRoom,furnish,changeOpening,joinPlan} from './src/life/studio/draw';export {balcony,staircase,cover,townhouse,walkPreview,routeTo} from './src/life/studio/storeys';export {poolGarden,gardenPiece,pond,patio,ladder} from './src/life/studio/garden';export {project,phases,stageDue} from './src/life/studio/renovation';export {captureHouse,previewPlot,modelHome} from './src/life/studio/district';export {readDesign,designFile,cleanPlan} from './src/life/studio/share';export {collectionFile,readCollection,mergePreview} from './src/life/studio/transfer';export {swedish} from './src/ui/language';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';export {setStageBodyAvailability,CreatorSession,importHouseholdTemplate,exportHouseholdTemplate} from './src/characters/creator';export {emptyProgress,applySignal} from './src/ui/hud/tutorialSteps';export {validStyle} from './src/ui/build/roomStyleModel'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  write: false,
});
const c = {};
Function('module', bundle.outputFiles[0].text)(c);
const core = new c.exports.GameCore({ content: c.exports.content(), saves: null });
const ok = (r) => assert.equal(r.ok, true, r.reason);
ok(core.startNewGame('create', core.premadeHouseholds()[0]));
const s = core.state(),
  id = core.selected(),
  p = s.people[id],
  lot = s.lots[s.activeLotId];
s.settings.autonomy = false;
p.career = null;
core.setMode('buy');
ok(core.startPlacement('bathtub'));
core.placementTile(11, 19);
ok(core.confirmPlacement());
const tub = Object.values(lot.objects).find((o) => o.defId === 'bathtub');
assert(tub);
core.undo();
assert(!lot.objects[tub.id]);
core.redo();
assert(lot.objects[tub.id]);
core.setMode('live');
function use(k, pick, cancel) {
  p.needs.hygiene = 4;
  const before = { ...p.outfits.current };
  const opts = core.options(id, pick);
  const opt = opts.find((o) => o.interactionId === k);
  assert(opt, JSON.stringify(opts.map((e) => e.interactionId)));
  ok(core.queue(id, opt));
  let changed = false,
    aborted = false;
  for (let i = 0; i < 1300; i++) {
    core.advanceTicks(1);
    if (p.outfits.current.category === 'swim') changed = true;
    const a = p.queue.find((a) => a.interactionId === k);
    if (!a) break;
    if (changed && cancel && !aborted) {
      core.cancel(id, a.id);
      aborted = true;
    }
  }
  if (!changed) console.log(p.location, p.queue, p.needs, s.feed?.slice(-3));
  assert(changed, k + ' never entered swimwear');
  assert.deepEqual(p.outfits.current, before);
  assert(!p.queue.some((a) => a.interactionId === k));
  console.log('PASS', k, cancel ? 'cancel' : 'complete');
}
const obj = (objectId) => ({ kind: 'object', objectId });
const tile = { kind: 'floor', tile: { x: 16, z: 19 }, level: 0 };
use('takeBath', obj(tub.id), false);
use('takeShower', obj(Object.values(lot.objects).find((o) => o.defId === 'shower-stall').id), true);
use('swimInPool', tile, false);
use('relaxInPool', tile, true);
const json = core.exportWorld();
ok(await core.importWorld(json));
assert.equal(Object.keys(core.state().lots[core.state().activeLotId].pools).length, 1);
console.log('PASS export and import');

// Exercise the actual shift scheduler in a fresh household for each career.
const db = c.exports.content();
const jobs = Object.values(db.careers);
assert.equal(jobs.length, 70);
assert.equal(jobs.filter((job) => !job.partTime && !job.active && !job.freelance).length,33);
assert.equal(jobs.filter((job) => job.active).length,11);
assert.equal(jobs.filter((job) => job.freelance).length,8);
assert.equal(jobs.filter((job) => job.partTime).length, 18);
for (const job of jobs) {
  assert.equal(job.levels.length, job.partTime ? 3 : 10, job.name);
  const game = new c.exports.GameCore({ content: db, saves: null });
  ok(game.startNewGame('create', game.premadeHouseholds()[0],987));
  const world = game.state();
  const worker = world.people[game.selected()];
  world.settings.autonomy = false;
  worker.career = null;
  worker.lifeStage = job.partTime ? 'teen' : 'adult';
  const first = job.levels[0];
  if (job.freelance) {
    ok(game.joinCareer(worker.id, job.id));
    const gig = (action,index) => game.manage({kind:'workday',personId:worker.id,action,index});
    assert.equal(first.days.length,0);
    for(let i=0;i<3;i++){
      ok(gig('accept',i));
      assert(!gig('deliver').ok && !gig('accept',0).ok);
      for(let n=0;n<3+i;n++){
        ok(gig('work'));
        assert(!gig('work').ok);
        game.advanceTicks(4*34);
        assert.equal(worker.career.project.step,n+1,job.name);
        assert.equal(worker.location.kind,'lot');
      }
      ok(gig('deliver'));
      assert(!gig('deliver').ok);
    }
    const wages=world.households[worker.householdId].ledger.filter(e=>e.kind==='wage' && e.occurrence?.startsWith('gig:'));
    assert.equal(wages.length,3);
    assert.equal(worker.career.daysWorked,3);
    assert(!worker.career.shift);
    console.log('PASS',job.name,'three commissions from home');
    continue;
  }
  if(job.partTime)assert(job.levels.every(l=>l.days.every(d=>d>=5||l.start>=16*60)));
  const day = first.days[0];
  world.clock.minutes = day * 1440 + first.start - 50;
  const events = [];
  game.events.on('career', (e) => {
    if (e.personId === worker.id) events.push(e.what);
  });
  ok(game.joinCareer(worker.id, job.id));
  game.advanceTicks(4 * 60);
  const task = {kind:'trade',personId:worker.id,action:'task',choice:1};
  if(job.active){
    assert(!game.manage(task).ok);
    const station = (index,careful=false)=>game.manage({kind:'workday',personId:worker.id,action:'station',index,careful});
    for(const i of [2,0,3,1]){
      ok(station(i,i===0));
      assert(!station(i).ok);
      game.advanceTicks(4*(i===0?65:35));
      for(let n=0;n<80&&worker.career.site.until;n++)game.advanceTicks(4);
      assert(worker.career.site.done.includes(i),job.name+' did not reach station '+i);
      assert(!station(i).ok);
    }
    assert.deepEqual(worker.career.site.done,[2,0,3,1]);
    assert(worker.career.site.bonus>0);
    game.advanceTicks(4*(day*1440+first.end+1-world.clock.minutes));
    assert(!station(0).ok);
  } else {
    ok(game.manage(task));
    assert.equal(game.manage(task).ok,false,'Tasks require time');
    game.advanceTicks(4 * 20);
    ok(game.manage(task));
    game.advanceTicks(4 * (first.end - first.start - 29));
  }
  assert(events.includes('leftForWork'), job.name + ' failed to commute');
  if(!events.includes('returned')){
    const ride=Object.values(world.passages??{}).find(r=>r.people.includes(worker.id));
    assert.equal(ride?.purpose,'return',job.name+' must leave via the street');
    assert(ride.end>world.clock.minutes&&ride.end-world.clock.minutes<55);
    game.advanceTicks(Math.ceil((ride.end-world.clock.minutes)*4)+1);
  }
  assert.equal(worker.location.lotId,world.households[worker.householdId].homeLotId);
  assert(events.includes('returned'), job.name + ' did not return');
  const wages = world.households[worker.householdId].ledger.filter((e) => e.kind === 'wage');
  assert.equal(wages.length, 1, job.name);
  assert.equal(wages[0].amount, Math.round((first.hourlyWage * (first.end - first.start)) / 60), job.name);
  assert.equal(worker.career.daysWorked, 1, job.name);
  ok(game.quitCareer(worker.id));
  console.log('PASS', job.name, 'shift and pay');
}

const session = new c.exports.CreatorSession(db, { draft: core.premadeHouseholds()[0] });
ok(session.setPronouns('they'));
const wardrobe = structuredClone(session.current.outfits);
const hair = structuredClone(session.current.appearance.hair);
for (const gender of ['a', 'b']) {
  ok(session.setFrame(gender));
  assert.equal(session.current.pronouns.subject, 'they');
  assert.deepEqual(session.current.appearance.hair, hair);
  assert.deepEqual(session.current.outfits, wardrobe);
  for (const interest of [['a'], ['b'], ['any'], []]) {
    ok(session.setRomanceInterest(interest));
    const data = c.exports.exportHouseholdTemplate(session.draft);
    const imported = c.exports.importHouseholdTemplate(data, db);
    ok(imported);
    const member = imported.draft.members[0];
    assert.equal(member.appearance.frame, gender);
    assert.deepEqual(member.romance.interestedIn, interest);
    assert.equal(member.pronouns.subject, 'they');
  }
}
ok(session.setFrame('a'));
assert.equal(session.undo(), 'Gender');
assert.equal(session.current.appearance.frame, 'b');
session.redo();
assert.equal(session.current.appearance.frame, 'a');
assert.equal(session.setFrame('invalid').ok, false);
console.log('PASS gender, independent pronouns and interest, outfits, templates and history');

c.exports.setStageBodyAvailability(() => true);
const familyGame = new c.exports.GameCore({ content: db, saves: null });
const berg = familyGame.premadeHouseholds().find((d) => d.name === 'Berg');
ok(familyGame.startNewGame('create', berg));
const family = familyGame.state();
const [lo, liv] = family.households[family.activeHouseholdId].memberIds;
assert.equal(family.people[liv].lifeStage, 'child');
assert(familyGame.family(liv).school);
assert(familyGame.family(liv).relatives.some((r) => r.id === lo && r.text.toLowerCase().includes('parent')));
assert(family.people[lo].career);
assert(!family.settings.unlimitedFunds);
ok(await familyGame.importWorld(familyGame.exportWorld()));
assert(familyGame.family(lo).relatives.some((r) => r.id === liv));
console.log('PASS Berg family, school, employment and persistence');
let progress = c.exports.applySignal(c.exports.emptyProgress(), { type: 'wardrobe' });
const swim = { type: 'action', phase: 'finished', interactionId: 'swimInPool' };
assert.deepEqual(c.exports.applySignal(progress, { ...swim, result: 'cancelled' }).done, ['wardrobe']);
assert.deepEqual(c.exports.applySignal(progress, { ...swim, result: 'done' }).done, ['wardrobe', 'swim']);
console.log('PASS guided wardrobe and swimming');

const style = {
  height: 2.8,
  doorDef: 'door-closet',
  doorSide: 's',
  windowDef: '',
  windowSide: 'n',
  wall: null,
  floor: null,
};
assert(c.exports.validStyle(db, style));
assert(!c.exports.validStyle(db, { ...style, doorDef: 'bad-id' }));
assert(!c.exports.validStyle(db, { ...style, windowDef: style.doorDef }));
assert(!c.exports.validStyle(db, { ...style, height: 50 }));
assert(!c.exports.validStyle(db, { ...style, floor: { designId: 'missing', paletteId: 'missing' } }));
const buildGame = new c.exports.GameCore({ content: db, saves: null });
ok(buildGame.startNewGame('create', berg));
buildGame.setMode('build');
buildGame.setBuildTool({
  kind: 'room',
  spec: { height: style.height },
  doors: [{ defId: style.doorDef, side: style.doorSide }],
});
const target = { from: { x: 1, z: 1 }, to: { x: 5, z: 5 } };
const funds = () => buildGame.state().households[buildGame.state().activeHouseholdId].funds;
const budget = funds();
const plan = buildGame.buildPreview(target);
assert(plan.ok, JSON.stringify(plan.reasons));
assert.equal(funds(), budget);
ok(buildGame.buildApply(target));
const spent = budget - funds();
assert(spent > 0);
buildGame.undo();
assert.equal(funds(), budget);
buildGame.redo();
assert.equal(funds(), budget - spent);
console.log('PASS room style validation, preview, construction cost, undo and redo');

// A favourite changes only hair and a single outfit, as a reversible edit.
{
  const cSession = new c.exports.CreatorSession(db, { draft: structuredClone(berg) });
  const [father, daughter] = cSession.draft.members;
  const before = structuredClone(daughter);
  const look = {
    name: 'Sunrise',
    category: 'everyday',
    hair: { ...father.appearance.hair, color: '#b6c030' },
    outfit: father.outfits.outfits.everyday[0],
  };
  cSession.selectMember(1);
  ok(cSession.applyLook(look));
  assert.equal(cSession.current.firstName, 'Liv');
  assert.deepEqual(cSession.current.appearance.face, before.appearance.face);
  assert.deepEqual(cSession.current.outfits.outfits.swim, before.outfits.outfits.swim);
  assert.equal(cSession.current.appearance.hair.color, look.hair.color);
  assert.equal(cSession.current.outfits.outfits.everyday.length, before.outfits.outfits.everyday.length + 1);
  cSession.undo();
  assert.deepEqual(cSession.current, before);
  cSession.redo();
  const current = cSession.current;
  ok(familyGame.updateWardrobe(liv, current.outfits, undefined, current.appearance.hair));
  assert.equal(cSession.applyLook({ ...look, category: 'bad' }).ok, false);
  assert.equal(
    familyGame.updateWardrobe(liv, current.outfits, undefined, { ...look.hair, color: 'oops' }).ok,
    false,
  );
  ok(await familyGame.importWorld(familyGame.exportWorld()));
  assert.equal(familyGame.state().people[liv].appearance.hair.color, look.hair.color);
  console.log('PASS favourite look, undo, validation, identity and save round trip');
}

function fresh() {
  const game = new c.exports.GameCore({ content: db, saves: null });
  ok(game.startNewGame('create', structuredClone(berg), 885));
  const s = game.state();
  s.settings.autonomy = false;
  const hh = s.households[s.activeHouseholdId];
  const [dad, kid] = hh.memberIds;
  return { game, s, hh, dad, kid, p: s.people[dad], child: s.people[kid], lot: s.lots[s.activeLotId] };
}
function kitchenAction({game, dad, lot}, interactionId, defId = 'fridge-standard') {
  const target = Object.values(lot.objects).find(o => o.defId === defId);
  assert(target, defId);
  const option = game.options(dad, obj(target.id)).find(o => o.interactionId === interactionId);
  assert(option, interactionId);
  ok(game.queue(dad, option));
}

function untilMealState({game, p}, condition) {
  for (let i = 0; i < 520; i++) {
    if (condition(p.queue[0])) return;
    game.advanceTicks(1);
  }
  assert.fail('Expected meal state, got ' + JSON.stringify([p.queue[0], p.location, game.state().feed.slice(-2)]));
}

for (const queued of [0, 1, 7]) {
  const kitchen = fresh();
  const {p, s, game, lot} = kitchen;
  p.career = null;
  p.needs.hunger = 1;
  kitchenAction(kitchen, 'cookMeal');
  for (let i = 0; i < queued; i++) kitchenAction(kitchen, 'grabSnack');
  const later = p.queue.slice(1).map(a => a.id);
  untilMealState(kitchen, a => a?.interactionId !== 'cookMeal');
  assert.equal(p.queue[0]?.interactionId, 'eatMeal');
  assert.equal(p.queue[0].source, 'chain');
  assert.deepEqual(p.queue.slice(1).map(a => a.id), later);
  const id = p.queue[0].id;
  untilMealState(kitchen, a => a?.phase === 'perform' && a.data.stage === 1 && a.elapsed >= 10);
  assert.equal(p.location.posture, 'seated');
  assert(lot.objects[p.queue[0].data.seatObj].defId.includes('chair'));
  assert(p.needs.hunger > 0 && p.needs.hunger < 100);
  if (queued === 1) {
    game.cancel(p.id, id);
    untilMealState(kitchen, a => a?.id !== id);
    assert(p.needs.hunger < 100);
  } else {
    untilMealState(kitchen, a => a?.id !== id);
    assert.equal(p.needs.hunger, 100);
  }
  assert.deepEqual(p.queue.map(a => a.id), later);
  assert.equal(Object.values(s.items).filter(m => m.kind === 'meal' && m.lotId === lot.id).reduce((n,m) => n + m.portions,0), 1);
}
{
  const k = fresh();
  const {game, p, hh} = k;
  p.career = null;
  p.needs.hunger = 0;
  game.setMode('buy');
  ok(game.startPlacement('grill-kettle'));
  game.placementTile(11, 19);
  ok(game.confirmPlacement());
  game.setMode('live');
  const funds = hh.funds;
  kitchenAction(k, 'grillFood', 'grill-kettle');
  untilMealState(k, a => a?.interactionId === 'eatMeal' && a.data.stage === 1 && a.elapsed >= 5);
  assert.equal(p.location.posture, 'seated');
  assert.equal(hh.funds, funds - 600);
  ok(await game.importWorld(game.exportWorld()));
  k.p = game.state().people[p.id];
  untilMealState(k, a => !a);
  assert.equal(k.p.needs.hunger, 100);
  assert.equal(game.state().households[hh.id].funds, funds - 600);
}
for (const keepSofa of [true, false]) {
  const k = fresh();
  k.p.career = null;
  k.p.needs.hunger = 0;
  for (const o of Object.values(k.lot.objects)) {
    if (db.objects[o.defId].interactions.includes('sit') && !(keepSofa && o.defId.includes('sofa')))
      delete k.lot.objects[o.id];
  }
  kitchenAction(k, 'cookMeal');
  untilMealState(k, a => a?.interactionId === 'eatMeal' && a.data.stage === 1 && a.elapsed >= 1);
  assert.equal(k.p.location.posture, keepSofa ? 'seated' : 'standing');
  untilMealState(k, a => !a);
  assert.equal(k.p.needs.hunger, 100);
}
console.log('PASS grill, save during eating, sofa and no-seat fallback');
console.log('PASS cook takes a seat before other orders, including a full queue, and only finishes hunger on completion');

{
  const { s, game, p, dad } = fresh();
  const a = {
    kind: 'routine',
    personId: dad,
    steps: ['useToilet', 'washHands', 'grabSnack'],
    enabled: true,
    at: 390,
  };
  assert.equal(game.manage({ ...a, at: 1440 }).ok, false);
  assert.equal(game.manage({ ...a, steps: ['sleepForever'] }).ok, false);
  ok(game.manage(a));
  s.clock.minutes = 1440 + 389;
  game.advanceTicks(4);
  const r = s.journal.routines[0];
  assert.equal(r.last, 1830);
  assert.equal(r.queued, 3);
  assert.deepEqual(
    p.queue.map((x) => x.interactionId),
    a.steps,
  );
  game.advanceTicks(4);
  assert.equal(p.queue.length + (p.currentAction ? 1 : 0) <= 3, true);
  s.clock.minutes = 5 * 1440 + 389;
  game.advanceTicks(4);
  assert.equal(r.last, 1830);
  s.journal.routines.push({ foo: 'bar' });
  ok(await game.importWorld(game.exportWorld()));
  assert.deepEqual(game.state().journal.routines, [r]);
  ok(game.manage({ kind: 'removeRoutine', personId: dad }));
  assert.equal(game.state().journal.routines.length, 0);
  console.log('PASS morning routines queue in order on weekdays and validate on import');
}

{
  const { s, dad, kid, hh, child } = fresh();
  const day = (d) => c.exports.agenda(s, db, d);
  s.settings.aging = 'custom';
  s.settings.agingDays = { child: 7 };
  child.stageDays = 6;
  const guest = Object.keys(s.people).find((id) => !hh.memberIds.includes(id));
  s.schedule = [];
  s.homeEvents = [
    {
      id: 'party',
      title: 'Tea',
      startAt: 910,
      endAt: 945,
      hostId: dad,
      guestIds: [guest],
      status: 'invited',
    },
  ];
  s.schedule.push(
    { kind: 'visitArrive', at: 911, personId: guest, data: { eventId: 'party' } },
    { kind: 'visitArrive', at: 1200, personId: guest, data: { invitedBy: dad } },
  );
  const today = day(0);
  assert(today.some((a) => a.kind === 'shift' && a.people.includes(dad)));
  assert(today.some((a) => a.kind === 'school' && a.people.includes(kid)));
  assert.deepEqual(
    today.filter((a) => ['invite', 'visit'].includes(a.kind)).map((a) => a.start),
    [910, 1200],
  );
  assert(day(1).some((a) => a.kind === 'birthday' && a.people.includes(kid)));
  assert(!day(6).some((a) => a.kind === 'school'));
  s.settings.aging = 'off';
  assert(!day(1).some((a) => a.kind === 'birthday'));
  console.log('PASS family calendar includes shifts, school, visitors, events and birthdays once');
}

{
  const { s, dad, kid, game, p, child, hh } = fresh();
  s.clock.minutes = 1080;
  const old = hh.funds;
  p.needs.hunger = child.needs.hunger = 35;
  ok(game.manage({ kind: 'dinner', personId: dad, recipeId: 'grilled-cheese' }));
  assert.equal(game.manage({ kind: 'dinner', personId: dad, recipeId: 'grilled-cheese' }).ok, false);
  game.advanceTicks(4 * 110);
  const d = s.journal.dinners[0];
  assert(
    d.item && d.finished && d.diners.every((x) => x.status === 'done'),
    JSON.stringify([d, s.feed.slice(-3)]),
  );
  assert(p.needs.hunger > 40 && child.needs.hunger > 40);
  assert(hh.funds < old);
  ok(game.manage({ kind: 'assignChore', job: 'washDishes', personId: dad, at: 1191 }));
  game.advanceTicks(4 * 50);
  assert.equal(s.journal.chores[0].status, 'done', JSON.stringify(s.journal.chores));
  ok(await game.importWorld(game.exportWorld()));
  assert.deepEqual(game.state().journal.dinners[0], d);
  console.log('PASS family cook pays once, shares one dish, household eats and cleans up');
}

{
  const { s, hh, game } = fresh();
  const park = Object.values(s.lots).find((x) => x.venueType === 'park');
  s.clock.minutes = 5 * 1440 + 600;
  const a = {
    kind: 'outing',
    group: hh.memberIds,
    lotId: park.id,
    depart: s.clock.minutes + 2,
    back: s.clock.minutes + 120,
  };
  assert(!game.manage({ ...a, back: a.depart + 1 }).ok);
  ok(game.manage(a));
  assert(!game.manage(a).ok);
  game.advanceTicks(4 * 55);
  assert.equal(s.activeLotId, park.id, JSON.stringify(s.journal.outings));
  assert.equal(s.journal.outings[0].phase, 'visiting');
  ok(await game.importWorld(game.exportWorld()));
  game.advanceTicks(4 * 120);
  const after = game.state();
  assert.equal(after.activeLotId, hh.homeLotId, JSON.stringify(after.journal.outings));
  assert.equal(after.journal.outings[0].phase, 'done');
  assert(hh.memberIds.every((id) => after.people[id].location.lotId === hh.homeLotId));
  console.log('PASS group outing travels both ways and survives saving at a venue');
}

{
  const { game, s, dad, hh, kid } = fresh();
  assert(!game.manage({ kind: 'workGoal', personId: kid, goal: 'shifts' }).ok);
  ok(game.manage({ kind: 'workGoal', personId: dad, goal: 'earn' }));
  const w = s.journal.work[0];
  const claim = () => game.manage({ kind: 'workReward', personId: dad });
  assert(!claim().ok);
  game.advanceTicks(4 * 520);
  assert(w.shifts === 1 && w.minutes > 250 && w.pay > 0, JSON.stringify(w));
  s.clock.minutes = 1440 + 550;
  game.advanceTicks(4 * 430);
  assert.equal(w.shifts, 2);
  const before = hh.funds;
  ok(claim());
  assert(!claim().ok);
  assert.equal(hh.funds, before + 7500);
  assert(!game.manage({ kind: 'workGoal', personId: dad, goal: 'balance' }).ok);
  ok(await game.importWorld(game.exportWorld()));
  assert(!claim().ok);
  console.log('PASS weekly work goals use shift pay and reward once, including after reload');
}

{
  const { s, game, p, hh } = fresh();
  ok(game.manage({ kind: 'challenge' }));
  assert(!game.manage({ kind: 'challenge' }).ok);
  game.advanceTicks(4);
  const x = s.journal.challenges[0];
  assert.equal(x.well, 1);
  p.needs.hunger = 5;
  game.advanceTicks(4);
  assert.equal(x.well, 1);
  s.clock.minutes = x.start + 10079;
  game.advanceTicks(4);
  assert.equal(x.outcome, 'lost');
  assert(!hh.ledger.some((a) => a.occurrence?.startsWith('week:')));
  ok(game.manage({ kind: 'challenge' }));
  assert.equal(s.journal.challenges.length, 2);
  console.log('PASS household challenge checks real needs, expires and permits another attempt');
}

{
  const { s, game, p } = fresh();
  const image =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const a = {
    kind: 'photo',
    personId: p.id,
    sourceId: p.memories[0]?.id ?? 'now',
    image,
    caption: 'Morning',
  };
  assert(!game.manage({ ...a, image: 'https://example.com/image.jpg' }).ok);
  ok(game.manage(a));
  const { id } = s.journal.album[0];
  ok(game.manage({ kind: 'pinPhoto', id }));
  ok(game.manage({ kind: 'caption', id, caption: 'Family day' }));
  s.journal.album.push({ ...s.journal.album[0], image: 'data:image/svg+xml;base64,AAAA' });
  ok(await game.importWorld(game.exportWorld()));
  const photos = game.state().journal.album;
  assert.equal(photos.length, 1);
  assert(photos[0].pinned && photos[0].image === image && photos[0].caption === 'Family day');
  ok(game.manage({ kind: 'deletePhoto', id }));
  assert.equal(game.state().journal.album.length, 0);
  console.log('PASS family album retains pinned snapshots and rejects external and vector images');
}

{
  const { s, dad, kid, game } = fresh();
  const result = game.adopt(dad, { stage: 'toddler', sex: 'girl', firstName: 'Elli' });
  ok(result);
  const childId = result.personId;
  s.people[childId].needs.fun = 45;
  const a = { kind: 'carePlan', childId, personId: dad, task: 'carePlay', at: 481 };
  assert(!game.manage({ ...a, personId: kid }).ok);
  ok(game.manage(a));
  game.advanceTicks(4 * 55);
  const first = s.journal.firsts.find((f) => f.childId === childId && f.task === 'carePlay');
  assert(first && s.people[childId].needs.fun > 50, JSON.stringify([s.journal.care, s.journal.firsts]));
  assert.equal(s.journal.care[0].status, 'done');
  const party = { kind: 'celebrateFirst', memory: first.memory };
  ok(game.manage(party));
  assert(!game.manage(party).ok);
  assert(s.people[childId].memories.some((m) => m.id === first.memory));
  ok(await game.importWorld(game.exportWorld()));
  assert(!game.manage(party).ok);
  console.log('PASS adoption, real toddler play, scheduled care and a one-time family milestone');
}

{
  const { s, game, child, kid, dad, hh } = fresh();
  assert(!game.manage({ kind: 'joinClub', personId: dad, club: 'art' }).ok);
  ok(game.manage({ kind: 'joinClub', personId: kid, club: 'art' }));
  const meet = c.exports.agenda(s, db, 0).find((a) => a.kind === 'club');
  assert(meet);
  game.advanceTicks(4 * (meet.start + 2 - s.clock.minutes));
  assert.equal(child.location.place, 'school');
  game.advanceTicks(4 * 45);
  const club = s.journal.clubs[0];
  assert(club.attended === 1 && club.peer && child.skills.creativity.xp > 0, JSON.stringify(club));
  const peer = s.people[club.peer];
  const a = { kind: 'invitePeer', personId: kid };
  ok(game.manage(a));
  assert(!game.manage(a).ok);
  game.advanceTicks(4 * 35);
  assert.equal(peer.location.lotId, hh.homeLotId);
  assert.equal(peer.location.kind, 'lot');
  ok(await game.importWorld(game.exportWorld()));
  assert.equal(game.state().journal.clubs[0].peer, peer.id);
  console.log('PASS after-school club extends the day, grants skill experience and brings a classmate home');
}

{
  const { s, game, hh, dad } = fresh();
  const r = game.adopt(dad, { stage: 'teen', sex: 'boy', firstName: 'Bo' });
  ok(r);
  const a = { kind: 'budget', personId: r.personId, target: 30000, goal: 'Bike', percent: 50 };
  assert(!game.manage({ ...a, percent: 101 }).ok);
  ok(game.manage(a));
  ok(game.joinCareer(a.personId, 'shelfStocker'));
  ok(game.manage({ kind: 'joinClub', personId: a.personId, club: 'chess' }));
  game.advanceTicks(4 * 750);
  const w = s.journal.accounts[0];
  const child = s.people[a.personId];
  assert(
    child.school.attended === 1 && child.career.daysWorked === 1,
    JSON.stringify([child.school, child.career]),
  );
  assert(s.journal.clubs[0].peer);
  assert(w.saved > 0 && w.saved === Math.floor(w.earned / 2), JSON.stringify(w));
  const supplied = hh.ledger.find((x) => x.occurrence?.startsWith('pocket:'));
  assert.equal(supplied.amount, -w.saved);
  ok(await game.importWorld(game.exportWorld()));
  const after = game.state(),
    balance = after.households[hh.id].funds;
  const cashOut = { kind: 'withdraw', personId: a.personId, amount: w.saved };
  ok(game.manage(cashOut));
  assert.equal(after.households[hh.id].funds, balance + w.saved);
  assert(!game.manage(cashOut).ok);
  console.log('PASS school, club and evening job in one day with personal savings paid from wages');
}

{
  const { s, dad, game, hh } = fresh();
  s.clock.minutes = 5 * 1440 + 1020;
  const guest = Object.values(s.people).find(
    (x) => x.isNpc && x.lifeStage === 'adult' && !s.schedule.some((q) => q.personId === x.id),
  ).id;
  const a = {
    kind: 'tradition',
    host: dad,
    title: 'Harvest',
    season: 0,
    day: 5,
    at: 1021,
    guests: [guest],
    recipe: 'pancakes',
    activities: ['danceSolo'],
  };
  ok(game.manage(a));
  assert(!game.manage(a).ok);
  game.advanceTicks(4 * 70);
  const x = s.journal.traditions[0];
  assert(x.count === 1 && x.meal === 'served' && x.attended.includes(guest), JSON.stringify(x));
  game.advanceTicks(4 * 90);
  assert(x.done === 1, JSON.stringify(x));
  assert(
    s.journal.dinners[0].diners.some((d) => d.personId === guest && d.status === 'done'),
    JSON.stringify(s.journal.dinners[0]),
  );
  assert(s.people[dad].memories.some((m) => m.text === 'Harvest'));
  ok(await game.importWorld(game.exportWorld()));
  game.state().clock.minutes = x.last + 28 * 1440 - 1;
  game.advanceTicks(4);
  assert.equal(game.state().journal.traditions[0].count, 2);
  console.log('PASS holiday invites a guest, cooks enough portions, runs an activity and returns next year');
}

function grownFamily() {
  const f = fresh(),
    { game, s, kid, child, hh } = f;
  s.settings.aging = 'custom';
  s.settings.agingDays = { child: 1, teen: 1 };
  for (let i = 1; i <= 2; i++) {
    s.clock.minutes = i * 1440 - 1;
    game.advanceTicks(4);
  }
  assert.equal(child.lifeStage, 'youngAdult');
  const dest = Object.values(s.lots).find(
    (o) => o.rent && game.splitPreview([kid], { kind: 'lot', lotId: o.id }).ok,
  );
  assert(dest);
  const items = c.exports.belongings(s, db);
  const obj =
    items.find((a) => !a.stored && db.objects[a.object.defId].tags.includes('seat'))?.object ??
    items[0].object;
  const move = { kind: 'moveOut', people: [kid], destination: dest.id, objects: [obj.id] };
  return { ...f, move, dest, obj };
}
{
  const { s, dad, game, hh, kid, lot, child, move, dest, obj } = grownFamily();
  const old = hh.funds;
  assert(!game.manage({ ...move, objects: [obj.id, 'unknown'] }).ok);
  assert(lot.objects[obj.id] && child.householdId === hh.id && hh.funds === old);
  game.select(kid);
  ok(game.manage(move));
  const other = s.households[child.householdId];
  assert(!lot.objects[obj.id] && other.inventory[0].object.id === obj.id);
  assert.equal(other.inventory[0].object.ownerHouseholdId, other.id);
  assert.equal(game.selected(), dad);
  assert.equal(other.funds + hh.funds, old - dest.rent);
  assert.deepEqual(
    s.journal.addresses.filter((x) => x.personId === kid).map((x) => x.lotId),
    [dest.id, lot.id],
  );
  ok(game.switchHousehold(other.id));
  ok(game.travel([kid], hh.homeLotId));
  game.advanceTicks(4 * 55);
  assert.equal(child.location.lotId, lot.id);
  ok(await game.importWorld(game.exportWorld()));
  assert.equal(game.state().households[other.id].inventory[0].object.id, obj.id);
  console.log('PASS grown daughter moves, keeps the chosen furniture and visits her childhood home');
}

{
  const { game, s, hh, kid, child, move, dad } = grownFamily();
  ok(game.manage(move));
  const other = child.householdId;
  ok(game.switchHousehold(other));
  const before = hh.funds;
  game.advanceTicks(4 * 990);
  ok(await game.importWorld(game.exportWorld()));
  ok(game.switchHousehold(hh.id));
  const after = game.state(),
    r = after.journal.recaps.find((x) => x.householdId === hh.id);
  assert.equal(after.activeHouseholdId, hh.id);
  assert.equal(r.change, after.households[hh.id].funds - before);
  const paid = after.households[hh.id].ledger.filter((x) => x.kind === 'wage' && x.at >= r.start);
  assert(r.people[0].shifts === paid.length && r.wages > 0 && r.end > r.start, JSON.stringify(r));
  assert.equal(
    r.wages,
    paid.reduce((total, x) => total + x.amount, 0),
  );
  const food=after.households[hh.id].ledger.filter(x=>x.kind==='groceries'&&x.at>=r.start).reduce((n,x)=>n-x.amount,0);
  assert.equal(r.groceries,food);
  assert.equal(r.change, r.wages - r.bills-food);
  const snap = JSON.stringify(r);
  game.advanceTicks(4 * 5);
  assert.equal(JSON.stringify(r), snap);
  console.log('PASS family switch records wages and changes while away and freezes the recap on return');
}

{
  const { s, dad, game, hh, kid, child, move, dest, obj, lot } = grownFamily();
  ok(
    game.manage({
      kind: 'heirloom',
      personId: dad,
      objectId: obj.id,
      name: 'Oaken promise',
      story: 'A birthday present',
    }),
  );
  ok(game.manage({ ...move, objects: [] }));
  const next = s.households[child.householdId];
  const a = { kind: 'bequeath', objectId: obj.id, recipient: kid };
  assert(!game.manage({ ...a, recipient: dad }).ok);
  ok(game.manage(a));
  assert(!game.manage(a).ok);
  assert(!lot.objects[obj.id] && next.inventory.some((x) => x.object.id === obj.id));
  assert.equal(next.inventory[0].object.ownerHouseholdId, next.id);
  ok(game.switchHousehold(next.id));
  ok(await game.importWorld(game.exportWorld()));
  const heir = game.state().journal.heirlooms[0];
  assert.equal(heir.name, 'Oaken promise');
  assert.deepEqual(
    heir.history.map((k) => k.personId),
    [dad, kid],
  );
  console.log('PASS heirloom moves once to a relative in another home, preserving owner history');
}

{
  const { s, game, p, dad, kid, move } = grownFamily();
  ok(game.manage(move));
  const x = c.exports.timeline(s, [kid]);
  assert(x.filter((x) => x.kind === 'address').length === 2);
  assert(x.some((x) => x.kind === 'memory'));
  assert(x.every((m, i) => i === 0 || x[i - 1].at >= m.at));
  ok(game.switchHousehold(s.people[kid].householdId));
  const r = game.adopt(kid, { stage: 'baby', sex: 'girl', firstName: 'Mio' });
  ok(r);
  assert(c.exports.familyCircle(s, r.personId).some((a) => a.id === dad));
  p.lifeStage = 'elder';
  p.stageDays = 16;
  s.settings.elderEndOfLife = true;
  s.clock.minutes = 4319;
  game.advanceTicks(4);
  assert(!s.people[dad]);
  ok(await game.importWorld(game.exportWorld()));
  const after = game.state();
  const circle = c.exports.familyCircle(after, r.personId);
  assert(circle.some((a) => a.id === dad && a.died === 4320));
  assert(c.exports.timeline(after, [dad]).some((e) => e.kind === 'life'));
  console.log('PASS family timeline and three-generation ancestry survive death and world transfer');
}

{
  const game = new c.exports.GameCore({ content: db, saves: null });
  const draft = game.premadeHouseholds().find((h) => h.name === 'Ek');
  ok(game.startNewGame('create', { ...draft, scenario: 'generations' }, 735));
  const s = game.state(),
    hh = s.households[s.activeHouseholdId],
    [grandma, mum, son] = hh.memberIds;
  assert.equal(s.people[mum].career.careerId, 'design');
  assert.equal(s.settings.agingDays.teen, 3);
  assert(c.exports.familyGoals(s, son).ancestry);
  assert(!game.manage({ kind: 'legacyPrize', personId: son }).ok);
  ok(await game.importWorld(game.exportWorld()));
  assert(c.exports.familyGoals(game.state(), grandma).ancestry);
  console.log('PASS three generations starter has a child, a working parent and an elder');
}

{
  const { s, game, lot, hh, move, kid } = grownFamily();
  const { captureRoom, allRooms, findSite, propose, costs } = c.exports;
  const plans = allRooms(lot).map((r, i) => captureRoom(lot, db, r, 'Room ' + (i + 1)));
  for (const plan of plans) ok(game.manage({ kind: 'shelve', plan }));
  const forged = structuredClone(plans[0]);
  forged.objects[0].defId = 'missing';
  assert(!game.manage({ kind: 'shelve', plan: forged }).ok);
  ok(game.manage({ ...move, objects: [] }));
  ok(game.switchHousehold(s.people[kid].householdId));
  ok(await game.importWorld(game.exportWorld()));
  const world = game.state(),
    newHome = world.households[world.activeHouseholdId],
    site = world.lots[world.activeLotId];
  assert.notEqual(newHome.id, hh.id);
  assert.notEqual(site.id, lot.id);
  assert.equal(world.journal.designs.length, plans.length);
  const a = world.journal.designs.find((d) => d.name === 'Room 2');
  const at = findSite(world, db, a);
  assert(at);
  const start = structuredClone(site),
    balance = newHome.funds,
    seq = world.nextId;
  const result = propose(world, db, a, at);
  ok(result);
  assert.equal(result.cost, costs(db, a).total);
  const build = { kind: 'construct', plan: a, at };
  assert(!game.manage({ ...build, at: { x: site.width, z: site.depth } }).ok);
  newHome.funds = result.cost - 1;
  assert(!game.manage(build).ok);
  assert.equal(world.nextId, seq);
  assert.deepEqual(site, start);
  newHome.funds = balance;
  ok(game.manage(build));
  assert.equal(newHome.funds, balance - result.cost);
  assert(!game.manage(build).ok);
  const count = Object.keys(start.objects).length + a.objects.length;
  assert.equal(Object.keys(site.objects).length, count);
  assert.equal(game.undo(), a.name);
  assert.deepEqual(site, start);
  assert.equal(newHome.funds, balance);
  assert.equal(game.redo(), a.name);
  game.advanceTicks(1);
  assert.equal(game.undo(), null);
  ok(await game.importWorld(game.exportWorld()));
  assert.equal(Object.keys(game.state().lots[site.id].objects).length, count);
  console.log('PASS entire furnished room is quoted, copied to a different home, undoable and reloadable');
}

{
  const { game, s, hh, lot } = fresh(),
    { tinted, allRooms, furnishings, captureRoom } = c.exports;
  const room = allRooms(lot)[0],
    items = furnishings(lot, db, room);
  const scheme = {
    name: 'Lupin',
    wall: '#6151c8',
    floor: '#f2bb82',
    detail: '#ffffff',
    body: '#bc739d',
    wallPattern: 'stripe',
    floorPattern: 'wood',
  };
  ok(game.manage({ kind: 'savePalette', scheme }));
  assert(!game.manage({ kind: 'savePalette', scheme: { ...scheme, wall: 'url(bad)' } }).ok);
  const cmd = {
    kind: 'paintRoom',
    roomId: room.id,
    level: room.level,
    scheme,
    walls: true,
    floors: true,
    objects: items.slice(1).map((o) => o.id),
  };
  const original = structuredClone(lot),
    balance = hh.funds;
  assert(!game.manage({ ...cmd, objects: ['unknown'] }).ok);
  assert.deepEqual(lot, original);
  const preview = tinted(s, db, cmd);
  ok(preview);
  assert(preview.cost > 0 && preview.objects > 1 && preview.walls && preview.floors);
  ok(game.manage(cmd));
  assert.equal(balance - hh.funds, preview.cost);
  assert(!lot.objects[items[0].id].dyes);
  assert.equal(lot.objects[items[1].id].dyes.body, scheme.body);
  const after = captureRoom(lot, db, room, 'Lavender');
  ok(game.manage({ kind: 'shelve', plan: after }));
  assert(!game.manage(cmd).ok);
  assert.equal(game.undo(), scheme.name);
  assert.equal(hh.funds, balance);
  assert.deepEqual(lot, original);
  assert.equal(game.redo(), scheme.name);
  ok(await game.importWorld(game.exportWorld()));
  const reload = game.state(),
    r = reload.journal.designs[0];
  assert.equal(reload.journal.palettes[0].wallPattern, 'stripe');
  assert.equal(r.objects.filter((x) => x.dyes?.body === scheme.body).length, preview.objects);
  assert.equal(r.cells[0].finish.tint, scheme.floor);
  assert(r.walls.some((w) => w.sideB.tint === scheme.wall));
  assert.equal(reload.lots[lot.id].objects[items[1].id].dyes.body, scheme.body);
  console.log(
    'PASS custom material palette, partial repaint, exact invoice, undo, room copy and save round trip',
  );
}

{
  const { s, hh, game, lot } = fresh();
  const {
    drawRoom,
    emptyPlan,
    trim,
    rotatePlan,
    furnish,
    findSite,
    propose,
    costs,
    validBlueprint,
    changeOpening,
  } = c.exports;
  const draft = emptyPlan('Oak lane');
  ok(drawRoom(draft, { x: 1, z: 1 }, { x: 3, z: 4 }, 0));
  ok(drawRoom(draft, { x: 4, z: 1 }, { x: 7, z: 4 }, 0));
  assert(!drawRoom(draft, { x: 2, z: 3 }, { x: 4, z: 4 }, 0).ok);
  assert(!furnish(db, draft, { x: 0, z: 0 }, 0, 'bed-single-pine', 0).ok);
  ok(furnish(db, draft, { x: 1, z: 1 }, 0, 'bed-single-pine', 0));
  assert.equal(draft.walls.length, 26);
  const source = trim(draft),
    price = costs(db, source).total;
  let p = source;
  const seq = s.nextId,
    bal = hh.funds;
  for (let turn = 0; turn < 4; turn++) {
    assert(validBlueprint(db, p));
    assert.equal(costs(db, p).total, price);
    const spot = findSite(s, db, p);
    assert(spot);
    const q = propose(s, db, p, spot);
    ok(q);
    assert.equal(q.cost, price);
    p = rotatePlan(db, p);
  }
  assert.equal(s.nextId, seq);
  assert.equal(hh.funds, bal);
  assert.deepEqual(p, source);
  const at = findSite(s, db, p);
  ok(game.manage({ kind: 'construct', plan: p, at }));
  assert.equal(hh.funds, bal - price);
  assert.equal(game.undo(), p.name);
  assert.equal(hh.funds, bal);
  ok(changeOpening(p, { x: 1, z: 3 }, 0, 's', 'window-sash'));
  const closed = game.manage({ kind: 'construct', plan: p, at });
  assert(!closed.ok);
  assert.equal(hh.funds, bal);
  console.log('PASS drawing two connected rooms, rotated footprints, stable price, blocked entry and undo');
}

{
  const { game, lot, s, hh, dad, p } = fresh();
  const {
    drawRoom,
    emptyPlan,
    trim,
    rotatePlan,
    findSite,
    propose,
    costs,
    validBlueprint,
    staircase,
    townhouse,
    walkPreview,
    cover,
  } = c.exports;
  let a = trim(townhouse(db, 'Chalet', emptyPlan('House')));
  const budget = costs(db, a);
  assert(budget.fences > 0 && budget.roofs > 0);
  assert.equal(budget.floors, (a.cells.length - 3) * db.floorDesigns['oak-planks'].price);
  for (let i = 0; i < 4; i++) {
    const walk = walkPreview(s, db, a);
    ok(walk);
    assert(walk.route.some((n) => n.level === 1) && walk.goal.balcony);
    a = rotatePlan(db, a);
  }
  const at = findSite(s, db, a),
    before = structuredClone(lot),
    balance = hh.funds;
  assert(at);
  ok(game.manage({ kind: 'construct', plan: a, at }));
  assert.equal(hh.funds, balance - budget.total);
  assert.equal(lot.levels, 2);
  assert(Object.keys(lot.roofs).length);
  assert.equal(game.undo(), a.name);
  assert.deepEqual(lot, before);
  assert.equal(game.redo(), a.name);
  const end = a.cells.find((x) => x.balcony);
  ok(game.goTo(dad, { x: at.x + end.x, z: at.z + end.z, level: 1 }));
  game.advanceTicks(4 * 45);
  assert.equal(p.location.level, 1);
  assert.equal(Math.floor(p.location.z), at.z + end.z);
  ok(await game.importWorld(game.exportWorld()));
  assert.equal(game.state().people[dad].location.level, 1);
  const big = emptyPlan('Three floors');
  for (let i = 0; i < 3; i++) ok(drawRoom(big, { x: 1, z: 1 }, { x: 7, z: 6 }, i));
  assert(!walkPreview(s, db, big).ok);
  for (let i = 0; i < 2; i++) ok(staircase(db, big, { x: 2 + 3 * i, z: 2 }, i, 0, 'stair-oak-open'));
  ok(cover(db, big, { x: 1, z: 1 }, { x: 7, z: 6 }, 2, 'hip', 'cedar-shake'));
  const up = walkPreview(s, db, big);
  ok(up);
  assert.equal(up.route.at(-1).level, 2);
  assert(validBlueprint(db, big));
  console.log(
    'PASS three-storey navigation, roof rotation, charged railings, actual stair walk and saving on a balcony',
  );
}

{
  const { game, s, hh, lot, p, dad } = fresh();
  const { trim, poolGarden, rotatePlan, findSite, walkPreview, costs } = c.exports;
  let plan = trim(poolGarden(db, 'Fireflies'));
  const before = structuredClone(lot),
    balance = hh.funds;
  for (const dir of ['w', 'n', 'e', 's']) {
    assert.equal(plan.pools[0].ladders[0].side, dir);
    ok(walkPreview(s, db, plan));
    assert.equal(costs(db, plan).total, 99900);
    plan = rotatePlan(db, plan);
  }
  const at = findSite(s, db, plan);
  assert(at);
  const a = { kind: 'construct', plan, at };
  ok(game.manage(a));
  assert.equal(balance - hh.funds, 99900);
  assert.equal(game.undo(), plan.name);
  assert.deepEqual(lot, before);
  assert.equal(game.redo(), plan.name);
  const pool = Object.values(lot.pools).at(-1);
  assert.equal(pool.styleId, 'lagoon-tile');
  const swim = game
    .options(dad, { kind: 'floor', tile: { x: pool.x0, z: pool.z0 }, level: 0 })
    .find((x) => x.interactionId === 'swimInPool');
  const everyday = structuredClone(p.outfits.current);
  ok(game.queue(dad, swim));
  let inWater = false;
  for (let i = 0; i < 1000 && p.queue.length; i++) {
    game.advanceTicks(1);
    if (p.location.posture === 'swimming' || p.outfits.current.category === 'swim') {
      assert.equal(p.outfits.current.category, 'swim');
      inWater = true;
    }
  }
  assert(inWater);
  assert.deepEqual(p.outfits.current, everyday);
  ok(await game.importWorld(game.exportWorld()));
  assert.equal(Object.keys(game.state().lots[lot.id].pools).length, 2);
  console.log(
    'PASS affordable outdoor plan, four ladder directions, two pools, swimming and automatic clothes change',
  );
}

{
  const { game, s, hh, lot } = fresh();
  const { trim, townhouse, emptyPlan, findSite, project, costs, stageDue } = c.exports;
  const a = trim(townhouse(db, 'House', emptyPlan('House')));
  const start = { kind: 'scheduleBuild', plan: a, at: findSite(s, db, a), percent: 25 };
  ok(game.manage(start));
  assert(!game.manage(start).ok);
  assert.equal(project(s).saved, 0);
  game.advanceTicks(4 * 750);
  const salary = hh.ledger.find((k) => k.kind === 'wage').amount;
  assert.equal(project(s).saved, Math.floor(salary / 4));
  const balance = hh.funds + project(s).saved;
  const stage = { kind: 'nextStage' };
  ok(game.manage(stage));
  assert.equal(project(s).completed, 1);
  ok(game.manage({ kind: 'saveForBuild', amount: 12000 }));
  ok(await game.importWorld(game.exportWorld()));
  const reload = game.state(),
    r = project(reload),
    h = reload.households[hh.id];
  assert.equal(r.saved, 12000);
  assert.equal(r.completed, 1);
  const due = stageDue(reload, db, r),
    cash = h.funds;
  h.funds = due - 1;
  assert(!game.manage(stage).ok);
  assert.equal(r.saved, 12000);
  assert.equal(r.completed, 1);
  h.funds = cash;
  ok(game.manage(stage));
  assert.equal(h.funds, cash - due);
  assert.equal(game.undo(), a.name);
  assert.equal(r.completed, 1);
  assert.equal(r.saved, 12000);
  assert.equal(h.funds, cash);
  assert.equal(game.redo(), a.name);
  ok(game.manage(stage));
  assert.equal(balance - h.funds, costs(db, a).total);
  assert.equal(r.spent, costs(db, a).total);
  assert(!game.manage(stage).ok);
  assert.equal(reload.lots[lot.id].levels, 2);
  console.log('PASS renovation over time with wage deposits, reloaded progress and exact stage refunds');
}

{
  const { captureHouse, previewPlot, modelHome } = c.exports;
  const { s, game, hh, lot, dad } = fresh();
  const a = captureHouse(lot, db, 'Blomvägen');
  assert.equal(a.objects.length, Object.keys(lot.objects).length);
  assert.equal(a.pools[0].ladders.length, 2);
  const before = JSON.stringify(s);
  const q = previewPlot(s, db, 'Villa', { plan: a, tenure: 'sale' });
  ok(q);
  for (const venue of ['park', 'cafe', 'arts', 'gym', 'market', 'library', 'pool']) {
    const t = previewPlot(s, db, venue, { venue });
    ok(t);
    assert(t.lot.built);
    assert(Object.keys(t.lot.objects).length > 4);
  }
  assert.equal(JSON.stringify(s), before);
  ok(game.manage({ kind: 'shelve', plan: a }));
  ok(game.manage({ kind: 'district', name: 'Torget' }));
  assert(!game.manage({ kind: 'district', name: 'torget' }).ok);
  const d = s.journal.districts[0],
    districtId = d.id;
  const place = (index, name, source) => game.manage({ kind: 'develop', index, name, source, districtId });
  ok(place(0, 'Villa', { plan: s.journal.designs[0], tenure: 'sale' }));
  const villa = s.lots[d.plots[0]];
  assert.equal(villa.price, q.lot.price);
  assert(Object.values(villa.objects).every((o) => !o.ownerHouseholdId && !lot.objects[o.id]));
  const next = s.nextId;
  assert(!place(0, 'Park', { venue: 'park' }).ok);
  assert(!place(5, 'X', { venue: 'no' }).ok);
  assert.equal(s.nextId, next);
  ok(place(5, 'Badet', { venue: 'pool' }));
  ok(place(6, 'Lilla huset', { plan: modelHome(s, db, 'Lilla', false), tenure: 'rent' }));
  const little = s.lots[d.plots[6]],
    pool = s.lots[d.plots[5]];
  const cash = hh.funds;
  ok(game.manage({ kind: 'swapPlots', districtId, index: 6, destination: 0 }));
  assert.equal(villa.address, 'Torget 7');
  assert.equal(little.address, 'Torget 1');
  assert.equal(hh.funds, cash);
  const quote = game.movePreview(little.id);
  ok(quote);
  ok(game.moveHousehold(little.id));
  assert.equal(hh.funds, cash + quote.proceeds - little.rent);
  game.advanceTicks(4 * 55);
  assert.equal(s.activeLotId, little.id);
  ok(game.travel([dad], pool.id));
  game.advanceTicks(4 * 55);
  assert.equal(s.activeLotId, pool.id);
  ok(await game.importWorld(game.exportWorld()));
  const reload = game.state();
  assert.deepEqual(reload.journal.districts[0], d);
  assert.equal(reload.households[hh.id].homeLotId, little.id);
  assert.equal(reload.lots[villa.id].price, villa.price);
  console.log('PASS custom neighbourhood, furnished listings, venues, swap, move, travel and world import');
}

{
  const { game, s, hh, lot } = fresh();
  const villa = c.exports.captureHouse(lot, db, 'Vik');
  ok(game.manage({ kind: 'district', name: 'Björkhagen' }));
  const d = s.journal.districts[0];
  ok(
    game.manage({
      kind: 'develop',
      districtId: d.id,
      index: 0,
      name: 'Vik',
      source: { plan: villa, tenure: 'sale' },
    }),
  );
  const id = d.plots[0],
    q = game.movePreview(id),
    before = hh.funds;
  ok(q);
  assert(q.cost > before && before + q.proceeds >= q.cost);
  const asking = s.lots[id].price;
  s.lots[id].price = before + q.proceeds + 1;
  assert(!game.moveHousehold(id).ok);
  assert.equal(hh.funds, before);
  assert.equal(hh.homeLotId, lot.id);
  s.lots[id].price = asking;
  ok(game.moveHousehold(id));
  assert.equal(hh.funds, before + q.proceeds - q.cost);
  assert(lot.price >= q.proceeds);
  assert.equal(s.lots[id].ownerHouseholdId, hh.id);
  console.log('PASS home equity can pay for a move without lending beyond proceeds');
}

{
  const { s, lot } = fresh();
  const {
    captureRoom,
    allRooms,
    designFile,
    readDesign,
    captureHouse,
    trim,
    townhouse,
    emptyPlan,
    poolGarden,
    costs,
  } = c.exports;
  const original = captureHouse(lot, db, 'Blomvägen');
  const plans = [
    original,
    trim(townhouse(db, 'Chalet', emptyPlan('House'))),
    trim(poolGarden(db, 'Fireflies')),
    ...allRooms(lot).map((r, i) => captureRoom(lot, db, r, 'Room ' + (i + 1))),
  ];
  const before = JSON.stringify(s);
  for (const a of plans) {
    a.id = 'plan_private';
    a.householdId = 'neverShare';
    a.objects[0].ownerHouseholdId = 'neverShare';
    const written = designFile(db, a);
    ok(written);
    assert(!/neverShare|plan_private/.test(written.text));
    const read = readDesign(db, written.text);
    ok(read);
    assert.deepEqual(costs(db, read.plan), costs(db, a));
    assert.equal(designFile(db, read.plan).text, written.text);
  }
  const file = designFile(db, original).text;
  function modified(fn) {
    const data = JSON.parse(file);
    fn(data);
    return readDesign(db, JSON.stringify(data));
  }
  assert(!readDesign(db, '{}').ok);
  assert(!readDesign(db, ' '.repeat(4194305)).ok);
  for (const mutation of [
    (d) => d.version++,
    (d) => (d.plan.name = ''),
    (d) => d.plan.cells.push(d.plan.cells[0]),
    (d) => (d.plan.walls[0].sideA.tint = 'not-a-colour'),
    (d) => (d.plan.pools[0].ladders[0].x = -1),
    (d) => (d.plan.objects[0].defId = 'missing'),
    (d) => (d.plan.objects[0].defId = '__proto__'),
    (d) => (d.plan.objects[0].finishes.unknown = 'blue'),
    (d) => (d.plan.objects[0].rot = 50),
    (d) => (d.plan.openings[0].level = 15),
  ])
    assert(!modified(mutation).ok);
  const clean = modified((d) => {
    d.plan.pools[0].price = 1;
    d.plan.objects[0].cost = 999;
    d.plan.people = [];
    d.plan.cells[0].patio = {};
  });
  ok(clean);
  assert(!('price' in clean.plan.pools[0]));
  assert(!('people' in clean.plan));
  assert(!('cost' in clean.plan.objects[0]));
  assert.equal(JSON.stringify(s), before);
  console.log(
    'PASS portable rooms and houses, price recalculation, bounded input, no household data or injected properties',
  );
}

{
  const source = fresh(),
    target = fresh();
  const { collectionFile, readCollection, mergePreview, captureHouse, modelHome } = c.exports;
  const scheme = {
    name: 'Lupin',
    wall: '#6151c8',
    floor: '#f2bb82',
    detail: '#ffffff',
    body: '#bc739d',
    wallPattern: 'stripe',
    floorPattern: 'wood',
  };
  ok(source.game.manage({ kind: 'savePalette', scheme }));
  const a = captureHouse(source.lot, db, 'Ek');
  ok(source.game.manage({ kind: 'shelve', plan: a }));
  ok(target.game.manage({ kind: 'shelve', plan: modelHome(target.s, db, 'Ek', false) }));
  const file = collectionFile(source.s, db);
  ok(file);
  const read = readCollection(db, file.text);
  ok(read);
  assert(!file.text.includes(source.lot.id));
  assert(!file.text.includes('householdId'));
  const broken = JSON.parse(file.text);
  broken.palettes[0].wall = 'bad';
  assert(!readCollection(db, JSON.stringify(broken)).ok);
  const { game, s, hh } = target,
    old = hh.funds;
  const preview = mergePreview(s, db, read.items);
  assert.equal(preview.designs.length, 1);
  assert.equal(preview.palettes.length, 1);
  const cmd = { kind: 'mergeLibrary', items: read.items };
  ok(game.manage(cmd));
  const n = s.nextId;
  ok(game.manage(cmd));
  assert.equal(s.journal.designs.length, 2);
  assert.equal(s.journal.palettes.length, 1);
  assert.equal(s.nextId, n);
  assert.equal(hh.funds, old);
  assert.equal(mergePreview(s, db, read.items).skipped, 2);
  assert.equal(new Set([...s.journal.palettes, ...s.journal.designs].map((a) => a.id)).size, 3);
  const full = structuredClone(read.items);
  full.designs = Array.from({ length: 48 }, (_, i) => ({ ...a, name: 'Home ' + i }));
  full.palettes[0].name = 'Overflow';
  assert(!game.manage({ ...cmd, items: full }).ok);
  assert.equal(s.journal.palettes.length, 1);
  ok(await game.importWorld(game.exportWorld()));
  assert.equal(game.state().journal.designs.length, 2);
  console.log(
    'PASS library transfer retains local names, skips identical items and checks capacity before merging',
  );
}

{
  const game = new c.exports.GameCore({ content: c.exports.content(), saves: null });
  const family = game.premadeHouseholds().find((h) => h.name === 'Ek');
  ok(game.startNewGame('create', { ...family, scenario: 'neighbourhood' }, 301));
  function checkPension() {
    const s = game.state(),
      hh = s.households[s.activeHouseholdId];
    const payments = hh.ledger.filter((entry) => entry.occurrence?.startsWith('pension:'));
    assert.equal(payments.length, 1);
    assert.equal(payments[0].amount, 30000);
    assert.equal(s.feed.filter((row) => row.text.includes('received the weekly pension')).length, 1);
  }
  game.advanceTicks(80);
  checkPension();
  ok(await game.importWorld(game.exportWorld()));
  game.advanceTicks(80);
  checkPension();
  console.log('PASS weekly pension produces one payment and one notice even after a reload');
}

{
  const { swedish: sv, content } = c.exports,
    db = content();
  let socialCount = 0,
    jobCount = 0;
  for (const item of Object.values(db.socials)) {
    const lines = [
      ...item.lines.success,
      ...item.lines.failure,
      item.success.memory?.text,
      item.failure.memory?.text,
    ];
    for (const text of lines) {
      if (!text || !text.match(/\{[ab]\}/)) continue;
      const english = text.replaceAll('{a}', 'Alva').replaceAll('{b}', 'Nils');
      const translated = sv(english);
      assert.notEqual(translated, english, english);
      assert(!/\$[0-9]|undefined|\{[ab]\}/.test(translated), translated);
      socialCount++;
    }
  }
  for (const event of Object.values(db.careerEvents)) {
    for (const option of event.options) {
      if (!option.result) continue;
      const en = 'Alva ' + option.result;
      assert(sv(en).startsWith('Alva ') && sv(en) !== en, en);
      jobCount++;
    }
  }
  assert(socialCount >= 250 && jobCount >= 43);
  assert.equal(sv('Alva and Nils came home.'), 'Alva och Nils kom hem.');
  assert.equal(sv('Alva made Nils laugh out loud.'), 'Alva fick Nils att skratta högt.');
  assert.equal(sv('The Ekbacken · Ek has begun.'), 'Nu börjar Ekbacken · Ek.');
  assert.equal(
    sv('Alva planned a celebration at Lyckans kafé for Monday at 6:00 PM with Maj.'),
    'Alva bjöd in Maj till fest på Lyckans kafé. Måndag klockan 18:00.',
  );
  assert.equal(sv('1 h 30 min left · 1 of 1 here'), '1 h 30 min kvar · 1 av 1 gäst på plats');
  console.log('PASS Swedish generated conversation, career and event messages', socialCount, jobCount);
}

{
  // Preserve the on-disk FNV value used by earlier browsers, including UTF-16 surrogate pairs.
  const legacy = (text) => {
    let n = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) n = Math.imul(n ^ text.charCodeAt(i), 0x01000193) >>> 0;
    return text.length + ':' + n.toString(16);
  };
  const corpus = ['', 'a', 'Österäng 💚', JSON.stringify(family), 'Maj, Alva och Nils – Ekbacken!'.repeat(16000)];
  const chars = Array.from({ length: 65536 }, (_, i) => String.fromCharCode(i)).join('');
  corpus.push(chars);
  for (const value of corpus) {
    const expected = legacy(value);
    for (let repeat = 0; repeat < 5; repeat++) assert.equal(c.exports.checksum(value), expected);
  }
  for (let i = 0; i < 2048; i++) assert.equal(c.exports.checksum(String(i)), legacy(String(i)));
  console.log('PASS save checksums use the previous format for all UTF-16 units and large worlds');
}
{
  const cdb = c.exports.content();
  const person = family.people[liv];
  const refs = new c.exports.MissingCollector();
  const queue = [...Object.keys(c.exports.BUILTIN_INTERACTIONS), 'testMissing'].map((interactionId) => ({ interactionId }));
  c.exports.collectPersonRefs(refs, cdb, { ...person, queue }, 'child');
  assert.deepEqual(refs.result().filter((r) => r.kind === 'interaction').map((r) => r.id), ['testMissing']);
  console.log('PASS school and travel actions survive loading while unknown actions are still reported');
}

{
  const {game,p,hh,dad,s} = fresh();
  p.career=null;
  assert(!game.joinCareer(dad,'babysit').ok);
  ok(game.joinCareer(dad,'vet'));
  const action={kind:'workday',personId:dad,action:'station',index:0,careful:true};
  assert(!game.manage(action).ok);
  s.clock.minutes=490;
  game.advanceTicks(4*55);
  ok(game.manage(action));
  game.advanceTicks(40);
  ok(await game.importWorld(game.exportWorld()));
  assert(!game.manage(action).ok);
  game.advanceTicks(4*55);
  const completed=game.state().people[dad].career.site;
  assert.deepEqual(completed.done,[0]);
  assert.equal(completed.bonus,Math.round(db.careers.vet.levels[0].hourlyWage*1.4));
  ok(await game.importWorld(game.exportWorld()));
  assert(!game.manage(action).ok);
  game.advanceTicks(4*402);
  assert(!game.manage({...action,index:1}).ok);
  game.advanceTicks(80);
  const ledger=game.state().households[hh.id].ledger;
  assert.equal(ledger.filter(x=>x.occurrence?.startsWith('station:')).length,1);
  assert.equal(ledger.filter(x=>x.occurrence?.startsWith('pay:'+dad+':')).length,1);
  console.log('PASS vet shift reload mid-task, urgent bonus once, overtime rejected and one wage');
}
{
  const {game,p,dad,hh} = fresh();
  p.career=null;
  ok(game.joinCareer(dad,'coder'));
  const action=(action,index=0)=>game.manage({kind:'workday',personId:dad,action,index});
  assert(!action('accept',-1).ok);
  assert(!action('accept',3).ok);
  ok(action('accept',1));
  ok(action('abandon'));
  assert(!action('work').ok);
  ok(game.manage({kind:'workGoal',personId:dad,goal:'shifts'}));
  for(let n=0;n<4;n++){
    ok(action('accept'));
    for(let i=0;i<3;i++){
      ok(action('work'));
      game.advanceTicks(40);
      if(!n)ok(await game.importWorld(game.exportWorld()));
      game.advanceTicks(100);
      assert.equal(game.state().people[dad].career.project.step,i+1);
    }
    ok(action('deliver'));
    ok(await game.importWorld(game.exportWorld()));
    assert(!action('deliver').ok);
  }
  assert.equal(game.state().people[dad].career.level,2);
  assert.equal(game.state().journal.work[0].shifts,4);
  ok(game.manage({kind:'workReward',personId:dad}));
  assert.equal(game.state().households[hh.id].ledger.filter(x=>x.occurrence?.startsWith('gig:')).length,4);
  console.log('PASS four freelance commissions, mid-action saves, weekly goal and promotion');
}
{
 const {game,dad} = fresh();
 const {personId:id}=game.adopt(dad,{stage:'teen',sex:'girl',firstName:'Rut'});
 assert(!game.joinCareer(id,'coder').ok && !game.joinCareer(id,'vet').ok);
 ok(game.joinCareer(id,'babysit'));
 game.advanceTicks(4*740);
 const teen=game.state().people[id];
 assert.equal(teen.school.attended,1);
 assert.equal(teen.career.daysWorked,1);
 const draft=new c.exports.CreatorSession(db,{draft:structuredClone(berg)});
 ok(draft.setLifeStage('teen'));
 assert(!draft.setCareer('vet').ok);
 ok(draft.setCareer('tutor'));
 ok(draft.setLifeStage('youngAdult'));
 assert.equal(draft.current.careerId,null);
 console.log('PASS teenager creator, school attendance, babysitting pay and age checks');
}
