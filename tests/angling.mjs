import assert from 'node:assert/strict';
import { game, s, lo, ok, step, load, until } from './lib/life.mjs';

const park = Object.values(s.lots).find((l) => l.name === 'Lakeside Park');
const pond = Object.values(park.objects).find((o) => o.defId === 'garden-pond-fishing');
assert(pond, 'Missing pond');
const person = s.people[lo];
person.career = null;
person.skills.fishing = { level: 8, xp: 0 };
ok(game.travel([lo], park.id));
until(() => s.activeLotId === park.id, 240);
const item = game
  .options(lo, { kind: 'object', objectId: pond.id })
  .find((o) => o.interactionId === 'fishVenue');
assert(item && item.enabled !== false, JSON.stringify(item));
ok(game.queue(lo, item));
until(() => person.queue[0]?.interactionId === 'fishVenue' && person.queue[0].phase === 'perform', 90);
assert.equal(person.queue[0].data.useObj, pond.id);
console.log('PASS', pond.x, pond.z, person.location.x, person.location.z);
await load();
step(62);
assert(Object.values(s.items).some((i) => i.kind === 'fish' && i.lotId === park.id));
console.log('PASS at the water, reload & catch');
