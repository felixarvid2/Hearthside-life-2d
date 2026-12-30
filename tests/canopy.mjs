import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      [
        'world/placement',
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
const budget = () => s.households[s.activeHouseholdId].funds;
const stand = Object.values(lot.objects).find((o) => o.defId === 'tv-stand-low');
const tv = Object.values(lot.objects).find((o) => o.supportId === stand.id);
s.households[s.activeHouseholdId].funds = 3800000;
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
const draw = (paths) => ok(game.manage({ kind: 'freeBuild', level: 0, op: 'draw', paths }));
const free = (a) => ok(game.manage({ kind: 'freeBuild', level: 0, ...a }));
const closed = (pts) => pts.map((q, i) => [q, pts[(i + 1) % pts.length]]);
const outer = closed([p(4, 4), p(12, 4), p(12, 8), p(10, 8), p(10, 10), p(4, 10)]);
outer[5].splice(1, 0, p(3.18, 7.17));
draw(outer);
draw(closed(corners(7, 6, 2, 2)));
const from = p(5, 5);
free({ op: 'floor', at: from, finish });
const shape = api.selectRoom(lot, 0, from).room.rings;
assert.equal(shape.length, 2);
const add = {
  kind: 'coverRoom',
  at: from,
  level: 0,
  bearing: 13.9,
  eaves: 0,
  spec: api.defaultRoofSpec('gable', db),
};
const cash = budget();
ok(game.manage(add));
const roof = Object.values(lot.roofs)[0];
assert(roof.rings[0].length > 12);
assert.equal(roof.rings.length, 2);
assert(api.validCover(roof, lot.width, lot.depth));
roughly(api.roofArea(roof), api.measured([shape]));
assert.equal(cash - budget(), api.roofPrice(roof.styleId, roof.finish, roof, db));
assert(!api.coveredBy(roof, p(8, 7)));
assert(api.coveredBy(roof, from));
assert(!api.coveredBy(roof, p(11, 9)));
assert(!api.coveredBy(roof, p(3.12, 8.85)));
const shed = { ...lot, walls: {}, strokes: {}, patches: [], floors: {} };
const world = { lots: { [lot.id]: shed } };
assert(api.outdoorsAt(world, lot.id, 0, 8.2, 7.4));
assert(!api.outdoorsAt(world, lot.id, 0, 6.99, 7.03));
assert(api.outdoorsAt(world, lot.id, 0, 7.01, 7.03));
assert.equal(api.autoRoofRects(lot).length, 1);
assert(!game.manage(add).ok);
assert(!game.manage({ ...add, edit: roof.id, eaves: -1 }).ok);
assert(!game.manage({ ...add, edit: roof.id, bearing: NaN }).ok);
assert.deepEqual(roof, lot.roofs[roof.id]);
ok(
  game.manage({
    ...add,
    edit: roof.id,
    bearing: -46.8,
    eaves: 33,
    spec: api.defaultRoofSpec('butterfly', db),
  }),
);
assert.equal(lot.roofs[roof.id].eaves, 33);
assert.equal(lot.roofs[roof.id].bearing, -46.8);
game.undo();
assert.deepEqual(roof, lot.roofs[roof.id]);
game.undo();
assert.equal(budget(), cash);
game.redo();
assert.deepEqual(roof, lot.roofs[roof.id]);
console.log(
  'PASS curved L roof with a 4 m² lightwell, accurate rain, material cost and editable pitch, eaves and direction',
);
const profiles = new Set();
for (const style of api.ROOF_STYLES) {
  const r = { ...roof, styleId: style.id, pitch: style.pitch };
  const { tris, profile } = api.rafters(r, 2.8);
  const surface = tris.filter((v) => v[3] === 1 || v[3] === 4);
  assert(surface.length);
  for (const [a, b, c] of tris) assert([...a, ...b, ...c].every(Number.isFinite));
  let sum = 0;
  for (const [a, b, c] of surface) {
    const u = [a, b, c].map((q) => p(q[0], q[2]));
    const mid = p((a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3);
    assert(mid.x <= 7 + 1e-6 || mid.x >= 9 - 1e-6 || mid.z <= 6 + 1e-6 || mid.z >= 8 - 1e-6);
    sum += Math.abs(api.signedArea(u));
  }
  roughly(sum, api.roofArea(roof), 1e-5);
  profiles.add(
    [p(5, 7.9), p(7, 8.1), p(6.6, 6), p(8, 5.25), p(10.55, 5.01)]
      .map((v) => profile.rise(v).toFixed(3))
      .join(),
  );
}
assert.equal(profiles.size, 12);
const attic = api.roofProfile({ ...roof, bearing: 0, pitch: 47 });
assert(ata(p(5, 6.7)) > 1.8);
assert(ata(p(5, 4.2)) < 0.32);
function ata(p) {
  return attic.rise(p, true);
}
console.log(
  'PASS 12 different roof profiles and triangulations, exact projected surface with hole and attic clearance',
);
const full = api.captureHouse(lot, db, 'Vintergården');
let clean = api.cleanPlan(db, full);
assert(clean && clean.roofs?.[0]?.rings);
const vacant = structuredClone(s);
Object.assign(vacant.lots[lot.id], { strokes: {}, patches: [], roofs: {}, width: 40, depth: 40 });
vacant.people = {};
vacant.settings.unlimitedFunds = true;
for (let i = 0; i < 4; i++) {
  clean = api.rotatePlan(db, clean);
  assert(api.validBlueprint(db, clean));
  const site = api.propose(vacant, db, clean, p(5, 5));
  ok(site);
  const r = Object.values(site.lot.roofs)[0];
  roughly(api.roofArea(r), api.roofArea(roof));
  assert.equal(r.rings.length, 2);
}
const saved = new GameCore({ content: db, saves: null });
ok(await saved.importWorld(game.exportWorld()));
assert.deepEqual(saved.state().lots[lot.id].roofs[roof.id], roof);
console.log(
  'PASS roof saved and restored on plans and in world, four rotations and fresh build at a new address',
);
const copy = {
  kind: 'arrangeRoom',
  level: 0,
  from,
  at: p(14.4, 6.9),
  angle: 12,
  copy: true,
  furnished: false,
  mirror: false,
  sx: 0.78,
  sz: 0.78,
  scaleContents: false,
};
const q = api.roomQuote(s, db, copy, true);
ok(q);
ok(game.manage(copy));
const other = Object.values(lot.roofs).find((r) => r.id !== roof.id);
assert(other && api.coveredBy(other, copy.at));
roughly(api.roofArea(other), api.roofArea(roof) * 0.78 * 0.78, 0.005);
roughly(other.bearing, 25.9);
game.undo();
assert.equal(Object.keys(lot.roofs).length, 1);
const [edge] = Object.values(lot.strokes);
free({ op: 'reshape', id: edge.id, points: [p(4.5, 4.5), edge.points[1]] });
assert(api.roofArea(lot.roofs[roof.id]) < api.roofArea(roof));
game.undo();
assert.deepEqual(lot.roofs[roof.id], roof);
console.log('PASS rotated copy, resize around a courtyard, connected corner, automatic refit and undo');
Object.assign(lot, { strokes: {}, patches: [], roofs: {} });
draw(closed(corners(4, 4, 8, 4)));
draw([[p(8, 4), p(8, 8)]]);
ok(
  game.manage({
    kind: 'coverRoom',
    level: 0,
    bearing: 0,
    eaves: 0,
    spec: add.spec,
    outline: corners(4, 4, 8, 4),
  }),
);
const cap = Object.values(lot.roofs)[0];
const value = cap.purchasePrice,
  total = budget();
const movePart = { ...copy, at: p(14.5, 10.4), copy: false, sx: 1, sz: 1 };
const noCover = structuredClone(s);
noCover.lots[lot.id].roofs = {};
const partyCost = api.roomQuote(noCover, db, movePart, true);
ok(partyCost);
assert(partyCost.cost > 0);
ok(game.manage(movePart));
const parts = Object.values(lot.roofs);
assert.equal(parts.length, 2);
assert(parts.some((r) => api.coveredBy(r, p(11, 5))));
assert(parts.some((r) => api.coveredBy(r, p(14.5, 10.4))));
assert(!parts.some((r) => api.coveredBy(r, from)));
roughly(
  parts.reduce((v, r) => v + api.roofArea(r), 0),
  32,
);
assert.equal(
  parts.reduce((v, r) => v + r.purchasePrice, 0),
  value,
);
assert.equal(budget() + partyCost.cost, total);
game.undo();
assert.deepEqual(lot.roofs[cap.id], cap);
console.log('PASS party wall keeps the other apartment covered, no duplicate sale proceeds, building undo');
