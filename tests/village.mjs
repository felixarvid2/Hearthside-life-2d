import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
assert(!run('birthday').ok);
s.clock.minutes = 5 * 1440 + 480;
ok(run('birthday'));
assert(!run('birthday').ok);
step(62);
await load();
assert(!v().parties[hh].lit);
step(15);
assert(v().parties[hh].lit);
await load();
step(25);
assert(!v().parties[hh]);
assert.equal(s.people[lo].lifeStage, 'adult');
assert.equal(v().history.filter((x) => x.includes('🎁')).length, 1);
console.log('PASS work conflict, party, paused ageing, reload on both sides of candle time');
const z = () => s.journal.evening.legacy.projects;
z()[lo] = {
  dream: 'rail',
  hobby: 'rail',
  model: 'Loco',
  color: 1,
  step: 3,
  next: 0,
  practice: 0,
  certificate: false,
  mentor: '',
};
for (const id of [lo, liv]) for (const task of [...s.people[id].queue]) game.cancel(id, task.id);
step(3);
ok(run('parcel', { id: liv }));
for (let i = 0; i < 60 && !s.journal.evening.pairs[0]?.start; i++) step(1);
assert(s.journal.evening.pairs[0]?.start);
step(3);
await load();
assert.equal(z()[lo].model, 'Loco');
step(5);
assert.equal(z()[liv].model, 'Loco');
assert.equal(z()[lo].model, '');
await load();
step(15);
assert.equal(v().history.filter((x) => x.includes('Loco')).length, 1);
assert.equal(z()[liv].color, 1);
console.log('PASS single model transferred once during a paired action');
ok(run('feeders', { n: 2 }));
ok(run('flowers', { n: 1 }));
const park = Object.values(s.lots).find((l) => l.venueType === 'park');
assert(park);
ok(run('school', { id: park.id, n: 1080 }));
ok(game.travel([lo, liv], park.id));
step(90);
assert.equal(s.activeLotId, park.id);
ok(run('build', { n: 0 }));
ok(run('contribute'));
assert(!run('contribute').ok);
if (!v().fair.lot) ok(run('market', { flag: true }));
assert(!run('build').ok);
ok(game.manage({ kind: 'trade', personId: lo, action: 'open', choice: 11, value: 'Toy shop' }));
assert.equal(v().poses[lo].scene, 75);
const shop = () => s.journal.trades[hh].shops[0];
shop().stock = 1;
shop().order = 0;
ok(run('stall', { n: 0 }));
await load();
assert.equal(v().garden[park.id].step, 1);
assert.equal(v().school, park.id);
assert.equal(v().fair.lot, park.id);
const old = s.households[hh].funds;
step(65);
assert.equal(shop().stock, 0);
assert.equal(v().fair.sold, 1);
const after = s.households[hh].funds;
assert.equal(after - old, shop().price * 100);
await load();
step(65);
assert.equal(v().fair.sold, 1);
assert.equal(shop().stock, 0);
assert.equal(s.households[hh].funds, after);
console.log('PASS market registration, travel, public project, curfew, single sale and stock after reload');
game = newGame();
ok(game.startNewGame('create', draft, 556));
s = game.state();
s.settings.aging = 'normal';
s.settings.autonomy = false;
s.settings.visitors = false;
s.clock.minutes = 6 * 1440 + 600;
assert.equal(s.people[liv].lifeStage, 'child');
ok(run('birthday', { personId: liv, flag: true }));
step(69);
assert.equal(s.people[liv].lifeStage, 'child');
await load();
step(2);
assert.equal(s.people[liv].lifeStage, 'teen');
await load();
step(35);
assert.equal(s.people[liv].lifeStage, 'teen');
assert(!v().parties[hh]);
console.log('PASS birthday child to teen exactly once across two reloads');
const { clip, recipes } = await import('../pixel/gestures.js');
const { propArt } = await import('../pixel/sceneProps.js');
assert.equal(recipes.length, 100);
let total = 0;
for (const [i, row] of recipes.entries()) {
  assert.equal(row.length, 4);
  for (let j = 0; j < 4; j++) {
    const frames = new Set();
    for (let n = 0; n < 16; n++) {
      const f = clip(i, j, n / 16),
        draw = [];
      const g = {
        globalAlpha: 1,
        fillRect(...a) {
          draw.push([g.fillStyle, ...a]);
          assert(a.every(Number.isFinite));
        },
        translate(...a) {
          assert(a.every(Number.isFinite));
          draw.push(a);
        },
      };
      propArt(g, f);
      frames.add(JSON.stringify([f.x, f.y, f.h, f.l, f.tilt, f.turn, f.head, f.down, f.foot, draw]));
    }
    assert(frames.size > 1, 'static ' + i + ' ' + j);
    total++;
  }
}
console.log('PASS', total, 'animated variants at 16 time points each');
