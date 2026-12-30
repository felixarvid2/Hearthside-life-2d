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

const shop = () => s.journal.trades[hh]?.shops[0];
const trade = (action, value = '', personId = liv) =>
  game.manage({ kind: 'trade', personId, action, value, choice: 0, index: 0 });
const kitchen = () => Object.values(lot().objects).find((o) => o.defId.includes('fridge'));
function renovate(x = 0) {
  game.setMode('build');
  ok(game.manage({ kind: 'landscape', tool: 'dig', level: 0, ends: x ? [4, 4, 9, 9] : [6, 6, 16, 16] }));
  game.setMode('live');
}
async function pledge(which, token = false) {
  await reset();
  for (let i = 0; i < 2; i++) ok(api.ageUp(game.sim.ctx(), s.people[liv], 'time'));
  ok(trade('open', 'Lilla butiken', lo));
  if (token) {
    const o = kitchen();
    ok(
      game.manage({
        kind: 'heirloom',
        personId: lo,
        objectId: o.id,
        name: 'Farmors kyl',
        story: 'Med plats för en tårta',
      }),
    );
  }
  run(59, 'promise', 'En plats vid bordet');
  run(59, 'heir', liv);
  run(59, 'firm', 'shop.0');
  if (which === 0) s.people[lo].skills.cooking = { level: 6, xp: 0 };
  run(59, 'recipe', which === 0 ? 'spaghetti' : take(59, 'recipe'));
  if (token) run(59, 'token', kitchen().id);
  run(59, 'duty', String(which));
  const code = api.impression(lot(), db).version;
  // Reopening, dirt and household use never count as a renovation.
  kitchen().condition.dirt = 0.7;
  await load();
  assert.equal(api.impression(lot(), db).version, code);
  assert(!go(59, 'pass').ok);
  renovate();
  assert.notEqual(api.impression(lot(), db).version, code);
  run(59, 'pass');
  step(19);
  await load();
  assert(until(() => b().n.generation === 2, 75));
  step(5);
  assert.equal(shop().owner, liv);
  assert.equal(b(liv).t.business, 'Lilla butiken');
  assert.equal(b(liv).n.duty, which);
  assert.equal(b(lot().id).t['key.2.start'].length, 256);
  assert.equal(b(lot().id).t['key.2.end'].length, 256);
  assert.notEqual(b(lot().id).t['key.2.start'], b(lot().id).t['key.2.end']);
  assert(!b(liv).n.kept);
}

await pledge(2);
ok(trade('make'));
ok(trade('order'));
ok(trade('serve'));
step(6);
assert(b(liv).n.kept);
await load();
assert.equal(b(lot().id).n['key.2.kept'], b(liv).n.kept);
const prestige = b().n.prestige;
step(14);
assert.equal(b().n.prestige, prestige);
check('shop transfer, archived plans and first customer settle a family promise once');
await pledge(3, true);
assert.equal(s.journal.heirlooms[0].history.at(-1).personId, liv);
run(59, 'unfold', '', liv);
step(9);
await load();
assert(until(() => b(liv).n.kept, 95));
assert(s.people[lo].memories.some((m) => m.text.includes('Med plats för en tårta')));
const file = api.designFile(db, api.captureHouse(lot(), db, 'Berg'));
ok(file);
assert(!/Med plats för|Farmors|Lilla butiken|En plats vid bordet|key\.2|heirloom|pledge/.test(file.text));
check('passing an heirloom and sharing its story in the room keeps the optional home file private');
await pledge(1);
game.select(liv);
renovate(1);
assert(b(liv).n.kept);
assert.equal(b(lot().id).n['key.2.kept'], b(liv).n.kept);
check('successor receives credit for their own new work on the house');
await pledge(0);
assert.equal(b(liv).t.recipe, 'spaghetti');
assert((s.people[liv].skills.cooking?.level || 1) < 3);
s.people[lo].needs.hunger = 34;
s.people[liv].needs.hunger = 28;
run(59, 'dish', '', liv);
step(23);
await load();
assert(until(() => b(liv).n.kept, 210));
assert(s.journal.dinners[0].diners.every((d) => d.status === 'done'));
assert.equal(s.journal.dinners[0].recipeId, b(liv).t.recipe);
check('inherited family recipe cooked, served and actually eaten together across save');
