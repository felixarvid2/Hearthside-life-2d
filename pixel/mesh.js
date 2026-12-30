import raster from './raster.cjs';
import { poseOf, localToWorld, rad } from '../src/world/free/pose';

const decoded = new Map();
export function unpackMesh(text) {
  const raw = atob(text);
  let i = 0;
  function read() {
    let val = 0,
      digit,
      n = 0;
    do {
      digit = raw.charCodeAt(i++);
      val |= (digit & 127) << n;
      n += 7;
    } while (digit & 128);
    return (val >>> 1) ^ -(val & 1);
  }
  const nv = read(),
    nf = read(),
    prev = [0, 0, 0];
  const points = Array.from({ length: nv }, () => prev.map((n, k) => (prev[k] = n + read()) / 4096));
  let index = 0,
    mat = 0;
  const next = () => points[(index += read())];
  return Array.from({ length: nf }, () => [next(), next(), next(), (mat += read())]);
}
function flipParts(mesh, def, layers) {
  const mirrored = new Set(layers?.filter((f) => f.mirror).map((f) => f.part + 1));
  if (!mirrored.size) return mesh;
  const { offset, yaw, scale } = def.model,
    cos = Math.cos(yaw),
    sin = Math.sin(yaw);
  const copies = new Map();
  function flip(v) {
    if (copies.has(v)) return copies.get(v);
    const [x, y, z] = v;
    const dx = 2 * (x * cos + z * sin + (offset[0] - def.footprint.w / 2) / scale);
    const p = [x - dx * cos, y, z - dx * sin];
    copies.set(v, p);
    return p;
  }
  return mesh.map((tri) => (mirrored.has(tri[3]) ? [flip(tri[0]), flip(tri[2]), flip(tri[1]), tri[3]] : tri));
}
export function pixelMesh(def, pose, view, meshes = MESHES, facings) {
  const asset = def?.model?.asset;
  if (!asset || !meshes[asset]) return;
  if (!decoded.has(asset)) {
    if (decoded.size >= 48) decoded.delete(decoded.keys().next().value);
    decoded.set(asset, unpackMesh(meshes[asset]));
  }
  const layers = {};
  const {
    pix,
    uv,
    frame: [dx, dy, w, h],
  } = raster(
    flipParts(decoded.get(asset), def, facings),
    def,
    view,
    layers,
    pose,
    facings?.length ? 'surface' : false,
  );
  const idx = new Uint8Array(w * h);
  for (let i = 0; i < idx.length; i++) {
    if (pix[i * 2]) idx[i] = (pix[i * 2] - 1) * 8 + pix[i * 2 + 1] + 1;
    else if (pix[(i + 1) * 2] || pix[(i - 1) * 2] || pix[(i + w) * 2] || pix[(i - w) * 2]) idx[i] = 255;
  }
  return { idx, dx, dy, w, h, layers, uv };
}

export function printSurface(view, o, def, tex, size, inset, color) {
  const pose = poseOf(o, def.footprint),
    fp = def.footprint;
  const vertex = (x, z) => {
    const v = localToWorld(
      pose,
      fp,
      fp.w * (inset + ((1 - inset * 2) * x) / size),
      fp.d * (inset + ((1 - inset * 2) * z) / size),
    );
    return view.project(v.x, v.z, pose.lift + 0.022);
  };
  for (let i = 0; i < size * size; i++) {
    if (color && tex[i] !== '1') continue;
    const x = i % size,
      z = Math.floor(i / size);
    view.poly(
      [vertex(x, z), vertex(x + 1, z), vertex(x + 1, z + 1), vertex(x, z + 1)],
      color || '#' + tex.slice(i * 6, i * 6 + 6),
    );
  }
}
