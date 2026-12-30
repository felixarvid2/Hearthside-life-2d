// A street address can contain a ground floor, a cellar and several
// separate apartments. Select one accessible cut plane, keeping their
// occupants, furniture and clocks entirely independent.
import { flats, streetId } from '../../src/world/city/blocks';
import { floorWalk, RISERS } from '../../src/world/city/landing';

export function storeyAt(f, root) {
  const { city, plot, state: st, s } = f;
  const floors = flats(city, root);
  const preferred = st.look?.lotId || st.inspect;
  const show = floors.find((q) => q.id === preferred);
  if (show) return show;
  if (st.look?.trip) {
    const r = s.passages?.[st.look.trip];
    if (r && floors.some((p) => r.from === p.id || r.to === p.id)) {
      const h = st.look.height ?? 0;
      if (h < -0.1) return floors[0];
      return (
        floors
          .slice()
          .reverse()
          .find((p) => (p.lift || 0) <= h + 0.05) || root
      );
    }
  }
  if (streetId(plot) === root.id) return plot;
  // Looking past an address close to street level must not hide a
  // traveller or a nearby shop on the pavement behind a tall facade.
  if (
    st.look &&
    Math.abs(st.look.x - root.steps.x) < root.lot.width * 0.77 &&
    Math.abs(st.look.z - root.steps.z) < root.lot.depth * 0.9
  )
    return root;
  return floors.at(-1);
}

const outline = '#603f45',
  dark = '#57394a';
const facades = [
  ['#da926d', '#b76653'],
  ['#ebb579', '#c77c59'],
  ['#f5cb92', '#c58b69'],
];
function wall(f, p, axis, side, h) {
  const { v, project } = f;
  const along = axis ? p.x : p.z,
    len = axis ? p.lot.width : p.lot.depth;
  const line = axis ? (side ? p.bottom : p.z) : side ? p.right : p.x;
  const at = (d, k) => (axis ? project(along + d, line, k) : project(line, along + d, k));
  const a = at(0, h),
    b = at(len, h);
  const shade = a[0] < b[0] === a[1] < b[1] ? 1 : 0;
  const brick = facades[Math.abs(p.row + p.col) % facades.length][shade];
  const face = (x, y, w, d, c, r) => v.poly([at(x, y), at(x + w, y), at(x + w, y + d), at(x, y + d)], c, r);
  const cellar = h < 0,
    hi = cellar ? 0 : h,
    low = cellar ? h : 0;
  face(0, low, len, hi - low, cellar ? (shade ? '#493345' : '#705053') : brick, outline);
  const edges = shade ? '#8f534b' : '#ac684e',
    cap = shade ? '#e7ab73' : '#ffe1a3';
  for (let level = low; level < hi; level += 3) {
    face(0, level, len, 0.23, cellar ? '#855346' : edges);
    face(0, level + 2.72, len, 0.26, cellar ? '#a4674e' : cap, outline);
    face(0, level + 2.61, len, 0.11, cellar ? '#543449' : edge(shade));
    const width = 3,
      opening = p.steps.x - p.x;
    for (let i = 0; i < len - 0.1; i += width) {
      const u = i + width / 2;
      if (u + 0.8 > len) continue;
      const [a, b] = at(u, level);
      if (!f.visible(a, b, 85, 110)) continue;
      if (!cellar) face(i + 0.06, level + 0.23, 0.23, 2.38, cap);
      if (cellar) {
        face(i + 0.1, level + 0.3, Math.min(width - 0.2, len - i - 0.2), 2.2, '#271d300f', '#3d293744');
        face(i + 0.45, level + 1.91, 2.1, 0.4, '#35253c', outline);
        for (let j = 0; j < 5; j++) face(i + 0.55 + j * 0.4, level + 1.95, 0.32, 0.32, '#b18761');
        continue;
      }
      if (axis && side && Math.abs(opening - u) < 1.9) {
        if (level === 0 && Math.abs(opening - u) <= 1) {
          face(opening - 0.76, 0.03, 1.52, 2.4, cap, outline);
          face(opening - 0.64, 0.03, 1.28, 2.26, '#265b5c', dark);
          for (let j = 0; j < 2; j++) face(opening - 0.56 + j * 0.59, 0.78, 0.51, 1.41, '#8ebcc2', dark);
        }
        continue;
      }
      const bright = (i + level + p.col + side) % 3 === 0;
      const light = f.s.clock.minutes % 1440 >= 1100 || f.s.clock.minutes % 1440 < 360;
      const lit = light && bright;
      face(u - 0.86, level + 0.44, 1.74, 1.84, edges);
      face(u - 0.84, level + 0.57, 1.68, 1.79, cap, outline);
      face(u - 0.72, level + 0.7, 1.44, 1.53, '#75494a', dark);
      for (const dx of [-0.61, 0.045]) {
        face(
          u + dx,
          level + 0.8,
          0.55,
          1.35,
          lit ? '#ffb74e' : light ? '#496382' : shade ? '#6fa0ad' : '#86bfc2',
        );
        face(u + dx, level + 0.8, 0.55, 0.44, lit ? '#ffe87d' : light ? '#665976' : '#94d4c7');
        face(u + dx, level + 1.84, 0.55, 0.29, lit ? '#fff5b4' : light ? '#806582' : '#c3eee0');
      }
      face(u - 0.94, level + 0.5, 1.89, 0.16, '#ffe7b0', edges);
      if ((i / 3 + level / 3 + p.row) % 3 === 0) {
        face(u - 0.81, level + 0.49, 1.62, 0.33, '#965146', dark);
        face(u - 0.88, level + 0.78, 1.76, 0.14, '#437359');
        for (let j = 0; j < 5; j++) {
          const [x, y] = at(u - 0.64 + j * 0.32, level + 0.88 + ((i + j) % 3) * 0.07);
          v.box(x - 4, y - 4, 9, 5, j % 2 ? '#619953' : '#9bad48');
          v.box(x - 3, y - 5, 4, 4, j % 3 ? '#ffc161' : '#de6960');
        }
      }
    }
  }
}
const edge = (shade) => (shade ? '#904a43' : '#b16d4f');
export function podium(f, p) {
  const { v, project } = f,
    h = p.lift;
  const z = project(p.x, p.z)[1];
  const front = project(p.x, p.bottom)[1] > z,
    right = project(p.right, p.z)[1] > z,
    cellar = h < 0;
  for (const [axis, side] of [
    [0, right],
    [1, front],
  ])
    wall(f, p, axis, cellar ? !side : side, h);
  if (cellar) return;
  const tile = (x, z, w, d, c, l) =>
    v.poly(
      [
        [x, z],
        [x + w, z],
        [x + w, z + d],
        [x, z + d],
      ].map(([i, j]) => project(i, j, h)),
      c,
      l,
    );
  tile(p.x, p.z, p.right - p.x, p.bottom - p.z, '#c79878', outline);
  for (let row = 0; row < p.lot.depth; row++)
    tile(p.x, p.z + row, p.lot.width, 1, row % 2 ? '#dca886' : '#e0ad8a', '#c99777');
  for (let col = 0; col < p.lot.width; col += 2) tile(p.x + col, p.z, 2, p.lot.depth, '#c9977708', '#c99777');
  for (const d of [p.x, p.right - 0.22]) tile(d, p.z, 0.22, p.lot.depth, '#ffdea4', outline);
  for (const d of [p.z, p.bottom - 0.22]) tile(p.x, d, p.lot.width, 0.22, '#ffdea4', outline);
  // The coping and handrails stay outside the playable surface, with one
  // clear break on the landing. The rest of the terrace can be furnished.
  for (const side of [0, 1, 2, 3]) {
    const len = side % 2 ? p.lot.width : p.lot.depth;
    const at = (k, y) =>
      side % 2
        ? project(p.x + k, side === 1 ? p.z : p.bottom, h + y)
        : project(side === 0 ? p.x : p.right, p.z + k, h + y);
    for (let i = 0; i < len; i += 2) {
      if (side === 3 && i + 2 >= p.steps.x - p.x - 0.2 && i < p.steps.x - p.x + 0.8) continue;
      const j = Math.min(i + 2, len);
      const rail = (a, b, c, d, fill, edge) =>
        v.poly([at(a, b), at(a + c, b), at(a + c, b + d), at(a, b + d)], fill, edge);
      rail(i, 0, j - i, 0.21, '#d68a5c', outline);
      rail(i, 0.6, j - i, 0.07, '#b66f51', outline);
      for (let k = i; k < j; k += 0.4) rail(k, 0.21, 0.055, 0.67, '#975449');
      rail(i, 0.85, j - i, 0.13, '#ffe7a9', outline);
      rail(i, 0, 0.13, 1.05, '#e4aa78', outline);
    }
  }
}

function stair(f, bottom, plot, flag) {
  const pts = floorWalk(plot, bottom),
    { v, project } = f;
  const board = (x, z, h, w, d, r, wood = true) => {
    const east = project(x + w, z)[1] > project(x, z)[1],
      south = project(x, z + d)[1] > project(x, z)[1];
    const corners = [project(x, z, h), project(x + w, z, h), project(x + w, z + d, h), project(x, z + d, h)];
    for (const [a, b, c] of [
      [east ? 1 : 3, east ? 2 : 0, '#80504a'],
      [south ? 2 : 0, south ? 3 : 1, '#a9664a'],
    ]) {
      const u = corners[a],
        t = corners[b];
      v.poly([u, t, [t[0], t[1] + r], [u[0], u[1] + r]], c, outline);
    }
    v.poly(corners, wood ? '#f2c48c' : '#62a698', outline);
  };
  const runs = pts.slice(1, -1);
  const width = 0.53;
  for (const i of [0, 1]) {
    const arr = runs.slice(i * (RISERS + 1), (i + 1) * (RISERS + 1));
    for (let s = 1; s < arr.length; s++) {
      const before = arr[s - 1],
        step = arr[s];
      const x = Math.min(before.x, step.x),
        z = step.z - width / 2;
      board(x, z, step.height, Math.abs(step.x - before.x), width, 6);
    }
    const a = arr[0],
      b = arr.at(-1),
      delta = i ? 0.24 : -0.24;
    const g = v.ctx;
    for (const j of [0, 2, 4, 6, 8]) {
      const { x, z, height } = arr[j],
        u = project(x, z + delta, height);
      v.box(u[0] - 1, u[1] - 19, 3, 20, outline);
      v.box(u[0] - 1, u[1] - 19, 1, 18, '#e1ac67');
    }
    const rail = (h, w, c) => {
      g.lineWidth = w;
      g.strokeStyle = c;
      g.beginPath();
      g.moveTo(...project(a.x, a.z + delta, a.height + h));
      g.lineTo(...project(b.x, b.z + delta, b.height + h));
      g.stroke();
    };
    rail(0.63, 4, dark);
    rail(0.66, 2, '#fccf85');
    g.lineWidth = 1;
  }
  const a = pts[0];
  board(a.x - 0.64, a.z - 0.52, bottom, 0.99, 1.04, 5, false);
  const turn = runs[RISERS];
  board(turn.x - 0.68, a.z - 0.52, bottom + 1.5, 0.69, 1.04, 6, false);
  if (flag) board(a.x - 0.64, a.z - 0.52, bottom + 3, 0.99, 1.04, 5, false);
}
export function frontStair(f, p) {
  const { v, project, city } = f,
    h = p.lift || 0,
    site = p.steps;
  const [x, y] = project(site.x + 1.97, site.z - 0.24, h);
  const floors = flats(city, p),
    min = Math.min(0, ...floors.map((a) => a.lift || 0));
  const tracked = f.state.look;
  const top = Math.max(
    h,
    tracked?.trip && Math.abs(tracked.x - site.x) < 4.4 && Math.abs(tracked.z - site.z) < 0.6
      ? Math.ceil(tracked.height / 3) * 3
      : 0,
  );
  if (!f.visible(x, y, 190, Math.max(262, top * 30 + 130))) return;
  const near = project(p.x, p.bottom)[1] > project(p.x, p.z)[1];
  if ((min < 0 || top > 0) && (near || tracked?.trip || h < 0)) {
    const bottom = h < 0 || (tracked?.trip && tracked.height < 0) ? min : 0;
    for (let j = bottom; j < top; j += 3) stair(f, j, p, j === top - 3);
  }
  const px = site.x + 1.97,
    pz = site.z - 0.24;
  // Enamel sign, visible on all floors. Keep it separate from the bus
  // flag, the letterbox and the path through the front door.
  const depth = project(px, pz)[1];
  f.queue.push([
    depth + 4,
    () => {
      v.box(x - 3, y - 57, 7, 59, outline);
      v.box(x - 1, y - 55, 3, 55, '#ce8e55');
      v.box(x - 14, y - 67, 29, 30, outline);
      v.box(x - 12, y - 65, 25, 26, '#ffdea2');
      v.box(x - 10, y - 63, 21, 22, '#27786e');
      for (let i = 0; i < 3; i++) {
        v.box(x - 7 + i * 5, y - 49 - i * 4, 5, 3, '#f9df99');
        v.box(x - 4 + i * 5, y - 52 - i * 4, 2, 5, '#ffebc1');
      }
      const tap = Math.max(16, 18 / v.scale);
      v.visible.set('stairs:' + p.id, [x, y - 52]);
      v.hits.push({
        p: { kind: 'address', lotId: p.id },
        test: (a, b) => Math.max(Math.abs(a - x), Math.abs(b - y + 52)) < tap,
      });
    },
  ]);
}
