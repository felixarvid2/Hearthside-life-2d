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

const works = (id = hh) => api.artsOf(s, s.households[id]);
const find = (k, id = hh) => works(id).find(({ a }) => a.kind === k);
const studio = () => {
  for (const a of Object.values(s.people)) a.career = null;
  s.settings.autoPayBills = false;
  s.settings.weather = false;
  run(32, 'motif', api.sampler[1]);
};
const make = (i, m = '') => {
  run(32, 'art32.' + i, m);
  step(44);
  const part = find(i);
  assert(part, 'missing art ' + i);
  return part.o.id;
};
const key = (op, id) => op + '.piece.' + id;
const perform = (op, id, arg = '', pid = lo) => run(32, key(op, id), arg, pid);
const place = (id, pid) => perform('display', id, '', pid);
studio();
const shapes = new Set(),
  ids = [];
for (let i = 0; i < 8; i++) {
  run(32, 'paintStyle', String(i));
  const id = make(i);
  ids.push(id);
  const { a } = find(i);
  assert.equal(a.maker, lo);
  assert.equal(a.colour, api.artColours[i]);
  assert.equal(a.pattern, api.sampler[1]);
  const geo = api.miniatureGeometry('pot-handmade', 0, undefined, undefined, { handmade: a });
  assert(geo.faces.length > 30);
  shapes.add(JSON.stringify(geo.faces));
  if (i !== 3) place(id);
}
assert.equal(shapes.size, 8);
assert.equal(works().length, 8);
assert.equal(works().filter((p) => p.displayed).length, 7);
perform('wear', ids[3]);
assert.equal(api.jewellery(s, lo).kind, 3);
await load();
assert.equal(api.jewellery(s, lo).kind, 3);
assert.equal(works().length, 8);
assert.equal(works().filter((p) => p.displayed).length, 7);
assert.equal(new Set(works().map((p) => p.o.id)).size, 8);
check(
  'eight distinct 3D handicrafts, seven concurrent exhibits, separate jewellery and individual materials in the same home',
);
perform('lamp', ids[6]);
assert(find(6).a.lit);
perform('flowers', ids[1], '3');
step(50);
assert.equal(find(1).a.flowers, 3);
perform('plant', ids[5], 'mint');
step(50);
assert(find(5).a.planted !== undefined);
assert(!go(32, key('harvest', ids[5])).ok);
s.clock.minutes += 4320;
perform('harvest', ids[5]);
step(50);
assert(api.harvestList(s, hh).some((r) => r.crop === 'mint' && r.source.includes('Berg')));
check('vase, lantern and planter interact with the local display and harvest stock');
await reset();
studio();
run(32, 'paintStyle', '5');
run(32, 'art32.2', '1');
run(32, 'paintStyle', '4');
run(32, 'motif', api.sampler[2]);
await load();
step(45);
assert.equal(find(2).a.colour, api.artColours[5]);
assert.equal(find(2).a.pattern, api.sampler[1]);
const vessel = find(2).o.id;
place(vessel);
const gift = key('give', vessel);
const recipient = choice(32, gift)
  .options.map(([id]) => s.households[id])
  .find((h) =>
    h.memberIds.every(
      (id) => s.people[id].location.kind === 'lot' && s.people[id].location.lotId === h.homeLotId,
    ),
  );
assert(recipient);
const other = recipient.id;
const leader = recipient.memberIds.find((id) =>
  ['adult', 'youngAdult', 'elder'].includes(s.people[id].lifeStage),
);
run(32, gift, other);
assert(!go(32, gift, other).ok);
assert(!find(2));
assert.equal(find(2, other).o.id, vessel);
assert.equal(find(2, other).a.material, 1);
ok(game.switchHousehold(other));
await load();
place(vessel, leader);
assert.equal(find(2, other).a.history.length, 2);
assert.equal(find(2, other).a.artist, 'Lo Berg');
perform('serve', vessel, '', leader);
const invited = s.journal.chapters.jobs.find((j) => j.key.endsWith(vessel)).who;
const elsewhere = recipient.memberIds.filter((id) => !invited.includes(id));
assert(elsewhere.length);
step(55);
assert.equal(find(2, other).a.uses, 1);
for (const id of elsewhere) assert(!s.people[id].memories.some((m) => m.text.includes('Lo Berg')));
assert(s.people[leader].memories.some((m) => m.text.includes('Lo Berg')));
const sale = key('sell', vessel);
const both = () => s.households[other].funds + s.households[hh].funds;
const total = both();
run(32, sale, hh, leader);
assert.equal(both(), total);
assert.equal(find(2).o.id, vessel);
assert.equal(find(2).a.history.length, 3);
assert(!find(2, other));
check(
  'give away a tea set, serve from it at a different address and sell it back, preserving the original and both balances',
);
await reset();
studio();
const bowl = make(4, '4');
place(bowl);
perform('serve', bowl);
assert(until(() => find(4).a.uses === 1));
assert(s.people[liv].needs.hunger >= 99);
for (let i = 0; i < 2; i++) ok(api.ageUp(game.sim.ctx(), s.people[liv], 'time'));
const adult = choice(26, 'will')
  .options.map((o) => o[0])
  .find((id) => s.people[id].householdId !== hh);
run(26, 'will', adult);
run(26, 'bequest', bowl);
assert(game.sim.accident(s.people[lo]));
await load();
const heir = find(4, s.people[adult].householdId);
assert.equal(heir.o.id, bowl);
assert.equal(heir.a.material, 4);
assert.equal(heir.a.history.length, 2);
assert.equal(heir.a.uses, 1);
assert.equal(heir.a.maker, lo);
assert(!find(4));
check('shared dinner and the same signed bowl reach an heir in a different household');
await reset();
studio();
b().t['piece.obj_45'] = '🍵 · Nils · Kullen · D2 · Porslin';
b().n['art32.2'] = 1;
await load();
assert.equal(works().length, 1);
await load();
assert.equal(works().length, 1);
assert.equal(find(2).a.artist, 'Nils');
check('one legacy book record and its old counter migrate to one real object, once');
