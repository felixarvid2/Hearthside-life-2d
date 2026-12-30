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
const gal = () => s.journal.square;
const museum = () => s.lots[b('town').t.site0];
const art = () => api.artsOf(s, home());
const piece = (i) => art().find((q) => q.a.kind === i)?.o;
const preset = () => {
  s.settings.visitors = false;
  for (const p of Object.values(s.people)) p.career = null;
  s.clock.minutes = 5 * 1440 + 598;
};
const make = (i) => {
  run(32, 'art32.' + i);
  assert(until(() => !!piece(i)));
  step(1);
  return piece(i).id;
};
const arrive = () => {
  run(8, 'visit');
  assert(until(() => s.people[lo].location.kind === 'lot' && s.people[lo].location.lotId === museum().id));
  step(1);
};
preset();

const ids = [make(1), make(2)];
run(32, 'display.piece.' + ids[0]);
finish(7, 'fair');
run(8, 'give2');
assert(!go(8, 'exhibit.' + ids[0], '7').ok);
run(8, 'museumTrip');
assert(
  until(() =>
    [lo, liv].every(
      (id) => s.people[id].location.kind === 'lot' && s.people[id].location.lotId === museum().id,
    ),
  ),
);
step(3);
for (const def of ['toilet-basic', 'fridge-standard', 'sculpture-marble-bust', 'picture-portrait-gilt'])
  assert(Object.values(museum().objects).some((o) => o.defId === def));
assert(!go(8, 'exhibit.' + ids[0], '7', liv).ok);
assert(!go(8, 'exhibit.' + ids[0], '25').ok);
for (const [i, id] of ids.entries()) {
  run(8, 'exhibit.' + id, i ? '0' : '7');
  assert(museum().objects[id]);
  assert.equal(museum().objects[id].ownerHouseholdId, null);
  assert(!go(8, 'exhibit.' + id, '1').ok);
}
assert(!piece(2));
assert(!piece(1));
assert(!go(8, 'recall.' + ids[1]).ok);
assert.equal(gal().gifts.length, 3);
const person = () => s.people[lo];
check('a loan, a donated work and an attributed find together in the museum');
run(8, 'guide', 'family');
assert(until(() => b(lo).n.research === 1));
await load();
assert(until(() => b(lo).n.tours === 1, 150));
assert.equal(b(liv).n.tours, 1);
for (const id of [lo, liv]) assert.equal(b(id).n.research, 3);
assert(gal().gifts.every((g) => g.seen === 2));
run(8, 'inspect.' + ids[0]);
assert(!go(8, 'recall.' + ids[0]).ok);
assert(until(() => b(lo).n.research === 4));
run(8, 'recall.' + ids[0]);
assert.equal(piece(1).id, ids[0]);
assert(!museum().objects[ids[0]]);
assert(!go(8, 'recall.' + ids[0]).ok);
check('physical family walk past three works after a mid-tour save and one voluntary return');
run(8, 'exhibit.' + ids[0], '1');
run(8, 'guide', 'solo');
assert(until(() => person().queue[0]?.phase === 'perform'));
run(8, 'endTour');
step(12);
assert(!gal().tours?.[lo]);
assert.equal(b(lo).n.tours, 1);
await load();
s.clock.minutes = 6 * 1440 - 1;
step(2);
await load();
assert(!museum().objects[ids[0]]);
assert(museum().objects[ids[1]]);
assert.equal(piece(1).id, ids[0]);
assert.equal(piece(1).artwork.maker, lo);
assert.equal(gal().gifts.length, 2);
assert.equal(art().length, 1);
check('cancelling a tour, timed return to storage across midnight and a permanent gallery item');
await reset();
preset();
const collection = [];
for (let i = 0; i < 8; i++) collection.push(make(i));
arrive();
for (let i = 0; i < 5; i++) {
  b().n[i < 3 ? 'find' + i : i === 3 ? 'gem' : 'relic'] = 1;
  run(8, i < 3 ? 'give' + i : 'gift' + (i - 3));
}
assert.equal(b('town').n['prize.archive'], 1);
const funds = home().funds;
for (const id of collection) run(8, 'exhibit.' + id, '0');
await load();
assert.equal(home().funds - funds, 65000);
assert.equal(api.showPieces(s, gal()).length, 13);
assert.equal(gal().gifts.length, 13);
assert.equal(b('town').n['prize.craft'], 1);
assert.equal(b('town').n['prize.treasury'], 1);
b().n.gem = 1;
run(8, 'gift0');
assert.equal(home().funds - funds, 65000);
check('thirteen categories, eight live 3D exhibits, collection awards once across a save');
