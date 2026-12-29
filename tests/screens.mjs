import assert from 'node:assert/strict';
import { build } from 'esbuild';
import bake from '../pixel/bake.cjs';

const bundle = await build({
  stdin: {
    contents: `export {content} from './src/content/index'
export {GameCore} from './src/game/GameCore'
export {setStageBodyAvailability} from './src/characters/creator'
export {offeredInteractionIds} from './src/content/capabilities'
export {defWantsScreen, screenFor} from './src/content/screens'
export {programmes, screenContent} from './src/content/programmes'
export {broadcasts} from './pixel/screens'`,
    resolveDir: process.cwd(),
  },
  bundle: true, format: 'cjs', platform: 'node', write: false,
});
const mod = {};
Function('module', bundle.outputFiles[0].text)(mod);
const { content, GameCore, setStageBodyAvailability, offeredInteractionIds,
  defWantsScreen, screenFor, programmes, screenContent, broadcasts } = mod.exports;
setStageBodyAvailability(() => true);
const db = content(), layers = bake.seatLayers(db);
let seats = 0, slots = 0, screens = 0;
for (const d of Object.values(db.objects)) {
  const seated = d.slots.filter(s => s.posture === 'seated');
  if (seated.length) seats++;
  for (const slot of seated) {
    slots++;
    const views = layers[d.id === 'sun-lounger' ? 'chair-deck' : d.id]?.[slot.id];
    assert.equal(views?.length, 4, d.id);
    for (const runs of views) assert.equal(runs.length % 3, 0);
  }
  if (!defWantsScreen(d)) continue;
  screens++;
  assert(screenFor(d.id), d.id);
  const actions = offeredInteractionIds(d);
  assert(actions.some(id => programmes(id).length), d.id);
  if (d.tags.includes('computer') && !d.tags.includes('arcade')) assert(actions.includes('streamVideo'), d.id);
  for (const id of actions.filter(k => !/^(repair|service|call|clean)/.test(k))) {
    assert(screenContent({interactionId:id, data:{}}), d.id + ':' + id);
  }
}
console.log('PASS', seats, 'models,', slots, 'seated slots in four views,', screens, 'screen models');

const game = new GameCore({content:db, saves:null});
const ok = r => assert(r.ok, r.reason);
ok(game.startNewGame('create', game.premadeHouseholds().find(h => h.name === 'Berg'), 556));
const state = () => game.state();
const lot = () => state().lots[state().activeLotId];
const [a,b] = state().households[state().activeHouseholdId].memberIds;
const person = id => state().people[id];
const head = id => person(id).queue[0];
state().settings.autonomy = false;
state().clock.minutes = 1080;
person(a).career = null;
const tv = Object.values(lot().objects).find(o => o.defId === 'tv-flatscreen');
const pick = { kind:'object', objectId:tv.id };
const watch = (id, programme) => {
  const option = game.options(id, pick).find(o=>o.interactionId==='watchTv');
  assert(option?.enabled, option?.reason);
  return game.queue(id, {...option, token:{...option.token, data:{programme}}});
};
const playing = id => {
  for (let i=0; i<200 && head(id)?.phase!=='perform'; i++) game.advanceTicks(1);
  assert.equal(head(id)?.phase,'perform',JSON.stringify(state().feed.slice(-2)));
  assert.equal(person(id).location.posture,'seated');
};
const channel = () => broadcasts(state(),lot()).get(tv.id)?.content;
assert.equal(watch(a,'race').ok,false);
ok(watch(a,'reef'));
assert.equal(channel(),undefined);
playing(a);
assert.equal(channel(),'reef');
ok(watch(b,'forecast'));
playing(b);
assert.notEqual(head(a).data.seatSlot,head(b).data.seatSlot);
assert.equal(head(a).data.programme,'forecast');
assert.equal(channel(),'forecast');
const original = head(a).id, elapsed = head(a).elapsed;
ok(watch(a,'match'));
assert.equal(channel(),'match');
assert.equal(head(b).data.programme,'match');
assert.equal(head(a).id,original);
assert.equal(head(a).elapsed,elapsed);
assert.equal(person(a).queue.length,1);
ok(await game.importWorld(game.exportWorld()));
assert.equal(channel(),'match');
game.cancel(a,head(a).id);
game.advanceTicks(10);
assert.equal(channel(),'match');
game.cancel(b,head(b).id);
game.advanceTicks(10);
assert.equal(channel(),undefined);
console.log('PASS shared viewing, in-place changes, wrong programme rejected, save/load, stop');
