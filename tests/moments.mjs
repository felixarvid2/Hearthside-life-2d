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

const m = {
  ...api.defaultMoment(),
  need: 'fun',
  gain: 18,
  below: 70,
  at: 485,
  place: 'home',
  days: '5',
  success: 'God morgon',
};
const pack = (type, name, moment = m, scope = 'all') => ({
  format: 'hearthside-addon',
  version: 1,
  type,
  name,
  author: 'Liv',
  tag: 'Liv',
  level: 0,
  scope,
  moment,
  answer: 'Javisst!',
});
const put = (...args) => run(47, 'install', JSON.stringify(pack(...args)));
const earned = (p = lo, key = 'pack1') => b(p)?.n['score.' + key] || 0;
const needs = () => {
  for (const person of [lo, liv]) s.people[person].needs.fun = 44;
};
needs();
put('rule', 'Morgonkaffe', m, 'adult');
put('rule', 'Vinter', { ...m, weather: 'snow' });
put('rule', 'Tisdag', { ...m, days: '1' });
put('rule', 'Torg', { ...m, place: 'cafe' });
put('rule', 'Tal', { ...m, below: 30 });
s.settings.weather = false;
if (s.weather) s.weather.current = 'clear';
step(4);
assert(!earned());
await load();
step(1);
assert.equal(earned(), 1);
assert(earned(liv) === 0 && s.people[lo].needs.fun > 60 && s.people[liv].needs.fun < 46);
for (let i = 2; i <= 5; i++) assert.equal(earned(lo, 'pack' + i), 0);
check('day, minute, venue, weather, age, need threshold and safe loading');
await reset();
needs();
put('wish', 'Sällskap', { ...m, when: 'play' });
const emit = (id, result = 'done') =>
  game.events.emit({ type: 'action.finished', result, actionId: 'trial', personId: lo, interactionId: id });
emit('watchTv', 'cancelled');
emit('sleep');
assert(!earned());
emit('playChess');
assert.equal(earned(), 1);
emit('playChess');
assert.equal(earned(), 1);
await load();
step(61);
needs();
run(47, 'track.pack1');
emit('watchTv');
assert.equal(earned(), 1);
run(47, 'track.pack1');
emit('watchTv');
assert.equal(earned(), 2);
run(48, 'disable.pack1');
step(65);
needs();
emit('playChess');
assert.equal(earned(), 2);
check('only finished actions grant wishes with individual cooldowns and pause');
await reset();
needs();
const social = { ...m, activity: 'music', minutes: 20, role: 'family' };
const sing = () => put('social', 'Visstuga', social);
const key = 'pack1.' + liv,
  duet = () => s.journal.chapters.jobs.find((j) => j.key === 'creator.story');
sing();
put('social', 'Vuxen', social, 'adult');
put('social', 'Skolkamrat', { ...social, role: 'peers' });
assert(!choice(47, 'pack2.' + liv));
assert(!go(47, 'pack3.' + liv).ok);
assert(!go(47, 'install', JSON.stringify(pack('social', 'Ogiltigt', { ...social, activity: 'kiss' }))).ok);
assert(!go(47, 'install', JSON.stringify(pack('social', 'Ogiltigt', { ...social, role: 'spouse' }))).ok);
assert(!go(47, 'install', JSON.stringify(pack('social', 'Ogiltigt', { ...social, friendly: 300 }))).ok);
run(47, key);
assert(until(() => duet()?.started, 40));
game.cancel(liv, duet().pending[1]);
step(25);
assert(!duet() && !earned());
check('social skill, invitation restrictions and cancelled activities protect both participants');
await reset();
needs();
sing();
run(47, key);
assert(until(() => duet()?.started, 50));
await load();
const romance = api.peekRel(s, lo, liv).romance;
step(22);
assert(!duet());
assert.equal(earned(), 1, JSON.stringify(square().history.slice(-3)));
assert.equal(api.peekRel(s, lo, liv).romance, romance);
assert(!go(47, key).ok);
assert(s.people[lo].needs.fun > 58 && s.people[liv].needs.fun > 58);
assert(square().history.some((z) => z.name === s.people[liv].firstName && z.text === 'Javisst!'));
check('two-person activity, real reply, joint need reward, throttling and no relationship status changes');
await reset();
needs();
sing();
run(47, key);
assert(until(() => duet()?.started, 40));
run(48, 'disable.pack1');
step(35);
assert(!earned());
assert(!duet());
check('no rewards after a pack is deactivated during play');
await reset();
needs();
sing();
run(47, key);
assert(until(() => duet()?.started, 40));
// Force the rare refusal edge after both people have reached their marks.
const originalContext = game.sim.ctx.bind(game.sim);
game.sim.ctx = () => {
  const ctx = originalContext();
  ctx.rng.next = () => 0.99999;
  return ctx;
};
try {
  step(24);
} finally {
  game.sim.ctx = originalContext;
}
assert(!earned() && b(lo).n['until.pack1'] > s.clock.minutes);
assert(square().history.some((z) => z.name === s.people[liv].firstName && z.text === '✕ Visstuga · Nej'));
check('a declined invitation gives no reward and the cooldown applies');
