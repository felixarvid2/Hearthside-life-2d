// 3.0 campaign: start empty, age up, build, settle, host a reunion and share two ways.
import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';export {pruneProcessed} from './src/core/state';export * from './src/life/studio/district';export * from './src/life/studio/neighbourhoodFile';export {quarterStatus} from './src/life/quarter';export {familyGoals} from './src/life/generations';export {belongings} from './src/life/moving';",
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
ok(game.startNewGame('create', { ...draft, scenario: 'neighbourhood' }, 735));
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
const {
  captureHouse,
  modelHome,
  quarterStatus,
  layoutFile,
  familyFile,
  readPostcard,
  readDistrict,
  previewDistrict,
} = c.exports;
const district = () => s.journal.districts[0],
  districtId = district().id;
const status = () => quarterStatus(s, district(), kid);
assert.equal(s.journal.pinnedDistrict, districtId);
assert.equal(district().plots.filter(Boolean).length, 0);
assert(!status().complete);
const villa = captureHouse(s.lots[home], db, 'Villan');
ok(game.manage({ kind: 'shelve', plan: villa }));
const place = (index, name, source) => ok(game.manage({ kind: 'develop', index, name, source, districtId }));
place(0, 'Ekgården', { plan: s.journal.designs[0], tenure: 'sale' });
place(2, 'Lillstugan', { plan: modelHome(s, db, 'Lilla', false), tenure: 'rent' });
place(4, 'Saften & kakan', { venue: 'cafe' });
const [first, , second, , square] = district().plots;
place(1, 'Testparken', { venue: 'park' });
const extra = district().plots[1];
assert(!game.manage({ kind: 'postcard', personId: kid, districtId, image }).ok);
const clear = { kind: 'clearPlot', districtId, index: 1, lotId: extra };
assert(!game.manage({ ...clear, lotId: first }).ok);
ok(game.manage(clear));
assert(!s.lots[extra] && !district().plots[1]);
assert(!game.manage(clear).ok);
const account = s.households[s.activeHouseholdId].funds;
const q = game.movePreview(first, { furniture: 'take' });
ok(q);
ok(game.moveHousehold(first, { furniture: 'take' }));
// The sale and purchase settle synchronously. A later tick can pay a housing
// aspiration or buy groceries, so account for any subsequent ledger activity.
const newBalance = account + q.proceeds - q.cost;
const ledger = s.households[s.activeHouseholdId].ledger;
assert.equal(s.households[s.activeHouseholdId].funds, newBalance);
const settled = ledger.at(-1).id;
game.advanceTicks(4 * 55);
assert.equal(s.activeLotId, first);
assert(!game.manage({ ...clear, index: 0, lotId: first }).ok);
const index = ledger.findIndex((e) => e.id === settled);
assert(index >= 0);
const changes = ledger.slice(index + 1);
assert(!changes.some((e) => e.occurrence?.startsWith('move:')));
assert.equal(s.households[s.activeHouseholdId].funds, newBalance + changes.reduce((n, e) => n + e.amount, 0));
ok(game.manage({ kind: 'moveOut', people: [kid], objects: [], destination: second }));
ok(game.manage({ kind: 'bequeath', objectId, recipient: kid }));
assert(status().goals.generations);
assert.equal(status().relatives.length, 2);
const note = { kind: 'letter', districtId, personId: grandparent, text: 'Sommarkväll med Nils och Alva' };
ok(game.manage(note));
const req = {
  kind: 'reunion',
  districtId,
  hostId: parent,
  guestIds: [kid],
  lotId: square,
  startAt: 6 * 1440 + 17 * 60,
};
assert(!game.manage({ ...req, startAt: 6 * 1440 + 21 * 60 }).ok);
ok(game.manage(req));
assert(!game.manage({ ...clear, index: 4, lotId: square }).ok);
assert(!game.manage({ ...clear, index: 2, lotId: second }).ok);
assert(!game.manage(req).ok);
let ev = s.homeEvents.find((e) => e.id === s.journal.gatherings[0].eventId);
assert.equal(ev.lotId, square);
assert(!status().goals.gathering);
const reload = async (payload) => {
  game = newGame();
  ok(await game.importWorld(payload));
  s = game.state();
};
await reload(game.exportWorld());
const advanceTo = (n) => game.advanceTicks(Math.round(4 * (n - s.clock.minutes)));
advanceTo(req.startAt + 60);
console.log('Reunion in progress', s.activeLotId, s.journal.gatherings[0].status);
assert.equal(s.activeLotId, square);
ok(game.manage({ kind: 'photo', personId: parent, sourceId: 'now', image, caption: 'Invigning' }));
await reload(game.exportWorld());
advanceTo(req.startAt + 240);
console.log('Reunion result', s.journal.gatherings[0]);
assert(status().complete);
assert(!game.manage({ ...clear, index: 4, lotId: square }).ok);
assert(s.people[kid].memories.some((m) => m.text.includes('Saften & kakan') && m.importance === 3));
assert.equal(s.activeLotId, first);
ok(game.switchHousehold(s.people[kid].householdId));
for(let i=0;i<4*55 && Object.values(s.passages).some(r=>r.people.includes(kid));i++)game.advanceTicks(1);
ok(game.travel([kid], first));
game.advanceTicks(4 * 55);
assert.equal(s.activeLotId, first);
assert(Object.values(familyGoals(s, kid)).every(Boolean));
const exportFamily = familyFile(s, district(), game.exportWorld());
ok(exportFamily);
assert.equal(readPostcard(JSON.parse(exportFamily.text)).count, 3);
await reload(exportFamily.text);
assert.equal(s.journal.pinnedDistrict, districtId);
assert(status().complete);
assert.equal(s.journal.letters[0].text, note.text);
assert.equal(s.journal.gatherings[0].status, 'held');
assert.equal(s.journal.album.length, 2);
assert.equal(s.journal.heirlooms[0].history.length, 3);
assert.equal(s.people[kid].lifeStage, 'youngAdult');
assert.equal(s.activeLotId, first);
assert.equal(s.households[s.activeHouseholdId].homeLotId, second);
assert.equal(s.lots[square].name, 'Saften & kakan');
assert.equal(s.lots[first].name, 'Ekgården');
assert(Object.values(s.lots[first].pools).length);
const exportLayout = layoutFile(s, db, district());
ok(exportLayout);
assert(
  !/memberIds|photo|Sommarkväll|Alva|history|householdId|album|memories|ownerHousehold/.test(
    exportLayout.text,
  ),
);
const read = readDistrict(db, exportLayout.text);
ok(read);
const newcomer = newGame();
ok(newcomer.startNewGame('create', newcomer.premadeHouseholds()[0], 840));
const town = newcomer.state(),
  before = JSON.stringify(town);
const preview = previewDistrict(town, db, read.layout);
ok(preview);
assert.equal(JSON.stringify(town), before);
const damaged = structuredClone(read.layout);
damaged.plots[4].source.venue = 'unknown';
assert(!newcomer.manage({ kind: 'settle', layout: damaged }).ok);
assert.equal(JSON.stringify(town), before);
ok(newcomer.manage({ kind: 'settle', layout: read.layout }));
assert(!newcomer.manage({ kind: 'settle', layout: read.layout }).ok);
const copy = town.journal.districts[0];
assert.equal(copy.name, 'Ekbacken');
assert(town.lots[copy.plots[0]].price > 0);
assert(town.lots[copy.plots[2]].rent > 0);
assert.equal(town.lots[copy.plots[4]].venueType, 'cafe');
assert.equal(town.journal.letters.length, 0);
ok(await newcomer.importWorld(newcomer.exportWorld()));
assert.equal(newcomer.state().journal.districts[0].plots.filter(Boolean).length, 3);
console.log(
  'PASS three generations live in a playable neighbourhood, reunite and share a world or an empty layout',
);
