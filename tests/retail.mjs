import { build } from 'esbuild';
import assert from 'node:assert/strict';
const bundle = await build({
  stdin: {
    contents:
      "export * from './src/sim/city/connections';export * from './src/world/city/blocks';export * from './src/world/city/itinerary';export * from './src/world/free/math';export {journey} from './src/sim/journey';export {movePiece} from './src/life/publicSpace';export {setStageBodyAvailability} from './src/characters/creator';export {GameCore} from './src/game/GameCore';export {content} from './src/content/index';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  write: false,
});
const c = {};
Function('module', bundle.outputFiles[0].text)(c);
const { GameCore, content } = c.exports,
  db = content();
const ok = (r) => assert(r.ok, r.reason);
const newGame = () => new GameCore({ content: db, saves: null });
c.exports.setStageBodyAvailability(() => true);
let game = newGame();
const draft = game.premadeHouseholds().find((h) => h.name === 'Berg');
ok(game.startNewGame('create', draft, 556));
let s = game.state();
const [lo, liv] = s.households[s.activeHouseholdId].memberIds;
const run = (action, data = {}) => game.manage({ kind: 'village', personId: lo, action, ...data });
const step = (n) => game.advanceTicks(n * 4);
const load = async () => {
  const backup = game.exportWorld();
  game = newGame();
  ok(await game.importWorld(backup));
  s = game.state();
};
const v = () => s.journal.village;
const hh = s.activeHouseholdId;
s.settings.autonomy = false;
s.settings.visitors = false;
s.settings.aging = 'off';
s.clock.minutes = 5 * 1440 + 441;
const lot = s.lots[s.activeLotId];
s.schedule = s.schedule.filter((e) => e.kind !== 'visitArrive');
const trade = (action, choice = 0, value = '') =>
  game.manage({ kind: 'trade', personId: lo, action, choice, value });
ok(trade('open', 0, 'Bryggboden'));
for (let i = 0; i < 5; i++) ok(trade('make'));
for (const o of Object.values(lot.objects).filter(
  (o) => db.objects[o.defId].subcategory === 'counter' || o.defId.includes('dining'),
)) {
  if (trade('station', 3, o.id).ok) {
    break;
  }
}
ok(trade('hire', 1));
const current = () => s.journal.trades[hh].shops[0];
const d = (q) => s.people[q.id].location.post;

assert(current().branch.station[3]);
const original = game.exportWorld();
const seen = new Set(),
  routes = new Set(),
  served = new Set();
let reached = 0,
  queue = 0;
const now = () => s.clock.minutes;
const visit = (q) => Object.values(s.passages).find((r) => r.people.includes(q.id));
const ledger = () =>
  Object.values(s.households).flatMap((h) =>
    h.ledger.filter((v) => v.label === 'Bryggboden' && v.occurrence?.includes('receipt:')),
  );
for (let n = 0; n < 151 * 4; n++) {
  step(0.25);
  const x = current(),
    b = x.branch;
  const occupied = new Set();
  for (const g of [...b.customers, ...b.clerks]) {
    const p = s.people[g.id];
    assert.equal(p.location.lotId, b.lot);
    assert.equal(p.location.kind, 'offlot');
    const post = d(g),
      journey = visit(g);
    if (!post) {
      assert.equal(journey?.purpose, 'retail');
      routes.add(g.id);
      continue;
    }
    const key = [post.level, Math.floor(post.x), Math.floor(post.z)].join(':');
    assert(!occupied.has(key), 'crowded at ' + key + ' at ' + now());
    occupied.add(key);
    if (post.activity === 'shop.browse') queue++;
    if (post.activity === 'shop.purchase' && post.reached !== undefined) {
      seen.add(g.id + ':' + g.at);
      reached++;
    }
    if (post.type !== 'customer' || !g.paid) continue;
    assert(seen.has(g.id + ':' + g.at), 'sale must follow the actual visit');
    assert(routes.has(g.id));
    assert(b.clerks.some((w) => d(w)?.activity === 'shop.till' && d(w)?.reached));
    served.add(g.id + ':' + g.at);
  }
  if ([58, 147, 306, 416].includes(n)) await load();
}
const sales = current().sales;
assert(reached > 1);
assert(queue > 0);
assert(sales >= 3);
assert.equal(sales, served.size);
assert.equal(ledger().length, sales * 2);
assert.equal(
  ledger().reduce((n, e) => n + e.amount, 0),
  0,
);
assert.equal(current().stock, 15 - sales);
assert.equal(current().branch.clerks.length, 1);
const employee = current().branch.clerks[0].id;
const paid = () =>
  s.households[s.people[employee].householdId].ledger.filter(
    (e) => e.label === 'Bryggboden' && e.kind === 'wage',
  );
assert.equal(paid().length, 1);
ok(trade('close'));
step(1);
assert(visit(s.people[employee]));
step(65);
assert(!Object.values(s.people).some((q) => ['shop', 'customer'].includes(q.location.post?.type)));
assert.equal(current().sales, sales);
console.log(
  'PASS staffed shop, wall-side register, actual queues and double-entry purchases, close and head home',
);
ok(await game.importWorld(original));
s = game.state();
ok(trade('price', 120));
step(100);
assert.equal(current().sales, 0);
assert.equal(current().stock, 15);
assert.equal(ledger().length, 0);
s.lots[current().branch.lot].objects[current().branch.station[3]].condition.broken = true;
ok(trade('price', 30));
step(60);
assert.equal(current().sales, 0);
assert.equal(current().branch.clerks.length, 0);
console.log('PASS unaffordable stock and a broken counter cannot produce a sale');
