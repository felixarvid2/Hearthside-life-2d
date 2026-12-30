import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      [
        'world/placement',
        'world/city/blocks',
        'world/city/pavement',
        'world/city/itinerary',
        'sim/city/rightOfWay',
        'world/free/canopy',
        'world/roofs',
        'building/exteriorPlans',
        'building/coverRoom',
        'content/exterior',
        'sim/weather',
        'world/free/steps',
        'world/walls',
        'world/rooms',
        'world/free/faces',
        'building/roomTransform',
        'building/roomShell',
        'world/free/math',
        'world/free/pose',
        'world/free/surfaces',
        'world/navgrid',
        'world/levels',
        'world/structure',
        'world/nav',
        'building/steps',
        'life/studio/district',
        'life/studio/draw',
        'life/studio/model',
        'life/studio/share',
        'life/studio/build',
        'game/GameCore',
        'content/index',
        'characters/creator',
      ]
        .map((m) => "export * from './src/" + m + "'")
        .join(';') +
      ";export {rafters} from './pixel/canopy.js';export {position} from './src/world/free/pose';export {point} from './src/world/free/math'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  write: false,
});
const c = {};
Function('module', bundle.outputFiles[0].text)(c);
const api = c.exports;
const {
  stepCount,
  staircase,
  runFor,
  point: p,
  dist,
  corners,
  GameCore,
  content,
  splitHeight,
  buildNavGrid,
  LotNav,
  exact,
} = api;
const roughly = (a, b, tol = 1e-6) => assert(Math.abs(a - b) < tol, a + ' vs ' + b);
const db = content(),
  finish = { designId: 'oak-planks', paletteId: 'natural-oak' };
api.setStageBodyAvailability(() => true);
const game = new GameCore({ content: db, saves: null });
const ok = (r) => assert(r.ok, r.reason ?? r.reasons?.join(', '));
ok(
  game.startNewGame(
    'create',
    game.premadeHouseholds().find((h) => h.name === 'Berg'),
    987,
  ),
);
const s = game.state(),
  lot = s.lots[s.activeLotId],
  actor = s.people[game.selected()];
const {
  BLOCK,
  WALK,
  LANE,
  streetOpen,
  keepAddresses,
  cityOf,
  cityAt,
  channel,
  roads,
  worldPoint,
  localPoint,
} = api;
const first = keepAddresses(s),
  original = structuredClone(s.addresses),
  l = first.plots.get(lot.id);
assert.deepEqual(localPoint(l, l.entry), p(lot.entry.x + 0.5, lot.entry.z + 0.5));
assert.equal(cityAt(first, l.entry), l);
assert.equal(cityOf(s), first);
for (const [id, n, x, y] of [
  ['mall', 64, 51, 78],
  ['station', 48, 50, 48],
  ['ferry', 24, 80, 40],
  ['beach', 32, 80, 40],
]) {
  s.lots[id] = { ...lot, id, width: n, depth: n, entry: { x: n / 2, z: n - 1, level: 0 }, map: { x, y } };
}
s.journal.coast.lots.push('ferry', 'beach');
const city = keepAddresses(s);
assert.equal(city.plots.size, Object.keys(s.lots).length);
for (const id in original) assert.deepEqual(original[id], s.addresses[id]);
const mall = city.plots.get('mall');
assert(!streetOpen(city, mall.col + 1, mall.row, 'z') && !streetOpen(city, mall.col, mall.row + 1, 'x'));
assert(channel(p(12, 4.5 * BLOCK)));
assert(!roads(city).path(l.curb, city.plots.get('beach').curb));
assert(city.plots.get('beach').island);
const rebuilt = keepAddresses(structuredClone(s));
for (const [id, plot] of city.plots) assert.deepEqual(plot.entry, rebuilt.plots.get(id).entry);
console.log(
  'PASS stable address assignment, old estate, big mall replaces two internal roads, channel and twin islands',
);
for (const motor of [false, true]) {
  let tested = 0;
  const net = roads(city, motor),
    kerb = (q) => p(q.entry.x, q.front - (motor ? LANE : WALK));
  for (const a of city.plots.values())
    for (const b of city.plots.values()) {
      if (a === b || a.island !== b.island) continue;
      const u = kerb(a),
        v = kerb(b);
      const path = net.path(u, v);
      assert(path, a.id + ' to ' + b.id + ' ' + JSON.stringify([u, v, net.project(u), net.project(v)]));
      roughly(dist(path[0], u) + dist(path.at(-1), v), 0);
      for (let i = 1; i < path.length; i++) {
        const s = path[i - 1],
          t = path[i];
        assert(s.x === t.x || s.z === t.z || Math.min(Math.abs(s.x - t.x), Math.abs(s.z - t.z)) < 1e-6);
        const n = Math.ceil(dist(s, t));
        for (let j = 0; j <= n; j++) {
          const q = api.mix(s, t, j / Math.max(1, n));
          assert(!cityAt(city, q), 'Entered a building ' + JSON.stringify(q));
          assert(!channel(q));
        }
        if (motor && n > 0) {
          const h = Math.abs(s.z - t.z) < 0.00001;
          const sign = h
            ? Math.sign(s.z - Math.round(s.z / BLOCK) * BLOCK)
            : Math.sign(Math.round(s.x / BLOCK) * BLOCK - s.x);
          assert.equal(Math.sign(h ? t.x - s.x : t.z - s.z), sign);
        }
      }
      tested++;
    }
  console.log(
    'PASS',
    tested,
    motor ? 'right-hand driving routes' : 'sidewalk routes, crossings only at intersections',
  );
}
const start = city.plots.get(lot.id);
let checked = 0;
for (const q of city.plots.values()) {
  if (q === start) continue;
  for (let mode = 0; mode < 6; mode++) {
    const plan = api.streetPlan(city, { from: start, to: q, mode });
    assert(plan, mode + ' to ' + q.id);
    const stops = api.timePlan(plan, 500, 531.25);
    for (let i = 0; i < stops.length; i++) {
      const v = stops[i];
      const position = api.sample(stops, v.at);
      roughly(dist(position, v), 0);
      assert(Number.isFinite(position.direction.x) && Number.isFinite(position.direction.z));
    }
    const before = api.sample(stops, 300),
      after = api.sample(stops, 540);
    roughly(dist(start.entry, before), 0);
    roughly(dist(q.entry, after), 0);
    for (let t = 500; t < 531.25; t += 0.08) {
      const at = api.sample(stops, t);
      if (channel(at)) assert(api.waterborne(at.by));
      const entered = cityAt(city, at);
      assert(!entered || entered === start || entered === q);
    }
    checked++;
  }
}
console.log(
  'PASS',
  checked,
  'door-to-door routes including bike, school bus, car, stairs, ferry and both landings',
);
const crossing = (id, a, b, mode) => ({
  id,
  people: [id],
  mode,
  from: 'park',
  to: 'shop',
  purpose: 'journey',
  start: 500,
  end: 510,
  stops: [
    { ...a, by: mode, at: 500 },
    { ...b, by: mode, at: 510 },
  ],
});
const one = crossing('one', p(-14.11, 0), p(13.13, 0), 3);
const two = crossing('two', p(0, -11), p(0, 11), 0);
const through = crossing('three', p(0, -13), p(0, 13), 3);
assert(api.conflict(one, two));
assert(api.conflict(one, through));
const paused = api.reserve(two, [one]);
assert.equal(paused.start, 500);
assert(paused.stops.length > 2);
assert(!api.conflict(paused, one));
const last = api.reserve(through, [one, paused]);
assert(!api.conflict(last, one) && !api.conflict(last, paused));
assert(api.validPassage(last));
assert(!api.validPassage({ ...last, stops: [{ ...last.stops[0], x: NaN }, last.stops.at(-1)] }));
const fast = crossing('fast', p(0.3, -180), p(0.3, 180), 3);
const quick = crossing('quick', p(-180, 0), p(180, 0), 3);
assert(api.conflict(fast, quick));
console.log(
  'PASS predictive yielding, same-time junction arrivals, crowd vs. car and high speed swept movement',
);
