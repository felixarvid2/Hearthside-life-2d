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

const town = () => s.journal.square;
const stages = Array.from({ length: 12 }, (_, i) => api.programme(s, i));
assert.equal(new Set(stages.map((a) => a.venue.id)).size, 7);
assert.equal(new Set(stages.map((a) => a.theme[0])).size, 12);
assert(stages.every((a) => a.venue.venueType === a.theme[2] && db.skills[a.theme[3]]));
assert.equal(api.eventSkill(s.people[liv], 5), 'motor');
assert.equal(api.eventSkill(s.people[liv], 4), 'creativity');
check('a dozen changing live shows across seven types of venue, with child skills');
const open = () => {
  s.settings.visitors = true;
  s.settings.weather = false;
  for (const p of Object.values(s.people)) p.career = null;
};
open();
run(7, 'radio', 'Kultur');
run(7, 'broadcast');
assert(until(() => b(lo).n.tips === 6));
run(7, 'fair');
assert(until(() => b().n.find2));
assert(!go(7, 'fair').ok);
assert(!go(7, 'stage', '1').ok);
run(7, 'festival');
const venue = stages[5].venue.id;
assert(until(() => s.people[lo].location.kind === 'lot' && s.people[lo].location.lotId === venue));
const depart = () =>
  Object.values(s.passages || {}).find((r) => r.to === venue && r.people.some((id) => town().crowd?.[id]));
assert(until(depart));
const guestId = depart().people.find((id) => town().crowd[id]);
const guest = () => s.people[guestId];
assert(!town().contestants.length);
const place = () => town().contestants.find((q) => q.id === lo);
run(7, 'stage', String(api.jury(5)));
assert(!go(7, 'stage', '1').ok);
assert(until(() => town().crowd[guestId]?.task));
await load();
assert(until(() => town().contestants.length >= 2));
assert(place().score >= 48 && place().score <= 100);
assert.equal(guest().location.lotId, venue);
assert.equal(town().contestants.filter((q) => q.id === guestId).length, 1);
assert(!go(7, 'stage', '0').ok);
assert(
  until(() => Object.values(s.passages || {}).some((r) => r.from === venue && r.people.includes(guestId))),
);
assert(!town().crowd[guestId]);
check('rehearsal, radio, travel, live score, real NPC cast and return through a mid-show save');
s.settings.visitors = false;
s.clock.minutes = 5 * 1440 + 1259;
const prizes = [75, 40, 15],
  amount = prizes[town().contestants.indexOf(place())] * 100;
const before = home().funds;
step(1);
assert.equal(home().funds, before + amount);
assert.equal(b('town').n.lastShow, 6);
await load();
const paid = home().funds;
step(4);
assert.equal(home().funds, paid);
assert(!choice(7, 'stage') || choice(7, 'stage').why);
s.clock.minutes = 6 * 1440 - 1;
step(2);
const issue = () => town().editions.at(-1);
assert(issue().podium.some((a) => a.id === lo));
assert(issue().headlines.some((a) => a.includes('🏅')));
assert.equal(town().contestants.length, 0);
for (let d = 7; d <= 120; d++) {
  s.clock.minutes = 1440 * d + 1;
  api.printToday(s, d);
  api.printToday(s, d);
}
await load();
assert.equal(town().editions.length, 112);
assert.equal(issue().day, 120);
assert.equal(new Set(town().editions.map((e) => e.day)).size, 112);
check('prize money exactly once, next edition podium and 16 weeks of back issues');
await reset();
open();
s.settings.visitors = false;
step(132);
assert(!Object.keys(town().crowd || {}).length);
assert(!town().contestants.length);
check('no spectators are summoned when optional visits are switched off');
