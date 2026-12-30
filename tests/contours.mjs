import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      [
        'world/free/surfaces',
        'world/levels',
        'life/studio/palettes',
        'game/core/menu',
        'life/studio/district',
        'life/studio/draw',
        'life/studio/model',
        'life/studio/share',
        'life/studio/build',
        'building/freeBuild',
        'world/free/fit',
        'world/slots',
        'world/placement',
        'building/commands',
        'building/plans',
        'world/navgrid',
        'world/free/pose',
        'world/nav',
        'world/free/math',
        'world/free/edges',
        'world/rooms',
        'world/walls',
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
  point: p,
  computeRooms,
  roomAtPoint,
  flatten,
  lengthOf,
  bezier,
  dist,
  corners,
  addRectWalls,
  GameCore,
  content,
} = api;
const roughly = (a, b, tol = 1e-6) => assert(Math.abs(a - b) < tol, a + ' vs ' + b);
const db = content();
const finish = { designId: 'paper', paletteId: 'plain' };
const empty = () => ({
  width: 20,
  depth: 20,
  walls: {},
  strokes: {},
  levels: 1,
  openings: {},
  objects: {},
  floors: {},
  entry: { x: 0, z: 0 },
});
let lot = empty(),
  n = 0;
function line(...points) {
  const id = 's' + n++;
  return (lot.strokes[id] = {
    points,
    id,
    level: 0,
    height: 2.8,
    sideA: finish,
    sideB: finish,
    insets: [],
    purchasePrice: 0,
    boughtAt: 0,
  });
}
function close(verts) {
  verts.forEach((v, i) => line(v, verts[(i + 1) % verts.length]));
}
const rooms = () => computeRooms(lot, 0);
const here = (x, z) => roomAtPoint(rooms(), p(x, z));
const check = () => {
  const faces = rooms();
  roughly(
    faces.reduce((a, b) => a + b.area, 0),
    lot.width * lot.depth,
  );
  assert.equal(
    new Set(faces.flatMap((f) => f.tiles.map((t) => t.x + ',' + t.z))).size,
    lot.width * lot.depth,
  );
};
close([p(2.2, 2.1), p(12.4, 2.1), p(2.2, 10.1)]);
assert.equal(rooms().length, 2);
roughly(here(3, 3).area, 40.8);
assert.equal(here(4, 4).outdoor, false);
assert.equal(here(12, 10).outdoor, true);
check();
close(corners(3, 3, 2, 2));
roughly(here(3.1, 3.8).area, 4);
roughly(here(2.8, 6).area, 36.8);
check();
line(p(4, 2.1), p(4, 4.2)); // Bridge the hole, then leave a wall end inside.
check();
roughly(here(4.1, 4).area, 4);
line(p(4, 4.2), p(4, 6));
roughly(here(4.1, 4).area, 2);
check();
close(corners(0.05, 0.05, 0.22, 0.11));
roughly(here(0.1, 0.1).area, 0.0242);
assert.equal(here(0.1, 0.1).tiles.length, 0);
check();
lot = empty();
addRectWalls(lot, 0, 0, 0, 10, 10, { a: finish, b: finish });
line(p(0, 0), p(10, 10));
line(p(0, 10), p(10, 0));
assert.equal(rooms().length, 5);
for (const r of rooms().filter((r) => !r.outdoor)) roughly(r.area, 25);
check();
lot = empty();
line(p(2, 10), p(18, 10));
line(p(18, 10), p(10, 1), p(2, 10));
roughly(here(8, 7).area, 48, 0.01);
check();
const wave = [p(0.03, 3), p(18.22, 17.1), p(4.5, 2), p(19.2, 16)];
const samples = flatten(wave);
for (const piece of samples)
  assert(api.distance2(bezier(wave, (piece.t0 + piece.t1) / 2), piece.a, piece.b) < 0.0008 ** 2);
roughly(lengthOf(samples), lengthOf(flatten([...wave].reverse())));
console.log(
  'PASS metric walls, T-joints, crossings, courtyard, plot boundary, sub-tile rooms, quadratic area, cubic error',
);
const { buildNavGrid, findPathGrid, position, exact, reachableMask, along } = api;
const door = Object.values(db.openings).find((d) => d.kind === 'door'),
  win = Object.values(db.openings).find((d) => d.kind === 'window');
lot = empty();
let divider = line(p(5, 0), p(14, 20));
const arc = flatten(divider.points);
const at = lengthOf(arc) * 0.41;
const frame = along(arc, at);
const go = exact(p(6.6, 6.21)),
  target = exact(p(12.74, 9.1));
const path = (a, b, g = buildNavGrid(lot, db, 0)) => findPathGrid(g, a, [b]);
assert.equal(path(go, target), null);
divider.insets.push({ at, defId: win.id, id: 'pane', width: 0.92 });
assert.equal(path(go, target), null);
divider.insets[0].defId = door.id;
const grid = buildNavGrid(lot, db, 0);
function walk(start, route, space = grid.space) {
  assert(route?.length);
  let q = position(start);
  for (const t of route) {
    assert(space.clear(q, position(t)), JSON.stringify([q, t]));
    q = position(t);
  }
  return q;
}
const trip = path(go, target, grid);
assert.deepEqual(walk(go, trip), target.at);
assert.deepEqual(walk(target, path(target, go, grid)), go.at);
assert(reachableMask(grid, go)[9 * 20 + 12]);
assert(grid.space.wall(go.at, target.at));
divider.insets[0].width = 0.29;
assert.equal(path(go, target), null);
console.log('PASS diagonal door, window, swept-disc shoulder clearance, arbitrary endpoints and flood');
lot = empty();
line(p(4.21, 0), p(15.21, 10), p(4.21, 20));
line(p(4.81, 0), p(15.81, 10), p(4.81, 20));
let bend = buildNavGrid(lot, db, 0);
const end = exact(p(5.027, 19.5)),
  start = exact(p(5.027, 0.5));
assert(!bend.space.clear(start.at)); // 60 cm along x is only 41 cm perpendicular to the bend.
Object.values(lot.strokes)[1].points.forEach((q) => (q.x += 0.1));
bend = buildNavGrid(lot, db, 0);
start.at.x = end.at.x = 5.09625;
assert(bend.space.clear(start.at) && bend.space.clear(end.at));
const winding = path(start, end, bend);
assert.deepEqual(walk(start, winding, bend.space), end.at);
assert(Math.max(...winding.map((t) => position(t).x)) > 9.7);
console.log('PASS narrow curved corridor between tile centres');
api.setStageBodyAvailability(() => true);
let game = new GameCore({ content: db, saves: null });
const ok = (r) => assert(r.ok, r.reason ?? r.reasons?.join(', '));
ok(
  game.startNewGame(
    'create',
    game.premadeHouseholds().find((h) => h.name === 'Berg'),
    987,
  ),
);
let state = game.state(),
  home = state.lots[state.activeLotId],
  hh = state.activeHouseholdId;
const ctx = { content: db, state, events: { emit() {} } };
const stand = Object.values(home.objects).find((o) => o.defId === 'tv-stand-low');
const tv = Object.values(home.objects).find((o) => o.supportId === stand.id);
const pose = (x, z, angle = 0, scale = 1) => ({
  x,
  z,
  angle,
  sx: scale,
  sy: scale,
  sz: scale,
  lift: 0,
  flip: false,
});
const moveTo = (o, t) => ({
  ...api.place(t, db.objects[o.defId].footprint, home.width, home.depth),
  level: 0,
});
const before = structuredClone([stand, tv]);
const move = api.moveObject(home.id, stand.id, moveTo(stand, pose(3.12, 3.54, 37, 0.9)));
ok(move.apply(ctx));
roughly(stand.pose.angle, 37);
roughly(tv.pose.angle, 37);
assert.equal(tv.supportId, stand.id);
const moved = structuredClone([stand, tv]);
move.revert(ctx);
assert.deepEqual([stand, tv], before);
ok(move.reapply(ctx));
assert.deepEqual([stand, tv], moved);
const request = (id, x, z, angle, scale) => ({
  defId: id,
  ...moveTo({ defId: id }, pose(x, z, angle, scale)),
});
const seat = Object.values(db.objects).find(
  (d) => d.id.startsWith('chair-') && d.footprint.w === 1 && d.slots.some((s) => s.kind === 'sit'),
);
const buy = (req) => api.buyObject(home.id, hh, req).apply(ctx);
const q = request(seat.id, 6.17, 2.38, 29, 0.78);
ok(buy(q));
assert(!buy(q).ok);
const chair = Object.values(home.objects).find((o) => o.pose?.angle === 29);
const nav = new api.LotNav(() => state, db);
const sit = nav.slotsOf(home.id, chair.id).find((s) => s.kind === 'sit');
assert(sit?.approach.at);
roughly(sit.height, seat.slots.find((s) => s.kind === 'sit').height * 0.78);
assert(nav.findPath(home.id, 0, home.entry, [sit.approach]));
const saved = game.exportWorld();
const copy = new GameCore({ content: db, saves: null });
ok(await copy.importWorld(saved));
assert.deepEqual(copy.state().lots[home.id].objects[tv.id].pose, tv.pose);
console.log(
  'PASS arbitrary 37 degree support, TV follows move, undo/redo, rotated chair slots, collision, routing, save/load',
);
game.setMode('build');
const buildFree = (q) => game.manage({ kind: 'freeBuild', level: 0, ...q });
const act = (paths) => ({ op: 'draw', paths });
const pts = [p(10.21, 0.48), p(14.55, 0.97), p(13.806, 3.54), p(9.58, 3.24)];
const chain = pts.map((q, i) => [q, pts[(i + 1) % pts.length]]);
const cash = () => state.households[hh].funds;
const balance = cash();
ok(buildFree(act(chain)));
const paid = balance - cash();
roughly(
  paid,
  chain.reduce((sum, [a, b]) => sum + Math.round(2000 * dist(a, b)), 0),
);
game.undo();
assert.equal(cash(), balance);
assert(!home.strokes);
game.redo();
assert.equal(balance - cash(), paid);
const wallId = Object.keys(home.strokes)[0];
assert(!buildFree(act([chain[0]])).ok);
assert(!buildFree(act([[p(2, 2), p(2.01, 2.01)]])).ok);
ok(buildFree({ op: 'inset', id: wallId, at: 1.75, defId: door.id, width: 0.94 }));
assert(!buildFree({ op: 'inset', id: wallId, at: 1.97, defId: win.id, width: 1.1 }).ok);
const frameId = home.strokes[wallId].insets[0].id;
const entry = home.entry;
const inward = exact(p(12.342, 2.07));
assert(new api.LotNav(() => state, db).findPath(home.id, 0, entry, [inward]));
assert(!buildFree({ op: 'divide', id: wallId, at: 1.68 }).ok);
ok(buildFree({ op: 'divide', id: wallId, at: 3.2 }));
game.undo();
assert.equal(home.strokes[wallId].insets[0].id, frameId);
const design = Object.values(db.floorDesigns)[0],
  finishFloor = { designId: design.id, paletteId: design.palettes[0].id };
let funds = cash();
ok(buildFree({ op: 'floor', at: inward.at, finish: finishFloor }));
assert.equal(funds - cash(), Math.round(api.signedArea(pts) * design.price));
const origPatch = structuredClone(home.patches);
ok(buildFree({ op: 'reshape', id: wallId, points: [p(9.85, 0.62), p(11.56, 1.3), pts[1]] }));
assert.notDeepEqual(home.patches, origPatch);
assert.deepEqual(Object.values(home.strokes)[3].points[1], p(9.85, 0.62));
game.undo();
assert.deepEqual(home.patches, origPatch);
game.redo();
game.setMode('live');
ok(await copy.importWorld(game.exportWorld()));
assert.deepEqual(copy.state().lots[home.id].strokes, home.strokes);
assert.deepEqual(copy.state().lots[home.id].patches, home.patches);
console.log(
  'PASS connected corner, wall length, price, opening overlap, divide, room area, undo, redo, patches and reload',
);
const { captureHouse, captureRoom, rotatePlan, cleanPlan, propose, validBlueprint, costs } = api;
const full = captureHouse(home, db, 'Ängsbacken');
assert(validBlueprint(db, full));
const localRoom = roomAtPoint(computeRooms(home, 0), inward.at);
const roomPlan = captureRoom(home, db, localRoom, 'Biblioteket');
assert.equal(roomPlan.strokes.length, 4);
assert(validBlueprint(db, roomPlan));
assert.equal(roomPlan.patches.length, 1);
const clean = cleanPlan(db, full);
assert(clean && clean.objects.some((o) => o.pose) && clean.strokes.length === 4 && clean.patches.length);
const value = costs(db, full).total;
let turned = clean;
const emptyPlot = structuredClone(state);
const emptySite = emptyPlot.lots[home.id];
Object.assign(emptySite, {
  walls: {},
  openings: {},
  objects: {},
  floors: {},
  pools: {},
  strokes: {},
  patches: [],
  roofs: {},
  width: 40,
  depth: 40,
  entry: { x: 1, z: 39, level: 0 },
});
emptyPlot.people = {};
emptyPlot.settings.unlimitedFunds = true;
for (let i = 0; i < 4; i++) {
  turned = rotatePlan(db, turned);
  assert(validBlueprint(db, turned));
  assert.equal(value, costs(db, turned).total);
  assert(!JSON.stringify(turned.strokes).includes('guestKey'));
  const roomSite = propose(emptyPlot, db, rotatePlan(db, roomPlan), p(3, 4));
  ok(roomSite);
  const plan = propose(emptyPlot, db, turned, p(3, 4));
  ok(plan);
  const built = plan.lot;
  assert.equal(Object.keys(built.strokes).length, 4);
  assert.equal(built.patches.length, 1);
  assert(Object.values(built.objects).find((o) => o.defId === 'tv-flatscreen').supportId);
}
for (const [i, w] of turned.strokes.entries())
  for (const [j, v] of w.points.entries()) roughly(dist(v, clean.strokes[i].points[j]), 0);
assert(!cleanPlan(db, { ...clean, strokes: [{ ...clean.strokes[0], points: [p(-19, -20), p(0, 0)] }] }));
console.log(
  'PASS room isolation, clean share, four house rotations, rebuilding with painted area and supports',
);

// Continuous floors can cover part of a square on the upper floor and extend
// just beyond the supporting room. Crossing a missing corner must fail.
game.setMode('build');
const second = Object.values(db.floorDesigns).find((d) => d.id !== design.id && d.status === 'ready');
const wood = { designId: second.id, paletteId: second.palettes[0].id };
const pick = { kind: 'floor', tile: inward, level: 0 };
const beforePainting = cash();
game.setPaintTool({ kind: 'floor', scope: 'room', finish: wood });
const preview = game.paintPreview(pick);
assert(preview?.ok && game.paintPreviewTarget().rings);
assert.deepEqual(api.targetForPick(pick, home).at, inward.at);
ok(game.paintApply(pick));
assert.equal(beforePainting - cash(), preview.cost);
assert.equal(api.floorAt(home, 0, inward.at).designId, wood.designId);
game.undo();
assert.equal(cash(), beforePainting);
assert.equal(api.floorAt(home, 0, inward.at).designId, finishFloor.designId);
game.redo();
const scheme = {
  name: 'Al',
  wall: '#c46745',
  floor: '#ecab67',
  body: '#eeeecc',
  detail: '#ad5a44',
  wallPattern: 'brick',
  floorPattern: 'tile',
};
const oldSkin = structuredClone(home.strokes[wallId]);
ok(
  game.manage({
    kind: 'paintRoom',
    roomId: localRoom.id,
    level: 0,
    scheme,
    walls: true,
    floors: true,
    objects: [],
  }),
);
assert(Object.values(home.strokes[wallId]).some((v) => v?.tint === scheme.wall));
assert.equal(api.floorAt(home, 0, inward.at).tint, scheme.floor);
game.undo();
assert.deepEqual(home.strokes[wallId], oldSkin);
ok(game.manage({ kind: 'roomUse', room: localRoom.id, level: 0, ceiling: '#d7b889' }));
assert(home.patches.some((q) => q.ceiling === '#d7b889' && q.rings.length));
assert.equal(api.captureRoom(home, db, localRoom, 'Biblioteket').patches.length, 2);
game.undo();
const areaBefore = api.floorArea(home);
const wall = Object.values(home.strokes)[2];
const endPt = api.mix(wall.points[0], wall.points.at(-1), 0.45);
ok(buildFree(act([[p(13.45, 0), endPt]])));
assert.equal(home.patches.length, 2);
const divided = computeRooms(home, 0).filter((r) => r.sides.some((e) => e.wallId === wallId) && !r.outdoor);
assert.equal(divided.length, 2);
roughly(api.floorArea(home), areaBefore, 0.0002);
ok(buildFree({ op: 'floor', at: p(13.79, 1.8), finish: finishFloor }));
assert.equal(api.floorAt(home, 0, inward.at).designId, wood.designId);
game.undo();
game.undo();
roughly(api.floorArea(home), areaBefore);
console.log('PASS exact area, eyedropper, palette, split, clipped ceiling and undo');
const deck = [p(10.47, 0.96), p(14.98, 1.04), p(14.82, 3.55), p(10, 3.29)];
const slab = (points, finish = wood) => buildFree({ op: 'slab', level: 1, points, finish });
const begin = cash();
const unsupported = slab(corners(0.01, 0.01, 1.41, 0.84));
assert(!unsupported.ok);
assert.equal(cash(), begin);
ok(slab(deck));
assert(home.levels >= 2);
const preciseDeck = api.buildNavGrid(home, db, 1).space;
assert(preciseDeck.clear(p(11.45, 1.32), p(14.56, 2.1)));
assert(!preciseDeck.clear(p(10.99, 1.04)));
const hole = corners(11.82, 1.42, 0.97, 1.35);
ok(buildFree({ op: 'slab', level: 1, points: hole }));
const openDeck = api.buildNavGrid(home, db, 1).space;
assert(!openDeck.clear(p(11.45, 1.32), p(14.56, 2.1)));
assert(openDeck.clear(p(10.8, 1.39)));
assert(!api.floorAt(home, 1, p(12.1, 1.68)));
roughly(api.measured(api.floorShapes(home, 1)), api.signedArea(deck) - api.signedArea(hole));
game.undo();
game.undo();
assert.equal(cash(), begin);
console.log('PASS upper-floor polygon supports, open balconies, missing corners and swept stair holes');
