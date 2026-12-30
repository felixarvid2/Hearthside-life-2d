// Neighbourhood art is drawn in the same coordinates used by the walking
// and driving graph, including the missing roads through oversized plots.
import { inlet, shipping, reef } from './inlet';
import { lineMap } from '../../src/world/city/lines';
import { BUS, FERRY } from '../../src/world/city/itinerary';
import { canvas, images, clamp } from '../figures';
import {
  BLOCK,
  HALF_ROAD,
  WALK,
  QUAY,
  ISLAND,
  BANK,
  streetOpen,
  centerOf,
} from '../../src/world/city/blocks';

const ink = '#55363c',
  iron = '#324653',
  copper = '#ad6547',
  sand = '#e9cd9f',
  light = '#fff0ba';
const hash = (x, z, k = 0) =>
  (Math.imul(Math.floor(x) + k * 197, 73856093) ^
    Math.imul(Math.floor(z) - k * 317, 19349663) ^
    Math.imul(k, 1135703)) >>>
  0;
function paint(f, x, z, w, d, c, line) {
  const p = f.project;
  f.v.poly([p(x, z), p(x + w, z), p(x + w, z + d), p(x, z + d)], c, line);
}
function stripe(f, a, b, c) {
  const g = f.v.ctx;
  const start = f.project(...a),
    end = f.project(...b);
  g.strokeStyle = c;
  g.beginPath();
  g.moveTo(...start);
  g.lineTo(...end);
  g.stroke();
}
function road(f, i, j, horizontal) {
  const x = i * BLOCK,
    z = j * BLOCK;
  const pos = (a, b) => (horizontal ? [x + a, z + b] : [x + b, z + a]);
  const slab = (lo, length, start, width, color, line) => {
    const [u, v] = pos(lo, start);
    paint(f, u, v, horizontal ? length : width, horizontal ? width : length, color, line);
  };
  const wet = f.s.weather?.current === 'rain',
    snow = f.s.weather?.current === 'snow';
  const asphalt = wet ? '#646271' : snow ? '#989399' : '#847878',
    stones = wet ? '#b9aaa1' : snow ? '#d9d4c6' : '#dfc5a1';
  const end = BLOCK - 5;
  slab(4.95, BLOCK - 9.9, -5, 10, stones);
  for (let n = 0; n < 16; n++) {
    const start = 5 + n * 2;
    if (hash(start + i, j) % 5 === 0) slab(start, 2, -5, 2.1, '#6741390e');
    if (hash(start + j, i) % 4 === 0) slab(start, 2, 2.92, 2.08, '#fff6d61b');
    for (const k of [-1, 1]) stripe(f, pos(start, k * 3.1), pos(start, k * 5), '#92695761');
  }
  for (const k of [-1, 1]) {
    slab(4.96, end - 4.92, 4.9 * k, 0.11 * k, '#86654870');
    slab(4.96, end - 4.92, 3.1 * k, 0.09 * k, '#fff0c4');
    slab(4.96, end - 4.92, HALF_ROAD * k, 0.36 * k, wet ? '#978885' : '#c6a889');
    slab(4.96, end - 4.92, 2.94 * k, 0.15 * k, wet ? '#dfc5aa' : '#ffe6b5');
    slab(4.96, end - 4.92, 2.67 * k, 0.1 * k, '#605263');
  }
  slab(4.96, end - 4.92, -2.68, 5.36, asphalt);
  for (const k of [-1, 1]) {
    slab(4.96, end - 4.92, 2.53 * k, 0.16 * k, '#45374733');
    slab(4.96, end - 4.92, 2.38 * k, 0.075 * k, '#f3d9ae');
    const grating = k < 0 ? 8 : 33;
    slab(grating, 1.1, k * 2.52, k * 0.2, '#534451');
    for (let n = 1; n < 5; n++) slab(grating + n * 0.22, 0.08, k * 2.52, k * 0.16, '#a98e80');
  }
  for (let a = 6; a < 36; a += 5) slab(a, 2.25, -0.052, 0.104, '#ffecb6');
  const n = hash(i, j, horizontal ? 33 : 51);
  for (let k = 0; k < 34; k++) {
    const h = hash(n, k);
    const p = f.project(...pos(5 + (h % 312) / 10, -2.35 + ((h >>> 10) % 47) / 10));
    f.v.box(p[0], p[1], 1 + (h % 4), 1, h % 2 ? '#f3d3b633' : '#3e2b4033');
  }
  if (wet)
    for (const d of [6.8, 14, 30, 34]) {
      const [a, b] = f.project(...pos(d, (n + d) % 3 < 1.6 ? -2.01 : 2.01));
      f.v.oval(a, b, 13 + (d % 5), 3.5, '#8fc5d76e');
      f.v.box(a - 8, b, 7 + Math.sin(d) * 3, 1, '#e1f3eb78');
    }
}
function junction(f, i, j, strokes) {
  const x = i * BLOCK,
    z = j * BLOCK;

  if (!strokes.some(Boolean)) return;
  const wet = f.s.weather?.current === 'rain',
    snow = f.s.weather?.current === 'snow';
  const asphalt = wet ? '#646271' : snow ? '#989399' : '#847878',
    stones = wet ? '#b9aaa1' : snow ? '#d9d4c6' : '#dfc5a1';
  paint(f, x - 5, z - 5, 10, 10, stones);
  paint(f, x - 2.7, z - 2.7, 5.4, 5.4, asphalt);
  for (let d = 0; d < 4; d++) {
    const pos = (a, b) =>
      [
        [x + a, z + b],
        [x - b, z + a],
        [x - a, z - b],
        [x + b, z - a],
      ][d];
    const block = (a, b, w, h, c) => {
      const p = pos(a, b),
        q = pos(a + w, b + h);
      paint(f, ...p, q[0] - p[0], q[1] - p[1], c);
    };
    block(3.05, 3.05, 1.95, 1.95, '#efdbb546', '#825b4b55');
    block(3.2, 3.2, 0.6, 0.6, '#cf985b');
    for (let m = 0; m < 3; m++)
      for (let n = 0; n < 3; n++) block(3.23 + m * 0.2, 3.23 + n * 0.2, 0.093, 0.093, light);
    if (!strokes[d]) {
      block(2.69, -2.72, 0.22, 5.44, '#e9c89e');
      continue;
    }
    for (const side of [-1, 1]) {
      block(2.69, 2.7 * side, 2.36, 0.4 * side, '#c6a889');
      block(2.89, 2.94 * side, 2.2, 0.12 * side, '#fff1c8');
    }
    block(2.63, -2.7, 2.41, 5.4, asphalt);
    for (let n = 0; n < 8; n++) block(3.24, -2.3 + n * 0.61, 1.28, 0.32, '#f8eaca');
    block(4.83, 0, 0.1, 2.36, '#ffebc1');
  }
}
function lamp(f, a, b, sign = false) {
  const v = f.v,
    g = v.ctx,
    [x, y] = f.project(a, b);
  if (!f.visible(x, y, 40, 90)) return;
  f.lights.push([x, y - 61]);
  streetProp(f,x,[
    y,
    () => {
      v.oval(x + 3, y, 10, 4, '#40263944');
      v.oval(x, y - 2, 7, 3, iron);
      v.box(x - 4, y - 8, 8, 7, '#374f4b');
      v.box(x - 2, y - 58, 5, 50, iron);
      v.box(x - 1, y - 57, 1, 44, '#86a08a');
      v.box(x - 4, y - 52, 9, 3, '#9b6640');
      v.box(x - 7, y - 68, 15, 16, iron);
      v.box(x - 5, y - 66, 11, 11, f.night ? '#ffcb71' : '#ffe6bf');
      v.box(x - 4, y - 65, 4, 9, f.night ? '#ffffb3' : '#fffae7');
      v.box(x + 2, y - 65, 1, 10, '#92543e');
      v.box(x - 9, y - 69, 19, 3, iron);
      v.box(x - 6, y - 72, 13, 3, '#357370');
      v.box(x - 3, y - 74, 7, 3, iron);
      v.box(x, y - 77, 2, 4, ink);
      if (sign) {
        v.box(x - 15, y - 42, 18, 16, iron);
        v.box(x - 14, y - 41, 16, 14, '#fdf2d2');
        v.box(x - 12, y - 39, 12, 10, '#328878');
        v.box(x - 10, y - 37, 8, 5, light);
        v.box(x - 10, y - 31, 1, 1, light);
        v.box(x - 4, y - 31, 1, 1, light);
      }
    },
  ]);
}
function boardSign(f, stop, routes) {
  const v = f.v,
    g = v.ctx,
    [x, y] = f.project(stop.sign.x, stop.sign.z);
  if (!f.visible(x, y, 60, 112) || v.scale < 0.29) return;
  streetProp(f,x,[
    y + 1,
    () => {
      const line = routes[0],
        water = line.mode === FERRY;
      const label = routes.map((l) => l.code).join(' · ');
      const width = Math.min(88, Math.max(31, Math.ceil(label.length * 7 + 9)));
      v.box(x - width / 2, y - 46, width, 22, ink);
      v.box(x - width / 2 + 2, y - 44, width - 4, 18, water ? '#367788' : '#25684d');
      v.box(x - width / 2 + 3, y - 43, width - 6, 1, '#a4d590');
      g.save();
      g.font = '14px Pixel';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = light;
      g.fillText(label, x, y - 34, width - 4);
      g.restore();
      const target = Math.min(38, Math.max(18, 19 / v.scale));
      v.hits.push({
        p: { kind: 'busStop', lotId: stop.id, ...(water ? { line: line.code } : {}) },
        test: (i, j) => Math.abs(i - x) <= Math.max(width / 2, target) && Math.abs(j - y + 34) <= target,
      });
      for (const route of routes) v.visible.set('halt:' + route.code + ':' + stop.id, [x, y - 34]);
    },
  ]);
}
function canopy(f, a, b, n, tree = false, scale = 1) {
  const v = f.v,
    [x, y] = f.project(a, b);
  if (!f.visible(x, y, 78, 149)) return;
  const picture = images[(tree ? 'tree' : 'bush') + (n % 5)];
  if (!picture) return;
  const w = Math.round(picture.width * scale),
    h = Math.round(picture.height * scale);
  const feet = tree ? 115 : 40;
  streetProp(f,x,[
    y + (tree ? -4 : 0),
    () => {
      const g = v.ctx;
      const overlap = tree && Math.abs(x) < w * 0.5 && y >= -8 && y < feet;
      if (overlap) {
        g.save();
        g.globalAlpha *= 0.47;
      }
      v.oval(x + 2, y - 2, tree ? 31 : 16, tree ? 11 : 6, '#30343234');
      g.drawImage(picture, x - Math.floor(w / 2), y - Math.round(feet * scale), w, h);
      if (overlap) g.restore();
    },
  ]);
}
function court(f, i, j) {
  const { city } = f,
    plot = city.blocks.get(i + ',' + j),
    v = f.v;
  const left = i * BLOCK,
    back = j * BLOCK;
  if (j === 4) return;
  const seed = hash(i, j, 7);
  if (plot && (plot.col !== i || plot.row !== j)) return;
  const width = plot ? plot.wide * BLOCK : BLOCK,
    depth = plot ? plot.deep * BLOCK : BLOCK;
  if (!plot) {
    // Pocket greens between addresses. The outer blocks become woodland.
    const edge = i < city.west || i >= city.east || j < city.north || j >= city.south;
    const border = (side, step) => {
      const d = (side % 2 ? left : back) + 5;
      for (let k = 5; k < 37; k += step) {
        const x = side % 2 ? d + (side === 3 ? 31 : 0) : left + k;
        const z = side % 2 ? back + k : d + (side === 2 ? 31 : 0);
        canopy(f, x, z, hash(x, z), false, 0.8);
      }
    };
    if (!edge && seed % 3 === 0) {
      paint(f, left + 19.5, back + 5, 3, 32, '#d7c08f', '#93694b6e');
      paint(f, left + 5, back + 19.5, 32, 3, '#d7c08f', '#93694b6e');
      paint(f, left + 16, back + 16, 10, 10, sand, '#946f59');
      for (let k = 0; k < 3; k++)
        paint(
          f,
          left + 17 + k * 0.22,
          back + 17 + k * 0.22,
          8 - k * 0.44,
          8 - k * 0.44,
          ['#af7661', '#ffeece', '#37bbc9'][k],
        );
      for (let k = 0; k < 50; k++) {
        const [x, y] = f.project(left + 17.6 + ((k * 41) % 67) * 0.1, back + 17.6 + ((k * 23) % 67) * 0.1);
        v.box(x, y, (k % 8) + 3, 1, k % 2 ? '#aaf4ea' : '#42d3d5');
      }
      for (const a of [9, 15, 27, 33])
        for (const b of [9, 15, 27, 33]) canopy(f, left + a, back + b, hash(a, b), true, 0.9);
      lamp(f, left + 18, back + 15);
      lamp(f, left + 24, back + 27);
      return;
    }
    for (let x = 6; x < 37; x += edge ? 3 : 5)
      for (let z = 6; z < 37; z += edge ? 3 : 5) {
        const n = hash(x + left, z + back, seed);
        canopy(
          f,
          left + x + (n % 10) * 0.13,
          back + z + (n % 7) * 0.23,
          n,
          n % 5 !== 0,
          0.84 + (n % 20) * 0.012,
        );
      }
    if (seed % 2 === 0) border(1, 2.2);
    return;
  }
  // Rows of fruit trees, shrubs and hedges around (never inside) the
  // playable garden. Leave the gate and the entire public path open.
  for (let z = 6; z < depth - 6; z += 2.25)
    for (const side of [-1, 1]) {
      const h = hash((left + z) * 10, side + back);
      const x = side < 0 ? left + 5.8 : left + width - 5.8;
      if (x > plot.x - 0.65 && x < plot.right + 0.65) continue;
      canopy(f, x, back + z, h, h % 4 === 0 && z < depth - 9, 0.74 + (h % 24) / 100);
    }
  for (let z = 6; z < plot.z - back - 1; z += 2.8)
    for (let x = 7; x < width - 6; x += 3.1) {
      const n = hash(left + x, z + back);
      if (n % 7 === 0) continue;
      canopy(f, left + x + (n % 5) * 0.24, back + z + (n % 9) * 0.13, n, n % 4 !== 0, 0.76 + (n % 34) * 0.01);
    }
  for (let x = plot.x; x < plot.right; x += 1.3) {
    const n = hash(x * 10, back);
    if (n % 13 < 3) continue;
    canopy(f, x, plot.z - 0.55, n, false, 0.64 + (n % 40) / 100);
  }
  const px = plot.entry.x;
  const system = lineMap(city),
    stop = system.stops.get(plot.id);
  const routes = system.connections.get(plot.id)?.filter((q) => q.mode === BUS);
  if (routes?.length && stop) {
    lamp(f, stop.sign.x, stop.sign.z, true);
    boardSign(f, stop, routes);
  } else lamp(f, px - 4.48, plot.front - 4.72, false);
  if (plot.lot.width > 22) lamp(f, px + 5.35, plot.front - 4.72);
  for (const side of [-1, 1]) {
    const start = side === 1 ? px + 1.5 : plot.x,
      stop = side === 1 ? plot.right : px - 1.6;
    for (let k = start; k < stop; k += 1.35) {
      const n = hash(k * 10, plot.front, 23);
      if (n % 5 === 1 || n % 7 === 3 || Math.abs(k - px) < (plot.steps?4.7:3)) continue;
      canopy(f, k, plot.front - 5.12, n, false, 0.5 + (n % 29) / 100);
    }
  }
  for (const q of [-1.6, 1.6]) {
    const [x, y] = f.project(px + q, plot.front - 5.02);
    streetProp(f,x,[
      y,
      () => {
        v.oval(x, y, 9, 3, '#562d3e51');
        v.box(x - 5, y - 15, 11, 15, ink);
        v.box(x - 4, y - 13, 9, 12, '#ba7450');
        v.box(x - 7, y - 16, 15, 5, ink);
        v.box(x - 6, y - 15, 13, 3, light);
        v.box(x - 3, y - 10, 2, 6, '#e49c5f');
      },
    ]);
  }
  if ((plot.lot.kind === 'residential'||plot.levels?.some(id=>f.s.lots[id]?.kind==='residential')) && !plot.lot.buildSiteFor) {
    const [x, y] = f.project(px + 2.6, plot.front - 4.88);
    streetProp(f,x,[
      y,
      () => {
        v.oval(x, y, 7, 3, '#5333484a');
        v.box(x - 2, y - 19, 4, 19, '#773c39');
        v.box(x - 1, y - 18, 2, 17, '#d88b51');
        v.box(x - 8, y - 28, 16, 11, ink);
        v.box(x - 6, y - 30, 12, 4, ink);
        v.box(x - 6, y - 26, 12, 7, '#4ba39b');
        v.box(x - 4, y - 28, 8, 3, '#8fd2b2');
        v.box(x - 5, y - 25, 7, 2, '#23474a');
        const owner=f.s.households[f.s.activeHouseholdId], mine=owner?.homeLotId===plot.id||plot.levels?.includes(owner?.homeLotId);
        const mail=mine&&f.s.post?.some(a=>a.at!==undefined&&a.opened===undefined&&owner.memberIds.includes(a.to));
        const flag=mail||mine&&f.s.post?.some(a=>a.picked===undefined&&owner.memberIds.includes(a.sender));
        if(flag){
          v.box(x + 5, y - 36, 2, 14, '#823734');
          v.box(x + 5, y - 36, 7, 5, '#ed5f50');
        }else{
          v.box(x+5,y-23,8,2,'#823734');
          v.box(x+10,y-23,4,6,'#ed5f50');
        }
        let top=y-23;
        if(mail){
          const cy=y-53+(v.opts.reducedMotion?0:Math.round(Math.sin(v.clock*3)*2));
          v.box(x-13,cy,26,18,ink);v.box(x-11,cy+2,22,14,'#ffe9a3');
          for(let i=0;i<5;i++){
            v.box(x-11+i*2,cy+2+i*1.5,4,2,'#b36333');
            v.box(x+7-i*2,cy+2+i*1.5,4,2,'#b36333');
          }
          v.box(x+7,cy-4,9,9,ink);v.box(x+8,cy-3,7,7,'#e55236');top=cy+9;
        }
        v.visible.set('post:'+plot.id,[x,top]);
        const tap=Math.min(34,Math.max(15,18/v.scale));
        v.hits.push({p:{kind:'mailbox',lotId:plot.id},test:(i,j)=>Math.abs(i-x)<=tap&&j>top-tap&&j<y-3});
      },
    ]);
  }
}

function seafront(f, l, r) {
  const v = f.v,
    t = v.opts.reducedMotion ? 0 : v.clock;
  const start = QUAY + BANK,
    span = ISLAND - QUAY - BANK * 2;
  paint(f, l * BLOCK, QUAY + 5, (r - l + 1) * BLOCK, ISLAND - QUAY - 10, '#b78361');
  for (const [margin, color] of [
    [-0.35, ink],
    [-0.18, '#dca97a'],
    [0, '#2ba5ae'],
    [0.7, '#3fbfc9'],
    [2.2, '#44c4ce'],
    [4, '#37b6c4'],
    [9, '#35abbf'],
  ]) {
    paint(f, l * BLOCK, start + margin, (r - l + 1) * BLOCK, span - 2 * margin, color);
  }
  const wakes=shipping(f)
  reef(f,t)
  for (let i = l; i <= r; i++) {
    inlet(f,i,wakes,t)
    for (let q = 0; q < 170; q++) {
      const n = hash(q, i, 10),
        x = i * BLOCK + (n % 417) * 0.1,
        z = start + ((n >>> 9) % 300) * 0.1;
      const [a, b] = f.project(x, z);
      if (!f.visible(a, b, 24, 10)) continue;
      const k = Math.round(Math.sin(t * 0.62 + q * 7) * 4);
      v.box(a + k, b, (q % 11) + 4, 1, n % 4 ? '#a0f4e168' : '#196e8d46');
      if (n % 7 === 0) v.box(a + k + 5, b + 2, 4, 1, '#a2f6ec');
    }
    for (const sign of [-1, 1]) {
      const z = sign === 1 ? QUAY : ISLAND,
        x = (i + 0.5) * BLOCK;
      const [a, b] = f.project(x, z + sign * 6.5);
      if (!f.visible(a, b, 590, 640)) continue;
      stamp(f, 'pier' + sign, x, z + sign * 6.5, 554, 282, (f) => {
        for (let q = 0; q < 42; q += 1.4)
          paint(f, i * BLOCK + q, z + sign * 5, 1.36, 0.5 * sign, q % 3 ? '#dda774' : '#bb7550', ink + '45');
        paint(f, x - 1.6, z + 4.9 * sign, 3.2, 3.3 * sign, ink);
        for (let j = 0; j < 10; j++)
          paint(
            f,
            x - 1.49,
            z + (5 + j * 0.31) * sign,
            2.98,
            0.285 * sign,
            j % 3 ? '#db995b' : '#e5af78',
            '#7846368c',
          );
      });
      for (const side of [-1, 1])
        for (const offset of [5.26, 7.88]) {
          const [px, py] = f.project(x + side * 1.45, z + offset * sign);
          streetProp(f,px,[
            py,
            () => {
              v.oval(px, py + 1, 6, 3, '#33496188');
              v.box(px - 4, py - 16, 9, 16, ink);
              v.box(px - 3, py - 15, 4, 14, '#bc7549');
              v.oval(px, py - 16, 5.5, 3.5, ink);
              v.oval(px, py - 17, 4.7, 2.3, '#ffd489');
              v.box(px - 4, py - 11, 9, 3, '#fbedd1');
              v.box(px - 5, py - 7, 10, 2, '#975141');
            },
          ]);
        }
      lamp(f, x + 2.7, z + 4.75 * sign, true);
      for (let j = 0; j < 9; j++) {
        if (j === 4 || j === 5) continue;
        const [a, b] = f.project(i * BLOCK + j * 4.85, z + 5.25 * sign);
        streetProp(f,a,[
          b,
          () => {
            v.oval(a, b, 8, 2, '#734d4859');
            v.box(a - 4, b - 14, 8, 15, iron);
            v.box(a - 2, b - 13, 2, 9, '#54686a');
            v.oval(a, b - 14, 5, 3, '#ffe79d');
            v.box(a - 5, b - 11, 10, 2, copper);
          },
        ]);
      }
    }
  }
}
// Street surfaces have no time-dependent elements. A handful of shared
// pixel stamps per angle saves thousands of individual path draws per frame.
// People, water, street furniture, light and addresses are always live.
function stamp(f, key, x, z, halfW, halfH, draw) {
  const [a, b] = f.project(x, z);
  if (!f.visible(a, b, halfW, halfH * 2)) return;
  const bank = f.state.stamps;
  let image = bank.get(key);
  if (!image) {
    const ratio = f.state.density;
    image = canvas(halfW * 2 * ratio, halfH * 2 * ratio);
    const v = Object.assign(Object.create(f.v), { ctx: image.getContext('2d') });
    v.ctx.scale(ratio, ratio);
    const project = (x, z, h) => {
      const [u, w] = f.project(x, z, h);
      return [u - a + halfW, w - b + halfH];
    };
    draw({ ...f, v, project });
    bank.set(key, image);
  }
  f.v.ctx.drawImage(image, a - halfW, b - halfH, halfW * 2, halfH * 2);
}
export function ground(f) {
  const { bounds: b, rect: r, v, s, city } = f,
    g = v.ctx;
  const density = v.scale < 0.45 ? 0.5 : 1,
    state = f.state;
  const bankKey = [v.r, density, s.weather?.current].join('/');
  if (bankKey !== state.bankKey) {
    if (state.stamps) for (const img of state.stamps.values()) img.width = 1;
    state.stamps = new Map();
    state.density = density;
    state.bankKey = bankKey;
  }
  const left = Math.floor(b.x0 / BLOCK) - 1,
    right = Math.ceil(b.x1 / BLOCK) + 1,
    top = Math.floor(b.z0 / BLOCK) - 1,
    bottom = Math.ceil(b.z1 / BLOCK) + 1;
  const [x, y] = f.project(0, 0);
  const minute = s.clock.minutes % 1440;
  const ferrySites = new Set();
  for (const line of lineMap(city).list) {
    if (line.mode !== FERRY) continue;
    for (const site of line.stations) {
      if (!ferrySites.has(site.id)) boardSign(f, site, [line]);
      ferrySites.add(site.id);
    }
  }
  f.night = minute < 370 || minute > 1110;
  const meadow = images.meadow;
  const ox = x - Math.ceil((x - r.left + 2) / 512) * 512,
    oy = y - Math.ceil((y - r.top + 2) / 512) * 512;
  g.fillStyle = '#92c957';
  g.fillRect(r.left - 8, r.top - 8, r.right - r.left + 16, r.bottom - r.top + 16);
  if (meadow)
    for (let i = ox; i < r.right + 2; i += 512)
      for (let j = oy; j < r.bottom + 2; j += 512) g.drawImage(meadow, i, j, 512, 512);
  if (s.weather?.current === 'snow')
    v.box(r.left - 2, r.top - 2, r.right - r.left + 4, r.bottom - r.top + 4, '#ecffff8c');
  if (b.z0 < ISLAND + 4 && b.z1 > QUAY - 4) seafront(f, left, right);
  for (let i = left; i <= right; i++)
    for (let j = top; j <= bottom; j++) {
      const [u, w] = f.project(i * BLOCK, j * BLOCK);
      if (f.visible(u, w, 1060, 1160)) {
        if (streetOpen(city, i, j, 'x'))
          stamp(f, 'x', (i + 0.5) * BLOCK, j * BLOCK, 512, 260, (p) => road(p, i, j, true));
        if (streetOpen(city, i, j, 'z'))
          stamp(f, 'z', i * BLOCK, (j + 0.5) * BLOCK, 512, 260, (p) => road(p, i, j, false));
      }
    }
  for (let i = left; i <= right; i++)
    for (let j = top; j <= bottom; j++) {
      const [u, w] = f.project(i * BLOCK, j * BLOCK);
      if (f.visible(u, w, 265, 280)) {
        const strokes = [
          streetOpen(city, i, j, 'x'),
          streetOpen(city, i, j, 'z'),
          streetOpen(city, i - 1, j, 'x'),
          streetOpen(city, i, j - 1, 'z'),
        ];
        if (strokes.some(Boolean))
          stamp(f, 'j' + strokes.map(Number).join(''), i * BLOCK, j * BLOCK, 246, 126, (p) =>
            junction(p, i, j, strokes),
          );
      }
      const p = city.blocks.get(i + ',' + j);
      const a = p ? centerOf(p) : { x: (i + 0.5) * BLOCK, z: (j + 0.5) * BLOCK };
      const [px, py] = f.project(a.x, a.z);
      const multi = p && p.wide + p.deep > 2;
      if (multi || f.visible(px, py, 1170, 1320)) court(f, i, j);
    }
}
export function lamps(f, n) {
  const v = f.v,
    g = v.ctx;
  for (const [x, y] of f.lights) {
    const halo = g.createRadialGradient(x, y, 0, x, y, 93);
    halo.addColorStop(0, 'rgba(255,230,136,' + 0.87 * n + ')');
    halo.addColorStop(0.21, 'rgba(255,217,129,' + 0.48 * n + ')');
    halo.addColorStop(1, '#ffd16a00');
    v.box(x - 94, y - 94, 188, 188, halo);
    v.oval(x, y + 64, 29, 13, 'rgba(255,207,113,' + 0.2 * n + ')');
    v.box(x - 4, y - 5, 9, 10, '#ffec9a');
    v.box(x - 3, y - 4, 4, 7, '#ffffe8');
  }
}
export function addresses(f) {
  const { v, s, plot, state } = f;
  if (v.scale > 0.56 && !f.trip && !state.held) return;
  const g = v.ctx;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.font = '14px Pixel';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const used = [];
  const candidates = f.visiblePlots
    .slice()
    .sort((a, b) => Number(b.id === f.trip?.to.id) - Number(a.id === f.trip?.to.id));
  for (const p of candidates) {
    if (p.lot.buildSiteFor) continue;
    const dest = p.id === f.trip?.to.id;
    if (v.scale > 0.56 && !dest && (p === plot || p.id === state.inspect || p.id === state.look?.lotId)) continue;
    const [u, w] = f.project(p.entry.x, p.bottom,p.lift||0);
    const x = Math.round(v.cx + u * v.scale),
      y = Math.round(v.cy + w * v.scale + 24 * v.scale);
    const name = p.lot.name;
    const width = Math.min(168, Math.ceil(g.measureText(name).width) + 18),
      left = Math.round(x - width / 2);
    if (
      left < 3 ||
      left + width >= v.canvas.width - 3 ||
      y < 16 ||
      y > v.canvas.height - 12 ||
      used.some(([i, j, a]) => Math.abs(i - x) < (a + width) * 0.5 + 7 && Math.abs(j - y) < 28)
    )
      continue;
    used.push([x, y, width]);
    v.box(left + 2, y - 9, width - 4, 23, '#44293990');
    v.box(left, y - 8, width, 16, '#563234');
    v.box(left + 2, y - 11, width - 4, 22, '#563234');
    v.box(left + 2, y - 7, width - 4, 14, dest ? '#116358' : '#ffedc1');
    v.box(left + 4, y - 9, width - 8, 18, dest ? '#116358' : '#ffedc1');
    g.fillStyle = dest ? '#fffbd8' : '#5a332f';
    g.fillText(name, x, y + 1, width - 11);
    const cx = v.cx,
      cy = v.cy,
      scale = v.scale;
    v.hits.push({
      p: { kind: 'address', lotId: p.id },
      test: (i, j) => Math.abs(i * scale + cx - x) < width / 2 && Math.abs(j * scale + cy - y) < 13,
    });
  }
  g.restore();
}

function streetProp(f,x,item) {
  item[2]=x;
  f.queue.push(item);
}
