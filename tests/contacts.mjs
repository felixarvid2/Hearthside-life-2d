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
  check,
  until,
} from './lib/life.mjs';
const caller = () => s.people[lo];
const guest = Object.values(s.people).find((q) => !api.invitationProblem(s, db, caller(), q));
assert(guest);
const q = () => s.people[guest.id];
const call = (id = guest.id) => game.manage({ kind: 'village', action: 'call', personId: lo, id });
const drive = () => api.passageFor(s, q().id);
const here = () => q().location.kind === 'lot' && q().location.lotId === lot().id;
const asking = () => s.journal.chapters.jobs.find((j) => j.key === 'village.call');
const pending = () => s.schedule.find((e) => e.kind === 'visitArrive' && e.personId === q().id);
s.settings.visitors = false;
assert(!call(lo).ok);
assert(!call(liv).ok);
assert(!call('missing').ok);
ok(call());
assert(asking());
assert(!call().ok);
game.cancel(lo, asking().pending[0]);
step(6);
assert(!asking() && !pending() && !drive() && !here());
check('a cancelled call does not invite a guest');
ok(call());
step(1);
await load();
assert(asking());
assert(until(() => !!drive(), 35));
assert.equal(drive().purpose, 'visit');
assert.equal(drive().to, lot().id);
assert(!call().ok);
await load();
assert(until(here, 60));
assert(!drive() && !call().ok);
step(96);
assert(until(() => !here(), 60));
check('a real phone invitation survives two reloads, brings one guest to the property and lets them leave');
