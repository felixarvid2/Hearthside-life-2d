// Check the movements without relying on titles, props, palettes or camera changes.
// Each phrase must have its own pose path even with time, holds and mirroring removed.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const bundle = await build({
  stdin: {
    contents: `
 export * from './pixel/stories/catalogue'
 export * from './pixel/stories/notation'
 export * from './pixel/stories/rig'
 export * from './pixel/stories/director'
 export * from './pixel/stories/props'
 export {content} from './src/content'
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  write: false,
});
const c = {};
Function('module', bundle.outputFiles[0].text)(c);
const { collection, phrases, perform, tools, effects, ageOrder, canPerform, storyAt, phraseAt, content } =
  c.exports;
const db = content(),
  { all, books, scenes } = collection;
const poses = new Map(),
  sampled = new Map();
const unique = (map, key, id) => {
  assert(!map.has(key), id + ' duplicates the movement of ' + map.get(key));
  map.set(key, id);
};
assert(all.length >= 100);
for (const book of books) {
  assert.equal(book.scenes.length, 10, book.id);
  for (const scene of book.scenes) {
    assert.equal(scene.clips.length, 10, scene.id);
    assert(
      ageOrder.some((age) => canPerform(scene, age)),
      scene.id,
    );
    for (const language of ['sv', 'en']) {
      assert.equal(new Set(scene.clips.map((q) => q[language])).size, 10, scene.id);
    }
  }
}
for (const [i, clip] of all.entries()) {
  assert.equal(clip.number, i + 1);
  assert.equal(clip, collection.byId.get(clip.id));
  for (const tool of [clip.left, clip.right])
    if (tool !== '-') assert.equal(typeof tools[tool], 'function', tool + ' ' + clip.id);
  if (clip.fx) assert.equal(typeof effects[clip.fx], 'function', clip.fx + ' ' + clip.id);
  const keys = phrases(clip)
    .slice(1, -1)
    .map((z) => z.pose.key.slice(0, 2))
    .filter((k, i, set) => !i || set[i - 1] !== k);
  assert(keys.length >= 3, clip.id);
  unique(poses, [keys.join(''), keys.map((x) => x[1] + x[0]).join('')].sort()[0], clip.id);
  const profile = [];
  const age =
    ageOrder.find((a) => a === 'adult' && canPerform(clip.scene, a)) ||
    ageOrder.find((a) => canPerform(clip.scene, a));
  const seat = clip.scene.flags.includes('S');
  for (let j = 0; j <= 32; j++) {
    const q = perform(clip, j / 32, age, seat);
    const row = [q.l, q.h, q.x, q.y, q.head, q.nod, q.hipX, q.hipY, q.tilt * 20, q.foot].map(Math.round);
    assert(row.every(Number.isFinite), clip.id);
    if (seat) assert(q.hop === 0 && q.foot === 0);
    for (const arm of [q.left, q.right]) {
      assert(Math.hypot(arm.x - arm.sx, arm.y - arm.sy) < 15.31, clip.id);
      assert([arm.ex, arm.ey].every(Number.isFinite));
    }
    profile.push(row.join(','));
  }
  assert(new Set(profile).size >= 9, clip.id);
  unique(sampled, profile.join('|'), clip.id);
  assert.deepEqual(perform(clip, 0, age, seat, true), perform(clip, 0.8, age, seat, true));
  assert.deepEqual(profile[0], profile.at(-1), clip.id);
}
console.log(
  'PASS',
  all.length,
  'individually scored and sampled movements, distinct even without props or timing variants',
);
function forRule(rule, scene) {
  let [method, ...suffix] = rule.split('.');
  const key = suffix.join('.');
  const a = { id: 'a', phase: 'perform', duration: 25, elapsed: 0, data: {}, target: { kind: 'self' } };
  if (method === 'cook' || method === 'bake') {
    assert(db.recipes[key], rule);
    a.data = { recipeId: key, stage: 1 };
    a.interactionId = method === 'bake' ? 'bakeTreat' : 'cookMeal';
  } else if (method === 'eat') {
    a.interactionId = 'eatMeal';
    a.data = { stage: 1, recipeId: key === 'handheld' ? 'grilled-cheese' : 'spaghetti' };
  } else if (method === 'i') {
    assert(db.interactions[key] || db.socials?.[key], rule);
    a.interactionId = key;
  } else if (['c', 'guest'].includes(method)) {
    a.interactionId = 'chapterTask';
    a.data = { chapter: key, roleIndex: Number(method === 'guest'), ready: true };
  } else throw Error('Untested dispatch ' + rule);
  return a;
}
const s = { clock: { minutes: 0 }, journal: { village: { poses: {} } } };
const seen = new Set();
for (const scene of scenes) {
  const valid = ageOrder.filter((a) => canPerform(scene, a));
  const p = { id: 'per_1', lifeStage: valid.at(-1), needs: { energy: 70 } };
  const seat = scene.flags.includes('S');
  for (const trigger of scene.rules) {
    const a = forRule(trigger, scene);
    const m = { p, age: p.lifeStage, act: a, now: 0, still: false };
    for (let i = 0; i < 10; i++) {
      a.elapsed = i * 2.5 + 1;
      const frame = storyAt({}, s, m, seat);
      assert(frame && frame.clip === scene.clips[i], trigger + ' beat ' + i);
      seen.add(frame.clip.id);
    }
    for (const age of ageOrder) {
      const frame = storyAt({}, s, { ...m, age }, seat);
      assert.equal(!!frame, valid.includes(age), trigger + ' ' + age);
    }
    assert(!storyAt({}, s, { ...m, moving: true }, seat));
    assert(!storyAt({}, s, { ...m, lying: true }, seat));
    a.data.cosy = true;
    assert(!storyAt({}, s, m, seat));
  }
  const short = new Set();
  for (let n = 0; n < 100; n++) short.add(phraseAt(scene, 0.75, 2, 'act_' + n).clip.id);
  assert.equal(short.size, 10, scene.id);
}
assert.equal(seen.size, all.length);
console.log(
  'PASS',
  scenes.length,
  'automatic situations, all dispatch rules, age gates, privacy, smooth returns and reduced motion',
);
