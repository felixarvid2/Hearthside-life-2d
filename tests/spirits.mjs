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

const view = () => b(liv),
  past = () => b('late.' + lo);
const select = (key, value = '') => go(51, key, value, liv);
const play = (key, value = '') => ok(select(key, value));
const ghost = () => api.echoOf(s, hh);
const alone = async () => {
  for (let i = 0; i < 2; i++) ok(api.ageUp(game.sim.ctx(), s.people[liv], 'time'));
  s.people[liv].career = null;
  run(50, 'magic');
};
await alone();
s.settings.autoPayBills = false;
run(25, 'goal0', 'En sista målning');
const asset = Object.values(lot().objects).find((o) => o.defId.startsWith('bed-double'));
ok(
  game.manage({
    kind: 'heirloom',
    personId: lo,
    objectId: asset.id,
    name: 'Morgonsol',
    story: 'Ett riktigt fynd',
  }),
);
const original = s.people[lo].appearance.hair.styleId;
s.people[lo].skills.painting = { level: 5, xp: 1070 };
b(lo).t.cause = '⚡';
assert(game.sim.accident(s.people[lo]));

await load();
assert(!s.people[lo]);
assert.equal(JSON.parse(past().t.echoLook).appearance.hair.styleId, original);
assert.equal(past().t.echoSkill, 'painting');
assert.equal(past().t.goal0, 'En sista målning');
play('summon', lo);
assert.equal(ghost().pilot, liv);
assert.equal(ghost().id, lo);
const house = home().homeLotId;
const item = api.positionOfEcho(ghost());
const city = api.cityOf(s);
assert(Math.abs(item.x - asset.x - 0.5 - city.plots.get(house).x) < 0.01);
const before = home().funds;
const floor = s.lots[house],
  chair = Object.values(floor.objects).find((o) => o.defId.includes('chair'));
chair.condition.wear = 0.87;
play('help');
assert.equal(chair.condition.wear, 0);
assert.equal(ghost().charge, 80);
assert(!select('help').ok);
const park = Object.values(s.lots).find((o) => o.built && o.venueType === 'park');
play('visitBeyond', park.id);
assert(ghost().steps.length >= 5);
step(2);
const half = api.positionOfEcho(ghost());
await load();
assert.deepEqual(JSON.parse(JSON.stringify(api.positionOfEcho(ghost()))), JSON.parse(JSON.stringify(half)));
run(50, 'magic', '', liv);
assert(!ghost());
step(12);
run(50, 'magic', '', liv);
assert.equal(api.positionOfEcho(ghost()).z, half.z);
assert(until(() => !api.travelling(ghost()), 160));
assert.equal(ghost().lot, park.id);
assert.equal(home().funds, before);
assert.equal(home().memberIds.length, 1);
assert(!s.people[lo]);
check('independent spectral actor, cause-specific repairs, heirloom, street route, pause and reload');
play('recall');
assert(until(() => !api.travelling(ghost()), 180));
assert.equal(ghost().lot, house);
play('teach', liv);
assert(s.people[liv].skills.painting.xp > 0);
assert(!select('teach', liv).ok);
assert(!select('drift', house + ',-2,-2,1').ok);
play('drift', house + ',3.5,8.5,0');
step(19);
assert(!api.travelling(ghost()));
play('release');
assert(!ghost().pilot);
run(52, 'soul', lo, liv);
run(52, 'togetherBeyond', '', liv);
step(50);
assert.equal(view().n.soul, 1);
await load();
assert.equal(past().t['answered.0'], liv);
run(52, 'reborn', 'Tilde', liv);
assert(!ghost());
const baby = home().memberIds.find((id) => s.people[id].lifeStage === 'baby');
assert(baby && baby !== lo);
assert.equal(b(baby).t.origin, lo);
assert(!s.people[baby].skills.painting);
assert(!select('summon', lo).ok);
assert.equal(past().t.reborn, baby);
assert(!choice(52, 'reborn', liv));
check(
  'voluntary mentoring, a family dream with the spirit and one rebirth without an inherited adult account',
);
await reset();
await alone();
assert(game.sim.accident(s.people[lo]));
play('haunt');
s.clock.minutes = 5 * 1440 + 1319;
step(2);
assert(ghost()?.spontaneous);
await load();
play('seance');
step(49);
assert(!ghost());
assert(!b().n.haunt);
check('optional night visits and séance in a haunted house');

await reset();
run(50, 'magic');
const client = take(51, 'medium');
assert(client);
run(51, 'medium', client);
run(51, 'attendHouse');
assert(until(() => lot().id === client, 180));
for (let i = 0; i < 3; i++) {
  run(51, 'echoTrace');
  if (i === 1) {
    step(5);
    await load();
  }
  assert(until(() => b(lo).n.traces === i + 1, 90));
}
const money = home().funds;
run(51, 'assistHome');
assert(until(() => !b(lo).t.medium, 90));
assert(home().funds > money);
assert(b(client).n.cleansed > 5);
assert(!go(51, 'assistHome').ok);
check('paid medium work, three on-site investigations and one payment after helping the host');
