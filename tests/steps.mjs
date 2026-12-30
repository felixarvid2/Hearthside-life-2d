import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      [
        'world/placement',
        'world/free/steps',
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
      ";export {position} from './src/world/free/pose';export {point} from './src/world/free/math'",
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
const budget = () => s.households[s.activeHouseholdId].funds;
game.setMode('build');
Object.assign(lot, {
  objects: {},
  walls: {},
  floors: {},
  openings: {},
  pools: {},
  fences: {},
  roofs: {},
  entry: { x: 1, z: 2, level: 0 },
});
let k = 0;
for (const person of Object.values(s.people))
  if (person.location.lotId === lot.id)
    Object.assign(person.location, { x: 1.5, z: 2.5 + k++, level: 0, posture: 'standing' });
const start = budget();
const base = {
  kind: 'steps',
  op: 'platform',
  rings: [corners(4.2, 3.8, 5.3, 4.6)],
  height: 0.72,
  style: 'oak',
  width: 1.2,
  level: 0,
  finish,
  rail: true,
  landing: p(6.6, 3.8),
};
ok(game.manage(base));
assert(budget() < start);
let pad = lot.platforms[0],
  run = staircase(pad.stairs[0]);
roughly(run.length, 1.04);
roughly(splitHeight(lot, 0, p(6.6, 3.28)), 0.36);
const route = (a, b, lv = 0, from = 0) =>
  new LotNav(() => s, db).findPath(lot.id, from, exact(a), [{ ...exact(b), level: lv }]);
const walk = (h) => {
  const direct = buildNavGrid(lot, db, 0).space;
  assert(direct && !direct.clear(p(3, 5.3), p(5, 5.3)));
  const path = route(p(3, 5.3), p(5, 5.3));
  assert(path?.length);
  let a = p(3, 5.3),
    progress = 0;
  for (const t of path) {
    const q = api.position(t);
    assert(direct.clear(a, q));
    for (let k = 1; k <= 10; k++) {
      const v = api.mix(a, q, k / 10),
        next = splitHeight(lot, 0, v);
      assert(Math.abs(next - progress) < 0.08, 'height jump ' + progress + ' → ' + next);
      progress = next;
    }
    a = q;
  }
  roughly(progress, h);
};
walk(0.72);
const id = pad.id;
ok(game.manage({ ...base, id, height: -0.9, style: 'stone' }));
run = staircase(lot.platforms[0].stairs[0]);
roughly(run.length, 1.3);
walk(-0.9);
game.undo();
walk(0.72);
game.redo();
walk(-0.9);
assert(!game.manage({ ...base, id, height: -0.72, style: 'ramp', extra: [p(7, 8.4)] }).ok); // 8 mm overlap
ok(game.manage({ ...base, id, height: -0.54, style: 'ramp', extra: [p(7, 8.4)] }));
assert.equal(lot.platforms[0].stairs.length, 2);
assert(!game.manage({ ...base, height: 0.8 }).ok);
assert(!game.manage({ ...base, id, height: 3 }).ok);
const copy = new GameCore({ content: db, saves: null });
ok(await copy.importWorld(game.exportWorld()));
assert.deepEqual(copy.state().lots[lot.id].platforms, lot.platforms);
game.undo();
game.undo();
game.undo();
assert.equal(budget(), start);
assert(!lot.platforms);
console.log(
  'PASS raised and sunken living rooms, measured flights, two landings, ramp, no side jumps, save and undo',
);
const area = corners(4, 4, 10, 10);
const buildFree = (q) => game.manage({ kind: 'freeBuild', level: 0, ...q });
ok(buildFree({ op: 'draw', paths: area.map((q, i) => [q, area[(i + 1) % 4]]) }));
ok(buildFree({ op: 'floor', at: p(5, 6), finish }));
const wall = Object.values(lot.strokes)[0],
  door = Object.values(db.openings).find((d) => d.kind === 'door' && d.width === 1);
ok(buildFree({ op: 'inset', id: wall.id, at: 1.1, width: 1.1, defId: door.id }));
ok(buildFree({ op: 'slab', level: 1, points: area, finish }));
const flight = {
  kind: 'steps',
  op: 'flight',
  level: 0,
  from: p(6.35, 6.52),
  to: p(10.24, 10.5),
  style: 'oak',
  rail: true,
  width: 1.8,
};
assert(!game.manage({ ...flight, to: p(6.6, 7) }).ok);
ok(game.manage(flight));
assert.equal(api.stairLinks(lot, db).length, 2);
assert(!buildNavGrid(lot, db, 1).space.clear(p(8.33, 8.5)));
const goal = p(12.3, 12.4),
  origin = p(1.5, 2.5);
const uphill = route(origin, goal, 1),
  downhill = route(goal, origin, 0, 1);
for (const trip of [uphill, downhill]) {
  assert(trip?.length);
  const steps = trip.filter((q) => q.rise);
  assert.equal(steps.length, 17);
  assert(steps.every((t) => t.at));
}
assert(!!api.levelReach(lot, db).masks[1][12 * lot.width + 12]);
game.setMode('live');
ok(game.goTo(actor.id, { ...exact(goal), level: 1 }));
let snapshot,
  high = 0,
  got = false;
for (let i = 0; i < 256; i++) {
  game.advanceTicks(1);
  const l = actor.location;
  if (l.rise) high = Math.max(high, l.rise);
  if (!snapshot && l.rise > 1) snapshot = game.exportWorld();
  if (l.level === 1 && dist(l, goal) < 0.02) {
    got = true;
    break;
  }
}
assert(got && high > 2.2 && snapshot, JSON.stringify([actor.location, actor.queue[0]?.failureReason]));
ok(await copy.importWorld(snapshot));
let reloaded = false;
for (let i = 0; i < 180; i++) {
  copy.advanceTicks(1);
  const l = copy.state().people[actor.id].location;
  if (l.level === 1 && dist(l, goal) < 0.02) {
    reloaded = true;
    break;
  }
}
assert(reloaded);
game.setMode('build');
assert(!game.manage({ kind: 'steps', op: 'erase', level: 0, id: lot.flights[0].id }).ok);
console.log(
  'PASS two-lane diagonal staircase, upper-floor cutout, both ways, reachable mask, real walk, mid-step reload, trapped resident guard',
);

const site = structuredClone(s);
const other = site.lots[lot.id];
site.people = {};
site.settings.unlimitedFunds = true;
Object.assign(other, {
  floors: {},
  platforms: [],
  flights: [],
  strokes: {},
  patches: [],
  entry: { x: 1, z: 1, level: 0 },
  levels: 1,
});
let plan = api.captureHouse(lot, db, 'Svalan');
const total = api.costs(db, plan).total;
for (let i = 0; i < 4; i++) {
  plan = api.rotatePlan(db, plan);
  const safe = api.cleanPlan(db, plan);
  assert(safe?.flights?.length === 1 && !safe.flights[0].id);
  const build = api.propose(site, db, safe, p(3, 3));
  ok(build);
  assert.equal(build.lot.flights.length, 1);
  assert.equal(api.costs(db, safe).total, total);
}
const garden = { ...base, rings: [corners(15, 9, 3, 3)], landing: p(16.5, 9), height: 0.56 };
ok(game.manage(garden));
const raised = api.cleanPlan(db, api.captureHouse(lot, db, 'Dungen'));
assert(raised.platforms.length === 1);
ok(api.propose(site, db, api.rotatePlan(db, raised), p(2, 2)));
console.log('PASS saved platforms and diagonal stairs align with real openings through four plan rotations');

// Turn every catalogue model away from a grid line and keep its centre,
// well, top, bottom and intermediate poses in the very same local basis.
const stairs = Object.values(db.objects).filter((d) => d.stair);
assert(stairs.length >= 14);
other.levels = 2;
other.patches = [{ level: 1, rings: [corners(1, 1, 16, 15)], finish }];
for (const d of stairs) {
  const pose = { x: 7.51, z: 6.57, sx: 1.28, sz: 1.03, sy: 1, flip: true, angle: 31.2, lift: 0 };
  const req = { defId: d.id, level: 0, ...api.place(pose, d.footprint, other.width, other.depth) };
  other.objects = {};
  ok(api.validatePlacement(site, db, other.id, req));
  other.objects = { incline: { ...req, id: 'incline', condition: { broken: false, dirt: 0 }, finishes: {} } };
  const [link] = api.stairLinks(other, db);
  const { w, d: depth } = d.footprint;
  assert.equal(link.cells.length, 17);
  assert.equal(link.foot.at !== undefined, true);
  const area = api.measured(api.floorShapes(other, 1));
  roughly(area, 240 - w * depth * pose.sx * pose.sz, 0.0001);
  const nav = new LotNav(() => site, db);
  assert(buildNavGrid(other, db, 1).space.hit(pose));
  const climb = nav.findPath(other.id, 0, link.foot, [link.head]);
  assert(climb?.length && climb.filter((t) => t.rise > 0).length === 17, d.id);
  for (const t of link.cells) {
    const q = api.worldToLocal(pose, d.footprint, t.at);
    assert(q.x >= 0 && q.z >= 0 && q.x <= w && q.z <= depth, d.id);
  }
  assert(nav.findPath(other.id, 1, link.head, [link.foot])?.length, d.id);
}
console.log(
  'PASS',
  stairs.length,
  'straight, spiral and landing models, stretched, turned and mirrored, exact stairwell area and travel',
);
