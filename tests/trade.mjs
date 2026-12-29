// Run an uninterrupted season separately from the fast per-feature regression suite.
import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';export {seasonFor} from './src/core/season';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  write: false,
});
const c = {};
Function('module', bundle.outputFiles[0].text)(c);
const { GameCore, content, seasonFor } = c.exports,
  db = content();
const ok = (r) => assert(r.ok, r.reason);
const newGame = () => new GameCore({ content: db, saves: null });
c.exports.setStageBodyAvailability(() => true);
let g = newGame();
const draft = structuredClone(g.premadeHouseholds().find((x) => x.name === 'Berg'));
draft.name = 'Lind';
draft.members.forEach((p) => (p.lastName = 'Lind'));
draft.members[0].firstName = 'Kim';
draft.members[1].firstName = 'Sam';
ok(g.startNewGame('create', draft, 556));
let s = g.state();
const start = s.clock.minutes;
s.settings.autonomy = true;
s.settings.autoPayBills = true;
s.settings.seasons = true;
s.settings.seasonDays = 7;
const ids = s.households[s.activeHouseholdId].memberIds;
const [adult, child] = ids;
s.settings.aging = 'custom';
s.settings.agingDays = { child: 3, teen: 3 };
const id = s.activeHouseholdId;
const run = (action, choice = 0, value = '', index = 0) =>
  ok(g.manage({ kind: 'trade', personId: adult, action, choice, value, index }));
run('open', 1, 'Kims');
run('make');
run('order');
run('serve');
run('hire', 1);
run('deposit');
for (let d = 0; d < 28; d++) {
  const shop = s.journal.trades[id].shops[0];
  if (shop.stock < 3) run('make');
  g.advanceTicks(5760);
  if (d % 7 === 6) {
    const data = g.exportWorld();
    g = newGame();
    ok(await g.importWorld(data));
    s = g.state();
    console.log('week', s.journal.trades[id].shops[0].net);
  }
}
assert(s.journal.trades[id].shops[0].net > 0);
run('hand', 0, child);
assert.equal(s.journal.trades[id].shops[0].owner, child);
console.log('handover OK');
