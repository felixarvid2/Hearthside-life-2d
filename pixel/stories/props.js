import { kitchen } from './props/kitchen';
import { effects } from './effects';
import { box, r } from './brush';

export const tools = { ...kitchen };
export { effects };
const smooth = (x) => x * x * (3 - 2 * x);
export function paintTools(g, m, cloth, left, right, front) {
  const { t, clip } = m;
  if (t <= 0 || t >= 1) return;
  const size = smooth(Math.min(1, t * 9, (1 - t) * 9));
  const hold = (item, joint, sign) => {
    if (!item || item === '-') return;
    g.save();
    const x = r(joint.x),
      y = r(joint.y);
    g.translate(x, y);
    const scale = (0.65 + 0.35 * m.scale) * size;
    g.scale(scale * sign, scale);
    g.rotate(m.twist * (sign > 0 ? 1 : 0));
    tools[item](g, m, sign);
    g.restore();
    if (!/^(mitten|glove|gauntlet)$/.test(item)) {
      box(g, x - 1, y, 3, 2, cloth.shade);
      box(g, x - 1, y - 1, 3, 2, cloth.skin);
      box(g, x - 1, y - 1, 2, 1, cloth.light);
    }
  };
  if (left) hold(clip.left, m.left, -1);
  if (right) hold(clip.right, m.right, 1);
  if (front && size >= 0.9 && clip.fx) effects[clip.fx](g, m);
}
