import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';export {formatClock,clocks24} from './src/core/clock';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  write: false,
});
const c = {};
Function('module', bundle.outputFiles[0].text)(c);
const { GameCore, content, formatClock } = c.exports,
  db = content();
assert.equal(c.exports.clocks24('12:00 AM, 12:00 PM, 5:15 PM, 11:59 PM'), '00:00, 12:00, 17:15, 23:59');
c.exports.setStageBodyAvailability(() => true);
const scenarios = process.argv.slice(2);
for (let minute = 0; minute < 2880; minute++) {
  const h = Math.floor(minute / 60) % 24,
    m = minute % 60;
  assert.equal(formatClock(minute), String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'));
}
for (const job of scenarios.length
  ? scenarios
  : ['none', 'culinary', 'baker', 'astronomy', 'child', 'teen']) {
  const g = new GameCore({ content: db, saves: null });
  const pupil = job === 'child' || job === 'teen';
  const draft = structuredClone(
    pupil ? g.premadeHouseholds().find((h) => h.name === 'Berg') : g.premadeHouseholds()[0],
  );
  if (!pupil) draft.members[0].careerId = job === 'none' ? null : job;
  if (job === 'teen') {
    draft.members[1].lifeStage = 'teen';
    draft.members[1].careerId = 'babysit';
  }
  const created = g.startNewGame('create', draft, 885);
  assert(created.ok, created.reason);
  const st = g.state(),
    p = st.people[pupil ? st.households[st.activeHouseholdId].memberIds[1] : g.selected()];
  st.settings.autonomy = true;
  st.settings.aging = false;
  let prev = '',
    slept = 0;
  const logs = [],
    nights = [],
    mid = [];
  for (let i = 0; i < Number(process.env.DAYS || 5) * 1440; i += 5) {
    const n = st.clock.minutes,
      h = n % 1440,
      a = p.queue[0];
    const action =
      a?.phase === 'perform' ? a.interactionId : p.location.kind === 'offlot' ? p.location.place : '';
    if (action === 'sleep' || action === 'nap') slept += 5;
    if (!scenarios.length && h >= 600 && h < 1020) {
      assert(!['sleep', 'nap'].includes(action), job + ' sleeping at ' + formatClock(n));
      assert(p.needs.energy >= 40, job + ' low energy at ' + formatClock(n));
    }
    if (
      (action !== prev && ['nap', 'sleep', 'work'].some((e) => action === e || prev === e)) ||
      h === 780 ||
      h === 1200 ||
      h === 480
    ) {
      logs.push(
        [
          Math.floor(n / 1440) + '-' + formatClock(n),
          action || 'idle',
          Math.round(p.needs.energy),
          Math.round(p.needs.hunger),
          Math.round(p.needs.bladder),
        ].join(' '),
      );
    }
    if (h === 780) mid.push(Math.round(p.needs.energy));
    if (i >= 1440 && h === 720) {
      nights.push(slept);
      slept = 0;
    }
    prev = action;
    g.advanceTicks(20);
  }
  if (slept) nights.push(slept);
  if (!scenarios.length)
    assert(nights.length > 0 && nights.every((x) => x >= 420 && x <= 480), job + ' nights ' + nights);
  console.log(job, p.traits, nights, mid);
  if (process.env.LOG) console.log(logs.join('\n'));
}
