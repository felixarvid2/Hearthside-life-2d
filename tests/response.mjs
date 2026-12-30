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
const oven = () => Object.values(lot().objects).find((o) => /stove|oven/.test(o.defId));
const actor = () => s.people[lo];
const here = () => s.lots[home().homeLotId];
const fire = () => api.incident(s, here().id);
const on = (k, id = '') => run(27, k, id);
const start = () => api.ignite({ s, events: game.events, db, sim: game.sim }, actor(), here(), oven().id);
const watch = () => {
  const obj = Object.values(here().objects).find((o) => /tv-/.test(o.defId) && !/stand/.test(o.defId));
  return game.sim.queue(lo, {
    interactionId: 'watchTv',
    target: { kind: 'object', objectId: obj.id, slotId: null },
    source: 'player',
  });
};
const cook = () => {
  const obj = Object.values(here().objects).find((o) => /fridge/.test(o.defId));
  return game.sim.queue(lo, {
    interactionId: 'cookMeal',
    target: { kind: 'object', objectId: obj.id, slotId: null },
    source: 'player',
  });
};
const wall = (l, level, x, z) => {
  const template = Object.values(l.walls)[0];
  for (const [d, dx, dz] of [
    ['h', 0, 0],
    ['h', 0, 1],
    ['v', 0, 0],
    ['v', 1, 0],
  ]) {
    const id = level + ':' + d + ':' + (x + dx) + ':' + (z + dz);
    l.walls[id] = { ...template, id, dir: d, x: x + dx, z: z + dz, level };
  }
  game.sim.onLotChanged(l.id);
};
const lock = (level = 0, x = 3, z = 16) => {
  const l = here();
  if (level >= l.levels) l.levels = level + 1;
  const q = s.people[liv];
  Object.assign(q.location, { x: x + 0.5, z: z + 0.5, level });
  q.queue = [];
  l.floors[level + ':' + x + ':' + z] = Object.values(l.floors)[0];
  wall(l, level, x, z);
};

actor().needs.hunger = 5;
on('hazard');
b().n.cooks = 14;
ok(cook());
assert(until(() => !!fire(), 60));
assert.equal(fire().source, oven().id);
assert.deepEqual(Object.keys(fire().people).sort(), [lo, liv].sort());
const meal = actor().queue[0];
assert.equal(meal.interactionId, 'eatMeal');
on('extinguish');
assert(until(() => fire()?.people[lo]?.since !== undefined));
const originalHeat = fire().fires[oven().id].heat;
const loc = actor().location;
assert(Math.hypot(loc.x - oven().x, loc.z - oven().z) < 3);
step(1.75);
assert(fire().fires[oven().id].heat < originalHeat);
await load();
assert(until(() => !fire(), 30));
assert(!oven().condition.broken);
assert(!Object.keys(square().responders ?? {}).length);
assert.equal(b().n.safeCount, 2);
assert.equal(actor().queue[0].id, meal.id);
assert(until(() => actor().needs.hunger > 98, 60));
check('fire starts from actual hob, suppressed in reach, then resume queued meal without another order');
await reset();
actor().needs.fun = 3;
ok(watch());
step(8);
const watching = actor().queue[0];
assert.equal(actor().location.posture, 'seated');
const spent = watching.elapsed;
on('drill');
step(1);
assert.notEqual(actor().location.posture, 'seated');
await load();
assert.equal(actor().queue[0].data.pausedMinutes, spent);
assert(until(() => !fire()));
assert(b().n.drilled);
assert.notEqual(actor().location.x, s.people[liv].location.x);
assert(until(() => actor().queue[0]?.phase === 'perform', 20));
assert.equal(actor().queue[0].id, watching.id);
assert.equal(actor().location.posture, 'seated');
assert(actor().queue[0].elapsed >= spent);
check('drill releases the seat, resumes watching at the same progress after a load');
await reset();
ok(game.sim.welcomeBaby(lo, 'Rami', 'girl'));
ok(act('pet', 'Luna', 2, 3));
const baby = home().memberIds[2];
on('drill');
assert(until(() => s.people[baby].carriedBy === lo, 20));
await load();
const child = () => s.people[baby];
assert.equal(child().carriedBy, lo);
step(0.5);
assert.equal(child().location.x, actor().location.x);
assert.equal(child().location.level, actor().location.level);
assert(until(() => !fire(), 39));
assert(!child().carriedBy);
assert.equal(b().n.safeCount, 3);
assert.equal(b().n.rescued, 1);
assert(b().t.report.includes('🐾 1 / 1'));
assert.equal(
  new Set(home().memberIds.map((id) => JSON.stringify([s.people[id].location.x, s.people[id].location.z])))
    .size,
  3,
);
check('adult fetches and carries baby, dog runs to a separate assembly point, all counted on arrival');
await reset();
start();
const cost = home().funds;
on('rescue');
assert(fire());
assert.equal(home().funds, cost - 2500);
assert(!go(27, 'rescue').ok);
assert(until(() => fire()?.team, 20));
const team = fire().team;
const runOut = () => api.passageFor(s, team);
assert(runOut().id.startsWith('brigade:'));
assert.equal(runOut().to, here().id);
assert(runOut().stops.some((o) => o.by === 7));
const base = runOut().from;
assert.equal(fire().response, undefined);
await load();
assert.equal(runOut().from, base);
assert(until(() => fire()?.people[team]?.mode === 'fight', 50));
assert.equal(s.people[team].location.lotId, here().id);
assert(fire().response > fire().call);
step(1.5);
await load();
assert(until(() => !fire(), 120));
assert(b().n.burnt > 0);
const broken = Object.values(here().objects).filter((o) => b().n['char.' + o.id] && o.condition.broken);
assert.equal(broken.length, b().n.burnt);
assert(until(runOut, 15));
const dest = runOut().to;
assert.equal(runOut().from, here().id);
assert.equal(dest, familyBase());
function familyBase() {
  return s.households[s.people[team].householdId].homeLotId;
}
assert(until(() => !square().responders?.[team], 90));
assert.equal(s.people[team].location.lotId, dest);
const price = choice(27, 'replace').cost,
  previous = home().funds;
on('replace');
assert.equal(previous - home().funds, price * 100);
assert(!broken[0].condition.broken);
check(
  'dispatch and return over the street network, separate repair costs, no instant response or double charge',
);
await reset();
start();
step(27);
assert(Object.keys(fire().fires).length > 4);
assert(until(() => !fire(), 160));
assert(b().n.burnt > 4);
check('unchecked kitchen fire spreads beyond the old furniture cap before automatic intervention');
await reset();
lock(1, 7, 10);
on('drill');
assert(until(() => !fire(), 45));
assert(b().t.report.includes('Liv'));
assert.equal(b().n.safeCount, 1);
start();
const trapped = () => fire()?.people[liv];
assert(until(() => !!trapped()?.ladder, 40));
assert.equal(trapped().mode, 'descend');
assert.equal(trapped().ladder.from.level, 1);
assert.equal(trapped().ladder.to.level, 0);
assert(s.people[liv].location.level === 1);
assert(until(() => trapped()?.ladder?.began > 0, 30));
step(0.75);
assert(s.people[liv].location.rise > 0);
const height = s.people[liv].location.rise;
await load();
assert.equal(s.people[liv].location.rise, height);
assert(until(() => !fire(), 160));
assert.equal(s.people[liv].location.level, 0);
assert.equal(b().n.safeCount, 2);
assert.equal(b().n.rescued, 1);
check(
  'blocked upstairs exit reported in drill, responder sets up ladder on correct side, reload mid-descent',
);
await reset();
on('hazard');
on('alarm');
on('sprinklers');
start();
assert(fire().automatic);
assert(until(() => !!fire()?.dampened, 12));
assert(until(() => !fire()));
assert.equal(b().n.burnt, 0);
assert(b().n.water > 0);
assert(!oven().condition.broken);
check('installed detection and kitchen sprinkler limit the fire and use water');
await reset();
const seal = () => {
  const l = here();
  l.fences = {};
  for (let x = 0; x < l.width; x++) {
    let z = l.depth;
    const k = '0:h:' + x + ':' + z;
    l.fences[k] = { id: 'test' + x, x, z, dir: 'h', level: 0, defId: 'picket-white' };
  }
  game.sim.nav.invalidate(l.id);
};

seal();
start();
on('rescue');
assert(until(() => !!fire()?.team, 20));
const brigade = fire().team;
assert(api.passageFor(s, brigade).outside);
assert(until(() => !!square().responders[brigade].gate, 35));
const crossing = api.passageFor(s, brigade);
assert(crossing.stops.at(-2).height > 3);
await load();
assert(api.passageFor(s, brigade));
assert(until(() => fire()?.response, 15));
assert(until(() => !fire(), 115));
assert.equal(b().n.safeCount, 2);
assert(until(() => !!square().responders?.[brigade]?.returning, 12));
assert(api.passageFor(s, brigade).stops.some((q) => q.height > 3));
assert(until(() => !square().responders?.[brigade], 90));
assert.equal(Object.keys(here().fences).length, here().width);
const park = Object.values(s.lots).find((o) => o.venueType === 'park');
assert(!game.travel([lo], park.id).ok);
check('single-use ladder at sealed gate carries responder in and out and never grants public access');
