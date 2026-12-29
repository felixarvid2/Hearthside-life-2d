// Compile each original Hearthside glTF in its four in-game orientations.
// Material and lighting are independent bytes so the game can change finishes.
const fs = require('node:fs'),
  path = require('node:path');

const data = {},
  buffers = [];
function read(file) {
  const f = fs.readFileSync(file),
    size = f.readUInt32LE(12),
    doc = JSON.parse(f.toString('utf8', 20, 20 + size)),
    base = 28 + size;
  function field(id) {
    const a = doc.accessors[id],
      v = doc.bufferViews[a.bufferView],
      offset = base + (v.byteOffset || 0) + (a.byteOffset || 0);
    const F = { 5126: Float32Array, 5123: Uint16Array, 5121: Uint8Array, 5125: Uint32Array }[a.componentType];
    if (v.byteStride && a.type === 'VEC3') {
      const result = new F(a.count * 3);
      for (let i = 0; i < a.count; i++)
        result.set(new F(f.buffer, f.byteOffset + offset + i * v.byteStride, 3), i * 3);
      return result;
    }
    return new F(f.buffer, f.byteOffset + offset, a.count * (a.type == 'VEC3' ? 3 : 1));
  }
  const tris = [];
  function visit(id, parent) {
    const n = doc.nodes[id],
      [x, y, z, w] = n.rotation || [0, 0, 0, 1],
      t = n.translation || [0, 0, 0],
      s = n.scale || [1, 1, 1];
    function local(a, b, c) {
      a *= s[0];
      b *= s[1];
      c *= s[2];
      const i = 2 * (y * c - z * b),
        j = 2 * (z * a - x * c),
        k = 2 * (x * b - y * a);
      return parent(
        a + w * i + y * k - z * j + t[0],
        b + w * j + z * i - x * k + t[1],
        c + w * k + x * j - y * i + t[2],
      );
    }
    for (const p of doc.meshes[n.mesh]?.primitives || []) {
      const points = [],
        v = field(p.attributes.POSITION),
        ids = field(p.indices);
      for (let i = 0; i < v.length; i += 3) points.push(local(v[i], v[i + 1], v[i + 2]));
      for (let i = 0; i < ids.length; i += 3)
        tris.push([points[ids[i]], points[ids[i + 1]], points[ids[i + 2]], (p.material || 0) + 1]);
    }
    n.children?.forEach((c) => visit(c, local));
  }
  doc.scenes[doc.scene || 0].nodes.forEach((i) => visit(i, (...xyz) => xyz));
  return {
    tris,
    mats: doc.materials.map((m) => [
      m.name,
      (m.pbrMetallicRoughness.baseColorFactor || [1, 1, 1]).slice(0, 3).map((v) => Math.round(v * 255)),
    ]),
  };
}
function bake(tris, def, r, foreground) {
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
    [x, z] = [
      [u, v],
      [v, -u],
      [-u, -v],
      [-v, u],
    ][r];
    y = y * scale + oy;
    const a = (x - z) * 24,
      b = (x + z) * 12 - y * 30;
    x0 = Math.min(x0, Math.floor(a));
    x1 = Math.max(x1, Math.ceil(a));
    y0 = Math.min(y0, Math.floor(b));
    y1 = Math.max(y1, Math.ceil(b));
    const out = [a, b, x + z + y * 0.8, x, y, z];
    coords.set(p, out);
    return out;
  }
  const polys = tris.map(([a, b, c, i]) => [vertex(a), vertex(b), vertex(c), i]);
  x0 -= 2;
  y0 -= 2;
  const W = x1 - x0 + 3,
    H = y1 - y0 + 3;
  const dep = new Float32Array(W * H).fill(-1e7),
    pix = Buffer.alloc(W * H * 2);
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
    for (const slot of def.slots.filter(s => s.posture === 'seated')) {
      const u = slot.pos[0] - w/2, v = slot.pos[1] - d/2;
      const center = [u+v,v-u,-u-v,u-v][r];
      const behind = Math.cos(slot.facing+r*Math.PI/2) + Math.sin(slot.facing+r*Math.PI/2) < -0.1;
      const runs = [];
      for (let j=0; j<H; j++) {
        let start = -1;
        for (let i=0; i<=W; i++) {
          const b = y0+j+0.5;
          const ground = (dep[j*W+i]+0.8*b/30)/1.32;
          const height = (12*ground-b)/30;
          const front = i<W && ground>center+0.07 && (behind || height>slot.height+0.035);
          if (front && start<0) start=i;
          if (!front && start>=0) {
            runs.push(start,j,i-start);
            start=-1;
          }
        }
      }
      (foreground[slot.id] ??= [])[r] = runs;
    }
  } else buffers.push(pix);
  return [x0, y0, W, H];
}
// The web build needs only scanlines from the original mesh, no 3D runtime.
exports.seatLayers = function(db) {
  const layers = {}, atlas = require('./models.json');
  for (const def of Object.values(db.objects)) {
    if (!def.slots.some(s => s.posture === 'seated') || !atlas[def.id]) continue;
    const {tris} = read(path.join(__dirname, 'furniture', def.model.asset+'.glb'));
    const entry = layers[def.id] = {};
    for(let r=0; r<4; r++) {
      const frame = bake(tris, def, r, entry);
      if (frame.some((n,i) => n !== atlas[def.id].frames[r][i])) throw Error('Rebake '+def.id);
    }
  }
  return layers;
};

if (require.main === module) {
  const src = process.argv[2];
  const db = require('./catalog.cjs').content();
  for (const def of Object.values(db.objects)) {
    const file = path.join(src, def.model.asset + '.glb');
    if (!fs.existsSync(file)) continue;
    const { tris, mats } = read(file);
    data[def.id] = { mats, frames: [0, 1, 2, 3].map((r) => bake(tris, def, r)) };
  }
  console.log('Models', Object.keys(data).length, 'of', Object.keys(db.objects).length);
  fs.writeFileSync('geometry.json', JSON.stringify(data));
  fs.writeFileSync('geometry.bin', Buffer.concat(buffers));
}
