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
assert.equal(seasonFor(start, s.settings), 'spring');
ok(g.manage({ kind: 'challenge' }));
ok(g.manage({ kind: 'workGoal', personId: adult, goal: 'shifts' }));
ok(g.manage({ kind: 'routine', personId: adult, steps: ['useToilet', 'grabSnack'], at: 375, enabled: true }));
for (let day = 0; day < 7; day++) {
  for (let block = 0; block < 8; block++) {
    if (block === 4 && day === 0) {
      const bill = s.bills?.find((b) => b.householdId === s.activeHouseholdId && b.status !== 'paid');
      if (bill) ok(g.payBill(adult, bill.id));
    }
    const soc = g
      .options(adult, { kind: 'person', personId: child })
      .find((o) => o.enabled && o.group === 'social' && o.section === 'friendly');
    if (soc && block === 4) g.queue(adult, soc);
    g.advanceTicks(4 * 180);
  }
  console.log('Day', day + 1, s.clock.minutes, s.journal.challenges[0], s.journal.work[0].shifts);
  if (day === 2 || day === 6) {
    const data = g.exportWorld();
    g = newGame();
    ok(await g.importWorld(data));
    s = g.state();
    assert.equal(s.people[adult].firstName, 'Kim');
    assert.equal(s.journal.routines.length, 1);
    assert.equal(s.clock.minutes, start + (day + 1) * 1440);
  }
}
assert.equal(seasonFor(s.clock.minutes, s.settings), 'summer');
assert.deepEqual(
  s.journal.seasons.map((x) => x.season),
  ['summer', 'spring'],
);
assert.equal(s.journal.seasons[1].shifts, 5);
assert(s.journal.seasons[1].school > 0 && s.journal.seasons[1].friends > 0);
assert(s.journal.work[0].shifts >= 1);
assert.equal(s.journal.challenges[0].outcome, 'won');
assert.equal(
  s.households[s.activeHouseholdId].ledger.filter((x) => x.occurrence?.startsWith('week:')).length,
  1,
);
assert(s.journal.challenges[0].paid);
console.log('PASS custom family from spring to summer with two world exports and fresh imports');
