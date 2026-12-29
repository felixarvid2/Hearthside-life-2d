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
const year = (action, value, choice = 0, index = 0) =>
  g.manage({ kind: 'year', personId: adult, action, value, choice, index });
ok(year('pet', 'Luna', 1, 3));
ok(year('train'));
assert(!year('train').ok);
ok(year('holiday'));
ok(year('expect', 'Maja'));
const id = s.activeHouseholdId;
for (let d = 0; d < 28; d++) {
  g.advanceTicks(5760);
  if ([1, 4, 27].includes(d)) {
    const data = g.exportWorld();
    g = newGame();
    ok(await g.importWorld(data));
    s = g.state();
    assert.equal(s.journal.years[id].pets[0].skill, 1);
    if (d > 2)
      assert.equal(
        Object.values(s.people).filter((p) => p.firstName === 'Maja' && p.householdId === id).length,
        1,
      );
  }
}
assert(s.journal.years[id].entries.some((e) => e.en === 'Maja was born'));
console.log('28 days', s.journal.years[id].entries.slice(-4));
