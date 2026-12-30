import { collection, canPerform } from './catalogue';
import { perform } from './rig';
const { route } = collection;
const clamp = (v, n) => Math.max(0, Math.min(v, n));
function hash(key) {
  let n = 7;
  for (let i = 0; i < key.length; i++) n = (Math.imul(n, 31) + key.charCodeAt(i)) | 0;
  return n >>> 0;
}

// Follow the saved game clock. A short action picks from consecutive
// sections of the score, keeping the cooking, serving etc. in order.
// Longer actions repeat middle working beats, never the finish or pickup.
export function phraseAt(scene, elapsed, duration, serial, still = false) {
  const count = scene.clips.length;
  const span = Math.max(0.25, duration || 0.25);
  if (still) return { clip: scene.clips[Math.floor(count * 0.5)], time: 0.5 };
  const n = Math.max(1, Math.min(96, Math.round(span / 2.5)));
  const progress = clamp(elapsed / span, 0.999999) * n;
  const slot = Math.floor(progress);
  let ix;
  if (n >= count) {
    if (slot < 2) ix = slot;
    else if (slot >= n - 2) ix = slot - n + count;
    else {
      const first = 2,
        last = count - 3;
      ix = first + Math.min(last - first, Math.floor(((slot - first) * (count - 4)) / (n - 4)));
    }
  } else {
    const first = Math.floor((count * slot) / n);
    const end = Math.floor((count * (slot + 1)) / n);
    ix = first + (hash(String(serial)) % (end - first));
  }
  return { clip: scene.clips[ix], time: progress - slot };
}
export function eventScene(s, p, a, seat, m) {
  if (!a || a.phase !== 'perform' || a.cancelRequested) return;
  const d = a.data || {};
  if (d.cosy || d.spectator) return;
  const id = a.interactionId;
  if ((id === 'washDishes' || id === 'storeFish') && d.stage === 0) return;
  if (id === 'cookMeal') return d.stage === 1 && route.get('cook.' + d.recipeId);
  if (id === 'eatMeal') {
    if (d.stage !== 1) return;
    const fingerFood = [
      'grilled-cheese',
      'rustic-bread',
      'berry-muffins',
      'apple-pie',
      'buttermilk-scones',
      'celebration-cake',
    ].includes(d.recipeId);
    return route.get('eat.' + (p.lifeStage === 'toddler' ? 'tiny' : fingerFood ? 'handheld' : 'plated'));
  }
  if (id === 'bakeTreat') return route.get('bake.' + d.recipeId);
  if (id === 'chapterTask') {
    if (!d.ready) return;
    if (Number(d.roleIndex) > 0) return route.get('guest.' + d.chapter);
    return route.get('c.' + d.chapter);
  }
  return route.get('i.' + id);
}
export function storyAt(view, s, m, seat, base) {
  const { p, age, still, act: a } = m;
  if (m.lying || m.moving || m.carrying || p.carriedBy || m.pair || base?.relay || view.menu) return;
  const dt = still ? 0 : view.betweenTicks || 0;
  const pose = s.journal?.village?.poses[p.id];
  if (pose?.preview && s.clock.minutes < pose.at + pose.duration) {
    if (!pose.phrase) return;
    const clip = collection.byId.get(pose.phrase);
    if (clip && canPerform(clip.scene, age) && !a)
      return perform(clip, ((s.clock.minutes + dt - pose.at) % 3) / 3, age, seat, still);
  }
  let scene = eventScene(s, p, a, seat, m);
  if (!scene || !canPerform(scene, age)) return;
  const { clip, time } = phraseAt(scene, a.elapsed + dt, a.duration || 1, a.id, still);
  const frame = perform(clip, time, age, seat, still);
  frame.recipe = a.data?.recipeId;
  frame.interaction = a.interactionId;
  return frame;
}
