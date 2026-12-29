import { position } from '../src/life/square/street'
import { avatar } from './figures';
import { currentOutfit } from '../src/characters/outfits';
import { following, journey } from '../src/sim/journey';
import { drawClip } from './quarter';
import { tripClip } from './automatic';
import { animal, plant } from './sceneProps';

const ink = '#4c3038',
  light = '#fff5d4',
  wood = '#a96342',
  brass = '#ffbe49',
  teal = '#317c7b',
  water = '#58bece';
const clamp = (x) => Math.max(0, Math.min(1, x));
const ramp = (x, a, b) => clamp((x - a) / (b - a));
const r = Math.round,
  sin = Math.sin;
const noise = (i) => Math.abs(((i * 2654435761) ^ (i * 90323)) % 101);
const pictures = new WeakMap();

// Take one read-only snapshot of each actual lot. The live world keeps ticking underneath.
function ends(view, lot) {
  const g = Object.assign(Object.create(Object.getPrototypeOf(view)), {
    loaded: true,
    dirty: true,
    content: view.content,
    opts: view.opts,
    atlas: view.atlas,
    sprites: view.sprites,
    clock: 0,
    r: 0,
    level: 0,
    walls: 'up',
    roofs: true,
    x: lot.width / 2,
    z: lot.depth / 2,
    lot,
    displayed: { people: {}, items: {}, clock: { minutes: 720 } },
    visible: new Map(),
    bubbles: new Map(),
    isolated: true,
    scale: Math.min(350 / (24 * (lot.width + lot.depth)), 215 / (12 * (lot.width + lot.depth) + 150)),
    cx: 180,
    cy: 124,
    resize() {},
    menu: true,
  });
  const c = document.createElement('canvas');
  c.width = 360;
  c.height = 224;
  g.g = c.getContext('2d');
  g.g.imageSmoothingEnabled = false;
  g.render('live', 0);
  if (g.bg) g.bg.width = 1;
  return c;
}

export function followRoad(view, s, dt, speed) {
  const route = journey(s);
  if (!route || !following(route.event)) return false;
  const { event, people, mode, from, to, progress, duration } = route;
  if(event.data?.walk&&s.journal?.square)return avenue(view,s,route,dt,speed)
  let cache = pictures.get(event);
  if (!cache || cache.target!==to.id) {
    const points = [];
    if (mode !== 4 && mode !== 5 && from.map && to.map) {
      const a = from.map,
        b = to.map,
        dx = b.x - a.x,
        dy = b.y - a.y,
        d = dx * dx + dy * dy;
      if (d > 0) {
        const near = Object.values(s.lots)
          .filter(
            (o) =>
              o !== from &&
              o !== to &&
              o.built !== false &&
              o.map &&
              Object.keys(o.objects).length &&
              !s.journal?.coast.lots.includes(o.id),
          )
          .map((o) => {
            const x = o.map.x - a.x,
              y = o.map.y - a.y;
            return { o, f: (x * dx + y * dy) / d, distance: Math.abs(x * dy - y * dx) / Math.sqrt(d) };
          })
          .filter((q) => q.f > 0.18 && q.f < 0.82 && q.distance < 19)
          .sort((a, b) => a.distance - b.distance);
        for (const q of near)
          if (!points.some((k) => Math.abs(k.f - q.f) < 0.23)) points.push({ f: q.f, img: ends(view, q.o) });
      }
    }
    cache = { target:to.id,a: ends(view, from), b: ends(view, to), position: progress, points };
    pictures.set(event, cache);
  }
  const still = view.opts.reducedMotion;
  const p = (cache.position =
    !speed || still || progress - cache.position > 1 / duration || progress < cache.position
      ? progress
      : Math.min(progress, cache.position + (dt * [0, 1.3, 5, 19][speed]) / duration));
  const g = view.g,
    t = still ? 0 : view.clock;
  const night = s.clock.minutes % 1440 < 365 || s.clock.minutes % 1440 > 1150;
  const wet = view.opts.weatherEffects && s.weather?.current === 'rain',
    snow = view.opts.weatherEffects && s.weather?.current === 'snow';
  const ferry = mode === 4,
    stairs = mode === 5;
  const scale = Math.max(
    1,
    Math.min(
      view.canvas.width / 206,
      view.canvas.height / 163,
      Math.max(2, Math.floor(view.canvas.width / 387)),
    ),
  );
  const W = view.canvas.width / scale,
    H = view.canvas.height / scale;
  const reverse = (to.map?.x ?? 1) < (from.map?.x ?? 0);
  const length = stairs
    ? 126
    : ferry
      ? 1570
      : Math.max(520, duration * (mode === 3 ? 88 : mode === 1 ? 73 : mode === 2 ? 55 : 30));
  const offset = p * length,
    grade = stairs ? -0.46 : 0.31;
  g.save();
  g.setTransform(
    scale * (reverse ? -1 : 1),
    0,
    0,
    scale,
    r(view.canvas.width / 2),
    r(view.canvas.height * 0.52),
  );
  const box = (...args) => view.box(...args),
    oval = (...args) => view.oval(...args),
    poly = (...args) => view.poly(...args);
  const place = (x, y, f) => {
    g.save();
    g.translate(r(x), r(y));
    f();
    g.restore();
  };
  const line = (x, y, u, v, col, size = 1) => {
    const n = Math.max(Math.abs(x - u), Math.abs(y - v), 1);
    for (let i = 0; i <= n; i++) box(x + ((u - x) * i) / n, y + ((v - y) * i) / n, size, size, col);
  };
  const tree = (x, y, k) =>
    place(x, y, () => {
      const w = 14 + (k % 8);
      oval(1, 0, w, 6, '#38654768');
      box(-3, -25, 7, 26, '#794437');
      box(-2, -24, 2, 23, '#d78945');
      /** @type {Array<[number,number,string]>} */
      const layers = [
        [-21, w, '#24634c'],
        [-26, w - 1, '#318455'],
        [-33, w - 4, '#67ac4b'],
        [-38, w - 8, snow ? light : '#a1d559'],
      ];
      for (const [dy, b, c] of layers) {
        for (let j = -b; j <= b; j += 2) {
          const h = r(Math.sqrt(b * b - j * j) * 0.72);
          box(j, dy - h, 2, 2 * h + 2, c);
        }
      }
      for (let i = 0; i < 8; i++)
        box(
          -w / 2 + noise(k + i) * 0.15,
          -29 - (i % 4) * 3,
          3,
          2,
          i % 3 ? '#98ce57' : k % 4 ? '#5ea547' : '#ff8451',
        );
    });
  box(-W, -H, 2 * W, 2 * H, snow ? '#e4f0e2' : '#9dcc60');
  // A stationary world in route coordinates. Reversing the camera never changes the travelled distance.
  const coastA = length * 0.18,
    coastB = length * 0.82;
  const ripple = (x, y, k) => {
    box(x + sin(t + k) * 3, y, 4 + (k % 8), 1, k % 2 ? '#9ae8e6' : '#339fb6');
    box(x + 3, y + 2, 3, 1, '#ccf6e5');
  };
  if (ferry) {
    box(coastA - offset - 9, -H, coastB - coastA + 18, H * 2, '#f6df92');
    box(coastA - offset - 4, -H, coastB - coastA + 8, H * 2, '#c7f5e8');
    box(coastA - offset, -H, coastB - coastA, H * 2, water);
  }
  for (let i = Math.floor((offset - W * 0.55) / 18); i <= (offset + W * 0.55) / 18; i++)
    for (let j = -Math.ceil(H / 20); j <= Math.ceil(H / 20); j++) {
      const k = noise(i * 67 + j * 11),
        x = i * 18 - offset + (k % 13),
        y = j * 18 + (k % 17);
      if (ferry && x + offset >= coastA - 5 && x + offset <= coastB + 5) {
        ripple(x, y, k);
        if (k === 23 && j % 3 === 0) animal(g, 'duck', x, y, (t * 0.5) % 1);
        continue;
      }
      box(x, y, 3, 2, snow ? '#c5dedc' : k % 2 ? '#b9dc6e' : '#8aba57');
      if (k % 7 === 0) plant(g, x, y, 0.46, k % 3 ? light : '#ff9950');
      if (
        y < x * grade - 45 &&
        k % 6 === 0 &&
        Math.min(Math.abs(x + offset), Math.abs(x + offset - length)) > 100
      )
        tree(x, y, k);
    }
  function strip(x1, x2, d, w, c) {
    const l = x1 - offset,
      h = x2 - offset;
    poly(
      [
        [l, l * grade + d],
        [h, h * grade + d],
        [h, h * grade + d + w],
        [l, l * grade + d + w],
      ],
      c,
    );
  }
  if (!stairs) {
    for (const [a, b] of ferry
      ? [
          [-W, coastA],
          [coastB, length + W],
        ]
      : [[-W, length + W]]) {
      for (const [y, w, c] of [
        [-42, 86, '#ab865c'],
        [-41, 83, '#eed0a6'],
        [-31, 62, '#735451'],
        [-28, 56, wet ? '#77797a' : '#93887a'],
        [-30, 2, light],
        [27, 2, light],
      ])
        strip(a, b, y, w, c);
      for (let i = Math.floor((offset - W / 2) / 27) * 27; i < offset + W / 2; i += 27)
        if (i >= a && i + 14 <= b) {
          strip(i, i + 14, 0, 2, '#ffecb3');
          const x = i - offset,
            y = x * grade;
          for (const d of [-41, 31]) line(x, y + d, x - 8, y + d + 8, '#c6a579');
        }
    }
  } else {
    for (let i = -10; i < 24; i++) {
      let x = i * 10 - offset,
        y = x * grade;
      box(x, y, 11, 7, wood);
      box(x, y, 11, 2, light);
    }
  }
  for (const { f, img } of cache.points) {
    const x = f * length - offset;
    if (Math.abs(x) < W / 2 + 90) g.drawImage(img, r(x - 80), r(x * grade - 142), 160, 100);
  }
  for (const [x, img] of [
    [-offset, cache.a],
    [length - offset, cache.b],
  ]) {
    if (Math.abs(x) > W / 2 + 140) continue;
    const y = x * grade;
    strip(x + offset - 12, x + offset + 12, -70, 38, '#efca8f');
    g.drawImage(img, r(x - 106), r(y - 164), 212, 132);
    if((img===cache.a?from:to).venueType==='school'){
      box(x-12,y-56,3,28,ink)
      box(x-18,y-58,27,17,ink)
      box(x-17,y-57,25,15,'#ffb43c')
      for(const d of [-11,0]){
        oval(x+d,y-54,2,2,ink)
        line(x+d,y-52,x+d+2,y-48,ink,2)
        line(x+d+2,y-48,x+d-2,y-45,ink,2)
        line(x+d+2,y-48,x+d+4,y-45,ink,2)
      }
      continue
    }
    box(x - 8, y - 48, 2, 19, ink);
    box(x - 12, y - 50, 16, 10, ink);
    box(x - 11, y - 49, 14, 8, teal);
    box(x - 9, y - 46, 10, 2, light);
    box(x - 3, y - 48, 2, 6, light);
  }
  for (let i = Math.floor((offset - W / 2) / 104); i <= (offset + W / 2) / 104; i++) {
    const x = i * 104 - offset + 52,
      y = x * grade,
      k = noise(i);
    if (ferry && x + offset > coastA && x + offset < coastB) {
      if (k % 2 === 0) {
        box(x, y - 48, 9, 3, '#ea6541');
        box(x + 3, y - 55, 3, 9, light);
      }
      continue;
    }
    if (!stairs) {
      if (Math.min(Math.abs(x + offset), Math.abs(x + offset - length)) > 110) tree(x - 32, y - 62, k);
      box(x, y - 66, 3, 31, ink);
      box(x - 2, y - 37, 7, 3, ink);
      box(x - 3, y - 72, 9, 10, ink);
      box(x - 2, y - 71, 7, 7, night ? brass : light);
      if (night) oval(x + 1, y - 68, 16, 16, '#ffce7540');
    }
  }
  if (ferry)
    for (const [x, d] of [
      [coastA - offset, 1],
      [coastB - offset, -1],
    ]) {
      for (let j = -4; j <= 14; j++) {
        const z = x + j * d * 8;
        box(z, z * grade - 17, 9, 39, wood);
        box(z, z * grade - 17, 8, 35, j % 2 ? '#dfa567' : '#f1bb74');
        if (j % 4 === 0) box(z, z * grade - 24, 4, 11, ink);
      }
    }
  const boarding = ferry
    ? ramp(p, 0.2, 0.27) * (1 - ramp(p, 0.73, 0.8))
    : ramp(p, 0.045, 0.15) * (1 - ramp(p, 0.85, 0.955));
  const bus = mode === 1,
    auto = bus || mode === 3;
  const carWidth = Math.max(bus ? 101 : 76, people.length * 18 + 31);
  const on = (x, y, w, h, c) => {
    box(x - 1, y - 1, w + 2, h + 2, ink);
    box(x, y, w, h, c);
  };
  const bob = still ? 0 : r(ferry ? 2 * sin(t * 2) : 0.7 * sin(t * 10));
  const wheel = (x, y) => {
    oval(x, y, 7, 7, ink);
    oval(x, y, 4, 4, '#b4b0a1');
    line(x, y, x + sin(28 * p) * 3, y + Math.cos(28 * p) * 3, light);
  };
  const deck = r((1 - boarding) * (p < 0.5 ? 1 : -1) * length * (ferry ? 0.055 : 0.073));
  const base = deck * grade + bob;
  if (ferry) {
    place(deck, base, () => {
      const w = Math.max(130, people.length * 31 + 38);
      for (let i = 0; i < 8; i++) ripple(-w / 2 - 7 - i * 4, 11 - i * 2 + sin(t + i) * 4, i);
      if(event.data.canoe){
        for(let i=0;i<11;i++)box(-w/2+i,i-5,w-i*2,1,i<3?'#733f30':'#d38842')
        return
      }
      on(-w / 2, -8, w, 20, '#db5b41');
      box(-w / 2, 4, w, 4, light);
      on(-w / 2 + 7, -37, w - 15, 30, light);
      for (let i = 15; i < w - 18; i += 12) on(i - w / 2, -31, 8, 10, '#72c2cd');
      on(-w / 2 + 9, -58, 30, 20, light);
      on(-w / 2 + 14, -53, 18, 9, teal);
      box(-w / 2 + 19, -75, 2, 17, ink);
      box(-w / 2 + 21, -74, 14, 8, '#e35e49');
      box(-w / 2 + 24, -74, 2, 8, light);
    });
  } else if (auto)
    place(deck, base, () => {
      const w = carWidth,
        body = bus ? brass : '#cd4443';
      oval(0, 6, w * 0.56, 8, '#40303552');
      on(-w / 2, -18, w, 19, body);
      on(-w / 2 + 3, -35, w - (bus ? 6 : 15), 21, body);
      on(-w / 2 + 7, -32, w - (bus ? 13 : 22), 16, '#acd9df');
      box(-w / 2 + 4, -37, w - (bus ? 8 : 18), 3, light);
      box(-w / 2, -5, w, 3, bus ? '#dd773a' : '#982d38');
      box(-w / 2, -15, w, 2, light);
      if (bus) {
        on(w / 2 - 15, -31, 10, 26, teal);
        box(w / 2 - 14, -30, 8, 13, '#85c5cd');
        for (const i of [-w / 2 + 11, w / 2 - 23]) box(i, -31, 2, 15, ink);
        box(-w / 2 + 4, -12, 13, 5, ink);
        box(-w / 2 + 6, -10, 8, 1, brass);
      } else {
        box(-w / 2 + 3, -34, 3, 14, body);
        box(w / 2 - 17, -31, 3, 12, body);
        box(w / 2 - 25, -12, 6, 2, ink);
        box(-w / 2 + 15, -12, 6, 2, ink);
      }
      box(w / 2 - 4, -11, 5, 6, '#fff797');
      box(-w / 2, -11, 3, 5, '#ea473e');
      wheel(-w / 2 + 15, 2);
      wheel(w / 2 - 13, 2);
    });
  const foot = mode === 0 || stairs;
  people.forEach((person, j) => {
    const step = still || (auto && boarding === 1) ? 0 : [0, 1, 0, 2][Math.floor(t * 8 + j) % 4],
      o = currentOutfit(person);
    const k = j - (people.length - 1) / 2;
    const walkX = k * Math.min(mode === 2 ? 36 : 30, (W - 40) / Math.max(1, people.length - 1)),
      seated = auto || ferry ? boarding : 0;
    const x = walkX * (1 - seated) + (deck + k * (ferry ? 31 : 18) - 4) * seated;
    const y = (walkX * grade + 6 * (j % 2)) * (1 - seated) + (base - (ferry ? 8 : 1)) * seated;
    const baby = person.lifeStage === 'baby' || person.lifeStage === 'toddler';
    const fig = avatar(person.appearance, o, step, false, false, false, '', person.lifeStage);
    place(x, y, () => {
      if (!seated) oval(0, 1, 11, 3, '#49353852');
      const scale = 0.8 - (auto ? 0.24 : 0.12) * seated;
      g.scale(scale, scale);
      if (auto && boarding === 1) {
        const lift = { baby: 12, toddler: 9, child: 5 }[person.lifeStage] || 0;
        g.drawImage(fig, 0, 0, 40, 34 + lift, -20, -61 - lift, 40, 34 + lift);
        return;
      }
      const bike = (mode === 2 || (route.bikes && ferry && !seated)) && !baby;
      let scene;
      if (ferry && p >= 0.13 && p < 0.87) scene = p < 0.2 ? 81 : p < 0.27 ? 82 : p < 0.73 ? 83 : 84;
      else if (bike) scene = 80;
      else if (p > 0.94 && !stairs) scene = 84;
      else if (p < 0.055 && foot) scene = 29;
      else if (wet) scene = 62;
      if (scene !== undefined) {
        const c = tripClip(scene, ferry, p, j, t, still);
        if (bike && scene === 80) {
          c.prop = 'bike';
          c.x = 11;
          c.y = -13;
          c.h = -14;
          c.l = 8;
          c.tilt = 0.09;
        }
        if (scene === 83 && ['boat', 'rail', 'wake'].includes(c.prop)) c.prop = 'none';
        if (scene === 62) {
          c.prop = 'umbrella';
          c.x = c.l = 10;
          c.y = c.h = -32;
        }
        const stroke=still?0:t*4+j*.22, u=r(10*sin(stroke)), rise=r(5*Math.cos(stroke))
        if(event.data.canoe&&boarding>.8){
          Object.assign(c,{prop:'none',l:2-u,h:-23-rise,x:10,y:-6-rise,tilt:.07*sin(stroke),foot:0,turn:0,down:0})
        }
        drawClip(g, fig, person, c, o, bike, false);
        if(event.data.canoe&&boarding>.8){
          on(1,-21,14,11,'#ff8b38');box(2,-17,12,2,'#ffedab')
          line(2-u,-23-rise,18+u,11-rise,ink,3);line(2-u,-23-rise,18+u,11-rise,brass,2)
          box(16+u,9-rise,5,7,'#ad5938')
          if(rise<0)box(12+u,15,13,2,light)
        }
      } else if (baby && person.lifeStage === 'baby') {
        g.drawImage(fig, -20, -64);
        on(-13, -18, 26, 12, teal);
        wheel(-9, 0);
        wheel(10, 0);
      } else g.drawImage(fig, -20, -50);
      if(event.data.leg&&person.school&&!seated){
        const lift=still?0:r(1.5*sin(t*8+j))
        on(-14,-16+lift,10,12,teal);box(-13,-12+lift,8,2,brass)
        box(-10,-13+lift,2,4,light)
      }
    });
  });
  if (ferry&&!event.data.canoe)
    place(deck, base, () => {
      const w = Math.max(130, people.length * 31 + 38);
      for (let i = -w / 2 + 4; i < w / 2; i += 13) box(i, -17, 2, 12, ink);
      box(-w / 2, -18, w, 2, brass);
      box(-w / 2, -6, w, 4, light);
      for (let x of [-w * 0.37, w * 0.37]) {
        oval(x, -4, 6, 6, '#e05b45');
        oval(x, -4, 3, 3, light);
      }
    });
  if (auto && boarding === 1)
    place(deck, base, () => {
      box(-carWidth / 2 + 5, -17, carWidth - 11, 4, bus ? brass : '#cd4443');
    });
  for (let i = Math.floor((offset - W / 2) / 58); i <= (offset + W / 2) / 58; i++) {
    const x = i * 58 - offset,
      y = x * grade + 95;
    if (ferry && x + offset >= coastA && x + offset <= coastB) continue;
    tree(x, y + (noise(i) % 20), noise(i));
    if (i % 2 === 0) animal(g, 'bird', x + 20, y - 25, (t * 0.5) % 1);
  }
  if (night) box(-W, -H, 2 * W, 2 * H, '#28205c66');
  if (wet || snow)
    for (let i = 0; i < Math.floor((W * H) / 530); i++)
      box(
        ((i * 97) % W) - W / 2,
        ((i * 53 + t * (snow ? 32 : 155)) % H) - H / 2,
        1,
        snow ? 1 : 4,
        '#efffffaa',
      );
  g.restore();
  return true;
}
// The same parcel always occupies the same place. A turn changes the target, never the camera origin.
const streetCache=new WeakMap()
function avenue(v,s,route,dt,speed){
 const g=v.g, e=route.event, time=v.opts.reducedMotion?0:v.clock
 let data=streetCache.get(e)
 if(!data){data={images:new Map(),minute:-1,sub:0};streetCache.set(e,data)}
 if(data.minute!==s.clock.minutes||!speed||!time){data.minute=s.clock.minutes;data.sub=0}
 else data.sub=Math.min(.99,data.sub+dt*([0,1,4,15][speed]||0))
 const {road,x,dir}=position(s,e,data.sub)
 const scale=Math.max(1,Math.min(v.canvas.width/310,v.canvas.height/268,3.8))
 const w=v.canvas.width/scale,h=v.canvas.height/scale
 g.save();g.setTransform(scale,0,0,scale,Math.round(v.canvas.width*.5),Math.round(v.canvas.height*.54))
 const night=s.clock.minutes%1440<360||s.clock.minutes%1440>=1170
 const snow=s.weather?.current==='snow'
 v.box(-w,-h,2*w,2*h,snow?'#e0eadc':'#94c862')
 const grade=.19,spacing=288
 const band=(y,d,color)=>v.poly([[-w,-w*grade+y],[w,w*grade+y],[w,w*grade+y+d],[-w,-w*grade+y+d]],color)
 band(-27,104,'#f1cb96');band(15,48,'#897a71');band(13,2,creamRoad);band(63,2,creamRoad)
 const first=Math.floor(x-w/spacing)-1,last=Math.ceil(x+w/spacing)+1
 for(let i=first;i<=last;i++){
 const a=r((i-x)*spacing),b=r(a*grade),l=road[i]
 for(let j=0;j<spacing;j+=24){
 const z=a+j,y=b+r(j*grade)
 v.box(z,y+38,12,2,creamRoad)
 v.box(z,y-26,1,38,'#b8835840')
 v.box(z,y+68,1,8,'#b8835840')
 for(let n=0;n<6;n++)plant(g,z+n*4,y+84+noise(n+i)*.5,.4,n%2?'#ffd55a':light)
 }
 if(!l)continue
 if(!data.images.has(l.id))data.images.set(l.id,ends(v,l))
 const img=data.images.get(l.id)
 v.box(a-14,b-55,28,44,'#e1b585')
 g.drawImage(img,a-145,b-183,290,181)
 const green=s.journal.square.books[l.id]?.n.green||50
 for(let j=0;j<2+(green>55?2:0);j++){
 const tx=a+105+j*9,ty=b-12-j*6
 v.box(tx-2,ty-25,5,26,wood)
 v.oval(tx,ty-35,15,20,snow?'#e8fafa':'#297a59')
 v.oval(tx-4,ty-41,11,14,snow?'#ffffff':'#50ac62')
 }
 g.font='bold 10px sans-serif';g.textAlign='center'
 const wid=Math.min(196,Math.ceil(g.measureText(l.name).width)+14)
 v.box(a-wid/2-1,b-57,wid+2,16,ink);v.box(a-wid/2,b-56,wid,14,l===route.to?teal:'#70423b')
 g.fillStyle=light;g.fillText(l.name,a,b-45,wid-8)
 if(l===route.to){const y=b-32+r(Math.sin(time*4)*2);v.poly([[a-6,y],[a+6,y],[a,y+7]],brass)}
 }
 const person=route.people[0]
 if(night)v.box(-w,-h,2*w,2*h,'#2c214c66')
 v.oval(0,1,12,4,'#42303677')
 g.scale(dir,1)
 const frame=time&&speed?[0,1,0,2][Math.floor(time*7)%4]:0
 g.drawImage(avatar(person.appearance,currentOutfit(person),frame,false,false,false,'',person.lifeStage),-20,-51)
 g.restore();return true
}
const creamRoad='#ffecb9'
