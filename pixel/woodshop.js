import { workModels } from '../src/world/woodshop';
import { rgb, tone } from './figures';

export function carpentry(a, def, { block, ball, post, lathe, plane }) {
  const frame = a.frame,
    kind = workModels[frame],
    s = a.shape;
  const w = s.width / 100,
    d = s.depth / 100,
    h = s.height / 100,
    k = s.thick / 100;
  const x = w / 2 - s.inset / 100,
    z = d / 2 - s.inset / 100;
  const wood = s.primary,
    cloth = s.accent,
    trim = s.trim;
  const dark =
    '#' +
    tone(rgb(wood), 0.68)
      .map((n) => Math.min(255, Math.round(n)).toString(16).padStart(2, '0'))
      .join('');
  const y =
    def.slots.find((a) => a.kind === 'sit' || a.kind === 'sleep')?.height || def.surfaceHeight || 0.22;
  const sides = [-1, 1];
  function roll(x, z, y, w, d, h, c, sides = 12) {
    lathe(
      x,
      z,
      y,
      [
        [0, 0],
        [0, w / 2, c, d / 2],
        [h, w / 2, c, d / 2],
        [h, 0],
      ],
      c,
      sides,
    );
  }
  function rounded(x, z, y, w, d, h, c) {
    lathe(
      x,
      z,
      y,
      [
        [0, 0],
        [0, w * 0.39, c, d * 0.39],
        [h * 0.18, w * 0.5, c, d * 0.5],
        [h * 0.82, w * 0.5, c, d * 0.5],
        [h, w * 0.39, c, d * 0.39],
        [h, 0],
      ],
      c,
      14,
    );
  }
  function support(top) {
    if (s.legs === 1) {
      for (const side of sides) block(x * side, 0, 0, k, d * 0.91, top, wood, trim);
      block(0, 0, top * 0.38, w - s.inset * 0.02, k, k, wood);
    } else if (s.legs === 2) {
      roll(0, 0, 0, w * 0.77, d * 0.77, 0.048, dark);
      lathe(
        0,
        0,
        0,
        [
          [0.048, 0.18],
          [0.12, 0.15],
          [top * 0.59, 0.075],
          [top - 0.055, 0.135],
          [top, 0.186],
        ],
        wood,
      );
      roll(0, 0, top * 0.54, 0.194, 0.194, 0.043, trim);
    } else if (s.legs === 3) {
      for (const side of sides) {
        post([-x, 0, side * z], [x, top, side * z], k * 0.43, wood);
        post([x, 0, side * z], [-x, top, side * z], k * 0.43, wood);
        ball(0, side * z, top / 2, 0.055, trim);
      }
    } else if (s.legs === 4) {
      block(0, 0, 0.03, w * 0.94, d * 0.92, top - 0.03, wood);
      for (let i = 0; i < 2; i++) {
        const a = (i - 0.5) * w * 0.45;
        block(a, d * 0.46, 0.05, w * 0.44, 0.027, top - 0.081, cloth);
        ball(a, d * 0.5, top * 0.56, 0.038, trim);
      }
    } else
      for (const i of sides)
        for (const j of sides)
          block(x * i, z * j, 0, Math.min(k, w - 2 * x), Math.min(k, d - 2 * z), top, wood);
  }
  function back(lower, depth) {
    const y0 = lower - 0.04,
      H = h - y0,
      z = -depth / 2 + 0.065;
    if (!s.back) return;
    if (s.back === 1 || s.back === 5) {
      block(0, z, y0, w, 0.085, H, wood);
      if (s.back === 5) {
        block(0, z + 0.049, y0 + 0.05, w - 0.1, 0.077, H - 0.1, cloth);
        for (let i = 0; i < Math.floor(w * 5); i++) {
          const X = i * 0.2 - w * 0.5 + 0.17;
          for (const f of [0.34, 0.7]) ball(X, z + 0.087, y0 + f * H, 0.029, trim);
        }
      }
    } else {
      for (const side of sides) block((w / 2 - 0.048) * side, z, y0, 0.083, 0.086, H, wood);
      const mid = w * 0.5 - 0.045;
      if (s.back === 2) {
        for (let i = 1; i <= s.shelves; i++)
          block(w * (i / (s.shelves + 1) - 0.5), z, y0, 0.05, 0.056, H, wood);
      } else if (s.back === 3) {
        for (let i = 1; i <= s.shelves; i++)
          block(0, z, y0 + (i * H) / (s.shelves + 1), w, 0.056, 0.043, i % 2 ? wood : cloth);
      } else if (s.back === 4) {
        for (const dir of sides) post([dir * mid, y0, z], [-dir * mid, h, z], 0.033, wood);
      } else {
        const n = Math.max(6, Math.round(w * 10));
        for (let i = 0; i < n; i++) {
          const x0 = i / n,
            x1 = (i + 1) / n;
          const b = (t) => [(2 * t - 1) * mid, h - 0.2 + 0.23 * Math.sin(Math.PI * t), z];
          post(b(x0), b(x1), 0.044, wood);
          if (i && i % 2 === 0) post([b(x0)[0], y0, z], b(x0), 0.02, trim);
        }
      }
    }
    if (s.back !== 6) block(0, z, h - 0.036, w, 0.097, 0.038, trim);
  }
  if (kind === 'seat') {
    support(y - k);
    block(0, 0, y - k, w, d, k * 0.81, wood);
    if (s.top === 1) rounded(0, 0, y - k * 0.37, w, d, k * 0.37, cloth);
    else if (s.top === 2)
      for (let i = 0; i < 6; i++) block(0, ((i - 2.5) * d) / 6, y - k * 0.24, w, d / 7, k * 0.24, cloth);
    else if (s.top === 3)
      for (const dir of sides) block(dir * w * 0.247, 0, y - k * 0.42, w * 0.476, d, k * 0.42, cloth);
    else block(0, 0, y - k * 0.31, w, d, k * 0.31, s.top === 4 ? wood : cloth);
    back(y, d);
    if (s.arms)
      for (const side of sides) {
        const X = (w * 0.5 - 0.041) * side;
        if (s.arms === 2) block(X, 0, y, 0.089, d, 0.199, cloth, trim);
        else {
          for (const j of sides) block(X, j * z, y, 0.066, 0.065, 0.185, wood);
          block(X, 0, y + 0.172, 0.081, d, 0.059, trim);
        }
      }
  } else if (kind === 'bed') {
    support(y - 0.174);
    block(0, 0, y - 0.186, w, d, 0.076, wood);
    block(0, 0, y - 0.112, w - 0.035, d - 0.025, 0.112, '#fff0cc');
    back(y, d);
    block(0, 0.29, y, w - 0.022, d - 0.65, 0.046, cloth);
    for (const slot of def.slots.filter((t) => t.kind === 'sleep')) {
      const x = slot.pos[0] - def.footprint.w * 0.5;
      rounded(x, -0.629, y, 0.55, 0.365, 0.096, '#fff6dd');
    }
    if (s.top === 1 || s.top === 2) {
      const n = s.top === 1 ? 4 : 7;
      for (let i = 0; i < n; i++)
        block(0, -0.23 + (i * (d - 0.72)) / n, y + 0.044, w - 0.02, 0.046, 0.006, trim);
    } else if (s.top === 3)
      for (const side of sides) block(side * (w * 0.5 - 0.11), 0.28, y + 0.049, 0.07, d - 0.67, 0.008, trim);
    else if (s.top === 4)
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 4; j++)
          if ((i + j) % 2 === 0)
            block(
              w * ((i + 0.5) / 5 - 0.5),
              -0.35 + ((j + 0.5) * (d - 0.68)) / 4,
              y + 0.046,
              w * 0.184,
              (d - 0.68) * 0.229,
              0.006,
              trim,
            );
    block(0, -0.333, y + 0.047, w - 0.02, 0.12, 0.028, trim);
    if (s.arms) block(0, d * 0.5 - 0.045, 0, w, 0.09, s.arms === 2 ? 0.75 : 0.51, wood, trim);
  } else if (kind === 'bookcase') {
    const base = 0.118,
      step = (h - base - 0.05) / s.shelves;
    support(base);
    if (s.back) block(0, -d * 0.5 + 0.02, base, w, 0.04, h - base, cloth);
    for (const dir of sides) block((w * 0.5 - 0.031) * dir, 0, base, 0.062, d, h - base, wood);
    for (let i = 0; i <= s.shelves; i++)
      block(0, 0, base + i * step, w, d, 0.052, wood, i === s.shelves ? trim : wood);
    for (let i = 0; i < s.shelves; i++) {
      const Y = base + 0.052 + i * step;
      if (s.arms && i < s.arms) {
        for (const dir of sides) {
          block(w * 0.22 * dir, d * 0.5 - 0.024, Y, w * 0.42, 0.046, step - 0.06, cloth);
          ball(0.08 * dir, d * 0.5, Y + step * 0.5, 0.034, trim);
        }
        continue;
      }
      const offset = i + s.top;
      for (let j = 0; j < Math.floor((w - 0.2) / 0.079); j++) {
        if ((j + offset * 2) % 7 < 2) continue;
        const X = -w * 0.5 + 0.135 + j * 0.079;
        const colour = [cloth, trim, '#9b513e', '#3f7270', '#ddae68', '#48678a'][(j * 5 + i + offset) % 6];
        const ht = Math.min(0.33, step - 0.065) * (0.6 + ((j * 3 + i * 5) % 8) * 0.047);
        block(X, d * 0.14, Y, 0.071, Math.min(0.27, d * 0.7), ht, colour);
        block(X, d * 0.14 + Math.min(0.14, d * 0.35), Y + 0.041, 0.065, 0.015, 0.022, '#f8cb85');
      }
    }
  } else {
    support(y - k);
    if (s.top === 1 || s.top === 2) roll(0, 0, y - k, w, d, k, wood, s.top === 2 ? 8 : 18);
    else if (s.top === 3)
      for (let i = 0; i < 6; i++)
        block(0, ((i - 2.5) * d) / 6, y - k, w, d / 6 - 0.009, k, i === 0 || i === 5 ? trim : wood);
    else {
      block(0, 0, y - k, w, d, k, wood);
      if (s.top === 4) block(0, 0, y - 0.02, w - 0.126, d - 0.126, 0.02, cloth);
    }
    if (s.arms || kind === 'desk') {
      const n = s.arms || 1;
      for (let i = 0; i < n; i++) {
        const X = n === 1 ? 0 : (i - 0.5) * w * 0.4;
        block(X, d * 0.5 - 0.115, y - k - 0.14, (w * 0.72) / n, 0.144, 0.13, cloth);
        ball(X, d * 0.5 - 0.026, y - k - 0.079, 0.036, trim);
      }
    }
  }
  for (const [type, i, j, z, W, D, H, c] of s.blocks) {
    const colour = [wood, cloth, trim][c];
    const x = i * 0.01,
      dz = j * 0.01,
      b = z * 0.01,
      w = W * 0.01,
      d = D * 0.01,
      h = H * 0.01;
    if (!type) block(x, dz, b, w, d, h, colour);
    if (type === 1) roll(x, dz, b, w, d, h, colour);
    if (type === 2) rounded(x, dz, b, w, d, h, colour);
    if (type === 3)
      lathe(
        x,
        dz,
        b,
        [
          [0, 0],
          [0, w * 0.5, colour, d * 0.5],
          [h, 0],
        ],
        colour,
        9,
      );
    if (type === 4)
      for (const dir of sides)
        post(
          [x + dir * w * 0.4, b, dz],
          [x - dir * w * 0.4, b + h, dz],
          Math.min(0.05, d / 2, w / 10),
          colour,
        );
  }
}
