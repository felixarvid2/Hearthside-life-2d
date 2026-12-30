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

const cards = (id = lo) => api.owned(b(id));
const deal = (who = lo) => run(30, 'pack', '', who);
const table = () => s.journal.square.cards[lo];
const turn = (i, who = lo) => run(30, 'playCard', String(i), who);
const play = () => Number(take(30, 'playCard'));
const pair = (n) => [b(lo).n['card' + n] || 0, b(liv).n['card' + n] || 0];
show(30);
b(lo).n.card0 = 1;
await load();
assert.deepEqual(cards(), [0]);
const before = home().funds;
deal();
assert.equal(home().funds, before - 200);
assert.equal(b(lo).t.justOpened.split(',').length, 5);
for (let i = 1; i < 6; i++) deal();
assert.equal(cards().length, 30);
assert.equal(b(lo).n.card0, 2);
assert.equal(b(lo).n.collector, 1);
assert(!go(30, 'card.29', 'wrong').ok);
run(30, 'card.29', liv);
assert.deepEqual(pair(29), [0, 1]);
deal(liv);
const offer = choice(30, 'swap.0').options.find(([id]) => id === liv + ':29');
assert(offer);
run(30, 'swap.0', offer[0]);
assert.deepEqual(pair(0), [1, 1]);
assert.deepEqual(pair(29), [1, 0]);
assert(!go(30, 'swap.0', offer[0]).ok);
check('legacy originals, five guaranteed habitats per pack and reciprocal swaps transfer actual cards');
for (const i of [25, 29, 18, 3, 7]) run(30, 'startCard.' + i);
assert(!go(30, 'startCard.0').ok);
run(30, 'startCard.3');
run(30, 'startCard.24');
await load();
run(30, 'beginCards', liv);
assert.deepEqual(table().hand, [25, 29, 18, 7, 24]);
assert.equal(table().rival.length, 5);
assert(!go(30, 'startCard.29').ok);
check('pinned starters persist, with five different cards on each side and no mid-game edits');
assert.equal(table().other, liv);
assert(!go(30, 'beginCards', 'club', liv).ok);
const first = play();
assert(!go(30, 'card.' + first, liv).ok);
turn(first);
assert(!go(30, 'endCards').ok);
assert(until(() => table().turns.length === 1));
assert(!go(30, 'playCard', String(first)).ok);
const second = play();
turn(second);
step(2);
await load();
assert(until(() => table().turns.length === 2));
const third = play();
turn(third);
assert(until(() => table().turns.length === 3));
assert.equal(new Set([first, second, third]).size, 3);
for (const [i, t] of table().turns.entries()) {
  const prop = api.roundStat(table(), i),
    area = api.roundHabitat(table(), i);
  assert.equal(t.home, api.tally(t.mine, prop, area));
  assert.equal(t.away, api.tally(t.theirs, prop, area));
}
assert(table().done);
assert.equal(b(lo).n.matches, 1);
assert.equal(b(liv).n.matches, 1);
assert(!go(30, 'playCard', String(first)).ok);
assert(s.people[lo].memories.some((m) => m.withId === liv && m.text.includes('🎴')));
check('three real rounds with a family member, unique choices and a mid-match save');
run(30, 'beginCards', 'club');
run(30, 'endCards');
assert(!table());
await reset();
deal();
assert(!go(30, 'beginCards', 'nobody').ok);
run(30, 'beginCards', liv);
s.clock.minutes += 181;
step(1);
assert(!table());
assert(!b(lo).n.wins);
check('leaving or timing out never awards wins');
await reset();
deal(liv);
run(30, 'friend', 'Ada', liv);
const look = String(cards(liv)[0]);
run(30, 'cast', look, liv);
run(30, 'hideFriend', '', liv);
assert.equal(s.journal.arc.people[liv].choice.friend, 'Ada');
ok(game.manage({ kind: 'arc', action: 'playFriend', n: 1, personId: liv }));
step(44);
await load();
assert.equal(b(liv).n.friendCard, Number(look));
assert.equal(b(liv).n.follow, 1);
assert.equal(s.journal.arc.people[liv].score.friendship, 1);
ok(game.manage({ kind: 'arc', action: 'imaginary', value: 'Lua', personId: liv }));
assert.equal(b(liv).t.imaginary, 'Lua');
check('one shared imaginary companion between growing up, the card album and the stage');
