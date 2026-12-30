import { brace, reach } from './grips';
import { phrases } from './notation';
import { stages } from '../ages';

const rad = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, f) => a + (b - a) * f;
// Hermite tangents go to zero at reversals, planted limbs and written holds.
// This prevents the hand travelling through a bowl or a knee through the floor.
function tangent(p, q) {
  return p * q <= 0 ? 0 : (2 * p * q) / (p + q);
}
function sample(clip, t) {
  const frames = phrases(clip);
  let i = 1;
  while (i < frames.length - 1 && frames[i].at < t) i++;
  const a = frames[i - 1],
    b = frames[i],
    u = frames[Math.max(0, i - 2)],
    v = frames[Math.min(frames.length - 1, i + 1)];
  const before = u.pose.joints,
    left = a.pose.joints,
    right = b.pose.joints,
    after = v.pose.joints;
  if (a.pose === b.pose) return left;
  const width = b.at - a.at;
  const f = clamp((t - a.at) / width, 0, 1),
    smooth = f * f * (3 - 2 * f);
  const enter = (width / (a.at - u.at || width)) * f * (1 - f) * (1 - f);
  const leave = (width / (v.at - b.at || width)) * (f - 1) * f * f;
  const values = [];
  for (let k = 0; k < left.length; k++) {
    const delta = right[k] - left[k];
    values.push(
      delta
        ? left[k] +
            smooth * delta +
            enter * tangent(left[k] - before[k], delta) +
            leave * tangent(delta, after[k] - right[k])
        : left[k],
    );
  }
  return values;
}

// Two articulated links. Solve for a relaxed elbow outside the ribcage,
// rotating it inwards when a wrist crosses the body. Projected elbow depth
// shrinks at a straight reach. A toddler cannot reach as far as a grown-up.
function arm(side, shoulderX, shoulderY, tx, ty, scale, turn) {
  const dx = (tx - side * 6) * scale,
    dy = (ty + 15) * scale;
  const d = Math.hypot(dx, dy) || 0.01;
  const radius = 7.65 * scale;
  const reach = Math.min(d, radius * 2);
  const x = shoulderX + (dx * reach) / d,
    y = shoulderY + (dy * reach) / d;
  const hinge = Math.sqrt(Math.max(0, radius * radius - reach * reach * 0.25));
  const out = clamp((side * dx + 5) / 12, 0, 1);
  // Keep the outside of the joint on the same side as the wrist passes the head.
  const normal = side * hinge * (0.44 + 0.23 * out);
  const ex = (x + shoulderX) * 0.5 + normal * (0.5 - (dy / d) * 0.36) + turn * 0.18;
  const ey = (y + shoulderY) * 0.5 + hinge * (0.34 + 0.44 * out);
  return { sx: shoulderX, sy: shoulderY, ex, ey, x, y };
}
const scaleAtAge = {
  baby: 0.71,
  toddler: 0.78,
  child: 0.84,
  preteen: 0.89,
  teen: 0.95,
  youngAdult: 1,
  adult: 1,
  elder: 0.94,
};
const effort = {
  baby: 0.87,
  toddler: 1.15,
  child: 1.08,
  preteen: 1.02,
  teen: 0.94,
  youngAdult: 1.04,
  adult: 1,
  elder: 0.78,
};
export function perform(clip, time, age = 'adult', seated = false, still = false) {
  const t = still ? 0.5 : clamp(time, 0, 1);
  const stage = stages[age] || stages.adult;
  const baby = age === 'baby';
  const scale = scaleAtAge[age] || 1;
  const power = effort[age] || 1;
  const seat = seated || baby;
  const [x, y, l, h, sway, down, tip, turn, head, nod, rf, lf, lift, twist] = sample(clip, t);
  const foot = seat ? 0 : (rf - lf) * 0.5;
  const bend = (seat ? 0.28 : 1) * down * power;
  const hop = seat ? 0 : lift * power;
  const tilt = tip * rad * (seat ? 0.78 : power);
  const hipX = sway * (seat ? 0.4 : 1),
    hipY = (seat ? 1.5 : 0) - hop + bend;
  const waist = stage.lift * 0.62;
  const shoulderY = -15 + waist;
  const spacing = 6 * stage.shoulders;
  const [lx, ly] = brace(clip, t, l, h);
  const left = arm(-1, -spacing + turn * 0.28, shoulderY, lx, ly, scale, turn);
  const [rx, ry, angle] = reach(clip, t, x, y, twist, left, scale);
  const right = arm(1, spacing + turn * 0.28, shoulderY, rx, ry, scale, turn);
  return {
    clip,
    bite: clamp((-y - 15) * 0.25, 0, 1) * clamp((8 - Math.abs(x)) * 0.22, 0, 1),
    t,
    age,
    seat,
    still,
    baby,
    scale,
    power,
    right,
    left,
    x: right.x,
    y: right.y,
    l: left.x,
    h: left.y,
    tilt,
    turn,
    hipX,
    hipY,
    waist,
    hop,
    bend,
    down,
    head,
    nod,
    twist: angle,
    foot,
    rf,
    lf,
    scene: -2,
    verb: 'gesture',
    prop: 'none',
    story: true,
  };
}
