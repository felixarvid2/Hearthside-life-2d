import { poseOf } from '../../src/world/free/pose';

// A hand can be nearer the camera than the counter, even when its owner
// stands behind it. Retain the actual projected contact and paint an arm
// pass after the relevant piece of furniture in the same depth queue.
export function workSurface(v, p, loc) {
  const a = p.queue[0];
  if (!a || a.phase !== 'perform' || loc.posture === 'walking') return;
  const d = a.data;
  let id;
  if (a.interactionId === 'cookMeal' && d.stage === 1) id = d.stoveObj;
  else if (
    ['bakeTreat', 'grillFood', 'makeCoffee', 'makeToast', 'blendSmoothie', 'microwaveMeal'].includes(
      a.interactionId,
    )
  )
    id = a.target.objectId;
  if (a.interactionId === 'washHands') id = a.target.objectId;
  if (a.interactionId === 'washDishes' && d.stage === 1) id = d.washObj;
  const meal =
    a.interactionId === 'eatMeal' && d.stage === 1 && Number.isFinite(d.dishX) && Number.isFinite(d.dishZ);
  if (meal) id = d.diningTable;
  const pond = a.interactionId === 'fishPond' || a.interactionId === 'fishVenue';
  if (pond) id = d.useObj || a.target.objectId;
  if (!id) return;
  const o = v.lot.objects[id],
    def = o && v.content.objects[o.defId];
  if (!o || !def || o.level !== loc.level) return;
  const c = poseOf(o, def.footprint);
  const [x, y] = meal
    ? v.project(d.dishX, d.dishZ, c.lift + c.sy * (def.surfaceHeight || 0.78))
    : v.project(c.x, c.z, c.lift + c.sy * (pond ? 0.25 : 1.03));
  const depth = v.project(c.x, c.z)[1] + (o.supportId ? 13 : 0);
  return { x, y, meal, pond, depth, paint: null };
}

// Retarget an authored gesture to the use side of a rotated surface.
// Solve in actor space so the hand still follows a pan despite torso tilt.
const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
export function workAt(m, target) {
  const { x, y } = target;
  if (target.pond) {
    const px = x - Math.round(m.hipX),
      py = y - Math.round(m.hipY) + 9;
    m.pond = {
      x: px * Math.cos(m.tilt) + py * Math.sin(m.tilt),
      y: py * Math.cos(m.tilt) - px * Math.sin(m.tilt) - 9,
    };
    return m;
  }
  const dir = Math.sign(x) || 1;
  const spread = clamp(Math.abs(x), 13, 18);
  m.target = target;
  m.hipX += dir * 1.8;
  m.tilt += dir * 0.06;
  const cs = Math.cos(m.tilt),
    sn = Math.sin(m.tilt);
  const weight = Math.min(1, m.t * 9, (1 - m.t) * 9);
  const lift = target.meal ? clamp(-y - 1, 8, 27) : clamp(-y - 3, 13, 31);
  const px = spread * dir - m.hipX,
    py = -lift - m.hipY + 9;
  const ax = px * cs + py * sn,
    ay = -9 + py * cs - px * sn;
  const pan = m.clip.left === 'pan' || m.clip.left === 'wok';
  function redirect(hand, side) {
    const centre = side === 1 ? 6 : -5;
    const near = side === 1 ? 3 : pan ? -9 : -3;
    const dx = ax + near + (hand.x - centre) * 0.72;
    const dy = ay + (hand.y + 12) * 0.65;
    const item = side === 1 ? m.clip.right : m.clip.left;
    const amount = weight * (item === '-' ? 0.5 : 1) * (target.meal && side === 1 ? 1 - m.bite : 1);
    hand.x += amount * (dx - hand.x);
    hand.y += amount * (dy - hand.y);
    hand.sx = hand.sx * 0.63 + dir * 3;
    hand.sy -= 1.5;
    const vx = hand.x - hand.sx,
      vy = hand.y - hand.sy;
    const reach = Math.min(1, (side === 1 ? 21 : 19) / Math.max(1, Math.hypot(vx, vy)));
    hand.x = hand.sx + vx * reach;
    hand.y = hand.sy + vy * reach;
    hand.ex = hand.sx + vx * 0.49 * reach + side * 2;
    hand.ey = hand.sy + vy * 0.47 * reach + Math.max(1, 5 - Math.hypot(vx, vy) * 0.17);
  }
  redirect(m.left, -1);
  redirect(m.right, 1);
  m.l = m.left.x;
  m.h = m.left.y;
  m.x = m.right.x;
  m.y = m.right.y;
  return m;
}
