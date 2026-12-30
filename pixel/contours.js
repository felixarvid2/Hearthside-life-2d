// Free wall surfaces live in the scene depth queue. A path is sorted in
// short strips instead of a single billboard at the centre of a long wall.
import { computeRooms, roomAtPoint } from '../src/world/rooms';
import { boundaries, hasContours } from '../src/world/free/edges';
import {
  add,
  along,
  bounds,
  clamp,
  dist,
  flatten,
  intersect,
  left,
  lengthOf,
  mix,
  mul,
  point,
  sub,
  unit,
} from '../src/world/free/math';
import { poseOf } from '../src/world/free/pose';
import { canvas, tone } from './figures';

const colour = (ink, n) => 'rgb(' + tone(ink, n).join(',') + ')';
const project = (v, p, h = 0) => v.project(p.x, p.z, h);
export function trace(v, rings, height = 0) {
  const g = v.ctx;
  g.beginPath();
  for (const r of rings) {
    for (let i = 0; i < r.length; i++) {
      const a = project(v, r[i], height);
      if (i === 0) g.moveTo(...a);
      else g.lineTo(...a);
    }
    g.closePath();
  }
}
export function surfaces(view, ceiling = false) {
  const g = view.ctx,
    lot = view.lot;
  for (const f of lot.patches || []) {
    if (f.level !== view.level || !f.rings.length) continue;
    if (ceiling) {
      if (!f.ceiling) continue;
      trace(view, f.rings, 2.1);
      g.fillStyle = f.ceiling;
      g.fill('evenodd');
      g.strokeStyle = '#5e3533';
      g.stroke();
      continue;
    }
    if (!f.finish) continue;
    g.save();
    trace(view, f.rings);
    g.clip('evenodd');
    const box = bounds(f.rings[0]);
    for (let z = Math.floor(box.z0); z < box.z1; z++)
      for (let x = Math.floor(box.x0); x < box.x1; x++) {
        view.floorTile(x, z, f.finish);
        if (view.grid && !sketches.has(view.displayed)) view.tile(x, z, 1, 1, '#ffffff0d', '#4327324d');
      }
    g.restore();
  }
}

// Visibility polygon including tangent rays around corners. Light escapes
// through the actual window or a door and stops at the next solid divider.
function poolOfLight(origin, radius, edges) {
  const rays = [];
  for (let i = 0; i < 64; i++) rays.push((i * Math.PI) / 32);
  for (const e of edges)
    for (const p of [e.a, e.b]) {
      const a = Math.atan2(p.z - origin.z, p.x - origin.x);
      rays.push(a - 0.00005, a + 0.00005);
    }
  rays.sort((a, b) => a - b);
  return rays.map((angle) => {
    const tip = add(origin, point(Math.cos(angle) * radius, Math.sin(angle) * radius));
    let t = 1;
    for (const e of edges) {
      const hit = intersect(origin, tip, e.a, e.b);
      if (hit && hit.t > 1e-6 && hit.t < t) t = hit.t;
    }
    return mix(origin, tip, t);
  });
}
function illumination(v, p, edges, radius) {
  const close = edges.filter(
    (e) =>
      !e.opening &&
      Math.min(e.a.x, e.b.x) <= p.x + radius &&
      Math.max(e.a.x, e.b.x) >= p.x - radius &&
      Math.min(e.a.z, e.b.z) <= p.z + radius &&
      Math.max(e.a.z, e.b.z) >= p.z - radius,
  );
  return poolOfLight(p, radius, close);
}
// Computed on lot edits, never once per frame. World-space light polygons
// and samples remain valid while panning and zooming.
const memory = new WeakMap();
export function contourScene(v) {
  const lot = v.lot,
    level = v.level;
  if (!lot || !hasContours(lot, level)) return;
  let found = memory.get(lot);
  if (
    found &&
    found.key === lot.strokes &&
    found.level === level &&
    found.r === v.r &&
    found.walls === v.walls &&
    found.revision === v.geometryRevision
  )
    return found;
  const rooms = computeRooms(lot, level),
    edges = boundaries(lot, level, v.content),
    strips = [],
    lights = new Map(),
    sun = [];
  const [dx, dz] = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ][v.r];
  const outside = (p) => roomAtPoint(rooms, p)?.outdoor ?? true;
  for (const w of Object.values(lot.strokes || {})) {
    if (w.level !== level) continue;
    const path = flatten(w.points),
      length = lengthOf(path),
      count = Math.ceil(length / 0.42);
    const pointAt = (t) => along(path, clamp(t, 0, length));
    for (let k = 0; k < count; k++) {
      const a = (length * k) / count,
        b = (length * (k + 1)) / count;
      const mid = pointAt((a + b) * 0.5),
        n = left(mid.dir);
      const facing = dx * n.x + dz * n.z;
      const normal = mul(n, facing >= 0 ? 1 : -1);
      const side = facing >= 0 ? 'b' : 'a',
        f = side === 'a' ? w.sideA : w.sideB;
      const palette = v.content.wallDesigns[f.designId]?.palettes.find((q) => q.id === f.paletteId);
      const ink = f.tint || palette?.colors[0] || '#efbb77';
      const front = add(mid.p, mul(normal, 0.05)),
        back = sub(mid.p, mul(normal, 0.05));
      const high = v.walls === 'up' || (v.walls === 'cutaway' && outside(back) && !outside(front));
      const height = high ? Math.round(w.height * 22) : v.walls === 'down' ? 3 : 9;
      const part = {
        id: w.id + '#' + k,
        wall: w,
        centre: mid.p,
        cols: [],
        normal,
        side,
        height,
        high,
        pattern: f.pattern || f.designId,
        ink,
        shade: colour(ink, 0.958 + 0.06 * (normal.x * dx - normal.z * dz)),
        highlight: colour(ink, 1.08),
      };
      // Sample by world distance to avoid vanishing end faces seen edge-on.
      for (let i = 0; i <= Math.ceil((b - a) * 40); i++) {
        const s = a + ((b - a) * i) / Math.ceil((b - a) * 40);
        const o = w.insets.find((o) => Math.abs(o.at - s) <= o.width / 2);
        const door = o && v.content.openings[o.defId]?.kind === 'door';
        part.cols.push({ s, p: pointAt(s).p, op: o, door, along: o ? (s - o.at) / o.width + 0.5 : 0 });
      }
      strips.push(part);
    }
  }
  const lamps = Object.values(lot.objects).filter((o) => o.level === level && o.defId.includes('lamp'));
  for (const o of lamps) {
    const p = poseOf(o, v.content.objects[o.defId].footprint);
    lights.set(o.id, illumination(v, p, edges, 3.8));
  }
  const done = new Set();
  for (const e of edges) {
    const op = e.opening;
    if (!op || e.door || done.has(op.id)) continue;
    done.add(op.id);
    const mid =
      'at' in op ? along(flatten(e.wall.points), op.at) : { p: mix(e.a, e.b, 0.5), dir: unit(sub(e.b, e.a)) };
    let n = left(mid.dir);
    if (outside(add(mid.p, mul(n, 0.1)))) n = mul(n, -1);
    const p = add(mid.p, mul(n, 0.03));
    if (!outside(p)) sun.push({ p, n, shape: illumination(v, p, edges, 2.5), w: op.width || 1 });
  }
  const result = {
    key: lot.strokes,
    level,
    r: v.r,
    walls: v.walls,
    revision: v.geometryRevision,
    strips,
    lights,
    sun,
  };
  memory.set(lot, result);
  return result;
}
export function sunlight(v, scene) {
  if (!scene) return;
  const now = (v.displayed.clock.minutes / 60) % 24;
  const elevation = Math.sin(((now - 6) * Math.PI) / 12);
  if (elevation <= 0) return;
  const g = v.ctx,
    gain = v.displayed.weather?.current === 'rain' ? 0.25 : 1;
  for (const { p, n, shape, w } of scene.sun) {
    const side = mul(left(n), w * 0.42),
      l = add(p, side),
      r = sub(p, side);
    const reach = add(
      mul(n, 1.2 + 0.65 * (1 - elevation)),
      mul(left(n), 0.84 * Math.cos((Math.PI * now) / 12)),
    );
    const far = add(p, reach);
    g.save();
    trace(v, [shape]);
    g.clip();
    g.globalAlpha *= gain * elevation;
    v.poly(
      [l, r, add(r, reach), add(l, reach)].map((q) => project(v, q)),
      '#fff6b05e',
    );
    v.line(...project(v, p), ...project(v, far), '#92715565');
    g.restore();
  }
}

export function clipLamp(v, shape) {
  if (!shape) return;
  const g = v.ctx;
  // Extrude the footprint straight up to the light source.
  trace(v, [shape]);

  for (let i = 0; i < shape.length; i++) {
    const a = shape[i],
      b = shape[(i + 1) % shape.length];
    const [x, y] = project(v, a),
      [u, w] = project(v, b);
    if (x === u) continue;
    // Consistent winding prevents dark gaps where two extrusions meet.
    const [a0, b0, a1, b1] = x < u ? [x, y, u, w] : [u, w, x, y];
    g.moveTo(a0, b0);
    g.lineTo(a0, b0 - 45);
    g.lineTo(a1, b1 - 45);
    g.lineTo(a1, b1);
    g.closePath();
  }
  g.clip();
}

export function freeWalls(view, scene, addToQueue, occlude) {
  if (!scene) return;
  const open = new Set();
  const visitors = Object.values(view.displayed.people)
    .map((p) => p.location)
    .filter((l) => l.kind === 'lot' && l.lotId === view.lot.id && l.level === view.level);
  for (const s of scene.strips) {
    const [x, y] = project(view, s.centre);
    if (Math.abs(x) > view.aw / view.scale / 2 + 50 || Math.abs(y) > view.ah / view.scale / 2 + 110) continue;
    if (s.cols.some((c) => c.door) && visitors.some((p) => dist(p, s.centre) < 0.81))
      for (const c of s.cols) if (c.door) open.add(c.op.id);
    addToQueue(y, () => occlude(s.id, x, y, 10, s.height, () => printStrip(view, s, open)));
  }
}

// Rasterise at native pixel pitch before applying camera zoom. Drawing
// translucent one-pixel columns onto a scaled canvas leaves vertical seams.
function printStrip(v, s, open) {
  const key = s.cols.some((c) => c.door && open.has(c.op.id)) ? 'openSprite' : 'closedSprite';
  if (!s[key]) {
    const world = Object.create(v);
    world.x = world.z = 0;
    const pts = s.cols.map((c) => project(world, c.p));
    const x0 = Math.min(...pts.map((p) => p[0])),
      x1 = Math.max(...pts.map((p) => p[0]));
    const y0 = Math.min(...pts.map((p) => p[1])),
      y1 = Math.max(...pts.map((p) => p[1]));
    const source = canvas(x1 - x0 + 1, y1 - y0 + s.height + 4);
    world.ctx = source.getContext('2d');
    world.ctx.translate(-x0, s.height + 3 - y0);
    strip(world, s, open);
    s[key] = { source, x0, y0, y1, x1 };
  }
  const { source, x0, y0, y1, x1 } = s[key],
    h = s.height;
  const [a, b] = v.project(0, 0);
  v.ctx.drawImage(source, a + x0, b + y0 - h - 3);
  const p = add(s.centre, mul(s.normal, 0.34));
  const pick = {
    kind: 'wall',
    wallId: s.wall.id,
    side: s.side,
    level: s.wall.level,
    tile: { x: Math.floor(p.x), z: Math.floor(p.z), at: p },
  };
  v.hits.push({
    p: pick,
    test: (u, j) => u >= a + x0 - 1 && u <= a + x1 + 1 && j >= b + y0 - h - 2 && j <= b + y1,
  });
  v.visible.set(s.wall.id, [a + (x0 + x1) / 2, b + y0 - h]);
}
function strip(v, s, open) {
  const { high, height: h, side, wall } = s;
  let px = -Infinity,
    x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity;
  for (const c of s.cols) {
    const [x, y] = project(v, c.p);
    if (x === px && x0 !== x1) continue;
    px = x;
    x0 = Math.min(x, x0);
    x1 = Math.max(x, x1);
    y0 = Math.min(y, y0);
    y1 = Math.max(y, y1);
    const col = (lo, hi, ink) => {
      if (hi >= lo) v.box(x, y - hi, 1, hi - lo + 1, ink);
    };
    const tick = Math.round(c.s * 24),
      w = c.op;
    if (!high && w) {
      col(0, 1, c.door ? '#c79363' : '#995942');
      if (!c.door) col(2, Math.min(h, 5), '#aadfea');
      else if (c.along < 0.07 || c.along > 0.93) col(0, h, '#885238');
      continue;
    }
    const lintel = !!w && c.door && open.has(w.id) && c.along > 0.065 && c.along < 0.935;
    const def = w && v.content.openings[w.defId];
    const top = def ? Math.min(h - 4, Math.round((def.height + def.sill) * 22)) : h;
    col(lintel ? top : 0, h, s.shade);
    if (!lintel) {
      col(0, 2, '#863e32');
      col(3, 4, '#c07648');
      col(5, 5, '#fed89b');
    }
    if (high && !w) {
      if (/brick/.test(s.pattern)) {
        for (let k = 7; k < h - 4; k += 6) {
          col(k, k, '#fff1c25f');
          if ((tick + (k % 12 === 7 ? 0 : 6)) % 12 === 0) col(k, Math.min(k + 6, h - 4), '#fff1c25f');
        }
      } else if (/panel|wood/.test(s.pattern)) {
        if (tick % 5 === 0) col(6, h - 4, '#65432e36');
        for (let k = 14; k < h - 6; k += 10) col(k, k, '#7c422b42');
      } else if (tick % 6 < (/stripe/.test(s.pattern) ? 3 : 1)) col(6, h - 4, '#fff4d73e');
    }
    if (w && high) {
      const t = w.flip ? 1 - c.along : c.along,
        lb = c.door ? 0 : Math.round(def.sill * 22),
        edge = Math.min(t, 1 - t) * w.width;
      if (!lintel) {
        col(lb, top, '#61312d');
        if (edge > 0.03) col(lb + 1, top - 1, '#fbd093');
        if (edge > 0.09) {
          col(lb + 3, top - 3, c.door ? '#ac5934' : '#81cddc');
          if (c.door) {
            if (edge > 0.14) {
              col(lb + 5, Math.round(top * 0.44), '#ee9d5a');
              col(Math.round(top * 0.51), top - 6, '#e39757');
            }
            if (t > 0.75 && t < 0.88) col(19, 22, w.access ? '#603335' : '#ffe66e');
          } else {
            col(lb + 4, lb + 6, '#c2fff4');
            col(top - 7, top - 5, '#f7ffee');
            if (Math.abs(t - 0.5) < 0.055) col(lb + 2, top - 2, '#fff1cb');
            else if (t < 0.2 || t > 0.8) col(lb + 4, top - 3, '#fdac85');
          }
        }
      } else col(top - 1, top + 1, '#7f4632');
    }
    col(h - 3, h - 2, '#9b5038');
    col(h - 1, h, '#eca663');
    col(h + 1, h + 1, '#ffe4a5');
    col(h + 2, h + 2, '#6a3635');
  }
}

import { sketches } from '../src/building/sketch';
import { rotate } from '../src/world/free/math';

export function guideGrid(v) {
  const pen = sketches.get(v.displayed);
  if (!pen || pen.level !== v.level || v.isolated) return;
  if(pen.cover){v.roof(pen.cover);return}
  const { pitch, angle, origin } = pen.guide;
  if (pitch < 0.1) return;
  const { width: w, depth: d } = v.lot;
  const g = v.ctx;
  g.save();
  trace(v, [[point(0, 0), point(w, 0), point(w, d), point(0, d)]]);
  g.clip();
  const r = (angle * Math.PI) / 180;
  const m = Math.ceil((Math.hypot(w, d) + Math.hypot(origin.x, origin.z)) / pitch) + 1;
  const density = Math.max(1, Math.ceil(5 / (Math.max(0.25, v.scale) * pitch * 24)));
  for (let i = -Math.floor(m / density) * density; i <= m; i += density)
    for (let k = 0; k < 2; k++) {
      const q = (t) => add(origin, rotate(k ? point(i * pitch, t) : point(t, i * pitch), r));
      const c = project(v, q(-m * pitch)),
        b = project(v, q(m * pitch));
      g.beginPath();
      g.moveTo(...c);
      g.lineTo(...b);
      g.strokeStyle = i === 0 ? '#006364a8' : i % (density * 4) === 0 ? '#6643356b' : '#714c3638';
      g.lineWidth = i === 0 ? 1.5 : 0.75;
      g.stroke();
    }
  g.restore();
}

export function preview(v) {
  const pen = sketches.get(v.displayed);
  if (!pen || pen.level !== v.level || v.isolated) return;
  const g = v.ctx,
    accent = pen.ok ? '#22695e' : '#ac3933',
    light = pen.ok ? '#91ffd1' : '#ffb498';
  const line = (from, to, ink, w) => {
    g.beginPath();
    g.moveTo(...from);
    g.lineTo(...to);
    g.strokeStyle = ink;
    g.lineWidth = w;
    g.stroke();
  };
  g.save();
  const scale = clamp(1.25 / v.scale, 0.56, 2.4);
  if (pen.fill) {
    trace(v, pen.fill);
    g.fillStyle = pen.ok ? '#5adbbf65' : '#f9544965';
    g.fill('evenodd');
    g.strokeStyle = accent;
    g.lineWidth = 1.5;
    g.stroke();
  }
  for (const path of pen.paths) {
    const pieces = flatten(path, 0.011);
    if (!pieces.length) continue;
    const poly = [pieces[0].a, ...pieces.map((e) => e.b)].map((p) => project(v, p));
    const stroke = (c, width) => {
      g.beginPath();
      poly.forEach((v, i) => (i ? g.lineTo(...v) : g.moveTo(...v)));
      g.strokeStyle = c;
      g.lineWidth = width;
      g.lineJoin = 'round';
      g.stroke();
    };
    stroke('#663d31', 4.5 * scale);
    stroke(light, 2.4 * scale);
    if (!pen.inset) {
      const at = project(v, along(pieces, lengthOf(pieces) * 0.5).p);
      const label = lengthOf(pieces).toFixed(2) + ' m';
      g.save();
      g.translate(at[0], at[1] - 16 * scale);
      g.scale(scale, scale);
      g.font = 'bold 11px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const w = Math.ceil(g.measureText(label).width + 11);
      v.box(-w / 2, -8, w, 16, accent);
      v.box(-w / 2, -8, w, 1, light);
      g.fillStyle = '#fffded';
      g.fillText(label, 0, 1);
      g.restore();
    }
  }
  if (pen.inset) {
    const { a, b, door, flip } = pen.inset;
    const p = project(v, a),
      q = project(v, b);
    line(p, q, accent, 7 * scale);
    line(p, q, door ? '#ffcd68' : '#a9eeff', 4 * scale);
    if (door) {
      const start = flip ? b : a,
        end = flip ? a : b;
      const arc = (t) => project(v, add(start, rotate(sub(end, start), (t * (flip ? -1 : 1) * Math.PI) / 2)));
      for (let i = 0; i < 16; i += 2) line(arc(i / 16), arc((i + 1) / 16), '#69372c', scale);
      line(arc(1), project(v, start), accent, 2 * scale);
    }
  }
  if(pen.arrange){
    if(pen.ghost){
      const parts=new Map(pen.ghost.map(o=>[o.id,o]));
      const depth=o=>v.project(o.pose.x,o.pose.z)[1]+(o.supportId?3:0);
      for(const o of pen.ghost.slice().sort((a,b)=>depth(a)-depth(b))){
         v.object({...o,previewBase:parts.get(o.supportId)},true);
      }
    }
    if(pen.mark){
      g.setLineDash([3*scale,3*scale]);
      for(const h of pen.handles)line(project(v,pen.mark),project(v,h),accent,1.3*scale);
      g.setLineDash([]);
    }
  }
  const knots = pen.handles;
  if (knots.length > 2 && !pen.closed) {
    g.setLineDash([3 * scale, 3 * scale]);
    line(project(v, knots[0]), project(v, knots[1]), accent, scale);
    line(project(v, knots.at(-2)), project(v, knots.at(-1)), accent, scale);
    g.setLineDash([]);
  }
  for (const [i, p] of knots.entries()) {
    const [x, y] = project(v, p),
      size = (i === pen.active ? 7 : 5.5) * scale;
    const control = pen.arrange ? i===2 : i !== 0 && i !== knots.length - 1 && !pen.closed;
    if (control) {
      v.oval(x, y, size + 1, size + 1, '#563427');
      v.oval(x, y, size - 1, size - 1, '#ffb73c');
    } else {
      v.box(x - size, y - size, size * 2, size * 2, '#4e3026');
      v.box(x - size + scale, y - size + scale, 2 * (size - scale), 2 * (size - scale), light);
    }
    v.box(x - scale, y - scale, 2 * scale, 2 * scale, accent);
  }
  if (pen.mark) {
    const [x, y] = project(v, pen.mark);
    for (const dir of [-1, 1]) {
      line([x + dir * 4 * scale, y], [x + dir * 11 * scale, y], accent, 2 * scale);
      line([x, y + dir * 4 * scale], [x, y + dir * 11 * scale], accent, 2 * scale);
    }
    v.oval(x, y, 3 * scale, 3 * scale, '#fffada');
  }
  g.restore();
}
