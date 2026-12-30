import { poseOf, localToWorld, worldToLocal } from '../src/world/free/pose';

// Pillow and cover are projected with the bed so the heads stay on the
// mattress at every camera angle, even on a raised or mirrored platform.
export function tuckIn(v, p, t, act, fig, scale) {
  const obj = v.lot.objects[act?.data?.useObj],
    def = obj && v.content.objects[obj.defId];
  if (!def || (!act.data.cosy && !def.id.startsWith('bed-'))) return;
  const fp = def.footprint,
    pose = poseOf(obj, fp);
  const slot = def.slots.find((a) => a.id === act.data.useSlot && a.kind === 'sleep');
  if (!slot) return;
  const origin = worldToLocal(pose, fp, t),
    sides = def.slots.filter((a) => a.kind === 'sleep');
  const half = sides.length === 2,
    side = origin.x < fp.w / 2 ? -1 : 1;
  const privacy = act.data.cosy && act.data.ready && ['adult', 'youngAdult', 'elder'].includes(p.lifeStage);
  const quiet = v.opts.reducedMotion;
  const breath = quiet ? 0 : Math.sin(v.clock * 1.7 + side) * 0.018;
  const age = Math.min(1.05, Math.max(0.65, scale)),
    width = fp.w / (half ? 2 : 1);
  const x = half ? fp.w * 0.5 + side * width * 0.49 : fp.w * 0.5;
  const y = (t.rise || 0) + slot.height * pose.sy + pose.lift;
  const at = (u, d, h = 0) => {
    const q = localToWorld(pose, fp, u, d);
    return v.project(q.x, q.z, y + h);
  };
  const rectangle = (l, r, b, f, height, color, border) => {
    v.poly([at(l, b, height), at(r, b, height), at(r, f, height), at(l, f, height)], color, border);
  };
  if (privacy) {
    const center = at(origin.x, origin.z, 0.26);
    // Use an opaque, animated patchwork instead of drawing either person.
    if (!act.data.roleIndex) screen(v, act, at, fp, quiet);
    return { x: center[0], y: center[1], private: true };
  }
  const spread = width * 0.47;
  const z = origin.z;
  rectangle(x - spread, x + spread, z - 0.34, z + 0.36, 0.048, '#fff3d4', '#945544');
  const lean = 0;
  const [cx, cy] = at(x - side * lean, z + 0.02, 0.21 + breath);
  const [lx] = at(x + 0.5, z),
    [rx] = at(x - 0.5, z);
  const g = v.ctx,
    k = Math.min(1, age, pose.sx * width * 1.06, pose.sz);
  g.save();
  g.translate(Math.round(cx), Math.round(cy));
  g.scale(Math.sign((rx - lx) * side || 1) * k, k);
  g.rotate(0.12 + breath);
  g.drawImage(fig, 0, 0, 40, 37, -20, -22, 40, 37);
  g.restore();
  const start = z + 0.23,
    foot = Math.min(fp.d - 0.05, start + 1.35 * age);
  const quilt = obj.dyes?.body || '#b94b49';
  const top = 0.18 + breath;
  const left = x - width * 0.493,
    right = x + width * 0.493;
  // The turned edge sits above the pyjama collar.
  rectangle(left, right, start, foot, top, quilt, '#823947');
  rectangle(left + 0.02, right - 0.02, start, start + 0.11, top + 0.018, '#ffecce');
  for (let n = 0; n < 3; n++) {
    const u = x + (n - 1) * width * 0.28;
    rectangle(u - 0.035, u + 0.035, start + 0.21, foot - 0.06, top + 0.006, '#e68469');
  }
  return { x: cx, y: cy };
}

const heart = [
  '..aa..aa..',
  '.abbabbba.',
  'abcbbbbbba',
  'acbbbbbbba',
  'abbbbbbbba',
  '.abbbbbba.',
  '..abbbba..',
  '...abba...',
  '....aa....',
];
function emblem(v, x, y, z, bright) {
  const colors = { a: '#733146', b: bright ? '#ff6485' : '#ffd7af', c: '#fff1d2' };
  for (let j = 0; j < heart.length; j++)
    for (let i = 0; i < heart[j].length; i++) {
      const col = colors[heart[j][i]];
      if (col) v.box(Math.round(x + (i - 5) * z), Math.round(y + (j - 4) * z), z, z, col);
    }
}
const colors = [
  '#86446a',
  '#bb5282',
  '#dd7998',
  '#efa3ac',
  '#e9a1a1',
  '#c55a79',
  '#924574',
  '#735179',
  '#654c74',
  '#77608d',
  '#9f6b94',
  '#cb7396',
];
function screen(v, act, at, fp, quiet) {
  const points = [
    at(0.11, 0.12, 0.19),
    at(fp.w - 0.11, 0.12, 0.19),
    at(0.11, fp.d - 0.14, 0.19),
    at(fp.w - 0.11, fp.d - 0.14, 0.19),
  ];
  const [cx, cy] = at(fp.w * 0.5, fp.d * 0.5, 0.34);
  const tick = quiet ? 0 : v.clock;
  const size = 5,
    cols = Math.ceil(
      Math.max(54, Math.max(...points.map((p) => p[0])) - Math.min(...points.map((p) => p[0])) - 6) / size,
    );
  const rows = Math.ceil(
    Math.max(31, Math.max(...points.map((p) => p[1])) - Math.min(...points.map((p) => p[1])) + 5) / size,
  );
  const w = cols * size,
    h = rows * size;
  const x = Math.round(cx - w * 0.5),
    y = Math.round(cy - h * 0.5 - 5);
  // Opaque all the way to the corners, in the floor's coordinate frame.
  v.box(x - 2, y - 2, w + 4, h + 5, '#5b3045');
  v.box(x - 1, y - 1, w + 2, h + 2, '#ffe2b6');
  const frame = Math.floor(tick * 6);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const k = (i * Math.PI) / cols + j * 0.73;
      const stripe = Math.round(
        3 * Math.sin(k * 2 + frame * 0.43) + 1.55 * Math.cos((i - j) * 0.76 - frame * 0.36),
      );
      const shade = (((i * 59 + j * 83 + ((i * j) % 7) * 7) % 5) + 12 + stripe) % colors.length;
      v.box(x + i * size, y + j * size, size, size, colors[shade]);
    }
  if (v.opts.actionProgress && act.duration) {
    const len = Math.max(0, Math.min(w, Math.round((w * act.elapsed) / act.duration)));
    v.box(x, y + h - 2, w, 2, '#733146');
    v.box(x, y + h - 2, len, 2, '#ffdea2');
  }
  v.hits.push({
    p: { kind: 'object', objectId: act.data.useObj },
    test: (i, j) => i >= x && i <= x + w && j >= y && j <= y + h,
  });
  const pulse = quiet ? 2 : Math.sin(tick * 4) > 0.6 ? 3 : 2;
  emblem(v, Math.round(cx), y + h * 0.51, pulse, true);
  for (let k = 0; k < 4; k++) {
    const t = quiet ? (k + 0.4) / 4 : (tick * 0.49 + k * 0.25) % 1;
    const sign = k % 2 ? -1 : 1;
    const u = cx + sign * w * (0.15 + 0.24 * t) + Math.round(Math.sin(t * 7 + k * 1.6) * 3);
    const z = y + h * 0.15 - (h * 0.35 + 13) * t;
    if (t < 0.78) emblem(v, u, z, 1, k < 2);
    else {
      const offset = 1 + Math.round((t - 0.78) * 14);
      for (const a of [-1, 1]) {
        v.box(Math.round(u) + offset * a, Math.round(z), 2, 1, '#ffecbb');
        v.box(Math.round(u), Math.round(z) + offset * a, 1, 2, '#fffada');
      }
    }
  }
}
