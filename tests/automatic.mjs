// Sample the live selectors with representative action records and world events.
// No viewer, preview command or direct call to clip() is involved.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const bundle = await build({
  stdin: {
    contents: `export {content} from './src/content/index'
export {GameCore} from './src/game/GameCore'
export {setStageBodyAvailability} from './src/characters/creator'
export * from './pixel/automatic'`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  write: false,
});
const c = {};
Function('module', bundle.outputFiles[0].text)(c);
const {
  content,
  GameCore,
  setStageBodyAvailability,
  activityClip,
  streetClip,
  natureClip,
  tripClip,
  seatOffset,
} = c.exports;
setStageBodyAvailability(() => true);
const db = content(),
  game = new GameCore({ content: db, saves: null });
const draft = game.premadeHouseholds().find((h) => h.name === 'Berg');
assert(game.startNewGame('create', draft, 556).ok);
const s = game.state(),
  v = s.journal.village,
  h = s.households[s.activeHouseholdId],
  lot = s.lots[s.activeLotId];
const [a, b] = h.memberIds,
  p = s.people[a],
  q = s.people[b];
const view = { lot, content: db, opts: { weatherEffects: false } };
const seen = new Set();
function read(c) {
  if (c) {
    assert(Number.isFinite(c.x) && Number.isFinite(c.y));
    seen.add(c.scene * 4 + c.index);
  }
  return c;
}
function sweep(start, n, w = p, data = () => ({}), seat = false) {
  for (let tick = 0; tick < n * 4; tick++) {
    const now = (s.clock.minutes = start + tick / 4);
    read(activityClip(view, s, { p: w, now, still: false, ...data(tick / 4) }, seat, false));
  }
}
for (const [id, duration] of Object.entries({
  sit: 30,
  changeOutfit: 2,
  carePlay: 15,
  careBed: 10,
  doHomework: 30,
  washDishes: 18,
  playChess: 45,
  makeCoffee: 10,
})) {
  const actor = (age) => {
    p.lifeStage = age;
    p.needs.energy = age === 'adult' ? 18 : 97;
    sweep(
      500,
      duration,
      p,
      (elapsed) => ({
        act: { interactionId: id, duration, phase: 'perform', elapsed, target: { kind: 'self' } },
      }),
      id === 'sit',
    );
  };
  actor('adult');
  if (id === 'sit') for (const stage of ['toddler', 'teen', 'child']) actor(stage);
}
p.lifeStage = 'adult';
p.needs.energy = 90;
assert.equal(seatOffset(view, { x: 0, z: 0, level: 0, rot: 0 }), 0.18);
for (const kind of ['passCup', 'parcel', 'bread', 'study', 'wrap', 'reconcile', 'help']) {
  for (const w of [p, q])
    sweep(500, 14, w, () => ({ pair: { start: 500, end: 514, kind, players: [a, b] } }));
}
for (const lifeStage of ['baby', 'toddler']) {
  q.lifeStage = lifeStage;
  sweep(480, 48, q);
  sweep(1200, 12, q);
}
q.lifeStage = 'child';
v.parties[h.id] = { lot: lot.id, people: [], who: a, at: 500, end: 600 };
for (const w of [p, q]) sweep(500, 100, w);
delete v.parties[h.id];
v.offers[h.id] = { who: a, until: 560 };
sweep(480, 24);
delete v.offers[h.id];
const run = (action, data = {}) => game.manage({ kind: 'village', action, personId: a, ...data });
const command = (action, params = {}) => game.manage({ kind: 'trade', personId: a, action, ...params });
assert(command('open', { value: 'Bullar', choice: 3 }).ok);
sweep(503, 13);
const shop = s.journal.trades[h.id].shops[0];
shop.stock = 1;
s.clock.minutes = 600;
assert(command('service').ok);
sweep(600, 20);
assert(command('prepare').ok);
sweep(620, 12);
assert(command('price', { choice: 25 }).ok);
sweep(632, 12);
assert(command('supervise', { choice: 35, value: 'Lo' }).ok);
sweep(644, 12);
for (const e of [
  { type: 'household.moved', householdId: h.id, toLotId: lot.id, fromLotId: null },
  { type: 'school', personId: b, what: 'returned' },
  { type: 'person.changed', personId: a, what: 'appearance' },
  { type: 'travel', what: 'arrived', personIds: [a, b], lotId: lot.id },
  { type: 'social', actorId: a, targetId: b, socialId: 'introduce', accepted: true },
]) {
  s.clock.minutes = 720;
  game.events.emit(e);
  for (const w of [p, q]) sweep(720, 24, w);
}
s.clock.minutes = 810;
const bench = Object.values(lot.objects).find((o) =>
  ['counter', 'dining', 'games', 'desk', 'end', 'coffee'].includes(db.objects[o.defId].subcategory),
);
for (let k = 0; k < 3; k++) {
  const at = (s.clock.minutes = 810 + 45 * k);
  const cmd = game.manage({
    kind: 'evening',
    action: 'craft',
    personId: a,
    id: bench.id,
    value: 'Grön',
    n: 2,
  });
  assert(cmd.ok, cmd.reason);
  sweep(at, 45);
}
v.poses = {};
view.opts.weatherEffects = true;
s.weather ??= {};
p.location = {
  kind: 'lot',
  lotId: lot.id,
  x: lot.entry.x,
  z: lot.entry.z,
  level: 0,
  posture: 'standing',
  facing: 0,
};
for (const sky of ['clear', 'cloudy', 'rain', 'snow']) {
  s.weather.current = sky;
  sweep(600, 64);
}
s.weather.current = 'clear';
v.clearedAt = 720;
sweep(720, 12);
view.opts.weatherEffects = false;
for (const type of ['park', 'cafe', 'library', 'pool', 'arts']) {
  view.lot = { ...lot, venueType: type };
  sweep(612, 40);
}
view.lot = lot;
v.school = lot.id;
sweep(900, 181, q);
v.fair = { lot: lot.id, day: 0, shops: [], people: [] };
sweep(480, 840);
v.fair.lot = '';
v.loans[a] = b;
assert(run('returnTool').ok);
sweep(1319, 13);
const park = Object.values(s.lots).find((l) => l.venueType === 'park');
view.lot = park;
s.activeLotId = park.id;
p.location.lotId = park.id;
s.clock.minutes = 600;
assert(run('build').ok);
for (let i = 0; i < 5; i++) {
  const at = (s.clock.minutes = 610 + i * 130);
  assert(run('contribute').ok);
  sweep(at, 45);
}
for (const at of [370, 490, 730, 1040, 1320])
  for (const via of [0, 2]) {
    for (let t = 0; t < 15; t += 0.25) read(streetClip({ at, via, to: 'home' }, at + t, false));
  }
for (let t = 0; t < 15; t += 0.25) read(streetClip({ at: 455, via: 1, to: 'school' }, 455 + t, false));
for (let i = 65; i <= 69; i++) for (let n = 0; n < 20; n++) read(natureClip(i, n, false));
for (let n = 0; n < 140; n++) {
  const f = n / 140;
  if (f >= 0.13 && f < 0.87)
    read(tripClip(f < 0.2 ? 81 : f < 0.27 ? 82 : f < 0.73 ? 83 : 84, true, f, 0, n / 4, false));
}
const missing = Array.from({ length: 400 }, (_, i) => i).filter((i) => !seen.has(i));
assert.deepEqual(
  missing.map((i) => [Math.floor(i / 4), i % 4]),
  [],
);
console.log('PASS', seen.size, 'variants reached through live animation selectors');

// Chapter hands and props must be reproducible from the queue, without a separate animation timer.
let actions = 0;
for (const key of [
  'layTable',
  'demonstrate',
  'lesson',
  'pack',
  'unpack',
  'collect',
  'toy',
  'wash',
  'pyjamas',
  'story',
  'lamp',
  'craft',
  'folding',
  'drawer',
  'campGuest',
  'campTent',
  'campTarp',
  'campPack',
  'campcastle',
  'campwade',
  'campswim',
  'campMeal',
  'campCanoe',
  'campTour',
  'campWalk',
  'campPath',
  'campRest',
  'campbeach',
  'campParty',
  'campWelcome',
  'campDry',
  'campBags',
  'campArrive',
]) {
  for (const n of key === 'craft'
    ? [0, 1, 2, 3]
    : key === 'lesson'
      ? [0, 1, 2]
      : key === 'toy'
        ? [4]
        : [0, 1]) {
    for (const [roleIndex, actor] of [q, p].entries()) {
      const act = {
        interactionId: 'chapterTask',
        phase: 'perform',
        duration: 20,
        data: { ready: true, scene: 16, chapter: key, roleIndex, propIndex: n },
      };
      const frame = (elapsed, still = false) =>
        activityClip(view, s, { act: { ...act, elapsed }, p: actor, still, now: 20 }, false, false);
      const points = [];
      for (let f = 0; f <= 20; f++) {
        const c = frame(f);
        assert(c.art, key);
        const position = [c.x, c.y, c.l, c.h, c.tilt, c.foot, c.down, c.head];
        assert(position.every(Number.isFinite), key);
        points.push(position);
      }
      assert(
        points[0].every((v, i) => Math.abs(v - points.at(-1)[i]) < 1e-6),
        key,
      );
      assert.notDeepEqual(points[0], points[8], key);
      assert.deepEqual(frame(4, true).motion, frame(14, true).motion, key);
      actions++;
    }
  }
}
console.log('PASS', actions, 'age and activity combinations from approach to rest');
