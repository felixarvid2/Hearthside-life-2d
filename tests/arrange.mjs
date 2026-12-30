import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      [
        'world/placement',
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
const outline = closed(corners(4, 4, 6, 5));
outline[1].splice(1, 0, p(12, 5.75), p(9.25, 8.5));
draw(outline);
const from = p(7, 6.6);
const door = Object.values(db.openings).find((d) => d.kind === 'door' && d.width === 1);
const window = Object.values(db.openings).find((d) => d.kind === 'window' && d.width === 1);
free({ op: 'inset', id: Object.keys(lot.strokes)[0], at: 3.25, width: 1.04, defId: door.id });
free({ op: 'inset', id: Object.keys(lot.strokes)[1], at: 1.8, width: 0.85, defId: window.id });
free({ op: 'floor', at: from, finish });
free({ op: 'floor', at: from, ceiling: '#ecb08c' });
for (const o of [stand, tv]) {
  const child = o === tv;
  lot.objects[o.id] = {
    ...o,
    ...api.place(
      { x: 6.25, z: 7.01, sx: 0.9, sy: 1, sz: 1, lift: 0, angle: 29, flip: false },
      db.objects[o.defId].footprint,
      lot.width,
      lot.depth,
    ),
  };
}
s.items.parcel = {
  id: 'parcel',
  lotId: lot.id,
  kind: 'gift',
  position: { x: 6, z: 7, level: 0, onObjectId: stand.id },
  portions: 1,
  recipeId: 'flowers',
  quality: 1,
  createdAt: s.clock.minutes,
  spoilsAt: s.clock.minutes + 150,
  ownerHouseholdId: s.activeHouseholdId,
};
const cash = budget(),
  original = structuredClone(lot),
  key = JSON.stringify(lot);
const move = {
  kind: 'arrangeRoom',
  level: 0,
  from,
  at: p(15.45, 12.88),
  sx: 1,
  sz: 1,
  angle: 47.12,
  mirror: true,
  copy: false,
  furnished: true,
  scaleContents: false,
};
const r = api.roomQuote(s, db, move, true);
ok(r);
assert.equal(r.cost, 0);
assert.equal(key, JSON.stringify(lot));
ok(game.manage(move));
assert.equal(budget(), cash);
const at = api.transformMap(move).map(p(6.25, 7.01));
const chair = lot.objects[stand.id];
assert(chair.pose.flip && dist(chair.pose, at) < 1e-5);
assert(dist(lot.objects[tv.id].pose, at) < 1e-5);
roughly(lot.objects[tv.id].pose.angle, 18.12);
assert.equal(lot.objects[tv.id].supportId, stand.id);
assert.equal(s.items.parcel.position.x, Math.floor(at.x));
const all = api.faces(lot, 0).filter((q) => !q.outdoor);
assert(all.length === 1 && api.roomAtPoint(all, move.at));
assert.equal(lot.patches.length, 2);
assert(lot.patches.every((q) => api.contains(q.rings, move.at)));
assert.equal(Object.values(lot.strokes).flatMap((w) => w.insets).length, 2);
assert(
  new LotNav(() => s, db).findPath(lot.id, 0, lot.entry, [exact(api.transformMap(move).map(p(7.5, 5.25)))]),
);
const after = structuredClone(lot);
game.undo();
assert.deepEqual(lot, original);
assert.equal(s.items.parcel.position.x, 6);
game.redo();
assert.deepEqual(lot, after);
game.undo();
console.log(
  'PASS arbitrary rotation and reflection, curved opening, furniture support, gift, floors, ceiling, route, undo/redo',
);
const dup = { ...move, copy: true, sx: 1.18, sz: 1.04, angle: 22.64, scaleContents: true };
const priced = api.roomQuote(s, db, dup);
ok(priced);
assert(priced.cost > stand.purchasePrice + tv.purchasePrice);
ok(game.manage(dup));
assert.equal(cash - budget(), priced.cost);
assert.equal(Object.keys(lot.objects).length, 4);
const table = lot.objects[priced.ids.get(stand.id)],
  screen = lot.objects[priced.ids.get(tv.id)];
assert(table && screen && screen.supportId === table.id && screen.id !== tv.id);
assert.equal(Object.keys(s.items).filter((k) => k === 'parcel').length, 1);
assert.equal(s.items.parcel.position.x, 6);
const snap = game.exportWorld();
const backup = new GameCore({ content: db, saves: null });
ok(await backup.importWorld(snap));
const again = backup.state().lots[lot.id];
assert.equal(api.faces(again, 0).filter((q) => !q.outdoor).length, 2);
assert.equal(again.objects[screen.id].supportId, table.id);
assert(!game.manage({ ...dup, at: from }).ok);
game.undo();
assert.deepEqual(lot, original);
assert.equal(budget(), cash);
ok(game.manage({ ...dup, furnished: false }));
assert.equal(Object.keys(lot.objects).length, 2);
game.undo();
console.log(
  'PASS duplicate with or without contents, pricing, anisotropic room resize, no duplicate gifts, reload and overlap rejection',
);
Object.assign(lot, { objects: {}, strokes: {}, patches: [], openings: {} });
delete s.items.parcel;
draw([...closed(corners(4, 4, 8, 4)), [p(8, 4), p(8, 8)]]);
free({ op: 'inset', id: Object.keys(lot.strokes).at(-1), at: 2, width: 1, defId: door.id });
free({ op: 'floor', at: p(6, 6), finish });
const t = { ...move, from: p(6, 6), at: p(7, 13.07), mirror: false, angle: 19 };
const before = structuredClone(lot);
ok(game.manage(t));
const rooms = api.faces(lot, 0).filter((v) => !v.outdoor);
assert.equal(rooms.length, 2);
const neighbour = api.roomAtPoint(rooms, p(10, 6));
roughly(neighbour.area, 16);
assert.equal(Object.values(lot.strokes).flatMap((w) => w.insets).length, 2);
assert(rooms.every((q) => Math.abs(q.area - 16) < 0.00001));
game.undo();
assert.deepEqual(lot, before);
console.log('PASS party wall with a door and long walls split at two T junctions, exact adjacent area');
Object.assign(lot, { objects: {}, strokes: {}, patches: [], openings: {}, ceilings: {} });
const paint = Object.values(db.wallDesigns)[0],
  wall = { designId: paint.id, paletteId: paint.palettes[0].id };
api.addRectWalls(lot, 0, 4, 4, 8, 8, { a: wall, b: wall });
for (let z = 4; z < 8; z++)
  for (let x = 4; x < 8; x++) {
    lot.floors['0:' + x + ':' + z] = finish;
    lot.ceilings['0:' + x + ':' + z] = '#ffdb42';
  }
const legacy = structuredClone(lot);
ok(game.manage(t));
assert.equal(Object.keys(lot.walls).length, 0);
assert.equal(Object.keys(lot.floors).length, 0);
assert(lot.patches.some((q) => q.ceiling === '#ffdb42' && api.contains(q.rings, t.at)));
roughly(api.floorArea(lot), 16);
game.undo();
assert.deepEqual(lot, legacy);
console.log('PASS legacy room converted to free strokes, painted tile floor and ceiling, exact reversal');
const opening = api.addOpening(s, lot, door, '0:h:5:4');
const prior = structuredClone(lot);
const faces = api.gridRuns(lot, 0, db);
assert.equal(faces.length, 4);
const top = faces.find((e) => e.keys.includes(opening.wallId));
assert(top.w.insets.some((o) => o.id === opening.id));
free({ op: 'reshape', points: [p(4, 4), p(6, 2.6), p(8, 4)], id: top.w.id });
assert(!lot.openings[opening.id]);
const rebuilt = api.faces(lot, 0).find((q) => !q.outdoor);
assert(rebuilt.area > 17);
assert(Object.values(lot.strokes).some((w) => w.insets[0]?.id === opening.id));
const reloaded = new GameCore({ content: db, saves: null });
ok(await reloaded.importWorld(game.exportWorld()));
game.undo();
assert.deepEqual(lot, prior);
console.log(
  'PASS bend one run of a legacy home, preserve working door, save/load, undo to original grid records',
);
