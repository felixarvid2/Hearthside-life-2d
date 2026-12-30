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

async function adults() {
  for (let n = 0; n < 2; n++) ok(api.ageUp(game.sim.ctx(), s.people[liv], 'time'));
  for (const id of [lo, liv]) {
    s.people[id].queue = [];
    s.people[id].career = null;
  }
}
await adults();
const job = () => api.facingJob(s, lo);
assert(!go(50, 'duel', liv).ok);
run(50, 'court');
run(50, 'duel', liv);
assert(until(() => job()?.started, 70));
const [a, d] = [lo, liv].map((id) => s.people[id].location);
assert(Math.abs(Math.hypot(a.x - d.x, a.z - d.z) - 2) < 0.1);
assert(!go(50, 'foil', 'other').ok);
const cue = (act, who = lo) => run(50, 'foil', act, who);
for (let i = 0; i < 5; i++) {
  cue('parry');
  cue([0, 2].includes(i) ? 'attack' : 'rest', liv);
  if (i === 2) await load();
  assert(until(() => job()?.bout.rounds.length > i, 9));
}
assert.equal(api.score(job().bout, 0), 2);
assert.equal(api.score(job().bout, 1), 0);
assert(!go(50, 'foil', 'attack').ok);
step(5);
assert.equal(b(lo).n.wins, 1);
assert.equal(b(lo).n.duel, 1);
assert.equal(b(liv).n.duel, 1);
assert.equal(b().n.prestige, 1);
assert(!job());
check('two real marks on a clear piste, riposte, stamina, skill, five phrases across reload and one winner');
step(5);
run(50, 'duel', liv);
assert(until(() => job()?.started, 50));
cue('attack');
step(7);
cue('attack');
step(7);
assert(!go(50, 'foil', 'attack').ok);
cue('rest');
step(7);
assert(job().bout.stamina[0] >= 4);
game.cancel(liv, job().pending[1]);
step(25);
assert(!job());
assert.equal(b(lo).n.duel, 1);
assert.equal(b().n.prestige, 1);
check('stamina limits the next choice and withdrawn competitors never receive medals');

await reset();
await adults();
run(50, 'court');
b().n.prestige = 5;
run(50, 'title', liv);
assert.equal(b().t.sovereign, lo);
assert.equal(b().t.titled, liv);
run(50, 'confide.' + liv, 'Mina tavlor är kopior');
step(35);
assert(b(liv).t.seal);
assert(!choice(50, 'publish', lo));
assert(choice(50, 'publish', liv));
assert(!b().t.scandal && !b().t.secret);
await load();
assert(!square().history.some((z) => z.text.includes('Mina tavlor')));
const before = api.peekRel(s, lo, liv).trust;
run(50, 'silence', '', liv);
assert(!choice(50, 'publish', liv));
assert(!b().t.scandal && api.peekRel(s, lo, liv).trust > before);
run(50, 'confide.' + liv, 'Jag tappade kronan');
step(35);
run(50, 'publish', '', liv);
assert.equal(b().t.scandal, lo);
assert.equal(b().t.publisher, liv);
assert(!choice(50, 'publish', liv));
assert(api.peekRel(s, lo, liv).trust < before);
assert(square().history.some((z) => z.text.startsWith('📢') && z.text.includes('Jag tappade kronan')));
assert(choice(50, 'audience').why);
assert(game.sim.accident(s.people[lo]));
await load();
assert.equal(b().t.regent, liv);
assert(!b().t.sovereign);
run(50, 'apology', '', liv);
step(60);
assert(!b().t.scandal);
assert.equal(b().t.sovereign, liv);
assert(!b().t.regent);
check('private confidence, discretion, public statement, scandal and delayed succession after apology');
await reset();
await adults();
const third = Object.values(s.people).find(
  (q) =>
    q.householdId !== hh &&
    ['youngAdult', 'adult'].includes(q.lifeStage) &&
    q.location.kind === 'lot' &&
    !q.queue.length,
);
assert(game.sim.arrangeVisit(third, lot().id));
const resident = () => s.people[third.id];
assert(until(() => resident().location.kind === 'lot' && resident().location.lotId === lot().id, 160));
run(50, 'confide.' + liv, 'Den gömda kartan');
step(30);
run(50, 'retell.' + third.id, '', liv);
step(35);
assert.equal(b(third.id).t.confidant, liv);
assert.equal(b(third.id).t.secret, lo);
assert.equal(b(third.id).t.whisper, 'Den gömda kartan');
assert(!b().t.scandal);
await load();
assert.equal(b(third.id).t.seal, b(liv).t.seal);
run(50, 'publish', '', liv);
assert(!b(third.id).t.seal);
check('a witnessed account follows a visiting resident, with attribution saved across households');
