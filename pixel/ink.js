import { inkAt, inkPattern, pigment } from '../src/life/square/ink';

// Pick the most common non-transparent pigment in a small patch. A one
// pixel outline should survive on a wrist, even at the smallest zoom.
const stamps = new Map();
export function swatch(pattern, w, h) {
  const key = w + 'x' + h + ':' + pattern;
  if (stamps.has(key)) return stamps.get(key);
  if (!inkPattern.test(pattern)) return [];
  const n = Math.sqrt(pattern.length),
    pixels = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let best = 0,
        count = 0;
      const hist = new Uint16Array(pigment.length);
      for (let i = Math.floor((y * n) / h); i < Math.ceil(((y + 1) * n) / h); i++)
        for (let j = Math.floor((x * n) / w); j < Math.ceil(((x + 1) * n) / w); j++) {
          const index = parseInt(pattern[i * n + j], 16);
          if (index && ++hist[index] > count) {
            count = hist[index];
            best = index;
          }
        }
      if (best) pixels.push([x, y, pigment[best]]);
    }
  if (stamps.size >= 200) stamps.delete(stamps.keys().next().value);
  stamps.set(key, pixels);
  return pixels;
}

export function inkPainter(g, entry, p, outfit, back, wet, flip = false, preview = false) {
  if (!entry?.t?.ink || !['youngAdult', 'adult', 'elder'].includes(p.lifeStage)) return;
  const t = entry.t,
    { outer, top, full, bottom } = outfit.layers;
  const upper = (full || top)?.garmentId || '',
    lower = (full || bottom)?.garmentId || '';
  const swim = wet || /swim|trunk|bikini/.test(upper + lower);
  const sleeve =
    !swim && (outer || /long|sweater|knit|hoodie|turtle|flannel|suit|coat|cardigan|robe|jacket/.test(upper));
  const strap = swim || (!sleeve && /tank|strap|vest/.test(upper));
  const bare = swim || /short|skirt/.test(lower);
  const draw = (name, cx, cy, w, h, angle = 0) => {
    const pattern = inkAt(t, name);
    if (!pattern) return;
    g.save();
    g.translate(Math.round(cx), Math.round(cy));
    g.rotate(angle);
    if (flip) g.scale(-1, 1);
    g.globalAlpha *= 0.92;
    for (const [a, b, color] of swatch(pattern, w, h)) {
      g.fillStyle = color;
      g.fillRect(a - Math.floor(w / 2), b - Math.floor(h / 2), 1, 1);
    }
    g.restore();
  };
  // The cinematic camera may show the figure from either side. Drawing in
  // the arm's own frame also keeps the design attached during an elbow bend.
  const right = (sign) => sign * (back ? 1 : -1) * (flip ? -1 : 1) > 0;
  const along = (name, x, y, u, v, mid, width) => {
    const w = Math.min(5, Math.round(Math.hypot(u - x, v - y) * 0.7));
    if (w > 0) draw(name, x + (u - x) * mid, y + (v - y) * mid, width, w, Math.atan2(x - u, v - y));
  };
  return {
    leg(sign, x, y) {
      if (bare || preview) draw(right(sign) ? 'leg' : 'legL', x, y, 3, 3);
    },
    core(x, y) {
      if (back && !/turtle|hoodie/.test(upper)) draw('neck', x, y - 1, 4, 2);
      if (back && (preview || (swim && !full))) draw('back', x, y + 3, 7, 5);
    },
    arm(sign, sx, sy, ex, ey, x, y) {
      const r = right(sign);
      if (strap || preview) along(r ? 'upper' : 'upperL', sx, sy, ex, ey, 0.48, 3);
      if (!sleeve || preview) along(r ? 'arm' : 'left', ex, ey, x, y, 0.43, 2);
      draw(r ? 'hand' : 'handL', x, y, 3, 3);
    },
  };
}
