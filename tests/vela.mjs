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

finish(36, 'astro');
finish(57, 'report');
assert.equal(b(lo).n.findings, 1);
assert(!go(57, 'decode', 'Vela').ok);
run(57, 'magic');
for (const word of ['Vela', 'Tari', 'Oru']) run(57, 'decode', word);
run(57, 'welcome', 'new.house');
await load();
const friends = s.households[b('town').t.visitors];
const [star, child] = friends.memberIds;
assert(s.people[child].parentIds.includes(star));
assert.equal(b(child).t.ancestor, s.people[star].firstName);
assert.equal(b(child).n.hue, 3);
step(8);
run(57, 'visit');
assert(until(() => s.activeLotId === friends.homeLotId, 150));
step(15);
const lessons = () => show(57).actions.filter((a) => a.key.startsWith('word.'));
assert(until(() => lessons().length > 0, 80));
for (let i = 0; i < 6; i++) {
  assert(until(() => lessons().some((a) => !a.why), 100));
  const a = lessons().find((a) => !a.why && a.key.endsWith(star)) ?? lessons().find((a) => !a.why);
  assert(a);
  run(57, a.key);
  if (i === 2) {
    step(10);
    await load();
  }
  assert(until(() => b(lo).n.lessons === i + 1, 60));
  step(1);
  assert.equal(b(lo).n.lessons, i + 1);
}
check('Vela has a real address, an inherited hue and six in-person lessons that survive a reload');
assert(until(() => show(57).actions.some((a) => a.key.startsWith('phrase.') && !a.why)));
const a = show(57).actions.find((a) => a.key.startsWith('phrase.') && !a.why);
assert(a);
const phrase = a.title.split(' · ').at(-1);
const target = a.key.slice(7);
finish(57, a.key, a.options.find(([id]) => id !== phrase)[0]);
assert(b(lo).t.retry);
assert(!b(lo).n.sentences);
assert(until(() => choice(57, a.key) && !choice(57, a.key).why, 80));
finish(57, a.key, phrase);
assert.equal(b(lo).n.sentences, 1);
assert(!b(lo).t.retry);
assert(s.people[target].memories.some((m) => m.withId === lo && m.text.startsWith(phrase)));
assert(!go(57, a.key, phrase).ok);
assert(!go(57, 'starFamily', ',').ok);
run(57, 'starFamily', 'Nova, Mio, Kati, Lill');
await load();
const house = s.households[b().t.starFriend];
assert.equal(house.name, 'Nova');
assert(house.homeLotId !== friends.homeLotId);
const [a0, a1, a2] = house.memberIds;
assert.equal(s.people[a1].lifeStage, 'teen');
assert.equal(s.people[a2].lifeStage, 'child');
assert(s.people[a2].parentIds.includes(a0));
assert(house.memberIds.every((id) => b(id).t.form === 'alien'));
assert(!choice(57, 'starFamily'));
run(57, 'visitStars');
assert(until(() => s.activeLotId === house.homeLotId, 115));
run(57, 'magic');
assert(!choice(57, 'visit') && !choice(57, 'visitStars'));
check('two-way phrase, retry, custom named family, parent links, residence and disable');
