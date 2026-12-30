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
  choice,
  go,
  take,
  run,
  finish,
  check,
  until,
  act,
} from './lib/life.mjs';

const selected = {
  members: [lo, liv],
  name: 'Falk',
  names: new Map([
    [lo, ['Iris', 'Falk']],
    [liv, ['Elise', 'Falk']],
  ]),
  ties: true,
  clothes: true,
  preferences: false,
  individual: false,
};
s.people[lo].bio = 'PERSONAL_BIO';
s.people[lo].outfits.outfits.everyday[0].name = 'PERSONAL_NAME';
s.people[lo].appearance.private = 'PERSONAL_LOOK';
s.people[liv].pronouns = { subject: 'PERSONAL', object: 'PERSONAL', possessive: 'PERSONAL' };
const text = api.familyTemplate(s, selected, db);
const source = JSON.parse(text);
const template = api.importHouseholdTemplate(text, db);
assert(template.ok);
assert.deepEqual(template.issues, []);
assert(!text.includes('PERSONAL'));
assert(!text.includes('journal') && !text.includes('location') && !text.includes('householdId'));
assert.equal(template.draft.ties.length, 1);
assert.equal(template.draft.members[0].firstName, 'Iris');
assert.equal(template.draft.members[1].firstName, 'Elise');
assert.equal(template.draft.members[0].likes.length, 0);
assert.equal(s.people[lo].outfits.outfits.everyday[0].name, 'PERSONAL_NAME');
check(
  'share selected names and family ties without biography, source ids, private outfit names or personal preferences',
);
const single = api.familyTemplate(
  s,
  { ...selected, members: [lo, 'absent'], clothes: false, ties: false },
  db,
);
const a = api.importHouseholdTemplate(single, db);
assert(a.ok);
assert.deepEqual(a.issues, []);
assert.deepEqual(a.draft.ties, []);
assert.equal(a.draft.members.length, 1);
assert(!single.includes('Elise'));
const place = (text, lot = 'new.house') => game.manage({ kind: 'settleFamily', text, lot });
const start = s.nextId;
assert(!place(api.familyTemplate(s, { ...selected, members: [liv] }, db)).ok);
assert(!place(text, s.activeLotId).ok);
assert(!place(text, 'plan.missing').ok);
assert.equal(s.nextId, start);
check('filtered household remains valid and invalid placements cannot allocate lots');
ok(place(text));
ok(place(text, 'new.cottage'));
delete s.people[lo].appearance.private;
step(1);
await load();
const neighbours = Object.values(s.households).filter((h) => h.name === 'Falk');
assert.equal(neighbours.length, 2);
assert.equal(new Set([...neighbours.flatMap((h) => h.memberIds), lo, liv]).size, 6);
for (const n of neighbours) {
  const [mum, kid] = n.memberIds;
  assert.equal(api.familyTie(s, mum, kid), 'child');
  assert.equal(api.familyTie(s, mum, liv), 'none');
  assert.equal(api.familyTie(s, kid, lo), 'none');
  assert.equal(s.people[mum].location.lotId, n.homeLotId);
  assert.equal(s.people[mum].bio, '');
  assert(s.addresses[n.homeLotId]);
  assert(Object.keys(s.lots[n.homeLotId].objects).length > 4);
}
assert.equal(api.familyTie(s, neighbours[0].memberIds[0], neighbours[1].memberIds[1]), 'none');
check('two independent new households, furnished addresses and no cross-world kinship after restart');
