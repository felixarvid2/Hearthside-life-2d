import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents: ` export {scoreGame} from './src/life/square/outings'
       export * from './src/persistence/lineage'
       export * from './src/persistence/optical'
       export {keepRecent} from './src/persistence/restorePoints'
       export {openCode,encodeCode,localLink} from './src/persistence/localLink'
       export {ageUp,passAway,passAwayProblem} from './src/sim/aging'
       export {distribute} from './src/life/square/bequests'
       export * from './src/sim/emergency/records'
       export * from './src/sim/emergency/heat'
       export * from './src/sim/emergency/routes'
       export {spread} from "./src/life/square"
       export * from './src/life/square/agreements'
       export * from './src/life/square/privacy'
       export {exact,position,poseOf} from './src/world/free/pose'
       export * from './src/sim/air/exchange'
       export * from './src/sim/air/records'
       export {layout as envelope,refresh as refreshEnvelope} from './src/world/air/layout'
       export * from './src/sim/air/neighbours'
       export * from './src/sim/air/acoustics'
       export * from './src/life/couple'
       export * from './src/world/handmade'
       export * from './src/world/woodshop'
       export {captureHouse} from './src/life/studio/district'
       export {designFile, readDesign} from './src/life/studio/share'
       export {miniatureGeometry} from './pixel/miniatures'
       export * from './src/life/square/ink'
       export * from './src/world/wildcards'
       export * from './src/life/square/cards'
       export {agenda} from './src/life/calendar'
       export * from './src/world/campRoute'
       export * from './src/life/square/camps'
       export * from './src/world/downhill'
       export * from './src/life/square/ruins'
       export * from './src/world/ruins'
       export * from './src/world/ridge'
       export * from './src/life/square/piste'
       export * from './src/life/square/summit'
       export * from './src/world/woodland'
       export * from './src/life/square/forest'
       export * from './src/world/flightPlan'
       export * from './src/life/square/rocketry'
       export * from './src/world/tenpin'
       export * from './src/life/square/tenpin'
       export * from './src/life/square/museum'
       export * from './src/world/fencing'
       export * from './src/world/city/spirits'
       export * from './src/life/square/haunting'
       export * from './src/life/square/fencing'
       export * from './src/life/square/festival'
       export * from './src/world/city/calendar'
       export {PatternBoard,sampler} from './src/ui/book/inkBoard'
       export {swatch} from './pixel/ink'
       export * from './src/life/square/familyFile'
       export * from './src/life/square/gallery'
       export * from './src/life/studio/replacements'
       export {starterShelf} from './src/life/studio/samples'
       export {previewPlot} from './src/life/studio/district'
       export {importHouseholdTemplate} from './src/characters/creator'
       export {familyTie,peekRel} from './src/sim/relationships'
       export * from './src/life/square/addons'
       export * from './src/life/square/vocations'
       export * from './src/life/taxi'
       export { invitationProblem } from './src/life/village'
       export * from './src/sim/city/cabs'
       export * from './src/world/city/itinerary'
       export * from './src/sim/city/rightOfWay'
       export {commitmentOf} from './src/sim/relationships'
       export {syncUnits} from './src/life/square/district'
       export {client} from './src/life/square/design'
       export * from './src/sim/city/connections'
       export * from './src/sim/animals/track'
       export * from './src/life/square/exhibits'
       export {week} from './src/life/week'
       export * from './src/sim/nocturne'
       export * from './src/sim/heritage'
       export * from './src/sim/rest'
       export * from './src/life/square/forms'
       export * from './src/life/square/guilds'
       export * from './src/life/square/beacon'
       export * from './src/life/square/deeds'
       export * from './src/life/produce'
       export * from './src/sim/animals/tasks'
       export * from './src/world/pasture'
       export * from './src/world/fences'
       export {railPixels} from './pixel/rails'
       export {exteriorOf} from './src/content/exterior'
       export * from './src/building/exteriorPlans'
       export * from './src/building/exteriorCommands'
       export * from './src/sim/animals/body'
       export * from './src/world/city/blocks'
       export {passenger} from './src/world/city/itinerary'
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
export const api = c.exports;
export {
  game,
  s,
  lo,
  liv,
  hh,
  ok,
  db,
  step,
  load,
  home,
  lot,
  reset,
  square,
  b,
  show,
  choice,
  go,
  take,
  run,
  finish,
  check,
};
export function until(test, minutes = 120) {
  for (let i = 0; i < minutes * 4; i++) {
    if (test()) return true;
    step(0.25);
  }
  return Boolean(test());
}
export const act = (action, value = '', choice = 0, index = 0, personId = lo) =>
  game.manage({ kind: 'year', personId, action, value, choice, index });
