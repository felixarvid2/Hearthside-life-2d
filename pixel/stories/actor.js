import { mix, stages } from '../ages';
import { paintTools } from './props';
const ink = '#4c2b36';
const round = Math.round;
const shirts = new Map();
function outfitInk(o, p) {
  const top = o.layers.outer || o.layers.full || o.layers.top;
  const key = [top?.garmentId, top?.color, p.appearance.skin].join(',');
  if (shirts.has(key)) return shirts.get(key);
  const skin = p.appearance.skin,
    shirt = top?.color || skin;
  const cloth = {
    skin,
    light: mix(skin, '#fffada', 0.32),
    shade: mix(skin, '#723441', 0.24),
    shirt,
    cuff: mix(shirt, '#48273e', 0.38),
    sleeve: !/tank|strap|swim|trunk|sleeveless/.test(top?.garmentId || ''),
    long:
      !!o.layers.outer || /long|sweater|cardigan|jacket|pajama|blazer|hoodie|robe/.test(top?.garmentId || ''),
  };
  if (shirts.size > 220) shirts.clear();
  shirts.set(key, cloth);
  return cloth;
}
function stroke(g, ax, ay, bx, by, width, color) {
  const n = Math.max(Math.abs(round(bx - ax)), Math.abs(round(by - ay)), 1);
  g.fillStyle = color;
  for (let i = 0; i <= n; i++)
    g.fillRect(
      round(ax + ((bx - ax) * i) / n - width * 0.5),
      round(ay + ((by - ay) * i) / n - width * 0.5),
      width,
      width,
    );
}
function arm(g, m, cl, d, detail) {
  const { sx, sy, ex, ey, x, y } = d === 1 ? m.right : m.left;
  const size = m.scale < 0.8 ? 4 : 5;
  stroke(g, sx, sy, ex, ey, size + 1, ink);
  stroke(g, ex, ey, x, y, size, ink);
  stroke(g, sx, sy, ex, ey, size - 1, cl.sleeve ? cl.shirt : cl.skin);
  stroke(g, ex, ey, x, y, size - 2, cl.long ? cl.shirt : cl.skin);
  if (cl.long)
    stroke(
      g,
      ex * 0.26 + x * 0.74,
      ey * 0.26 + y * 0.74,
      ex * 0.16 + x * 0.84,
      ey * 0.16 + y * 0.84,
      size - 2,
      cl.cuff,
    );
  else if (cl.sleeve) stroke(g, sx * 0.22 + ex * 0.78, sy * 0.22 + ey * 0.78, ex, ey, size - 1, cl.cuff);
  detail?.arm(d, sx, sy, ex, ey, x, y);
  g.fillStyle = ink;
  g.fillRect(round(x) - 2, round(y) - 2, 5, 5);
  g.fillStyle = cl.shade;
  g.fillRect(round(x) - 1, round(y) - 1, 3, 3);
  g.fillStyle = cl.skin;
  g.fillRect(round(x) - 1, round(y) - 1, 3, 2);
}
function legs(g, fig, m, split, tattoos) {
  if (m.baby) return;
  const floor = m.seat ? 0 : 1 - round(m.hop);
  const h = split - 50 + round(m.hipY);
  for (const d of [-1, 1]) {
    const lead = d === 1 ? m.rf : m.lf;
    // A long stride raises a knee. A seated actor only swings below the thigh.
    const raise = round(m.seat ? lead * 0.38 : Math.max(0, lead - 3) * 1.25);
    const delta = round(m.seat ? 2 + lead * 0.42 : d * lead * 0.54);
    const x = (d === 1 ? 0 : -11) + delta;
    const top = round(m.hipX);
    const end = floor - raise;
    const height = Math.max(4, end - h);
    const knee = round(h + (height - 3) * 0.52);
    const offset = round((top + delta) / 2) + round((m.seat ? 3 : m.bend * 0.31) * d);
    const x0 = d === 1 ? 20 : 9;
    g.drawImage(fig, x0, split, 11, 4, x0 - 20 + top, h - 1, 11, Math.max(3, knee - h + 2));
    g.drawImage(fig, x0, split + 3, 11, 4, x0 - 20 + offset, knee - 1, 11, Math.max(3, end - knee - 2));
    g.drawImage(fig, x0, split + 5, 11, 6, x, end - 4, 11, 6);
    tattoos?.leg(d, d * 3 + delta, end - 5);
  }
}

// Render with the same outfit swatches, hair, patterns and body proportions as
// the game sprites. Only the head and the central garment come from the still.
// The elbows, legs, wrists and props have independent depth and moving pivots.
export function drawPerformance(g, fig, p, m, outfit, back = false, tattoos = null) {
  const cl = outfitInk(outfit, p);
  const a = stages[m.age] || stages.adult;
  const lift = a.lift,
    neck = 31 + lift,
    split = 41 + round(lift * 0.36);
  const width = m.baby ? 9 : round(7.5 * a.waist);
  g.save();
  g.imageSmoothingEnabled = false;
  legs(g, fig, m, split, tattoos);
  g.translate(round(m.hipX), round(m.hipY) - 9);
  g.rotate(m.tilt);
  g.translate(0, 9);
  const far = (arm, sign) => back && (m.target || arm.x * sign < 7);
  const behindLeft = far(m.left, -1),
    behindRight = far(m.right, 1);
  if (behindLeft) arm(g, m, cl, -1, tattoos);
  if (behindRight) arm(g, m, cl, 1, tattoos);
  if (behindLeft || behindRight) paintTools(g, m, cl, behindLeft, behindRight, false);
  if (m.baby) g.drawImage(fig, 10, neck - 6, 20, 19, -10, neck - 56, 20, 19);
  else {
    g.drawImage(
      fig,
      20 - width,
      neck - 1,
      width * 2,
      split - neck + 3,
      -width,
      neck - 51,
      width * 2,
      split - neck + 3,
    );
    const belt = round(8 * a.hips);
    g.drawImage(fig, 20 - belt, split - 2, belt * 2, 4, -belt, split - 52, belt * 2, 4);
  }
  tattoos?.core(0, -16 + m.waist);
  // Pivot at the nape, preserve a two-pixel overlap at every nod.
  g.save();
  g.translate(round(m.head * 0.62), neck - 50 + round(m.nod * 0.4));
  g.rotate((m.nod + m.head * 0.34) * 0.028 - m.tilt * 0.24);
  g.scale(1 - Math.abs(m.turn) * 0.028, 1);
  g.drawImage(fig, 0, 0, 40, neck + 1, -20, -neck, 40, neck + 1);
  g.restore();
  if (!behindLeft) arm(g, m, cl, -1, tattoos);
  if (!behindRight) arm(g, m, cl, 1, tattoos);
  paintTools(g, m, cl, !behindLeft, !behindRight, true);
  g.restore();
}

export function drawArms(g, p, m, outfit, tattoos = null) {
  const cl = outfitInk(outfit, p);
  g.save();
  g.translate(round(m.hipX), round(m.hipY) - 9);
  g.rotate(m.tilt);
  g.translate(0, 9);
  arm(g, m, cl, -1, tattoos);
  arm(g, m, cl, 1, tattoos);
  paintTools(g, m, cl, true, true, true);
  g.restore();
}
