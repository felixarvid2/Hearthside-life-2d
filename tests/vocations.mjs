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

const template = {
  format: 'hearthside-addon',
  version: 1,
  type: 'job',
  name: 'Stjärnljus',
  author: 'Vera',
  level: 0,
  tag: 'verkstad',
  hour: 9,
  days: '5',
  scope: 'teen',
  revision: 1,
  career: { ...api.defaultJob(), mode: 'part', pay: 118, minute: 15, duties: [2, 1], promotion: 1 },
};
const put = (a = template) => run(46, 'install', JSON.stringify(a));
const arts = () => b(lo);
const shift = () => s.journal.chapters.jobs.find((j) => j.key === 'creator.shift');
const ride = () => Object.values(s.passages || {}).find((o) => o.people.includes(lo));
s.people[lo].career = null;
put();
run(46, 'join.pack1');
const scheduled = api.agenda(s, db, 5).find((a) => a.contract === 'pack1');
assert.equal(scheduled.start, 5 * 1440 + 555);
assert.equal(scheduled.end, scheduled.start + 90);
assert(until(ride, 70));
const dest = arts().t.dutyAt;
assert.equal(dest, b('town').t.site4);
await load();
assert(
  until(() => shift()?.started, 120),
  'routed to workplace',
);
assert.equal(shift().lot, dest);
assert.equal(s.lots[dest].objects[shift().station].defId, 'square-lab');
assert(s.clock.minutes >= scheduled.start);
const prior = home().funds;
await load();
assert(until(() => !shift(), 100));
assert.equal(home().funds, prior + 11800);
assert.equal(arts().n['worked.pack1'], 6);
assert(s.people[lo].skills.logic.xp > 0);
assert(
  until(() => s.people[lo].location.kind === 'lot' && s.people[lo].location.lotId === home().homeLotId, 150),
);
assert(!go(46, 'pack1').ok);
run(46, 'branch.pack1', 'craft');
assert.equal(arts().t['branch.pack1'], 'craft');
assert.equal(api.assignment(arts(), api.parsePack(b().t.pack1), 'pack1').i, 1);
check(
  'calendar, punctual departure, active laboratory use, pay once, return, progression and next assignment',
);
await reset();
s.people[lo].career = null;
put();
run(46, 'join.pack1');
run(46, 'leave.pack1');
assert(!api.agenda(s, db, 5).some((a) => a.contract === 'pack1'));
step(90);
assert(!ride() && !shift() && !arts().t.dispatch);
await reset();
s.people[lo].career = null;
put();
run(46, 'join.pack1');
assert(until(ride, 60));
run(46, 'cancelJob.pack1');
step(140);
assert(!shift() && !arts().n['score.pack1']);
await reset();
const free = {
  ...template,
  days: '',
  career: { ...template.career, mode: 'freelance', duties: [10], length: 50 },
};
put(free);
run(46, 'pack1');
step(15);
game.cancel(lo, shift().pending[0]);
step(60);
assert(!shift() && !arts().n['score.pack1']);
check('day off, cancelling on the road and walking away from a freelance contract pay nothing');
await reset();
ok(api.ageUp(game.sim.ctx(), s.people[liv], 'time'));
const adults = { ...template, career: { ...template.career, mode: 'full', length: 420 } };
put(adults);
assert(!choice(46, 'join.pack1', liv));
put({ ...template, name: 'Skolkrock', days: '01234' });
assert(choice(46, 'join.pack2', liv).why);
put({ ...template, name: 'Lördag' });
assert(!choice(46, 'join.pack3', liv).why);
assert(
  !go(46, 'install', JSON.stringify({ ...adults, name: 'Fel', career: { ...adults.career, duties: [999] } }))
    .ok,
);
assert(
  !go(46, 'install', JSON.stringify({ ...adults, name: 'Fel', career: { ...adults.career, pay: 500000 } }))
    .ok,
);
check('teen shifts respect school and exclude full-time careers from files');
await reset();
put({ ...template, requires: [{ name: 'Labb', author: 'Bo', min: 4 }] });
const input = (revision) => ({
  ...template,
  type: 'rule',
  name: 'Labb',
  author: 'Bo',
  revision,
  career: undefined,
  level: revision % 4,
});
for (const r of [1, 2, 3]) put(input(r));
assert(!choice(46, 'pack1'));
put(input(4));
assert(choice(46, 'pack1'));
await load();
assert.equal(api.revisionList(b(), 'pack2').length, 4);
run(48, 'version.pack2', '1');
assert(!choice(46, 'pack1'));
run(48, 'version.pack2', '4');
assert(choice(46, 'pack1'));
put({ ...input(5), dependency: 'Stjärnljus' });
assert(!choice(46, 'pack1'));
run(48, 'rollback.pack2');
assert(choice(46, 'pack1'));
check('saved revisions, transitive author and version requirements, circular dependencies and rollback');

const copy = game.exportWorld();
ok(await game.importWorld(copy, true));
const current = () => game.state().journal.square.books[hh];
assert(api.muted(current()));
assert(!api.enabled(current(), template.name));
ok(await game.importWorld(game.exportWorld()));
assert(!api.muted(current()));
assert(api.enabled(current(), template.name));
assert.equal(api.revisionList(current(), 'pack2').length, 5);
check('opening in safe mode preserves the whole library and never disables add-ons in the next session');
