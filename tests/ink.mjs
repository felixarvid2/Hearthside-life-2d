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
} from './lib/life.mjs';
const { PatternBoard, sampler, inkPattern, inkAt, inked, positions, swatch, parsePack, designs } = api;
const board = new PatternBoard();
assert.equal(board.n, 16);
assert.equal(positions.length, 10);
assert(sampler.every((a) => a.length === 64 && inkPattern.test(a)));
board.brush = 'd';
board.mirror = true;
board.begin(0);
board.extend(240);
board.stop();
assert.equal(board.cells.filter((x) => x === 'd').length, 32);
board.fill = true;
board.brush = '4';
board.begin(8);
board.stop();
assert.equal(board.cells.filter((x) => x === '4').length, 224);
const result = board.pattern;
board.rotate();
assert(board.pattern !== result);
board.rollback();
assert.equal(result, board.pattern);
board.rollback(true);
assert(board.pattern !== result);
for (const n of [24, 8, 16, 32]) {
  board.resize(n);
  assert.equal(board.n, n);
  assert(inkPattern.test(board.pattern));
  assert(swatch(board.pattern, 4, 4).length);
}
const first = board.pattern;
assert(!go(15, 'motif', 'f'.repeat(65)).ok);
assert(!go(15, 'motif', 'x'.repeat(64)).ok);
assert(!go(15, 'motif', '1'.repeat(1025)).ok);
const file = (pattern) =>
  JSON.stringify({
    name: 'Blomblad',
    type: 'ink',
    version: 1,
    format: 'hearthside-addon',
    author: 'Eli',
    tag: 'färg',
    level: 0,
    pattern,
  });
assert(!parsePack(file('z'.repeat(256))));
assert.equal(parsePack(file(first)).pattern, first);
run(44, 'install', file(first));
await load();
assert.equal(b().t.motif, first);
assert.equal(designs(b())[0], first);
check('mirrored strokes, bounded fill, undo and redo, four print resolutions, secure import and save');
assert(!go(15, 'ink', 'hand', liv).ok);
assert(!go(15, 'ink', 'head').ok);
run(15, 'ink', 'arm');
run(15, 'motif', sampler[3]);
step(6);
await load();
step(45);
assert.equal(inkAt(b(lo).t, 'arm'), first);
finish(15, 'ink', 'leg');
const legacy = b(lo).t;
assert.equal(inkAt(legacy, 'arm'), first);
assert.equal(inkAt(legacy, 'leg'), sampler[3]);
assert.equal(legacy.placement, 'leg');
assert.equal(legacy.ink, sampler[3]);
assert.equal(inked(legacy).length, 2);
assert.equal(legacy['artist.arm'], lo);
await load();
assert.equal(inkAt(b(lo).t, 'arm'), first);
assert.equal(inkAt(b(lo).t, 'leg'), sampler[3]);
finish(15, 'clearInk', 'leg');
assert.equal(inked(b(lo).t).length, 1);
assert.equal(b(lo).t.placement, 'arm');
assert.equal(inkAt(b(lo).t, 'arm'), first);
assert(!inkAt(b(lo).t, 'leg'));
check(
  'two independent body art placements survive save and redesign mid-session, removal affects one region',
);
await reset();
for (const q of Object.values(s.people)) q.career = null;
const print = sampler[1];
run(15, 'motif', print);
run(15, 'studio');
const client = take(15, 'booking');
const guest = () => s.people[client];
const net = () => s.households[guest().householdId].ledger.filter((e) => e.label === 'Studio');
const session = () => s.journal.chapters.jobs.find((j) => j.key === 'square.portrait');
run(15, 'booking', client);
const location = b(lo).t.requested;
run(15, 'portrait', 'wave');
assert(api.passageFor(s, client));
assert(!session());
assert.equal(net().length, 0);
run(15, 'motif', first);
await load();
assert(until(() => !!session()?.started));
assert.equal(guest().location.lotId, lot().id);
assert.deepEqual(session().who, [lo, client]);
await load();
assert(until(() => !session()));
assert.equal(net().length, 1);
assert.equal(net()[0].amount, -6000);
assert.equal(b(client).t.artist, lo);
assert.equal(inkAt(b(client).t, location), print);
assert.equal(b(lo).t.proofInk, print);
assert.equal(b(lo).t.proofPose, 'wave');
assert(b(lo).t.proofId);
const proof = b(lo).t.proofLook;
assert(JSON.parse(proof).appearance);
await load();
assert.equal(b(lo).t.proofLook, proof);
assert.equal(net().length, 1);
check('one paying studio customer travels to the artist and keeps the commissioned pattern, pose and proof');
await reset();
for (const q of Object.values(s.people)) q.career = null;
run(15, 'motif', first);
run(15, 'studio');
run(15, 'booking', client);
run(15, 'portrait', 'back');
run(15, 'cancelBooking');
step(75);
assert(!session() && !b(client)?.t.ink && !net().length && !b(lo).t.proofId);
check('a cancelled session releases the travelling guest without a tattoo, portrait or charge');
