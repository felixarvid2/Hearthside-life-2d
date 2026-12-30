import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export {journey} from './src/sim/journey'; export {movePiece} from './src/life/publicSpace';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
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
const world = game.exportWorld();
const queue = (id, x, z) => ok(game.goTo(id, { x, z }));
async function test(x0, z0, x1, z1, two = true) {
  game = newGame();
  ok(await game.importWorld(world));
  s = game.state();
  for (const [id, x, z] of [
    [lo, x0, z0],
    [liv, x1, z1],
  ]) {
    const u = s.people[id];
    u.queue = [];
    Object.assign(u.location, { x: x + 0.5, z: z + 0.5, level: 0 });
  }
  queue(lo, x1, z1);
  if (two) queue(liv, x0, z0);
  let close = 10,
    i = 0;
  const point = (id) => s.people[id].location;
  const apart = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
  while (i < 100 && (s.people[lo].queue.length || s.people[liv].queue.length)) {
    const last = [{ ...point(lo) }, { ...point(liv) }];
    game.advanceTicks(1);
    if (++i === 6) await load();
    const d = apart(point(lo), point(liv));
    close = Math.min(close, d);
    assert(apart(last[0], point(lo)) < 0.41);
    assert(apart(last[1], point(liv)) < 0.41);
  }
  const outcome = [
    x0,
    z0,
    x1,
    z1,
    i,
    Math.round(close * 10) / 10,
    point(lo).x,
    point(lo).z,
    point(liv).x,
    point(liv).z,
  ];
  const at = (p, x, z) => apart(p, { x: x + 0.5, z: z + 0.5 }) < 0.001;
  if (i >= 100 || !at(point(lo), x1, z1) || (two && !at(point(liv), x0, z0)) || close < 0.37)
    assert.fail(JSON.stringify(outcome));
}
for (let n = 1; n < 9; n++) {
  await test(1, 1, n + 1, 1);
  await test(n + 1, 2, 1, 2);
  await test(2, 1, 2, 1 + n);
  await test(1, 3, n + 1, 3, false);
}

console.log('PASS 32 head-on encounters, occupied goals and adjacent swaps at walking speed with reload');
