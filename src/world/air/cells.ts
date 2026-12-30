import type { Room } from '../rooms';
import { bounds, contains, point, mix, signedArea, type Point } from '../free/math';

/** Integrate an oriented polygon inside a single square metre. Signed areas
 * let the same calculation handle re-entrant corners and interior holes.
 * Only cells on a shaped room's boundary need clipping. */
function slice(loop: Point[], axis: 'x' | 'z', edge: number, sign: number) {
  const out: Point[] = [];
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[j],
      b = loop[i];
    const inside = (a[axis] - edge) * sign >= 0;
    const next = (b[axis] - edge) * sign >= 0;
    if (inside !== next) out.push(mix(a, b, (edge - a[axis]) / (b[axis] - a[axis])));
    if (next) out.push(b);
  }
  return out;
}
export function roomCells(r: Room, add: (x: number, z: number, center: Point, area: number) => void) {
  if (!r.rings) {
    for (const t of r.tiles) add(t.x, t.z, point(t.x + 0.5, t.z + 0.5), 1);
    return;
  }
  const rings = r.rings,
    box = bounds(rings[0]);
  for (let z = Math.floor(box.z0); z < box.z1; z++) {
    const strip = rings.map((path) => slice(slice(path, 'z', z, 1), 'z', z + 1, -1));
    for (let x = Math.floor(box.x0); x < box.x1; x++) {
      const parts = strip.map((path) => slice(slice(path, 'x', x, 1), 'x', x + 1, -1));
      const area = parts.reduce((s, path, i) => s + (i ? -1 : 1) * Math.abs(signedArea(path)), 0);
      if (area <= 0.000001) continue;
      let center = point(x + 0.5, z + 0.5);
      if (!contains(rings, center)) {
        const loop = parts[0];
        const mid = loop.reduce((a, b) => point(a.x + b.x, a.z + b.z), point(0, 0));
        center = point(mid.x / loop.length, mid.z / loop.length);
        if (!contains(rings, center)) {
          // For a crescent the centre of mass can lie outside the room.
          // Move a fraction of a millimetre towards the inner side of a chord.
          outer: for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
            const a = loop[j],
              b = loop[i];
            for (const sign of [-0.001, 0.001]) {
              const q = point((a.x + b.x) / 2 + (a.z - b.z) * sign, (a.z + b.z) / 2 + (b.x - a.x) * sign);
              if (q.x > x && q.x < x + 1 && q.z > z && q.z < z + 1 && contains(rings, q)) {
                center = q;
                break outer;
              }
            }
          }
        }
      }
      add(x, z, center, area);
    }
  }
}
