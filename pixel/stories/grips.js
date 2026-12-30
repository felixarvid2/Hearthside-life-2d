// Hand-to-hand contacts are specified at the working end of a tool, never
// at the centre of its bounding box. Keep targets independent of frame rate.
const surfaces = {
  dirty: [0, -3, 6],
  meal: [0, -4, 5],
  cup: [0, -7, 3],
  glass: [0, -9, 3],
  tin: [0, -8, 3],
  box: [0, -5, 5],
  bowl: [0, -5, 4],
  pot: [0, -6, 5],
  pan: [10, -2, 5],
  wok: [10, -3, 5],
  plate: [0, -3, 5],
  tray: [0, -3, 6],
  roast: [0, -8, 4],
  toast: [0, -5, 4],
  bread: [0, -5, 4],
  dough: [0, -5, 4],
  fish: [0, -5, 4],
  pepper: [0, -6, 2],
  carrot: [0, -4, 2],
  lemon: [0, -5, 2],
  leek: [0, -6, 2],
  stack: [0, -9, 4],
  pie: [0, -6, 4],
};
// Rest angle, working radius, permanent contact and axial range for a stroke.
const tips = {
  sponge: [-2, 0, true, 3],
  spatula: [-10, -8, false, 2],
  whisk: [-3, 7, true, 2],
  spoon: [-5, 6, false, 4],
  ladle: [-6, 5, false, 3],
  turner: [-10, -8, false, 2],
  tongs: [-9, -5, false, 3],
  knife: [-10, -3, false, 2],
  peeler: [-8, -6, true, 4],
  brush: [-5, -8, false, 2],
  probe: [-4, 7, false, 1],
  fork: [-7, -9, false, 2],
  sticks: [-6, 6, false, 3],
  grater: [0, -4, true, 2],
};
const vessel = new Set(['bowl', 'pot', 'tray', 'pan', 'plate', 'wok', 'stack', 'roast', 'pie']);
const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
const weight = (t) => Math.max(0, Math.min(1, t * 7, (1 - t) * 7));
export function brace(clip, t, x, y) {
  const k = clip.left;
  if (!vessel.has(k)) return [x, y];
  const amount = weight(t);
  // Leave space for the handle and a blade between the cook's hands.
  const delta = k === 'pan' || k === 'wok' ? -6 : 0;
  const horizontal = clamp(x * 0.69 + delta, -14, 0);
  const vertical = clamp((y + 11) * 0.4 - 10, -14, -6);
  return [x + amount * (horizontal - x), y + amount * (vertical - y)];
}
export function reach(clip, t, x, y, twist, left, scale) {
  const tip = tips[clip.right],
    plane = surfaces[clip.left];
  if (clip.right === 'wok') {
    const k = weight(t);
    return [x + k * (Math.max(10, x) - x), y + k * (Math.max(-15, y) - y), twist];
  }
  if (!tip || !plane) return [x, y, twist];
  const down = tip[1] > 0;
  const pivot = clamp((y + 19) / 8, 0, 1);
  const k = weight(t) * (tip[2] ? 1 : pivot);
  const depth = clip.right === 'peeler' ? 4 : plane[2];
  const u = left.x + plane[0] + clamp((x - 5) * 0.51, -depth, depth);
  const v = left.y + plane[1] + clamp((y + 13) * 0.32, -tip[3], tip[3]);
  const ax = tip[0] * (0.65 + 0.35 * scale),
    ay = tip[1] * (0.65 + 0.35 * scale);
  const theta = twist * 0.18 + clamp((x - 6) * 0.031, -0.47, 0.46) + (down ? 0.18 : -0.26);
  const rx = u - ax * Math.cos(theta) + ay * Math.sin(theta);
  const ry = v - ax * Math.sin(theta) - ay * Math.cos(theta);
  return [
    x + k * ((rx - 6) / scale + 6 - x),
    y + k * ((ry + 15) / scale - 15 - y),
    twist + k * (theta - twist),
  ];
}
