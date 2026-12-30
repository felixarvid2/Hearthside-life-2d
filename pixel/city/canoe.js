import { avatar } from '../figures';
import { currentOutfit } from '../../src/characters/outfits';
const wood = '#65333a',
  tan = '#fab660',
  light = '#ffe198',
  boat = '#c45d33',
  water = '#d3ffff',
  charcoal = '#412c38';

function oar(f, b, seat, rider, t) {
  const { v } = f,
    { p, near } = b,
    { side, along, cross, idx } = seat;
  const young = ['baby', 'toddler', 'child'].includes(rider.lifeStage);
  const scale = young ? 0.78 : 1;
  const bend = young ? 0 : Math.sin(t * 4.3 + idx * 0.28);
  const reach = young ? 0 : Math.cos(t * 4.3 + idx * 0.28);
  const lean = bend * 0.08;
  const lo = along + 0.66 * reach,
    hi = along + 0.18 * reach + 0.06;
  const blade = [lo, seat.side * (seat.width + 0.49), 0.04 + 0.19 * bend];
  const handle = [hi, cross - 0.21 * side, 0.44 + 0.69 * scale + 0.09 * bend];
  const point = (u) => blade.map((a, i) => a + (handle[i] - a) * u);
  const [tile, base] = p(along, cross, 0.53);
  const [x, y] = p(along + lean, cross, 0.53);
  const [sx, sy] = p(along + 1, cross, 0.53);
  const profile = Math.abs(sx - tile) > 24;
  const back = !profile && sy < base;
  const fig = avatar(rider.appearance, currentOutfit(rider), 0, back, false, profile, '', rider.lifeStage);
  const ctx = v.ctx;
  function stroke(A, B, col, size) {
    ctx.beginPath();
    ctx.moveTo(...A);
    ctx.lineTo(...B);
    ctx.strokeStyle = col;
    ctx.lineWidth = size;
    ctx.stroke();
    ctx.lineWidth = 1;
  }
  function paddle() {
    if (young || seat.sail) return;
    const a = p(...blade),
      b = p(...handle);
    stroke(a, b, charcoal, 3);
    stroke(a, b, tan, 1.3);
    const s = p(...point(0.23)),
      e = p(...point(0.03));
    stroke(s, e, wood, 7);
    stroke(s, e, '#cf6735', 5);
    stroke(s, e, light, 1.4);
    if (bend < 0) {
      v.oval(a[0], a[1], 6, 2, '#90efeea0');
      for (let j = 0; j < 4; j++)
        v.box(
          a[0] + j * 4 - 7,
          a[1] - Math.floor(Math.sin(j * 8 + t * 4) ** 2 * -bend * 6),
          j % 2 ? 2 : 3,
          2,
          water,
        );
    }
  }
  if (near !== side) paddle();
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * (profile && sx < tile ? -1 : 1), scale);
  // Only the torso wears the PFD. The 40x56 sprites have their chin on row 31.
  ctx.drawImage(fig, 0, 0, 40, 41, -20, -41, 40, 41);
  v.box(-8, -10, 16, 11, wood);
  v.box(-7, -10, 14, 9, '#ee5937');
  v.box(-7, -8, 14, 2, '#ffc844');
  v.box(-7, -4, 14, 1, charcoal);
  if (!back) {
    v.box(profile ? 5 : -1, -10, 2, 10, wood);
    v.box(profile ? 4 : -2, -5, 4, 3, light);
  }
  ctx.restore();
  if (near === side) paddle();
  if (seat.sail) {
    const tint = rider.appearance.skin;
    const a = p(along, cross + near * 0.19, 0.73),
      b = p(along + 0.27, cross + near * 0.36, 0.76 + Math.cos(t * 2) * 0.054);
    stroke(p(-2.39, 0, 0.62), b, wood, 3);
    stroke(a, b, charcoal, 5);
    stroke(a, b, tint, 3);
    stroke(b, p(0.45, 0, 2.1), '#fff3c9', 1);
    v.oval(...b, 3, 3, wood);
    v.oval(...b, 2.2, 2.2, tint);
    return;
  }
  if (young) return;
  const handColor = rider.appearance.skin;
  for (const s of [-1, 1]) {
    const hand = p(...point(s === 1 ? 0.59 : 0.93));
    const elbow = p(along + 0.09 + lean, cross + s * side * 0.29, 0.61 + bend * 0.08);
    const shoulder = p(along + lean, cross + s * side * 0.2, 0.78);
    if (s * side === near) {
      stroke(shoulder, elbow, wood, 6);
      stroke(elbow, hand, wood, 6);
      stroke(shoulder, elbow, '#dc5533', 4);
      stroke(elbow, hand, handColor, 3.8);
    }
    v.oval(...hand, 2.9, 2.8, charcoal);
    v.oval(...hand, 2.15, 2.1, handColor);
  }
}
export function canoe(f, b, craft, people, time, sail) {
  const { p, box, line, face, near } = b;
  const { width: w, length: l, tandem, rows } = craft;
  const rim = [
    [-l, 0],
    [-l + 0.58, -w],
    [l - 0.87, -w],
    [l, 0],
    [l - 0.87, w],
    [-l + 0.58, w],
  ];
  face(
    rim.map(([u, z]) => [u * 0.92, z * 0.8, 0.54]),
    wood,
    wood,
  );
  face(
    rim.map(([u, z]) => [u * 0.82, z * 0.75, 0.54]),
    '#aa5c39',
    wood,
  );
  line([-l + 0.7, 0.15, 0.54], [l - 0.83, 0.15, 0.54], tan);
  line([-l + 0.7, -0.15, 0.54], [l - 0.83, -0.15, 0.54], tan);
  for (const end of [-1, 1]) {
    face(
      [
        [l * end, 0, 0.71],
        [(l - 0.59) * end, -w * 0.82, 0.54],
        [(l - 0.59) * end, w * 0.82, 0.54],
      ],
      light,
      wood,
    );
    line([end * (l - 0.34), 0, 0.63], [end * (l - 0.76), -0.07, 0.58], boat);
  }
  const seats = [];
  for (let idx = 0; idx < rows; idx++) {
    const along = sail ? -1.03 : (l - 0.71) * 2 * ((idx + 0.5) / rows - 0.5) - 0.08;
    box(along - 0.19, along + 0.19, -w, w, 0.44, 0.55, '#ac5934', tan);
    const j = tandem ? idx * 2 : idx;
    const pair = tandem && people[j + 1];
    for (const i of pair ? [j, j + 1] : [j]) {
      const side = i % 2 ? -1 : 1,
        cross = pair ? 0.4 * side : 0;
      seats.push({ sail, idx: i, side, along, cross, width: w, y: p(along, cross, 0.5)[1] });
    }
  }
  seats.sort((a, b) => a.y - b.y);
  if (sail && b.front < 0) rig(f, b, time);
  for (const s of seats) oar(f, b, s, people[s.idx], time);
  if (sail && b.front >= 0) rig(f, b, time);
  line([-l + 0.58, near * w, 0.54], [l - 0.87, near * w, 0.54], wood);
  line([-l + 0.58, near * w, 0.47], [l - 0.87, near * w, 0.47], light);
}
function rig(f, b, t) {
  const { box, face, line, near, p } = b;
  const l = 0.47,
    height = 3.85,
    horn = [l, 0, height - 0.15];
  const flutter = Math.sin(t * 5);
  const heel = near * 0.3 + flutter * 0.1;
  const hem = [l, 0, 2.1];
  box(l - 0.04, l + 0.04, -0.04, 0.04, 0.48, height, '#99523b', tan, wood);
  line([-2.14, 0, 0.56], horn, '#674347');
  line([2.35, 0, 0.57], horn, '#674347');
  line([l, 0, 0.63], [l, 0, height], light);
  const cloth = (a, b, c, red) => {
    face([a, b, c], '#fff4d0', charcoal);
    const along = (x, u) => x.map((value, i) => value * u + a[i] * (1 - u));
    for (let k = 0; k < 4; k++) {
      const u = 0.125 + k * 0.25;
      face([along(b, u), along(c, u), along(c, u + 0.13), along(b, u + 0.13)], red, null);
    }
    line(a, c, wood);
    line(c, b, wood);
  };
  cloth(horn, hem, [-1.85, heel, 2.01], '#ea5e47');
  cloth([l + 0.1, 0, height - 0.44], [l + 0.13, 0, 1.31], [2.12, -heel * 0.57, 1.02], '#54b8bf');
  line(hem, [-1.85, heel, 2.01], tan);
  face(
    [
      [l, 0, height],
      [l, 0, height - 0.35],
      [l - 0.71, 0.1, height - 0.11 + flutter * 0.09],
    ],
    '#ee553e',
    wood,
  );
  const [x, y] = p(l, 0, height);
  f.v.oval(x, y, 3, 3, wood);
  f.v.oval(x, y - 1, 2.5, 2.5, light);
}
