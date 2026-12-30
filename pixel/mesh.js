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
export function pixelMesh(def, pose, view, meshes = MESHES) {
  const asset = def?.model?.asset;
  if (!asset || !meshes[asset]) return;
  if (!decoded.has(asset)) {
    if (decoded.size >= 48) decoded.delete(decoded.keys().next().value);
    decoded.set(asset, unpackMesh(meshes[asset]));
  }
  const layers = {};
  const {
    pix,
    frame: [dx, dy, w, h],
  } = raster(decoded.get(asset), def, view, layers, pose);
  const idx = new Uint8Array(w * h);
  for (let i = 0; i < idx.length; i++) {
    if (pix[i * 2]) idx[i] = (pix[i * 2] - 1) * 8 + pix[i * 2 + 1] + 1;
    else if (pix[(i + 1) * 2] || pix[(i - 1) * 2] || pix[(i + w) * 2] || pix[(i - w) * 2]) idx[i] = 255;
  }
  return { idx, dx, dy, w, h, layers };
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
