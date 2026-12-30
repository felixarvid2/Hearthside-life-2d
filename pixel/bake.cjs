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
const raster=require('./raster.cjs');
function bake(tris,def,r,foreground){
 const {pix,frame}=raster(tris,def,r,foreground);
 if(!foreground)buffers.push(pix);
 return frame;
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

// Keep one indexed, quantized mesh per asset, even for models that have many
// swatches. Delta + zigzag varints keep the offline web file small. The mesh
// is only expanded by a player using a non-cardinal pose. No WebGL required.
exports.packMeshes = function (db) {
  const packed = {}, atlas = require('./models.json');
  for(const d of Object.values(db.objects)){
    const asset=d.model?.asset;
    if(!asset||!atlas[d.id]||packed[asset])continue;
    const file=path.join(__dirname,'furniture',asset+'.glb');
    if(!fs.existsSync(file))continue;
    const {tris}=read(file),ids=new Map(),vertices=[],faces=[],bytes=[];
    function vertex(p){
      const v=p.map(x=>Math.round(x*4096));
      const key=v.join(',');
      if(!ids.has(key)){ids.set(key,vertices.length);vertices.push(v)}
      return ids.get(key);
    }
    function write(n){
      let v=n>=0?n*2:-n*2-1;
      while(v>=128){bytes.push((v&127)|128);v>>>=7}
      bytes.push(v);
    }
    for(const [a,b,c,mat] of tris)faces.push([vertex(a),vertex(b),vertex(c),mat]);
    write(vertices.length);write(faces.length);
    const prev=[0,0,0];
    for(const v of vertices)for(let k=0;k<3;k++){
      write(v[k]-prev[k]);prev[k]=v[k];
    }
    let index=0,material=0;
    for(const f of faces){
      for(let k=0;k<3;k++){write(f[k]-index);index=f[k]}
      write(f[3]-material);material=f[3];
    }
    packed[asset]=Buffer.from(bytes).toString('base64');
  }
  return packed;
};
