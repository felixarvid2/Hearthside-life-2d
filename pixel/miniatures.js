// Small objects that do not have a GLB use the same metre-space depth
// buffer as the furniture. Animation is computed before projection, so a
// train follows its track and balls stay on the felt at any table bearing.
import {shotFrame,fullRack} from '../src/world/tenpin'
import {carpentry} from './woodshop'
import {handmade} from './handmade'
import raster from './raster.cjs';
import { canvas, rgb, tone } from './figures';
import { railPath } from '../src/life/evening';

const ink = '#49283a',
  snow = '#fff3d4',
  gold = '#ffd161',
  red = '#ed483c',
  aqua = '#359da3';
const two = Math.PI * 2;
export function miniatureGeometry(id, time = 0, dyes, layout, design, finish) {
  const colors = [null],
    faces = [];
  const wood = dyes?.body || finish || '#b7673c',
    accent = dyes?.detail;
  const swatch = (color) => {
    let idx = colors.indexOf(color);
    if (idx < 0) idx = colors.push(color) - 1;
    return idx;
  };
  const tri = (a, b, c, color) => faces.push([a, b, c, swatch(color)]);
  const plane = (a, b, c, d, ink) => {
    tri(a, b, c, ink);
    tri(c, d, a, ink);
  };
  // Coordinates are x, height, z, centred horizontally on the model.
  function block(x, z, y, w, d, h, color, top = color, angle = 0) {
    const s = Math.sin(angle),
      c = Math.cos(angle);
    const layer = (h) =>
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([i, j]) => [x + (w * i * c - d * j * s) / 2, h, z + (w * i * s + d * j * c) / 2]);
    const a = layer(y),
      b = layer(y + h);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      plane(a[i], a[j], b[j], b[i], color);
    }
    plane(...b, top);
  }
  function lathe(x, z, y, profile, base, facets = 9) {
    let prev;
    for (const [h, r, color, dz = r] of profile) {
      const points = Array.from({ length: facets }, (_, i) => [
        x + r * Math.cos((two * i) / facets),
        y + h,
        z + dz * Math.sin((two * i) / facets),
      ]);
      if (prev)
        for (let i = 0; i < facets; i++) {
          const j = (i + 1) % facets;
          plane(prev[i], prev[j], points[j], points[i], color || base);
        }
      prev = points;
    }
  }
  function ball(x, z, y, r, c, sy = 1, facets = 7) {
    lathe(
      x,
      z,
      y,
      [
        [-r * sy, 0],
        [-0.65 * r * sy, 0.76 * r],
        [0.18 * r * sy, r],
        [0.78 * r * sy, 0.58 * r],
        [r * sy, 0],
      ],
      c,
      facets,
    );
  }
  function post(a, b, r, color) {
    const v = b.map((n, i) => n - a[i]),
      l = Math.hypot(...v);
    if (l < 1e-6) return;
    const [x, y, z] = v.map((n) => n / l),
      d = Math.hypot(x, z) || 1;
    const u = Math.hypot(x, z) < 1e-6 ? [1, 0, 0] : [z / d, 0, -x / d];
    const w = [y * u[2], z * u[0] - x * u[2], -y * u[0]];
    const edges = (p) =>
      [
        [1, 1],
        [1, -1],
        [-1, -1],
        [-1, 1],
      ].map(([i, j]) => p.map((m, k) => m + r * (i * u[k] + j * w[k])));
    const p = edges(a),
      q = edges(b);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      plane(p[i], p[j], q[j], q[i], color);
    }
    plane(...q, color);
  }
  if(design?.joinery)carpentry(design.joinery,design.def,{block,ball,post,lathe,plane})
  else if(design?.handmade)handmade(design.handmade,{block,ball,post,lathe,plane})
  else if (design&&!design.shot) {
    const b = design,
      body = ['#d59350', '#90472f', '#e3c88a'][b.wood] || wood;
    for (const x of [-0.39, 0.39])
      for (const z of [-0.25, 0.25]) {
        block(x, z, 0, b.legs === 2 ? 0.18 : 0.1, 0.11, 0.36, body);
        if (b.legs === 1) block(x, z, 0.1, 0.15, 0.15, 0.09, b.trim);
      }
    block(0, 0, 0.32, 1, 0.72, 0.1, body);
    block(0, 0, 0.42, 1, 0.7, 0.035, b.trim);
    if (b.cushion) block(0, 0, 0.455, 0.98, 0.66, 0.09, b.color);
    if (b.back || b.corner) {
      for (const x of [-0.39, 0.39]) block(x, -0.35, 0.4, 0.09, 0.08, 0.56, body);
      block(0, -0.35, 0.61, 1, 0.09, 0.32, b.cushion ? b.color : body);
      block(0, -0.35, 0.93, 1, 0.1, 0.06, b.trim);
      if (b.motif)
        for (let i = -1; i <= 1; i++)
          block(i * 0.06, -0.29, 0.71, 0.05, 0.04, 0.16 - Math.abs(i) * 0.07, b.trim);
      if (b.corner) {
        block(-0.45, 0, 0.43, 0.09, 0.74, 0.5, b.color);
        block(-0.45, 0, 0.93, 0.1, 0.74, 0.06, b.trim);
      }
    }
  } else if (id === 'stair-landing' || id === 'stair-straight-basic') {
    const rail = accent || '#834130',
      oak = finish || dyes?.body || '#e4a462';
    const turn = id === 'stair-landing';
    // The corner has two straight runs joined by a full square landing.
    const n = turn ? 8 : 17;
    if (turn) {
      block(-0.5, -0.5, 0, 0.98, 0.98, 1.495, wood, oak);
      for (const [x, z] of [
        [-0.945, -0.945],
        [-0.945, -0.014],
        [-0.015, -0.945],
      ])
        block(x, z, 1.49, 0.065, 0.065, 0.694, rail);
      post([-0.945, 2.2, -0.945], [-0.945, 2.2, 0], 0.052, rail);
      post([-0.945, 2.2, -0.945], [0, 2.2, -0.945], 0.052, rail);
    }
    const length = turn ? 1 : 3;
    for (let arm = 0; arm <= (turn ? 1 : 0); arm++) {
      const ground = (t, k, y) =>
        arm ? [t, y, -0.5 + 0.43 * k] : [(turn ? -0.5 : 0) + 0.43 * k, y, (turn ? 1 : 1.5) - t * length];
      const rise = (t) => (turn ? (arm + t) * 1.5 : t * 3);
      for (let j = 0; j < n; j++) {
        const [x, y, z] = ground((j + 0.5) / n, 0, rise((j + 1) / n));
        block(
          x,
          z,
          turn ? 0 : y - 0.09,
          arm ? 1 / n : 0.982,
          arm ? 0.982 : length / n,
          turn ? y : 0.09,
          wood,
          oak,
        );
        for (const sign of [-1, 1]) {
          if (j % 2 === 0 || j === n - 1)
            post(ground((j + 0.5) / n, sign, y - 0.05), ground((j + 0.5) / n, sign, y + 0.684), 0.028, rail);
        }
      }
      for (const k of [-1, 1]) {
        post(ground(0, k, rise(0) + 0.746), ground(1, k, rise(1) + 0.746), 0.047, rail);
        if (!turn) post(ground(0, k, 0), ground(1, k, 2.93), 0.061, rail);
      }
    }
  } else if (id === 'billiard-table' || id === 'model-railway') {
    const train = id === 'model-railway';
    for (const x of [-0.8, 0.8])
      for (const z of [-0.33, 0.33]) {
        block(x, z, 0, 0.16, 0.14, 0.51, wood);
        block(x, z, 0.035, 0.18, 0.16, 0.05, gold);
      }
    block(0, 0, 0.405, 1.94, 0.96, 0.175, wood);
    block(0, 0, 0.52, 1.96, 0.97, 0.04, gold);
    block(0, 0, 0.566, 1.91, 0.94, 0.045, ink, accent || (train ? '#82b55c' : '#248260'));
    for (const x of [-0.93, 0.93]) block(x, 0, 0.59, 0.09, 0.96, 0.08, wood, '#d79648');
    for (const z of [-0.445, 0.445]) block(0, z, 0.59, 1.93, 0.09, 0.08, wood, '#da9a54');
    if (train) {
      const map = layout?.tiles ? railPath(layout.tiles, layout.alternate) : [];
      const at = (n) => {
        n = ((n % 1) + 1) % 1;
        if (!map.length) return [Math.cos(n * two) * 0.69, Math.sin(n * two) * 0.256];
        const t = n * map.length,
          width = layout.tiles.length / 3,
          cell = (m) => [((m % width) / (width - 1)) * 1.46 - 0.73, Math.floor(m / width) * 0.268 - 0.268];
        const start = cell(map[Math.floor(t) % map.length]),
          end = cell(map[Math.ceil(t) % map.length]);
        return start.map((m, i) => m + (end[i] - m) * (t % 1));
      };
      for (let i = 0; i < 56; i++) {
        const a = at(i / 56),
          b = at((i + 1) / 56);
        post([a[0], 0.633, a[1]], [b[0], 0.633, b[1]], 0.025, i % 2 ? ink : '#806754');
      }
      if (layout?.stops) {
        const w = layout.tiles.length / 3;
        for (let i = 0; i < layout.stops.length; i++)
          if (+layout.stops[i]) {
            const x = ((i % w) / (w - 1)) * 1.46 - 0.73,
              z = Math.floor(i / w) * 0.268 - 0.268;
            block(x, z, 0.62, 0.18, 0.15, 0.17, snow);
            block(x, z, 0.79, 0.23, 0.18, 0.065, +layout.stops[i] === 1 ? red : ink);
          }
      } else
        for (const x of [-0.25, 0.12, 0.27]) {
          block(x, 0, 0.61, 0.038, 0.05, 0.1, wood);
          lathe(
            x,
            0,
            0.68,
            [
              [0, 0.1],
              [0.14, 0.055],
              [0.22, 0, '#2c9867'],
            ],
            '#2d7054',
            6,
          );
        }
      for (const [i, c] of [red, '#4698d9', gold].entries()) {
        const t = time / 32 - i * 0.069,
          a = at(t),
          b = at(t + 0.009),
          rot = Math.atan2(b[1] - a[1], b[0] - a[0]);
        block(a[0], a[1], 0.655, 0.194, 0.121, 0.1, c, c, rot);
        if (!i) {
          block(a[0], a[1], 0.75, 0.113, 0.113, 0.075, ink, gold, rot);
          ball(b[0], b[1], 0.89, 0.045, snow);
        }
      }
    } else {
      for (const x of [-0.85, 0, 0.85])
        for (const z of [-0.39, 0.39])
          lathe(
            x,
            z,
            0.657,
            [
              [0, 0.075],
              [0.02, 0.067],
              [0.02, 0],
            ],
            ink,
          );
      for (let i = -3; i <= 3; i++) block(i * 0.21, 0.44, 0.67, 0.035, 0.035, 0.008, snow);
      const phase = time / 31,
        impulse = Math.max(0, Math.min(1, (phase - 0.28) / 0.72)),
        roll = 1 - (1 - impulse) ** 3;
      for (const [i, c] of [gold, red, '#388fe0', ink, '#cc429b', '#ff9441'].entries()) {
        const x = 0.14 + 0.1 * (i % 3) + (i % 2 ? 0.37 : -0.28) * roll;
        const z = (Math.floor(i / 3) - 0.5) * 0.136 + Math.sin(i * 2.7) * 0.244 * roll;
        ball(x, z, 0.667, 0.055, c);
      }
      ball(-0.59 + 0.615 * Math.min(1, phase / 0.28) - 0.25 * roll, 0.17 * roll, 0.667, 0.057, snow);
      post([-0.78, 0.705, 0.44], [0.08, 0.705, 0.44], 0.021, snow);
    }
  } else if (id === 'picnic-blanket') {
    for (let i = 0; i < 10; i++)
      for (let j = 0; j < 10; j++)
        block(
          (i - 4.5) * 0.18,
          (j - 4.5) * 0.18,
          0.01,
          0.181,
          0.181,
          0.02,
          [accent || '#c93745', '#f2856b', snow][(i % 2) + (j % 2)],
        );
    for (let i = -8; i < 9; i++)
      for (const side of [-1, 1]) block(0.1 * i, 0.94 * side, 0, 0.039, 0.08, 0.03, snow);
    block(-0.52, -0.65, 0.03, 0.38, 0.28, 0.19, wood, gold);
    for (const x of [-0.64, -0.4]) post([x, 0.2, -0.65], [x, 0.38, -0.65], 0.022, wood);
    post([-0.64, 0.38, -0.65], [-0.4, 0.38, -0.65], 0.025, wood);
  } else if (id === 'snowman') {
    const white = dyes?.body || '#c9e6f4';
    ball(0, 0, 0.32, 0.39, white, 0.84, 14);
    ball(0, 0, 0.79, 0.295, white, 1, 13);
    ball(0, 0, 1.18, 0.261, white, 1, 13);
    for (const k of [-1, 1]) {
      ball(k * 0.105, 0.222, 1.23, 0.037, ink);
      post([k * 0.17, 0.76, 0], [k * 0.69, 1.04, 0], 0.033, wood);
      post([k * 0.49, 0.94, 0], [k * 0.48, 1.1, 0.01], 0.026, wood);
    }
    post([0, 1.14, 0.22], [0.06, 1.18, 0.5], 0.046, '#f77c38');
    lathe(
      0,
      0,
      1.35,
      [
        [0, 0.34],
        [0.08, 0.34],
        [0.08, 0.22],
        [0.15, 0.22, red],
        [0.35, 0.214],
        [0.35, 0],
      ],
      ink,
    );
    lathe(
      0,
      0,
      0.94,
      [
        [0, 0.235],
        [0.095, 0.252],
      ],
      accent || red,
    );
    block(0.136, 0.225, 0.69, 0.1, 0.09, 0.32, accent || red);
    for (const [y, z] of [
      [0.285, 0.39],
      [0.494, 0.327],
      [0.8, 0.29],
    ])
      ball(0, z, y, 0.039, ink);
  } else if (id === 'pot-handmade') {
    lathe(
      0,
      0,
      0,
      [
        [0, 0.135],
        [0.08, 0.21],
        [0.23, 0.26],
        [0.29, 0.259, accent || aqua],
        [0.34, 0.192],
        [0.4, 0.19],
        [0.405, 0.22, '#eca268'],
        [0.46, 0.221],
        [0.46, 0.15, '#ffb879'],
        [0.35, 0.128, ink],
        [0.35, 0, ink],
      ],
      wood,
      14,
    );
  } else if (id === 'kite') {
    const vertices = [
        [-0.05, 1.69, -0.045],
        [0.45, 1.32, -0.07],
        [0.1, 0.76, 0],
        [-0.45, 1.22, 0],
      ],
      mid = [0, 1.24, 0.06];
    for (let i = 0; i < 4; i++) {
      tri(vertices[i], vertices[(i + 1) % 4], mid, [red, gold, aqua, snow][i]);
      post(vertices[i], mid, 0.016, snow);
    }
    post(vertices[2], [-0.28, 0.47, 0.02], 0.016, wood);
    post([-0.28, 0.47, 0.02], [0, 0.06, 0.02], 0.016, wood);
    for (let i = 0; i < 2; i++) block(-0.19, 0.02, 0.28 + i * 0.38, 0.17, 0.06, 0.072, i ? red : aqua);
    block(0, 0, 0, 0.28, 0.12, 0.13, wood);
  } else if (id.startsWith('square-')) {
    const mode = id.slice(7),
      spin = (time * two) / 9;
    const teal = accent || '#248b8b';
    if (mode === 'bowling') {
      block(0, 0, 0, 1.97, 3.98, 0.125, wood, '#e2ab6a');
      for (let i = -4; i <= 4; i++)
        block(i * 0.152, 0, 0.123, 0.149, 3.97, 0.012, ink, i % 2 ? '#edb372' : '#efc387');
      for (const k of [-1, 1]) {
        block(0.94 * k, 0, 0.122, 0.098, 3.98, 0.085, wood);
        block(0.788 * k, 0, 0.122, 0.201, 3.98, 0.02, ink, '#664350');
      }
      for (const zz of [1.525, 0.57, -0.72]) block(0, zz, 0.134, 1.361, 0.038, 0.006, wood);
      for (let i = -2; i <= 2; i++)
        block(i * 0.202, 0.13 + Math.abs(i) * 0.143, 0.136, 0.061, 0.061, 0.006, ink, ink, Math.PI / 4);
      const frame=shotFrame(design?.shot||{rack:fullRack,value:'1'},design?.shot?time:time*2.2)
      for(const pin of frame.pins){
          if(!pin.visible)continue
          const {x,z,dir,fall}=pin
          if (fall) {
            const a = [x, 0.231, z],
              b = [x + Math.sin(dir) * .32 * fall, 0.23 + 0.32 * (1 - fall), z + Math.cos(dir)*.32 * fall];
            ball(x, z, 0.239, 0.093, snow, 1.18);
            post(a, b, 0.055, snow);
            ball(b[0], b[2], b[1], 0.072, snow);
            ball((x + b[0] * 2) / 3, (z + b[2] * 2) / 3, (0.23 + b[1] * 2) / 3, 0.066, red);
          } else
            lathe(
              x,
              z,
              0.142,
              [
                [0, 0.068],
                [0.117, 0.102],
                [0.268, 0.049],
                [0.31, 0.052, red],
                [0.36, 0.068],
                [0.419, 0],
              ],
              snow,
            );
        }
      const {x:bx,z:bz,gutter}=frame.ball
      if(bz> -1.99&&(!design?.shot||design.shot.rolling)){
        const high=gutter?.247:.304
        ball(bx,bz,high,.166,dyes?.body||'#645999',1,12)
        ball(bx+.03,bz+.04,high+.151,.039,'#ffe4fd')
      }
    } else if (mode === 'wall') {
      block(0, 0, 0, 1.92, 0.934, 0.131, '#1b666b', '#70b8b2');
      for (const k of [-1, 1]) {
        block(0.856 * k, -0.236, 0.13, 0.099, 0.23, 2.1, wood);
        post([0.85 * k, 0.16, 0.28], [0.85 * k, 1.55, -0.167], 0.048, wood);
      }
      for (let y = 0; y < 7; y++) {
        block(0, -0.224, 0.139 + y * 0.29, 1.736, 0.162, 0.287, y % 2 ? '#e59256' : '#ce794b');
        for (let i = 0; i < 3; i++) {
          const m = (i + y) % 3;
          const x = -0.624 + i * 0.534 + (y % 2) * 0.18;
          for (const k of [-1, 1])
            ball(x, -0.224 + k * 0.128, 0.286 + y * 0.29, 0.118, [gold, red, teal][m], m === 2 ? 0.79 : 0.54);
        }
      }
    } else if (mode === 'stars') {
      for (const [x, z] of [
        [-0.49, -0.295],
        [0.49, -0.295],
        [0, 0.375],
      ]) {
        post([x, 0.07, z], [0, 0.986, 0], 0.042, ink);
        block(x, z, 0, 0.132, 0.105, 0.1, teal);
      }
      const pitch = 0.471 + Math.sin(spin) * 0.088;
      const at = (d) => [d * Math.cos(pitch), 1.142 + d * Math.sin(pitch), 0];
      ball(0, 0, 1, 0.167, gold);
      post(at(-0.568), at(0.695), 0.179, teal);
      for (const d of [-0.544, 0.575, 0.701]) post(at(d - 0.032), at(d + 0.032), 0.204, ink);
      post(at(-0.765), at(-0.555), 0.091, wood);
      post(at(0.731), at(0.743), 0.156, '#a2e8eb');
    } else {
      const main = mode === 'stage' ? '#a73950' : mode === 'studio' ? wood : teal;
      block(0, 0, 0, 1.83, 0.856, 0.114, ink);
      block(0, 0, 0.109, 1.886, 0.872, 0.644, main);
      block(0, 0, 0.738, 1.948, 0.925, 0.086, wood, snow);
      if (mode === 'stage') {
        for (const k of [-1, 1]) {
          block(0.815 * k, 0, 0.8, 0.254, 0.328, 0.92, red);
          for (let j = 0; j < 3; j++)
            block(k * (0.683 + j * 0.115), 0.148, 0.83, 0.078, 0.152, 0.854, j % 2 ? '#b32c39' : '#e04447');
          block(0.819 * k, 0, 1.716, 0.276, 0.36, 0.076, gold);
          const bob = 1.112 + Math.sin(spin * k) * 0.11;
          const x = 0.31 * k + 0.064 * Math.sin(spin);
          post([x, 0.827, 0], [x, bob, 0], 0.031, wood);
          lathe(
            x,
            0,
            bob - 0.191,
            [
              [0, 0.195],
              [0.247, 0.111],
            ],
            k === 1 ? red : teal,
          );
          ball(x, 0, bob + 0.103, 0.196, '#ffc386');
          for (const u of [-1, 1]) {
            ball(x + u * 0.076, 0.177, bob + 0.125, 0.027, ink);
            post(
              [x, bob + 0.01, 0],
              [x + u * 0.232, bob + 0.07 + Math.sin(spin * u) * 0.092, 0.024],
              0.037,
              '#ffa981',
            );
          }
          lathe(
            x,
            0,
            bob + 0.212,
            [
              [0, 0.211],
              [0.038, 0.201],
              [0.052, 0.133],
              [0.152, 0.128],
              [0.152, 0],
            ],
            k === 1 ? gold : ink,
          );
        }
        block(0, 0, 1.77, 1.919, 0.364, 0.165, '#bc3a43', gold);
        for (let i = -3; i <= 3; i++) ball(i * 0.254, 0.184, 1.843, 0.046, gold);
        block(0, 0.327, 0.726, 1.93, 0.19, 0.162, wood, gold);
      } else if (mode === 'laundry') {
        for (const x of [-0.466, 0.466]) {
          block(x, 0.433, 0.15, 0.887, 0.061, 0.561, snow);
          for (const [d, r, c] of [
            [0.498, 0.231, wood],
            [0.537, 0.174, '#385477'],
          ])
            ball(x, d, 0.407, r, c, 1, 13);
          for (let i = 0; i < 4; i++) {
            const a = spin + i * 1.41;
            ball(
              x + Math.sin(a) * 0.098,
              0.671,
              0.408 + Math.cos(a) * 0.098,
              0.054,
              i % 2 ? '#88ddeb' : snow,
            );
          }
          for (let j = 0; j < 3; j++)
            block(x - 0.328 + j * 0.082, 0.477, 0.616, 0.059, 0.059, 0.052, [red, gold, teal][j]);
        }
        block(0.452, 0, 0.83, 0.681, 0.466, 0.083, gold);
        block(0.46, 0, 0.905, 0.656, 0.456, 0.082, '#99daf3');
      } else if (mode === 'dj') {
        for (const x of [-0.495, 0.495]) {
          lathe(
            x,
            0,
            0.824,
            [
              [0, 0.371],
              [0.027, 0.371],
              [0.027, 0.32, ink],
              [0.039, 0.32, ink],
              [0.039, 0.112, ink],
              [0.041, 0.112, red],
              [0.041, 0, red],
            ],
            teal,
            18,
          );
          ball(x + 0.245 * Math.cos(spin), 0.245 * Math.sin(spin), 0.868, 0.04, snow, 0.36);
          post([x - 0.356, 0.899, -0.293], [x - 0.155, 0.893, -0.072], 0.019, wood);
          for (let j = 0; j < 4; j++)
            block(
              x - 0.149 + j * 0.102,
              0.368,
              0.83,
              0.076,
              0.079,
              0.03,
              [red, gold, teal, snow][(time + j) % 4],
            );
        }
        for (let j = -1; j <= 1; j++) {
          block(j * 0.081, 0, 0.827, 0.045, 0.58, 0.01, ink);
          block(j * 0.081, Math.sin(j * 1.31 + spin) * 0.216, 0.836, 0.079, 0.092, 0.057, gold);
        }
      } else if (mode === 'studio') {
        lathe(
          0,
          0,
          0.823,
          [
            [0, 0.403],
            [0.072, 0.403],
            [0.072, 0.273],
            [0.074, 0.271, '#ed915b'],
            [0.33, 0.327],
            [0.36, 0.329, snow],
            [0.38, 0.326],
            [0.544, 0.173],
            [0.612, 0.221],
            [0.651, 0.219],
            [0.651, 0.16, gold],
            [0.561, 0.163, ink],
            [0.561, 0, ink],
          ],
          '#a74736',
          16,
        );
        ball(0.319 * Math.cos(spin), 0.319 * Math.sin(spin), 1.138, 0.049, '#ffc166', 1.45);
        post([-0.863, 0.864, 0.17], [-0.565, 0.864, -0.197], 0.039, ink);
      } else {
        block(-0.441, -0.069, 0.821, 0.687, 0.567, 0.47, ink, '#889bbe');
        block(-0.441, 0.219, 0.891, 0.567, 0.062, 0.293, '#183748');
        for (let i = 0; i < 7; i++)
          block(
            -0.674 + i * 0.078,
            0.261,
            0.912,
            0.046,
            0.026,
            0.076 + (0.134 * (1 + Math.sin(spin + i))) / 2,
            '#90efc1',
          );
        for (let i = 0; i < 5; i++)
          block(-0.611 + i * 0.093, 0.36, 0.831, 0.081, 0.097, 0.027, i % 3 ? ink : gold);
        lathe(
          0.47,
          0,
          0.825,
          [
            [0, 0.227],
            [0.14, 0.209],
            [0.14, 0],
          ],
          wood,
        );
        const hinge = [0.524, 1.312, 0.067],
          target = [0.321 + 0.211 * Math.sin(spin), 1.129 + 0.164 * Math.cos(spin), 0.182];
        post([0.441, 0.909, 0], hinge, 0.073, ink);
        ball(hinge[0], hinge[2], hinge[1], 0.105, gold);
        post(hinge, target, 0.053, red);
        for (const i of [-1, 1])
          post(target, [target[0] + i * 0.073, target[1] - 0.114, target[2]], 0.025, ink);
      }
    }
  }
  return { colors, faces };
}

const brightness = [0.46, 0.54, 0.64, 0.73, 0.85, 0.96, 1.08, 1.2];
export function sculpt(def, pose, view, phase, dyes, layout, design, finish) {
  const base = def.finishes?.[0],
    wood = base?.swatches.find((s) => s.id === finish[base.id])?.color;
  const { faces, colors } = miniatureGeometry(def.id, phase, dyes, layout, design?.joinery?{joinery:design.joinery,def}:design, wood);
  if (!faces.length) return;
  const layers = {},
    fp = def.footprint;
  const {
    pix,
    frame: [dx, dy, w, h],
  } = raster(
    faces,
    { ...def, model: { offset: [fp.w / 2, 0, fp.d / 2], yaw: 0, scale: 1 } },
    view,
    layers,
    pose,
  );
  const c = canvas(w, h),
    g = c.getContext('2d'),
    im = g.createImageData(w, h);
  const palette = colors.map((color) => color && brightness.map((k) => [...tone(rgb(color), k), 255]));
  for (let i = 0; i < w * h; i++) {
    const material = pix[i * 2];
    if (material) {
      const shade = pix[i * 2 + 1];
      let rgba = palette[material][shade];
      if (pix[(i + w) * 2] && pix[(i + w) * 2] !== material) rgba = [...tone(rgba, 0.81), 255];
      im.data.set(rgba, i * 4);
    } else if (pix[(i + 1) * 2] || pix[(i - 1) * 2] || pix[(i + w) * 2] || pix[(i - w) * 2])
      im.data.set([72, 41, 46, 255], i * 4);
  }
  g.putImageData(im, 0, 0);
  return { c, w, h, dx, dy, mask: im.data, layers };
}
