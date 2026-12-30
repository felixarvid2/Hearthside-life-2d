// Shared software rasterizer. The build pre-bakes the four cardinal views.
// Free poses use this exact projection and depth test at runtime.
module.exports = function raster(tris, def, r, foreground, pose, textured = false) {
  const turn = ((pose?.angle || 0) * Math.PI) / 180;
  const cos = Math.cos(turn),
    sin = Math.sin(turn);
  const sx = (pose?.sx ?? 1) * (pose?.flip ? -1 : 1),
    sz = pose?.sz ?? 1,
    sy = pose?.sy ?? 1;
  function ground(u, v) {
    const x = u * sx * cos + v * sz * sin,
      z = v * sz * cos - u * sx * sin;
    return [
      [x, z],
      [z, -x],
      [-x, -z],
      [-z, x],
    ][r];
  }
  const {
      offset: [ox, oy, oz],
      yaw,
      scale,
    } = def.model,
    { w, d } = def.footprint,
    cs = Math.cos(yaw),
    sn = Math.sin(yaw);
  const coords = new Map();
  let x0 = 1e6,
    x1 = -1e6,
    y0 = 1e6,
    y1 = -1e6;
  function vertex(p) {
    if (coords.has(p)) return coords.get(p);
    let [x, y, z] = p;
    const u = (x * cs + z * sn) * scale + ox - w / 2,
      v = (-x * sn + z * cs) * scale + oz - d / 2;
    [x, z] = ground(u, v);
    y = (y * scale + oy) * sy;
    const a = (x - z) * 24,
      b = (x + z) * 12 - y * 30;
    x0 = Math.min(x0, Math.floor(a));
    x1 = Math.max(x1, Math.ceil(a));
    y0 = Math.min(y0, Math.floor(b));
    y1 = Math.max(y1, Math.ceil(b));
    const out = [a, b, x + z + y * 0.8, x, y, z];
    if (textured === 'surface') out.push(u, y / sy, v);
    coords.set(p, out);
    return out;
  }
  const polys = tris.map(([a, b, c, i]) => [vertex(a), vertex(b), vertex(c), i]);
  x0 -= 2;
  y0 -= 2;
  const W = x1 - x0 + 3,
    H = y1 - y0 + 3;
  const uv = textured ? new Float32Array(W * H * 2) : undefined,
    dep = new Float32Array(W * H).fill(-1e7),
    pix = new Uint8Array(W * H * 2);
  for (const [a, b, c, mat] of polys) {
    let u = b[0] - a[0],
      v = b[1] - a[1],
      s = c[0] - a[0],
      t = c[1] - a[1],
      det = u * t - v * s;
    if (Math.abs(det) < 0.001) continue;
    const m = b[3] - a[3],
      n = b[4] - a[4],
      o = b[5] - a[5],
      p = c[3] - a[3],
      q = c[4] - a[4],
      l = c[5] - a[5];
    let nx = n * l - o * q,
      ny = o * p - m * l,
      nz = m * q - n * p;
    let U, V;
    if (textured === 'surface') {
      const ax = b[6] - a[6],
        ay = b[7] - a[7],
        az = b[8] - a[8],
        bx = c[6] - a[6],
        by = c[7] - a[7],
        bz = c[8] - a[8];
      const dx = Math.abs(ay * bz - az * by),
        dy = Math.abs(az * bx - ax * bz),
        dz = Math.abs(ax * by - ay * bx);
      // Pin each texel to the original surface, before camera and furniture rotation.
      if (dy >= dx && dy >= dz) {
        U = 6;
        V = 8;
      } else {
        U = dx > dz ? 8 : 6;
        V = 7;
      }
    }
    const light = ((0.47 * nx + 0.83 * ny + 0.19 * nz) / Math.hypot(nx, ny, nz)) * (det > 0 ? -1 : 1);
    const tone = Math.max(0, Math.min(7, Math.round(2 + light * 5)));
    for (let y = Math.floor(Math.min(a[1], b[1], c[1])); y <= Math.max(a[1], b[1], c[1]); y++) {
      for (let x = Math.floor(Math.min(a[0], b[0], c[0])); x <= Math.max(a[0], b[0], c[0]); x++) {
        const dx = x + 0.5 - a[0],
          dy = y + 0.5 - a[1],
          i = (dx * t - dy * s) / det,
          j = (u * dy - v * dx) / det;
        if (i < 0 || j < 0 || i + j > 1) continue;
        let k = (y - y0) * W + x - x0,
          z = a[2] + (b[2] - a[2]) * i + (c[2] - a[2]) * j;
        if (z > dep[k]) {
          dep[k] = z;
          if (U) {
            uv[k * 2] = a[U] + (b[U] - a[U]) * i + (c[U] - a[U]) * j;
            uv[k * 2 + 1] = (V === 7 ? -1 : 1) * (a[V] + (b[V] - a[V]) * i + (c[V] - a[V]) * j);
          } else if (uv) {
            uv[k * 2] = a[3] + m * i + p * j;
            uv[k * 2 + 1] = a[5] + o * i + l * j;
          }
          pix[k * 2] = mat;
          pix[k * 2 + 1] = tone;
        }
      }
    }
  }
  if (foreground) {
    // At a given projected row b, depth = x+z+0.8*y and b = 12*(x+z)-30*y.
    // Recover the visible surface's ground position and height, then split the
    // furniture at each occupied slot. A backrest may cover one sitter but not another.
    for (const slot of def.slots.filter((s) => s.posture === 'seated')) {
      const u = slot.pos[0] - w / 2,
        v = slot.pos[1] - d / 2;
      const [cx, cz] = ground(u, v),
        center = cx + cz;
      const [fx, fz] = ground(Math.sin(slot.facing), Math.cos(slot.facing));
      const behind = fx + fz < -0.1;
      const runs = [];
      for (let j = 0; j < H; j++) {
        let start = -1;
        for (let i = 0; i <= W; i++) {
          const b = y0 + j + 0.5;
          const ground = (dep[j * W + i] + (0.8 * b) / 30) / 1.32;
          const height = (12 * ground - b) / 30;
          const front = i < W && ground > center + 0.07 && (behind || height > slot.height * sy + 0.035);
          if (front && start < 0) start = i;
          if (!front && start >= 0) {
            runs.push(start, j, i - start);
            start = -1;
          }
        }
      }
      (foreground[slot.id] ??= [])[r] = runs;
    }
  }
  return { pix, uv, frame: [x0, y0, W, H] };
};
