import assert from 'node:assert/strict';
import {
  api,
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
  go,
  take,
  run,
  finish,
  check,
  until,
  act,
} from './lib/life.mjs';

const start = s.nextId;
const shelf = api.starterShelf(db, s);
assert.equal(shelf.length, 18);
assert.equal(s.nextId, start);
const entries = shelf.map((e) => api.edition(db, e));
for (const e of entries) {
  assert(e?.archive, e?.name);
  const plan = e.archive.plan;
  const v = api.previewPlot(s, db, 'Nybygget', { plan: { ...plan, kind: 'house' }, tenure: 'sale' });
  assert(v.ok, e.name + ' ' + v.reason);
  assert(e.price > 0);
  assert(plan.objects.length > 2);
}
assert.equal(s.nextId, start);
assert(entries.some((e) => e.archive.plan.objects.some((o) => o.defId === 'train-table')));
assert(entries.some((e) => e.archive.plan.objects.some((o) => o.defId === 'billiard-table')));
check(
  'all 18 original library designs fit, connect every floor and leave clear access to interactive furniture',
);
const room = shelf.find((o) => o.tag.includes('kök'));
const file = JSON.parse(room.data);
const missing = 'lost-my-special-blue';
const chair = 'chair-dining-oak';
const info = file.requirements.find((r) => r.id === chair);
info.id = missing;
for (const piece of file.plan.objects) if (piece.defId === chair) piece.defId = missing;
const json = JSON.stringify(file);
const app = api.recoverPlan(db, json);
assert(app);
const choice = app.alternatives[0];
assert.equal(choice.count, 2);
assert(choice.choices.includes(chair));
assert(choice.choices.length > 2);
assert(!choice.choices.includes('bed-single-pine'));
assert(!api.recoverPlan(db, json, { [missing]: 'square-dj' }));
const oak = api.recoverPlan(db, json, { [missing]: chair });
assert.equal(oak.plan.objects.filter((o) => o.defId === chair).length, 2);
assert(api.previewPlot(s, db, 'Test', { plan: { ...oak.plan, kind: 'house' }, tenure: 'sale' }).ok);
delete file.requirements;
for (const o of file.plan.objects) if (o.defId === missing) o.defId = 'old-chair';
assert.equal(api.recoverPlan(db, JSON.stringify(file)).alternatives[0].count, 2);
assert(!api.recoverPlan(db, '{"format":"hearthside.design","version":1,"plan":{"objects":[null]}}'));
check(
  'recover exact furniture sizes for multiple missing objects, reject bad substitutes, support old plans',
);
const name = 'Blå havet';
const copies = [1, 3, 2, 2].map((n) => ({
  ...room,
  series: 'house-k',
  group: name,
  note: 'v' + n,
  edition: n,
}));
const body = api.collection(copies);
const members = api.catalog(body);
assert.deepEqual(
  api.groups(members.map((r) => api.edition(db, r)))[0].map((e) => e.edition),
  [3, 2, 1],
);
const card = {
  number: 31,
  state: 'open',
  labels: [{ name: 'gallery' }],
  body: 'HEARTHSIDE-FILE\n' + (await api.contribution(body)),
  user: { login: 'test' },
};
const checked = await api.issues(db, [
  card,
  { ...card, labels: [] },
  { ...card, pull_request: {} },
  { ...card, state: 'closed' },
]);
assert.equal(checked.length, 4);
assert.equal(checked[0].author, 'test');
const legacy = await api.issues(db, [{ ...card, body: 'HEARTHSIDE-FILE\n' + room.data }]);
assert.equal(legacy.length, 1);
assert.equal(legacy[0].tag, '#31');
assert.equal(api.edition(db, { ...room, data: game.exportWorld() }), undefined);
for (const v of [{ tag: '<x>' }, { series: '<' }, { edition: -1 }, { note: 'bad\n' }, { license: 'paid' }]) {
  assert.equal(api.edition(db, { ...room, ...v }), undefined);
}
check('stable editions, collections, released public posts, rejected invalid and closed submissions');
const draft = JSON.parse(api.familyTemplate(s));
draft.household.members[0].bio = 'private bio';
const e = api.edition(db, { ...room, data: JSON.stringify(draft) });
assert(e?.family);
const output = api.forSharing(db, { ...e, extra: 'private meta' });
assert(!JSON.stringify(output).includes('private'));
assert.equal(api.edition(db, output).family.members.length, 2);
ok(game.manage({ kind: 'shelve', plan: entries[3].archive.plan }));
const id = s.journal.designs[0].id;
ok(game.manage({ kind: 'settleFamily', lot: 'plan.' + id, text: output.data }));
step(2);
await load();
const newHH = Object.values(s.households).find((h) => h.id !== hh && h.name === home().name);
assert(newHH);
assert.equal(Object.keys(s.lots[newHH.homeLotId].objects).length, entries[3].archive.plan.objects.length);
check('share sanitized households, then create an independent address from a retrieved plan');
