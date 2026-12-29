// Play the complete Ek scenario across two homes, with ordinary time, work, school and ageing.
import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export {setStageBodyAvailability} from './src/characters/creator';export {modelHome} from './src/life/studio/district';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';export {pruneProcessed} from './src/core/state';export {familyGoals} from './src/life/generations';export {belongings} from './src/life/moving';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  write: false,
});
const c = {};
Function('module', bundle.outputFiles[0].text)(c);
const { GameCore, content, familyGoals, belongings } = c.exports,
  db = content();
const ok = (r) => assert(r.ok, r.reason);
const newGame = () => new GameCore({ content: db, saves: null });
c.exports.setStageBodyAvailability(() => true);
let game = newGame();
const draft = game.premadeHouseholds().find((h) => h.name === 'Ek');
ok(game.startNewGame('create', { ...draft, scenario: 'generations' }, 735));
let s = game.state();
s.settings.autoPayBills = true;
const home = s.households[s.activeHouseholdId].homeLotId;
const [grandparent, parent, kid] = s.households[s.activeHouseholdId].memberIds;
const image =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
ok(game.manage({ kind: 'photo', personId: kid, sourceId: 'now', image, caption: 'School day' }));
ok(game.manage({ kind: 'joinClub', personId: kid, club: 'art' }));
const objectId = belongings(s, db)[0].object.id;
ok(game.manage({ kind: 'heirloom', personId: grandparent, objectId, name: 'Memories', story: 'From Maj' }));
ok(game.manage({ kind: 'bequeath', objectId, recipient: parent }));
for (const stage of ['teen', 'youngAdult']) {
  game.advanceTicks(4 * 3 * 1440);
  assert.equal(s.people[kid].lifeStage, stage);
  const data = game.exportWorld();
  game = newGame();
  ok(await game.importWorld(data));
  s = game.state();
  console.log(stage, familyGoals(s, kid));
}
// The default rentals may all have tenants by the sixth day. Prepare a vacant one in-game.
ok(game.manage({ kind: 'district', name: 'Ekbacken' }));
const district = s.journal.districts[0];
ok(
  game.manage({
    kind: 'develop',
    index: 2,
    name: 'Lillstugan',
    districtId: district.id,
    source: { plan: c.exports.modelHome(s, db, 'Lilla', false), tenure: 'rent' },
  }),
);
const dest = Object.values(s.lots).find(
  (o) => o.rent && game.splitPreview([kid], { kind: 'lot', lotId: o.id }).ok,
);
assert(dest);
ok(game.manage({ kind: 'moveOut', people: [kid], objects: [], destination: dest.id }));
ok(game.manage({ kind: 'bequeath', objectId, recipient: kid }));
ok(game.switchHousehold(s.people[kid].householdId));
ok(game.travel([kid], home));
game.advanceTicks(4 * 70);
assert(Object.values(familyGoals(s, kid)).every(Boolean), JSON.stringify(familyGoals(s, kid)));
const balance = s.households[s.activeHouseholdId].funds;
const cmd = { kind: 'legacyPrize', personId: kid };
ok(game.manage(cmd));
assert.equal(s.households[s.activeHouseholdId].funds, balance + 150000);
const data = game.exportWorld();
game = newGame();
ok(await game.importWorld(data));
assert(!game.manage(cmd).ok);
c.exports.pruneProcessed(game.state(), game.state().clock.minutes + 15 * 1440);
assert(!game.manage(cmd).ok);
assert.equal(game.state().journal.heirlooms[0].history.length, 3);
console.log('PASS three generations, six days, two moves of an heirloom, family visit and a one-time prize');
