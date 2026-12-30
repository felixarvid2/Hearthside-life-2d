// Placed catalogue flights cut their exact outline at the storey above.
// There is no second (rounded and destructive) copy of the cutout in floors.
import type { Lot, PlacedObject } from '../../core/types';
import type { ObjectDef } from '../../content/types';
import type { StairGeometry, StairLink } from '../levels';
import { STAIR_OBJECTS as exterior } from '../../content/exteriorObjects';
import { STAIR_OBJECTS as basic } from '../../content/stairBasic';
import { point, corners, overlaps, bounds, type Point } from './math';
import { localToWorld, footprint as polygon, exact } from './pose';
const stairs = new Map([...exterior, ...basic].map((o) => [o.id, o]));
export function wells(lot: Partial<Pick<Lot, 'objects'>>, level: number) {
  const result: Point[][][] = [];
  if (level < 1) return result;
  for (const o of Object.values(lot.objects ?? {})) {
    if (o.level + 1 !== level || !o.pose) continue;
    const d = stairs.get(o.defId);
    if (d) result.push([polygon(o, d.footprint)]);
  }
  return result;
}

export function fittedStair(o: PlacedObject, def: ObjectDef): StairGeometry {
  const p = o.pose!,
    fp = def.footprint,
    spec = def.stair!;
  const shape = polygon(o, fp),
    b = bounds(shape),
    footprint = [];
  for (let z = Math.floor(b.z0); z < Math.ceil(b.z1); z++)
    for (let x = Math.floor(b.x0); x < Math.ceil(b.x1); x++)
      if (overlaps(corners(x, z, 1, 1), shape)) footprint.push({ x, z });
  const links: StairLink[] = [];
  const section = (foot: Point, head: Point, tread: (t: number) => Point, cost: number) => {
    const at = (q: Point, level = o.level) => ({ ...exact(localToWorld(p, fp, q.x, q.z)), level });
    const cells = Array.from({ length: 17 }, (_, j) => at(tread((j + 0.5) / 17)));
    links.push({
      objectId: o.id,
      level: o.level,
      foot: at(foot),
      head: at(head, o.level + 1),
      cells,
      cost: cost * 1.6,
    });
  };
  if (def.id === 'stair-landing') {
    section(
      point(0.5, 2 + 0.4 / p.sz),
      point(2 + 0.4 / p.sx, 0.5),
      (t) => {
        if (t < 0.5) return point(0.5, 2 - 3 * t);
        return point(0.5 + (t - 0.5) * 3, 0.5);
      },
      1.5 * (p.sx + p.sz) + 0.8,
    );
  } else if (spec.kind === 'straight') {
    const n = Math.max(1, Math.floor((fp.w * p.sx) / 0.8));
    for (let j = 0; j < n; j++) {
      const x = (fp.w * (j + 0.5)) / n;
      section(
        point(x, fp.d + 0.4 / p.sz),
        point(x, -0.4 / p.sz),
        (t) => point(x, (1 - t) * fp.d),
        fp.d * p.sz + 0.8,
      );
    }
  } else {
    const count = spec.length === 4 ? 4 : 3;
    const around = (t: number) => {
      const a = ((t * count - 2) * Math.PI) / 2;
      return point(1 + 0.693 * Math.cos(a + Math.PI * 0.25), 1 - 0.693 * Math.sin(a + Math.PI * 0.25));
    };
    // Start on the front-left tread, turn around the post, leave over the north edge.
    section(
      point(0.5, 2 + 0.4 / p.sz),
      point(count === 4 ? 0.5 : 1.5, -0.4 / p.sz),
      (t) => around((t * (count - 1)) / count),
      (count * (p.sx + p.sz)) / 2 + 0.8,
    );
  }
  return { object: o, spec, footprint, links };
}
