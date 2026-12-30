import {animalTravel} from '../animals'
import { canoe as drawCanoe } from './canoe';
import {
  passenger,
  aboard,
  vehicle,
  waterborne,
  CYCLE,
  FERRY,
  BUS,
  VAN,
  CANOE,
  hull,
  STEPS,
} from '../../src/world/city/itinerary';
import { avatar } from '../figures';
import { currentOutfit } from '../../src/characters/outfits';
import { rotate, personPoint } from './camera';

const edge = '#412d3a',
  tyre = '#373241',
  sun = '#ffe0a2',
  shell = '#ffeed1',
  ocean = '#49848f';
const hues = [
  ['#bd503c', '#ff8353', '#ea6337'],
  ['#337873', '#6ac3a8', '#40a89a'],
  ['#3a5988', '#89add6', '#5087c0'],
  ['#84495c', '#e68c90', '#b46574'],
];
const chosen = ['#ac4e31', '#ffcf69', '#ee9538'];
function makeBody(f, q) {
  const { v } = f;
  const a = q.direction,
    b = { x: -a.z, z: a.x };
  const [u, w] = rotate(a.x, a.z, v.r),
    [i, j] = rotate(b.x, b.z, v.r);
  const front = u + w >= 0 ? 1 : -1,
    near = i + j >= 0 ? 1 : -1;
  const [x, y] = f.project(q.x, q.z, q.height);
  const p = (s = 0, t = 0, h = 0) => [
    x + Math.round((u - w) * 24 * s + (i - j) * 24 * t),
    y + Math.round((u + w) * 12 * s + (i + j) * 12 * t - 30 * h),
  ];
  const face = (points, c, outline = edge) =>
    v.poly(
      points.map((k) => p(...k)),
      c,
      outline,
    );
  const line = (m, n, c) => v.line(...p(...m), ...p(...n), c);
  function box(x0, x1, y0, y1, z0, z1, tint, top, side = tint, bevel = 0) {
    const x = front > 0 ? x1 : x0,
      y = near > 0 ? y1 : y0;
    face(
      [
        [x0, y, z0],
        [x1, y, z0],
        [x1 - bevel, y, z1],
        [x0 + bevel, y, z1],
      ],
      tint,
    );
    face(
      [
        [x, y0, z0],
        [x, y1, z0],
        [x - bevel * front, y1, z1],
        [x - bevel * front, y0, z1],
      ],
      side,
    );
    face(
      [
        [x0 + bevel, y0, z1],
        [x1 - bevel, y0, z1],
        [x1 - bevel, y1, z1],
        [x0 + bevel, y1, z1],
      ],
      top,
    );
  }
  function tire(dx, dz, r, t, bike = false) {
    const ring = (radius, color, offset) => {
      const pts = [];
      for (let i = 0; i < 18; i++) {
        const a = (Math.PI * i) / 9;
        pts.push([dx + Math.cos(a) * radius, dz + offset, r + Math.sin(a) * radius]);
      }
      face(pts, color, bike && color === ocean ? '#f8e6bb' : edge);
    };
    if (!bike) {
      ring(r, tyre, -near * 0.12);
      ring(r, tyre, 0);
      ring(0.61 * r, '#dcc9a5', 0.01 * near);
    } else {
      const g = v.ctx;
      g.beginPath();
      for (let i = 0; i <= 18; i++) {
        const a = (i * Math.PI) / 9;
        const pt = p(dx + Math.cos(a) * r, dz, r + Math.sin(a) * r);
        if (i) g.lineTo(...pt);
        else g.moveTo(...pt);
      }
      g.strokeStyle = edge;
      g.lineWidth = 2;
      g.stroke();
      g.lineWidth = 1;
    }
    for (let i = 0; i < (bike ? 3 : 2); i++) {
      const a = t + (i * Math.PI) / (bike ? 3 : 2),
        s = Math.cos(a) * r * (bike ? 1 : 0.5),
        h = Math.sin(a) * r * (bike ? 1 : 0.5);
      line([dx + s, dz, r + h], [dx - s, dz, r - h], bike ? '#fff5ceba' : '#7b625c');
    }
    const [x, y] = p(dx, dz, r);
    v.oval(x, y, 2, 2, tyre);
  }
  return { p, box, face, line, tire, x, y, front, near };
}
function faces(f, b, people, start, end, width, height, upper) {
  const { near, p } = b,
    v = f.v;
  const list = people.slice(0, Math.min(7, Math.max(1, Math.floor((end - start) / 0.72))));
  for (let n = list.length - 1; n >= 0; n--) {
    const person = list[n],
      a = start + ((end - start) * (n + 0.5)) / list.length;
    const [x, y] = p(a, width * near, height),
      g = v.ctx;
    const body = avatar(
      person.appearance,
      currentOutfit(person),
      0,
      false,
      false,
      false,
      '',
      person.lifeStage,
    );
    const size = upper ? 21 : 17;
    g.drawImage(body, 0, 0, 40, 37, x - Math.floor(size / 2), y - size + 1, size, size - 1);
  }
}
function motor(f, q, people, r) {
  const v = f.v,
    b = makeBody(f, q);
  const { p, box, face, line, tire, x, y, front, near } = b;
  const bus = q.by === BUS,
    cab=!!r?.taxi,
    van = q.by === VAN,engine=van&&r.id.startsWith('brigade:'),
    w = bus ? 1.08 : van ? 0.97 : 0.88,
    l = bus ? 3.43 : van ? 2.16 : 1.88;
  const wheels = q.moving && !v.opts.reducedMotion ? v.clock * 9 : 0;
  const shade = bus
    ? chosen
    : cab?['#af6225','#ffe35e','#f3ac26']:engine?['#8e292f','#ffbe65','#d3362d']:van
      ? ['#8e6040', '#f8ddac', '#d19f68']
      : hues[r.id.charCodeAt(r.id.length - 1) % 4];
  const roof = bus ? 2.47 : van ? 2.13 : 1.52;
  face(
    [
      [-l - 0.15, -w - 0.12],
      [-l - 0.15, w + 0.15],
      [l + 0.1, w + 0.15],
      [l + 0.15, -w - 0.12],
    ],
    '#40314266',
    null,
  );
  if (f.night) {
    for (const k of [-1, 1])
      face(
        [
          [l, k * 0.63, 0.42],
          [l + 3.1, k * 0.63 + 0.75],
          [l + 3.1, k * 0.63 - 0.75],
        ],
        '#ffda8252',
        null,
      );
  }
  for (const i of [-1, 1]) tire(i * (l - 0.62), -near * w * 0.81, bus ? 0.45 : 0.34, wheels);
  box(-l, l, -w, w, 0.32, 0.88, shade[2], shade[1], shade[0], 0.07);
  const frontPanel = front * (l - 0.03);
  line([-l, near * w, 0.45], [l, near * w, 0.45], shade[1]);
  for (const x0 of [-1, 1]) tire(x0 * (l - 0.69), near * w, bus ? 0.46 : 0.34, wheels);
  const glass = bus ? 1.11 : 0.93,
    back = bus || van ? -l + 0.08 : -l + 0.35,
    nose = bus ? l - 0.06 : van ? l - 0.24 : l - 0.74;
  box(back, nose, -w + 0.03, w - 0.03, 0.88, glass, shade[2], shade[1], shade[0]);
  box(
    back + 0.05,
    nose - 0.04,
    -w + 0.06,
    w - 0.06,
    glass,
    roof - 0.09,
    '#45777e',
    '#8fc7c6',
    '#629ba8',
    bus ? 0.03 : van ? 0.1 : 0.27,
  );
  const outer = (w - 0.06) * near;
  const panes = bus ? 7 : van ? 4 : 2;
  if (van&&!cab) {
    if(engine){
      box(back+.04,nose-1.11,-w+.02,w-.02,glass,roof-.04,'#b52f2a','#fc9244','#982b31')
      for(let j=0;j<5;j++)line([back+.12,outer,glass+.15+j*.16],[nose-1.2,outer,glass+.15+j*.16],j===2?'#ffcd69':'#b8bec4')
    }else box(back + 0.04, nose - 1.11, -w + 0.02, w - 0.02, glass, roof - 0.04, '#f8d7a1', '#ffe8cb', '#ce966d');
    const [x0, y0] = p((back + nose - 1.11) / 2, outer, 1.56);
    if(!engine){
    v.box(x0 - 8, y0 - 7, 17, 13, '#438478');
    v.box(x0 - 5, y0 - 5, 11, 9, sun);
    if(r?.publicRun?.service==='post'){
      for(let j=0;j<3;j++){
        v.box(x0-5+2*j,y0-4+1.5*j,3,2,'#af6439');
        v.box(x0+3-2*j,y0-4+1.5*j,3,2,'#af6439');
      }
    }else v.box(x0 - 1, y0 - 4, 2, 7, '#af6439');
    }
  } else {
    for (let j = 0; j < panes; j++) {
      const a = back + 0.08 + ((nose - back - 0.16) / panes) * j;
      line([a, outer, glass], [a + (j === 0 && !bus ? 0.26 : 0), outer, roof - 0.14], edge);
      line([a + 0.06, outer, glass], [a + 0.06 + (j === 0 && !bus ? 0.26 : 0), outer, roof - 0.14], shade[1]);
      if (bus) line([a + 0.19, outer, glass + 0.52], [a + 0.66, outer, roof - 0.21], '#91cec8');
    }
    faces(f, b, people, back + 0.12, nose - 0.12, w - 0.05, glass + 0.06, bus);
  }
  const n = front > 0 ? nose - 0.04 : back + 0.05;
  for (const j of [-0.54, -0.38, 0.29]) {
    line([n, j, glass + 0.13], [n - (bus ? 0.04 : 0.24) * front, j + 0.22, roof - 0.13], '#a2e3db');
  }
  const top = bus ? 0.06 : van ? 0.15 : 0.31;
  box(
    back + top,
    nose - top,
    -w + 0.05,
    w - 0.05,
    roof - 0.1,
    roof,
    bus ? shell : shade[1],
    bus || van&&!cab ? shell : shade[1],
  );
  if(cab){
    // Two rows of checks belong to the near door, even when the camera turns.
    const side=near*(w+.014)
    for(let i=0;i<16;i++){
       const start=-l+.31+(l*2-.62)*i/16
       for(let j=0;j<2;j++)line([start,side,.68+j*.095],[start+(l*2-.62)/16,side,.68+j*.095],(i+j)%2?'#4a2d37':'#fff0ad')
    }
    const [a,c]=p(-.22,0,roof+.24)
    const g=v.ctx
    v.box(a-12,c-6,24,12,'#4a2c31')
    v.box(a-11,c-5,22,10,people.length?'#ffcd42':'#fff1c0')
    v.box(a-9,c-5,17,1,'#fffada')
    g.save()
    g.font='bold 8px monospace';g.textAlign='center';g.textBaseline='middle'
    g.fillStyle='#402634';g.fillText('TAXI',a,c+.75,20)
    g.restore()
    if(!people.length&&!q.moving){
      for(const d of [-1,1]){
        const [i,j]=p(-l+.1,w*d,.84)
        v.box(i-2,j-1,4,3,v.opts.reducedMotion||Math.cos(v.clock*5)>0?'#fff488':'#e18423')
      }
    }
  }
  if(engine){
    for (const z of [-.38,.38])line([back+.19,z,roof+.1],[.78,z,roof+.1],'#4b443d')
    for(let n=0;n<9;n++)line([back+.24+n*.28,-.38,roof+.1],[back+.24+n*.28,.38,roof+.1],'#f6dda6')
    const phase=v.opts.reducedMotion?0:Math.floor(v.clock*3)%2
    for(const z of [-.49,.49]) {
      const col=(z<0)===!!phase?'#c4f6ff':'#3785ec'
      box(.87,1.28,z-.23,z+.23,roof+.01,roof+.29,'#315fba',col,'#365899')
    }
  }
  if (bus) {
    box(-1.3, 0.25, -0.6, 0.6, roof, roof + 0.1, '#ba9b7a', '#f7d8a2');
    for (let k = 0; k < 5; k++)
      line([-1 + k * 0.22, -0.45, roof + 0.11], [-1 + k * 0.22, 0.45, roof + 0.11], '#916d62');
    const [u, z] = p(frontPanel, 0, 1.97);
    v.box(u - 11, z - 5, 23, 10, tyre);
    if (r.publicRun) {
      const g = v.ctx;
      g.save();
      g.font = '11px Pixel';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = lightGold;
      g.fillText(r.publicRun.line, u, z + 0.5, 21);
      g.restore();
      const doors = r.stops[q.leg]?.call;
      const t = doors ? Math.min(1, Math.min(q.fraction, 1 - q.fraction) * 5) : 0;
      const len = 0.82;
      if (near > 0 || doors) {
        const edgeAt = near > 0 ? outer : w;
        if (near > 0) {
          face(
            [
              [-len, edgeAt, 0.37],
              [len, edgeAt, 0.37],
              [len, edgeAt, roof - 0.19],
              [-len, edgeAt, roof - 0.19],
            ],
            tyre,
            edge,
          );
          if (t)
            for (let k = 0; k < 3; k++)
              line([-len, edgeAt, 0.45 + k * 0.15], [len, edgeAt, 0.45 + k * 0.15], sun);
          for (const sign of [-1, 1]) {
            const a = sign * len * t,
              b = a + sign * (len - 0.04);
            face(
              [
                [a, edgeAt, 0.42],
                [b, edgeAt, 0.42],
                [b, edgeAt, roof - 0.24],
                [a, edgeAt, roof - 0.24],
              ],
              '#5a9494',
              tyre,
            );
            line([a, edgeAt, 0.8], [b, edgeAt, 0.8], sun);
          }
        }
      }
    } else {
      v.box(u - 8, z - 3, 4, 6, lightGold);
      v.box(u - 2, z - 3, 9, 2, lightGold);
      v.box(u - 2, z + 1, 7, 2, lightGold);
    }
  }
  for (const d of [-1, 1]) {
    const [u, z] = p(frontPanel, d * (w - 0.24), 0.66);
    v.box(u - 4, z - 3, 9, 6, edge);
    v.box(u - 3, z - 2, 7, 4, front > 0 ? '#fff5c3' : '#fe4842');
  }
  line([frontPanel, -w + 0.15, 0.4], [frontPanel, w - 0.15, 0.4], '#ffeac4');
  const [u, z] = p(frontPanel, 0, 0.51);
  v.box(u - 4, z - 2, 8, 4, '#ffecb3');
  return [x, y - roof * 30 - 17];
}
const lightGold = '#ffdf86';
function bike(f, q, p) {
  const v = f.v,
    b = makeBody(f, q);
  const { x, y, line, tire } = b,
    t = q.moving && !v.opts.reducedMotion ? v.clock * 8 : 0;
  v.oval(x, y, 28, 5, '#5338404d');
  for (const k of [-1, 1]) tire(k * 0.57, 0, 0.35, t, true);
  for (const [a, d] of [
    [
      [-0.56, 0, 0.35],
      [-0.18, 0, 0.89],
    ],
    [
      [-0.56, 0, 0.35],
      [0.04, 0, 0.32],
    ],
    [
      [0.04, 0, 0.32],
      [0.41, 0, 0.82],
    ],
    [
      [0.42, 0, 0.79],
      [-0.17, 0, 0.84],
    ],
    [
      [-0.17, 0, 0.84],
      [0.04, 0, 0.32],
    ],
    [
      [0.56, 0, 0.35],
      [0.33, 0, 1.04],
    ],
  ]) {
    line(a, d, edge);
    line([a[0], a[1], a[2] + 0.04], [d[0], d[1], d[2] + 0.04], '#de7e42');
  }
  line([0.34, -0.25, 1.04], [0.34, 0.25, 1.04], tyre);
  const [cx, cy] = b.p(-0.14, 0, 0.74);
  const fig = avatar(p.appearance, currentOutfit(p), 0, b.front < 0, false, false, '', p.lifeStage);
  const size = p.lifeStage === 'child' ? 31 : 39;
  const g = v.ctx;
  g.drawImage(fig, 0, 0, 40, 40, cx - size * 0.5, cy - size + 0.8 * Math.sin(t * 2), size, size);
  const leg = p.outfits?.outfits?.everyday?.[0]?.layers?.bottom?.color || '#46445a';
  for (const side of [-1, 1]) {
    const ang = t + (side < 0 ? Math.PI : 0),
      a = b.p(-0.12, side * 0.12, 0.81),
      k = b.p(0.25, side * 0.17, 0.6 + Math.sin(ang) * 0.18),
      end = b.p(0.04 + Math.cos(ang) * 0.18, side * 0.17, 0.32 + Math.sin(ang) * 0.18);
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(...a);
    g.lineTo(...k);
    g.lineTo(...end);
    g.strokeStyle = leg;
    g.stroke();
    g.lineWidth = 1;
    v.box(end[0] - 3, end[1] - 1, 7, 4, tyre);
  }
  return [cx, cy - size];
}

function vessel(f, q, people, sail, ride) {
  const v = f.v,
    t = v.opts.reducedMotion ? 0 : v.clock;
  const bob = Math.sin(t * 2.7) * 0.055;
  const b = makeBody(f, { ...q, height: (q.height || 0) + bob });
  const { p, box, face, line, near, front, x, y } = b;
  const canoe = q.by === CANOE,
    craft = hull(people.length),
    w = canoe ? craft.width : 1.55,
    l = canoe ? craft.length : 3.88,
    h = canoe ? 0.54 : 0.86;
  const deck = [
    [-l, 0],
    [-l + 0.58, -w],
    [l - 0.87, -w],
    [l, 0],
    [l - 0.87, w],
    [-l + 0.58, w],
  ];
  const path = deck.map(([a, c]) => [a, c, h]);
  face(deck, '#237a9c');
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6,
      u = deck[i],
      z = deck[j];
    face([[...u, 0.01], [...z, 0.01], path[j], path[i]], sail ? '#487587' : canoe ? '#b56539' : '#325e73');
    line([...u, h - 0.15], [...z, h - 0.15], shell);
  }
  face(path, canoe ? '#e79355' : '#f8e3ae');
  if(ride?.taxi){
    const deckPoint=(d,j)=>p(d,j,h)
    for(const direction of [-1,1]){
      const j=direction*1.25
      line([-2.7,j,h+.03],[2.67,j,h+.03],'#ca974f')
      for(let d=-2.6;d<=2.6;d+=.65)line([d,j,h+.04],[d+.29,j,h+.04],'#704235')
    }
    box(-3.04,-2.36,-.9,.9,h,h+1.5,'#b65138','#fff4d3','#cb7449')
    box(-3.1,-2.27,-1,1,h+.7,h+1.28,'#28556a','#b8e4de','#598a96')
    box(-3.18,-2.22,-1.06,1.06,h+1.44,h+1.61,'#345e76','#fc9745','#eb5745')
    motor(f,{...q,by:ride.mode,moving:false,height:(q.height||0)+bob+h+.02},people,ride)
    for(const d of [-2.7,-1.6,-.5,.6,1.7,2.7])line([d,w*near,h],[d,w*near,h+.46],edge)
    line([-2.7,w*near,h+.47],[2.7,w*near,h+.47],shell)
    for(const d of [-1.51,1.5]){
       const [i,j]=deckPoint(d,w*near)
       v.oval(i,j-4,6,6,edge);v.oval(i,j-4,5,5,'#e25336');v.oval(i,j-4,2,2,shell)
    }
  }else if (canoe) {
    drawCanoe(f, b, craft, people, q.moving || sail ? t : 0, sail);
  } else {
    box(-l + 1.25, l - 1.42, -w + 0.46, w - 0.46, h, h + 0.65, '#c54d3a', '#f7a353', '#9c3a36');
    box(-l + 1.28, l - 1.48, -w + 0.51, w - 0.51, h + 0.65, h + 1.33, '#417482', ocean, '#6198ac');
    faces(f, b, people, -l + 1.3, l - 1.5, w - 0.5, h + 0.71, true);
    for (let k = -2.46; k < 2.39; k += 0.85)
      line([k, (w - 0.51) * near, h + 0.65], [k, (w - 0.51) * near, h + 1.3], sun);
    box(-l + 1.13, l - 1.38, -w + 0.35, w - 0.35, h + 1.32, h + 1.53, '#d69d69', shell, '#ce7054');
    box(-1.61, -0.87, -0.47, 0.47, h + 1.53, h + 2.42, '#e96543', '#412e3c', '#ab372e');
    box(-1.66, -0.83, -0.5, 0.5, h + 2.28, h + 2.46, tyre, edge);
    for (const a of [-2.4, -1.7, -0.9, 0, 0.9, 1.7, 2.4])
      line([a, w * near, h], [a, w * near, h + 0.58], shell);
    line([-2.55, w * near, h + 0.58], [2.65, w * near, h + 0.58], shell);
    for (const a of [-1.4, 1.4]) {
      const [i, j] = p(a, w * near, h + 0.31);
      v.oval(i, j, 7, 8, edge);
      v.oval(i, j, 6, 7, '#ff6746');
      v.oval(i, j, 3, 4, tyre);
      v.box(i - 2, j - 6, 4, 3, shell);
      v.box(i - 2, j + 4, 4, 3, shell);
    }
  }
  if (q.moving)
    for (let i = 0; i < 16; i++) {
      const n = (t * 1.1 + i * 0.36) % 1,
        sign = i % 2 ? 1 : -1;
      const [u, z] = p(-l + 0.7 - n * 2.8, sign * (w * 0.64 + n * 0.75), 0);
      v.box(u, z, 4 + (i % 7), 1.5, i % 3 ? '#d7faff' : '#8de4dd');
    }
  return [x, y - (sail ? 132 : canoe ? 71 : 114)];
}
function key(f, people, q, point, object) {
  const { v } = f,
    [x, y] = point;
  const target = people.find((p) => p.id === v.selected) ?? people[0];
  if (!target) return;
  const [cx, cy] = f.project(q.x, q.z, q.height);
  const w = q.by === CYCLE ? 24 : q.by === BUS ? 78 : 45;
  if (object)
    v.hits.push({
      p: { kind: 'person', personId: target.id, street: true },
      test: (i, j) => Math.abs(i - cx) < w && j < cy + 5 && j > y,
    });
  for (const p of people) v.visible.set(p.id, [x, y - 10]);
  if (target.id === v.selected && object) {
    const top = y - 8 + (v.opts.reducedMotion ? 0 : Math.sin(v.clock * 3) * 1.5);
    v.poly(
      [
        [x, top - 9],
        [x - 8, top],
        [x, top + 9],
        [x + 8, top],
      ],
      '#ffac29',
      '#633132',
    );
    v.poly(
      [
        [x, top - 6],
        [x - 5, top],
        [x, top + 3],
        [x + 5, top],
      ],
      '#fff9ac',
    );
  }
}
function walker(f, p, q, r) {
  const v = f.v;
  const at = q.lotId && f.city.plots.get(q.lotId);
  const actor = Object.create(v);
  const street = Object.assign(actor, {
    onRoad: true,
    cityPart: true,
    shiftY: f.height * 30,
    x: f.at.x,
    z: f.at.z,
    level: 0,
    lot: { ...v.lot, floors: {}, objects: {}, pools: {}, elevations: null, platforms: null },
    hits: {
      push(h) {
        v.hits.push({ ...h, p: { ...h.p, street: true } });
      },
    },
  });
  const moving = q.moving !== false && !q.waiting;
  const facing = q.direction ? Math.atan2(q.direction.x, q.direction.z) : 0;
  const t = {
    ...q,
    rise: q.height || 0,
    level: 0,
    facing,
    posture: moving ? 'walking' : 'standing',
    job: r?.purpose === 'job' || r?.purpose === 'return',
  };
  const person = { ...p, queue: [], anim: { ...p.anim, id: moving ? 'walk' : 'idle' } };
  street.person(person, t, f.s);
  const [x, y] = f.project(q.x, q.z, q.height);
  if (r?.purpose === 'school' || r?.purpose === 'pickup') {
    if (['teen', 'child'].includes(p.lifeStage)) {
      const [a, b] = rotate(q.direction?.x || 1, q.direction?.z || 0, v.r);
      const dx = a - b > 0 ? -10 : 5,
        dy = p.lifeStage === 'teen' ? -24 : -20;
      v.box(x + dx, y + dy, 8, 13, edge);
      v.box(x + dx + 1, y + dy + 1, 6, 10, '#5178ad');
      v.box(x + dx + 1, y + dy + 6, 6, 2, sun);
    }
  }
}
function one(f, r, people, q) {
  const [x, y] = f.project(q.x, q.z, q.height);
  if (!f.visible(x, y, 190, 228)) return;
  const motorised = vehicle(q.by),
    boat = waterborne(q.by),
    bike = q.by === CYCLE;
  const item=[
    y + (boat || motorised ? 6 : 1)+(q.height||0)*30,
    () => {
      if (!motorised && !boat && !bike) {
        if (people[0]) walker(f, people[0], q, r);
        return;
      }
      const pt = motorised
        ? motor(f, q, people, r)
        : boat
          ? vessel(f, q, people, r?.helm,r)
          : people.length
            ? bikeDraw(f, q, people[0])
            : undefined;
      if(r?.publicRun?.service==='post'){
        const stop=r.stops.slice(q.leg).find(p=>p.call)?.call;
        if(stop)f.v.hits.push({p:{kind:'mailbox',lotId:stop,line:r.publicRun.line},
          test:(i,j)=>Math.abs(i-x)<53&&j<=y+5&&j>y-61});
      }
      if (r?.publicRun && (q.by === BUS || q.by === FERRY)) {
        const stop = r.stops.slice(q.leg).find((p) => p.call)?.call;
        if (stop)
          f.v.hits.push({
            p: { kind: 'busStop', lotId: stop, line: r.publicRun.line },
            test: (i, j) => Math.abs(i - x) < 73 && j <= y + 6 && j > y - 76,
          });
      }
      if (pt && people.length) key(f, people, q, pt, true);
    },
  ];
  if(!q.height&&!people.some(p=>p.id===f.v.selected||p.id===f.state.follow))item.push(x)
  f.queue.push(item)
}
const bikeDraw = bike;
function footprints(f, r) {
  const v = f.v;
  if (!r.people.includes(v.selected) || r.mode !== 0 || (r.stand && r.end <= f.now)) return;
  const points = r.stops;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    if (b.at <= f.now || b.by !== 0) continue;
    const steps = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) * 1.3);
    for (let j = 1; j <= steps; j++) {
      const u = j / steps;
      if (a.at + (b.at - a.at) * u <= f.now) continue;
      const [x, y] = f.project(
        a.x + (b.x - a.x) * u,
        a.z + (b.z - a.z) * u,
        (a.height || 0) * (1 - u) + (b.height || 0) * u,
      );
      if (!f.visible(x, y, 5, 5)) continue;
      v.oval(x, y, 3.8, 2.4, '#28615dcb');
      v.oval(x, y - 1, 2.8, 1.55, '#fff7b5');
    }
  }
}
export function traffic(f) {
  const { s, now } = f;
  const present = new Set(),
    onboard = new Map();
  const rides = Object.values(s.passages ?? {});
  for (const r of rides) {
    const t = aboard(r, now);
    if (!t || !s.passages[t.run]) continue;
    onboard.set(t.run, [...(onboard.get(t.run) ?? []), ...r.people]);
  }
  for (const trip of rides) {
    if ((trip.publicRun||trip.taxi&&trip.purpose==='vehicle') && (now < trip.start || now > trip.end)) continue;
    if (trip.ticket && onboard.has(aboard(trip, now)?.run)) continue;
    if(trip.purpose==='animal'&&animalTravel(f,trip)){present.add(trip.people[0]);continue}
    const people = (onboard.get(trip.id) ?? trip.people).map((id) => s.people[id]).filter(Boolean);
    if (!people.length && trip.helm && trip.start > now) continue;
    if (!people.length && trip.purpose !== 'vehicle'&&trip.purpose!=='animal' && !trip.helm) continue;
    for (const p of people) present.add(p.id);
    if(trip.people.includes(f.v.selected)) (f.trails??=[]).push(()=>footprints(f,trip));
    const q = passenger(trip, now, 0);
    if (vehicle(q.by) || waterborne(q.by)) one(f, trip, people, q);
    else people.forEach((p, i) => one(f, trip, [p], i ? passenger(trip, now, i) : q));
  }
  let wait = 0;
  for (const p of Object.values(s.people)) {
    if (p.location.kind === 'lot' || !p.location.transit || present.has(p.id)) continue;
    const loc = personPoint(s, f.city, p, now);
    if (loc)
      one(f, null, [p], {
        ...loc,
        x: loc.ready ?loc.x:loc.x + (++wait % 2 ? 1 : -1) * Math.ceil(wait / 2) * 0.73,
        z: loc.ready ?loc.z:loc.z + 0.65,
        moving: false,
      });
  }
}
