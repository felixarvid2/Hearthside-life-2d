import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents: "export {GameCore} from './src/game/GameCore';export {content} from './src/content/index'",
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
assert.equal(jobs.filter((job) => !job.partTime).length, 13);
assert.equal(jobs.filter((job) => job.partTime).length, 4);
for (const job of jobs) {
  assert.equal(job.levels.length, job.partTime ? 3 : 10, job.name);
  const game = new c.exports.GameCore({ content: db, saves: null });
  ok(game.startNewGame('create', game.premadeHouseholds()[0]));
  const world = game.state();
  const worker = world.people[game.selected()];
  world.settings.autonomy = false;
  worker.career = null;
  worker.lifeStage = job.partTime ? 'teen' : 'adult';
  const first = job.levels[0];
  const day = first.days[0];
  world.clock.minutes = day * 1440 + first.start - 50;
  const events = [];
  game.events.on('career', (e) => {
    if (e.personId === worker.id) events.push(e.what);
  });
  ok(game.joinCareer(worker.id, job.id));
  game.advanceTicks(4 * (first.end - first.start + 51));
  assert(events.includes('leftForWork'), job.name + ' failed to commute');
  assert(events.includes('returned'), job.name + ' did not return');
  const wages = world.households[worker.householdId].ledger.filter((e) => e.kind === 'wage');
  assert.equal(wages.length, 1, job.name);
  assert.equal(wages[0].amount, Math.round((first.hourlyWage * (first.end - first.start)) / 60), job.name);
  assert.equal(worker.career.daysWorked, 1, job.name);
  ok(game.quitCareer(worker.id));
  console.log('PASS', job.name, 'shift and pay');
}
