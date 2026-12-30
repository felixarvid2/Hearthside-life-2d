import { isOutdoors } from '../src/sim/weather';
import { clip, ages, pairs } from './gestures';
import { propArt, animal, plant, chess } from './sceneProps';
import { avatar } from './figures';
import { currentOutfit } from '../src/characters/outfits';
import { marketDay } from '../src/life/village';
import { running } from '../src/life/branches';
const ink = '#492b37',
  blue = '#4184ac',
  gold = '#ffd462',
  mint = '#95cb86',
  green = '#36866b',
  red = '#cc4f45',
  cream = '#fff0c8',
  wood = '#b66e46',
  r = Math.round;
const colors = [red, blue, gold, green];
const hash = (p) => p.id.split('').reduce((n, k) => (n * 31 + k.charCodeAt(0)) % 991, 0);
const rect = (g, x, y, w, h, c) => {
  g.fillStyle = c;
  g.fillRect(r(x), r(y), w, h);
};
const waiting = [
  [20, 2],
  [21, 0],
  [20, 1],
  [21, 2],
  [24, 2],
  [20, 0],
  [24, 0],
];
const greet = [
  [22, 2],
  [21, 0],
  [23, 2],
  [23, 0],
  [22, 0],
  [51, 1],
  [22, 1],
];
export function agePose(age, arrive) {
  return (arrive ? greet : waiting)[Math.max(0, ages.indexOf(age))];
}
export { activityClip } from './automatic';
import { seatOffset, streetClip, natureClip } from './automatic';
import {activityArt} from './choreography'
export function drawClip(g, fig, p, c, outfit, seat = false, back = false) {
  const { down, foot, tilt, turn, head, x, y, l, h } = c;
  const top = outfit.layers.outer || outfit.layers.top || outfit.layers.full;
  const skin = p.appearance.skin,
    color = top?.color || skin;
  const shift = { baby: 7, toddler: 5, child: 3, teen: 1, elder: 1 }[p.lifeStage] || 0;
  const baby = p.lifeStage === 'baby';
  const base = -50;
  g.save();
  const move = seat || baby ? 0 : r(foot * 0.35);
  if (!baby) {
    for (let side of [-1, 1]) {
      const j = side < 0 ? 0 : 20,
        sw = seat ? 3 : 0;
      g.drawImage(
        fig,
        j,
        41,
        20,
        13,
        j - 20 + move + r(side * foot * 0.58) + sw,
        -9 + r(Math.min(0, side * foot * 0.6)) + (seat ? 2 : 0),
        20,
        seat ? 9 : 13,
      );
    }
  }
  g.translate(move, r((seat ? 2 : 0) + down * 0.5));
  g.rotate(tilt);
  g.scale(1 - Math.abs(turn) * 0.12, 1);
  if (baby) g.drawImage(fig, -20, base);
  else {
    const cut = 31 + shift;
    g.drawImage(fig, 12, cut, 16, 10, -8, cut + base, 16, 11 - r(down * 0.45));
    g.drawImage(fig, 0, 0, 40, cut + 1, -20 + r(head * 0.75), base + r(head * 0.25), 40, cut + 1);
  }
  g.translate(0, r(shift * 0.65));
  function arm(sign, a, d) {
    const from = sign * (baby ? 7 : 6),
      ey = (-14 + d) * 0.5 + 3,
      ex = (from + a) * 0.5 + sign * 2;
    function stroke(ax, ay, bx, by, n, k) {
      const count = Math.ceil(Math.hypot(ax - bx, ay - by));
      for (let i = 0; i <= count; i++) {
        const f = i / (count || 1);
        rect(g, ax + (bx - ax) * f - n / 2, ay + (by - ay) * f - n / 2, n, n, k);
      }
    }
    for (const outline of [true, false]) {
      stroke(from, -15, ex, ey, outline ? 5 : 3, outline ? ink : color);
      stroke(ex, ey, a, d, outline ? 4 : 2, outline ? ink : skin);
    }
    rect(g, a - 2, d - 2, 5, 5, ink);
    rect(g, a - 1, d - 1, 3, 3, skin);
  }
  // The reader's hands and book are in front of their torso.
  if (back && seat && c.scene === 57) {
    g.restore();
    return;
  }
  if (!back || !baby) {
    arm(-1, l, h);
    arm(1, x, y);
  }
  g.save();
  if(c.art)activityArt(g,c);else propArt(g, c, c.paint);
  g.restore();
  if (['gasp', 'jump', 'five', 'wish'].includes(c.verb)) {
    rect(g, 14, -37, 2, 5, gold);
    rect(g, 12, -35, 6, 1, cream);
  }
  g.restore();
}
export function drawSample(canvas, p, age, scene, index, sec, back = false, still = false) {
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  const outside = scene >= 50;
  rect(g, 0, 0, 154, 80, outside ? '#a6dcd5' : '#f2cd96');
  for (let j = 0; j < 154; j += 14) rect(g, j, 0, 1, 54, outside ? '#b4e1d9' : '#efbd87');
  if (outside) {
    for (let j = 0; j < 8; j++) {
      const y = 25 + ((j * 17) % 19);
      rect(g, j * 22, y, 23, 30, '#569663');
      rect(g, j * 22 + 3, y - 3, 15, 5, mint);
    }
  } else {
    for (const x of [9, 122]) {
      rect(g, x, 8, 24, 31, wood);
      rect(g, x + 2, 10, 20, 26, '#9bdbdf');
      rect(g, x + 11, 9, 2, 28, cream);
      rect(g, x + 2, 22, 20, 2, cream);
      rect(g, x - 2, 37, 28, 3, ink);
    }
  }
  rect(g, 0, 51, 154, 4, outside ? green : wood);
  rect(g, 0, 55, 154, 25, outside ? mint : '#e3ae72');
  for (let i = 0; i < 5; i++) rect(g, 0, 55 + 6 * i, 154, 1, outside ? '#a8d16f' : '#ce945d');
  const person = { ...p, lifeStage: age },
    out = currentOutfit(p),
    c = clip(scene, index, sec / 3, still);
  const a = avatar(p.appearance, out, 0, back, false, false, '', age);
  g.save();
  g.translate(73, 67);
  rect(g, -14, -2, 28, 4, '#79503e44');
  drawClip(g, a, person, c, out, false, back);
  g.restore();
  plant(g, 15, 68, 1, red);
  plant(g, 137, 68, 0.8, gold);
}

// One shared contact point in projected space for both hands and the prop.
// Ownership changes once in pairMoment, independently of screen position.
function handoff(view, s, pair) {
  const ends = pair.players.map((id) => s.people[id]?.location);
  if (!ends.every((l) => l?.kind === 'lot' && l.lotId === pair.lot)) return;
  const [[x, y], [a, b]] = ends.map((l) => view.project(l.x, l.z, l.rise || 0));
  const f = Math.max(0, Math.min(1, (s.clock.minutes + (view.betweenTicks || 0) - pair.start - 2) / 8)),
    w = f * f * (3 - 2 * f);
  const u = x + (a - x) * (0.22 + 0.56 * w),
    v = y + (b - y) * w - 13 - 3 * Math.sin(w * Math.PI);
  const surface = pair.surface,
    obj = surface && view.lot.objects[surface.id];
  if (obj && Number.isInteger(surface.x) && Number.isInteger(surface.z)) {
    const [tx, ty] = view.project(
      surface.x + 0.5,
      surface.z + 0.5,
      view.content.objects[obj.defId].surfaceHeight || 0.7,
    );
    const hold = Math.min(1, 2.8 * w, 2.8 * (1 - w));
    return [u + (tx - u) * hold, v + (ty - v) * hold];
  }
  return [u, v];
}
export function guideHands(view, s, p, m, c, x, y, scale) {
  const pt = handoff(view, s, m.pair);
  if (!pt) return;
  const reach = (pt[0] - x) / scale;
  const sign = Math.sign(reach) || 1;
  const a = Math.max(-17, Math.min(17, reach)),
    b = Math.max(-26, Math.min(-4, (pt[1] - y) / Math.abs(scale)));
  if (sign > 0) {
    c.x = a;
    c.y = b;
  } else {
    c.l = a;
    c.h = b;
  }
}
export function relay(view, s, p, m) {
  if (!m.pair || m.pair.players[0] !== p.id) return;
  const point = handoff(view, s, m.pair);
  if (!point) return;
  const g = view.ctx,
    c = clip(pairs[m.pair.kind], 0, 0.3);
  c.prop = m.pair.prop || (m.pair.kind === 'parcel' ? 'gift' : m.pair.kind === 'bread' ? 'basket' : 'cup');
  g.save();
  g.translate(r(point[0]), r(point[1]));
  c.l = c.h = c.x = c.y = 0;
  propArt(g, c, colors[m.pair.paint] || red);
  g.restore();
}
export function seatMotion(view, o) {
  const piece=view.pieces?.get(o.id)
  if (piece&&piece.plan.layout?.[piece.ids.indexOf(o.id)]?.part!=='chair'||view.opts.reducedMotion || !o.defId.includes('chair')) return [0, 0];
  const p = Object.values(view.displayed.people).find(
    (p) => p.queue[0]?.data?.seatObj===o.id||p.queue[0]?.target.objectId === o.id && p.queue[0].interactionId === 'sit',
  );
  if (!p || p.queue[0].phase !== 'perform') return [0, 0];
  const a = p.queue[0],
    elapsed = a.elapsed + (view.betweenTicks || 0),
    phase = Math.min(elapsed, (a.duration || 160) - elapsed);
  const pull =
    Math.sin(Math.PI * Math.min(1, Math.max(0, phase) / Math.min(3, (a.duration || 160) * 0.22))) *
    seatOffset(view, o);
  if(o.pose||o.trim){
    const a=((o.pose?.angle??(o.rot*90+(o.trim?.angle||0)))+view.r*90)*Math.PI/180
    return [r(7*(Math.cos(a)-Math.sin(a))*pull),r(-3.5*(Math.cos(a)+Math.sin(a))*pull)]
  }
  const [x, y] = [
    [1, -1],
    [-1, -1],
    [-1, 1],
    [1, 1],
  ][(o.rot + view.r) % 4];
  return [r(7 * x * pull), r(4 * y * pull)];
}
export function umbrella(view, p, s, u, y) {
  const l = p.location;
  if (
    l.kind !== 'lot' ||
    !view.opts.weatherEffects ||
    p.carriedBy ||
    view.menu ||
    l.posture !== 'walking' ||
    s.weather?.current !== 'rain' ||
    ages.indexOf(p.lifeStage) < 2
  )
    return;
  const tile = [l.lotId, l.level, Math.floor(l.x), Math.floor(l.z), Math.floor(s.clock.minutes)].join(':');
  const cache = (view.rainCover ??= new WeakMap());
  if (cache.get(p)?.tile !== tile) cache.set(p, { tile, out: isOutdoors({ state: s }, p) });
  if (!cache.get(p).out) return;
  const g = view.ctx;
  const dy = p.lifeStage === 'child' ? 11 : 0;
  rect(g, u + 10, y - 49 + dy, 1, 34, ink);
  for (let j = -19; j <= 19; j++) {
    const h = r((j * j) / 42);
    rect(g, u + j, y - 55 + h + dy, 1, 5, ink);
    rect(g, u + j, y - 54 + h + dy, 1, 3, Math.abs(j) < 7 ? cream : colors[hash(p) % 4]);
  }
}
export function outside(view, s, lot, add, island) {
  const j = s.journal,
    v = j?.village;
  if (!v || view.menu || view.level || view.isolated || view.grid) return;
  const g = view.ctx,
    now = s.clock.minutes,
    time = now % 1440,
    t = view.opts.reducedMotion ? 0 : view.clock;
  const box = (...a) => rect(g, ...a),
    at = (x, z, fn) => {
      const [a, b] = view.project(x, z);
      if (
        Math.abs(a * view.scale + view.cx - view.aw / 2) > view.aw / 2 + 120 ||
        Math.abs(b * view.scale + view.cy - view.ah / 2) > view.ah / 2 + 120
      )
        return;
      add(b, () => {
        g.save();
        g.translate(a, b);
        fn();
        g.restore();
      });
    };
  const entry = lot.entry;
  const sides = [entry.z, lot.width - entry.x, lot.depth - entry.z, entry.x];
  const edge = view.cityPart?2:sides.indexOf(Math.min(...sides)),
    length = edge % 2 ? lot.depth : lot.width;
  const street = (x, d) =>
    view.cityPart?[x,lot.depth+(d<1.6?d:-(d-1.6)*.64)]:[
      [x, -d],
      [lot.width + d, x],
      [x, lot.depth + d],
      [-d, x],
    ][edge];
  const start = Math.min(length - 2, Math.max(2, edge % 2 ? entry.z : entry.x));
  const strip = (a, b, c) => {
    const [x, z] = street(-3, a),
      [x1, z1] = street(length + 3, b);
    view.tile(Math.min(x, x1), Math.min(z, z1), Math.abs(x1 - x), Math.abs(z1 - z), c);
  };
  const wet = s.weather?.current === 'rain',
    dark = time < 390 || time >= 1140;
  const f = marketDay(s);
  const drawAnimal = (a, b, name, u) => at(a, b, () => animal(g, name, 0, 0, u));
  // The wildlife choreography belongs to objects and habitats, never a hand.
  const nature = (row, offset, distance) =>
    at(...street(start + offset, distance), () => {
      const c = natureClip(row, now, view.opts.reducedMotion);
      const x = r(c.x * 0.6 + c.foot),
        y = r(c.y * 0.4 - 4);
      if (c.prop === 'feet') {
        animal(g, 'hedgehog', x, 0, 0.4);
        return;
      }
      if (c.prop === 'branch') {
        animal(g, 'squirrel', x, y - 8, c.u);
        return;
      }
      c.x = c.l = x;
      c.y = c.h = y;
      propArt(g, c);
    });
  if (v.crowd) {
    if (island || (lot.pools && Object.keys(lot.pools).length)) nature(67, -2, 2.4);
    if (dark) nature(69, -3, 1);
    else if (!wet) {
      if (v.feeders[lot.id]) nature(65, -2, v.feeders[lot.id] === 1 ? 0.26 : 4.7);
      if (v.flowers[lot.id]) nature(66, 3, 0.32);
      if (!island) nature(68, 1, 5.2);
    }
  }
  if (!island&&!view.cityPart) {
    strip(0.02, 1.35, wet ? '#b3a797' : '#e2cb9e');
    strip(1.35, 3.8, wet ? '#6c737b' : '#94877e');
    strip(1.35, 1.44, '#fbebc1');
    strip(3.8, 4.14, '#e1bd89');
    for (let i = -3; i < length + 3; i++) {
      const [x, z] = street(i, 2.52);
      if (i % 2 === 0) view.tile(x, z, edge % 2 ? 0.09 : 1, edge % 2 ? 1 : 0.09, '#f8eabd');
      const [a, b] = street(i, 0.03),
        [c, d] = street(i, 1.35);
      view.poly([[...view.project(a, b)], [...view.project(c, d)]], '#b49a7e', '#b49a7e');
    }
    for (const i of [start - 3, start + 4])
      at(...street(i, 1.1), () => {
        box(-2, -40, 4, 40, ink);
        box(-5, -4, 10, 5, ink);
        box(-6, -46, 12, 11, ink);
        box(-4, -44, 8, 7, dark ? gold : cream);
        box(-4, -49, 8, 3, green);
        if (dark) {
          const z = g.createRadialGradient(0, -40, 1, 0, -40, 31);
          z.addColorStop(0, '#ffec8599');
          z.addColorStop(1, '#ffec8500');
          box(-32, -72, 64, 64, z);
        }
      });
    if ((wet || s.weather?.current === 'snow') && view.opts.weatherEffects) {
      for (let i = 0; i < 8; i++) {
        const [px, py] = view.project(...street(start - 3 + i * 0.84, 0.55 + Math.sin(i) * 0.23));
        if (wet) {
          view.oval(px, py, 8, 3, '#8fbdc793');
          box(px - 4, py, 4 + r(Math.sin(t + i)), 1, '#cfe8e9');
        } else {
          box(px, py, 3, 2, '#b3d2e8');
          box(px - 4, py - 2, 3, 2, '#b3d2e8');
        }
      }
    }
    if (v.crowd) {
      const buying = new Set(
        Object.values(j.trades).flatMap((rec) =>
          rec.shops.flatMap((x) => x.branch?.customers?.map((b) => b.id) || []),
        ),
      );
      for (const trip of v.road.slice(-v.crowd * 2)) {
        const p = s.people[trip.id];
        if (!p || p.location.kind !== 'offlot' || buying.has(p.id) || trip.at > now || now - trip.at >= 15)
          continue;
        const bike = trip.via === 2,
          dir = trip.via % 2 ? -1 : 1,
          offset = (now - trip.at) / 15;
        const [x, z] = street(start + dir * (offset - 0.5) * 16, bike ? 2 : 0.65);
        at(x, z, () => {
          const frame = view.opts.reducedMotion ? 0 : [0, 1, 0, 2][Math.floor(t * 8) % 4];
          const o = currentOutfit(p),
            fig = avatar(p.appearance, o, frame, false, false, false, '', p.lifeStage);
          const dx = view.project(...street(start + dir, 1))[0] - view.project(...street(start, 1))[0];
          g.scale(dx < 0 ? -0.87 : 0.87, 0.87);
          view.oval(0, 0, 11, 4, '#42323844');
          const c = streetClip(trip, now, view.opts.reducedMotion);
          if (wet && !bike) {
            c.prop = 'umbrella';
            c.x = c.l = 10;
            c.y = c.h = -32;
          }
          drawClip(g, fig, p, c, o, bike, false);
          const [a, b] = view.project(x, z);
          view.hits.push({
            p: { kind: 'person', personId: p.id },
            test: (i, k) => Math.abs(i - a) < 11 && k < b && k > b - 40,
          });
        });
      }
    }
  } else if(!view.cityPart){
    const vessel = Object.values(j.coast.trips).some(
      (tr) => Math.abs(now - tr.start) < 50 || Math.abs(now - tr.back) < 50,
    );
    at(...street(start + Math.sin(t * 0.2) * (vessel ? 3 : 0.1), 2), () => {
      g.translate(0, r(Math.sin(t) * 2));
      g.scale(2, 2);
      const c = clip(83, 1, t / 3, view.opts.reducedMotion);
      c.x = c.y = 0;
      propArt(g, c);
    });
  }
  const garden = v.garden[lot.id],
    bird = v.feeders[lot.id] || 0,
    flowers = v.flowers[lot.id] || 0;
  if (v.crowd && !island) {
    const minute = Math.floor(now / 30);
    const busy = v.road.length > 1 && bird === 1;
    const wildlife = (where, what, u) => at(...street(where, 4.7), () => animal(g, what, 0, 0, u));
    if (dark) wildlife(start + 1, 'hedgehog', (t * 0.36) % 1);
    else if (!wet) {
      wildlife(start - 2 + Math.sin(t * 0.46), bird && !busy ? 'flock' : 'bird', (t * 0.5) % 1);
      wildlife(
        start + 3 + Math.sin(t * 0.53),
        flowers ? 'butterfly' : ['squirrel', 'cat', 'dog'][minute % 3],
        (t * 0.7) % 1,
      );
    }
  }
  if (bird)
    at(...street(start - 2, bird === 1 ? 0.26 : 4.7), () => {
      box(-1, -18, 3, 18, wood);
      box(-9, -20, 18, 4, ink);
      box(-8, -21, 16, 3, gold);
      if (!dark && !wet) animal(g, 'bird', 0, -20, (t * 0.52) % 1);
    });
  if (flowers)
    for (let k = -2; k <= 2; k++)
      at(...street(start + 3 + k * 0.32, 0.24), () => {
        plant(g, 0, 0, 0.92, colors[(k + 3) % 4]);
        if (k === 1 && !dark) animal(g, 'bee', r(4 * Math.sin(t)), -16, t % 1);
      });
  if (garden && !garden.object)
    at(...street(start + 1.6, 0.6), () => {
      for (const a of [-12, 11]) box(a, -12, 3, 13, ink);
      box(-15, -13, 31, 9, wood);
      box(-15, -14, 31, 2, cream);
      if (!garden.type) {
        for (let i = 0; i < garden.step; i++) plant(g, -12 + 6 * i, -13, garden.step / 5, colors[i % 4]);
      } else if (garden.type === 1) box(-15, -14 - garden.step * 2, 31, garden.step * 2, green);
      else {
        box(-12, -34, 3, 30, red);
        box(11, -34, 3, 30, red);
        box(-12, -34, 26, 3, gold);
        for (let i = 0; i < garden.step; i++) box(-9 + 4 * i, -31, 2, 11, mint);
      }
    });
  if (v.regulars.lot === lot.id && time >= 600 && time < 810 && v.regulars.day === Math.floor(now / 1440))
    at(...street(start - 1, 0.55), () => {
      box(-10, -8, 20, 8, wood);
      chess(g, 0, -9, v.regulars.moves, v.regulars.fen);
    });
  const party = Object.values(v.parties).find((b) => b.lot === lot.id && b.end > now);
  if (party) {
    const p = s.people[party.who],
      l = p?.location;
    if (l?.kind === 'lot' && l.lotId === lot.id) {
      const d = [
        [0.72, 0.72],
        [-0.72, 0.72],
        [-0.72, -0.72],
        [0.72, -0.72],
      ][Math.floor((l.facing + Math.PI * 2) / (Math.PI / 2)) % 4];
      at(l.x + d[0], l.z + d[1], () => {
        const k = now - party.at;
        for (let i = -4; i <= 4; i++) {
          const y = -62 + r(Math.cos(i * 0.7) * 3);
          box(i * 7, y, 7, 1, ink);
          box(i * 7, y + 1, 5, 5, colors[(i + 4) % 4]);
        }
        if (k < 50) return;
        box(-14, -14, 29, 5, wood);
        box(-13, -10, 3, 11, ink);
        box(10, -10, 3, 11, ink);
        const c = clip(k < 80 ? 45 : 48, 0, (k % 10) / 10, view.opts.reducedMotion);
        c.x = c.l = 0;
        c.y = c.h = -18;
        c.lit = k >= 60 && !party.lit;
        propArt(g, c);
      });
    }
  }
  if (f?.lot === lot.id) {
    for (const [index, i] of [-2, 1.5].entries())
      at(...street(start + i, 0.7), () => {
        marketStall(view, g, index, t, wet, time >= 1080);
      });
    const [a, b] = view.project(...street(start - 3, 1.1)),
      [c, d] = view.project(...street(start + 4, 1.1));
    add(Math.max(b, d) + 2, () => {
      for (let k = 0; k < 28; k++) {
        const u = k / 28,
          x = a + (c - a) * u,
          y = b + (d - b) * u - 46 + Math.sin(u * Math.PI) * 11;
        box(x - 3, y, 7, 1, ink);
        if (k % 2 === 1) {
          const tint = colors[k % 3];
          box(x - 2, y + 1, 6, 3, tint);
          box(x - 1 + r(Math.sin(t + k)), y + 4, 4, 3, tint);
        }
      }
    });
  }
  for (const trade of Object.values(j.trades))
    for (const shop of trade.shops) {
      const b = shop.branch;
      if (b?.lot !== lot.id || !b.station[3]) continue;
      const desk = lot.objects[b.station[3]];
      if (!desk || desk.level) continue;
      at(desk.x + 0.5, desk.z + 0.5, () => {
        const open = running(shop, now);
        box(8, -38, 14, 9, ink);
        box(9, -37, 12, 7, open && shop.stock > shop.order ? green : red);
        for (let a = 0; a < Math.min(3, shop.stock); a++) box(10 + 3 * a, -35, 2, 3, cream);
        if (b.customers?.some((g) => g.paid && g.end - now > 11)) box(8, -42, 10, 3, gold);
      });
    }
}

// The fold-out counter sits at the kerb, outside the buildable tiles.
function marketStall(view, g, index, t, wet, late) {
  const box = (...a) => rect(g, ...a),
    shade = index ? '#205452' : '#8c3537',
    col = index ? green : red;
  const slope = view.r % 2 ? -1 : 1;
  g.save();
  g.scale(slope, 1);
  view.oval(0, 0, 29, 9, '#432d394a');
  const poly = (points, c, border = ink) => view.poly(points, c, border);
  for (const [a, b] of [
    [-25, -8],
    [-14, -14],
    [12, 10],
    [24, 4],
  ]) {
    box(a - 1, b - 39, 4, 40, ink);
    box(a, b - 38, 1, 37, wood);
  }
  poly(
    [
      [-26, -24],
      [13, -4],
      [13, 11],
      [-26, -8],
    ],
    wood,
  );
  poly(
    [
      [13, -4],
      [25, -10],
      [25, 4],
      [13, 11],
    ],
    '#8b4937',
  );
  for (let j = 0; j < 6; j++) {
    box(-24 + 6 * j, -21 + 3 * j, 1, 12, '#8b4937');
    box(-23 + 6 * j, -20 + 3 * j, 1, 11, '#e68c51');
  }
  poly(
    [
      [-27, -24],
      [-14, -31],
      [26, -11],
      [13, -4],
    ],
    '#f6bd73',
  );
  for (let j = 0; j < 6; j++) {
    const x = -19 + j * 6,
      y = -24 + 3 * j;
    box(x - 3, y - 3, 8, 6, ink);
    box(x - 2, y - 4, 6, 6, index ? gold : j % 2 ? red : green);
    box(x - 1, y - 3, 3, 2, cream);
    if (!index) box(x, y - 6, 3, 2, mint);
  }
  for (let j = 0; j < 8; j++) {
    const x = -29 + 5 * j,
      y = -51 + j * 2.5;
    const a = j % 2 ? cream : col;
    poly(
      [
        [x, y],
        [x + 5, y + 2.5],
        [x + 19, y - 5],
        [x + 14, y - 7.5],
      ],
      a,
      a,
    );
    poly(
      [
        [x + 14, y - 7.5],
        [x + 19, y - 5],
        [x + 24, y + 3],
        [x + 19, y + 1],
      ],
      j % 2 ? '#e7bb82' : shade,
      j % 2 ? '#e7bb82' : shade,
    );
    box(x, y, 5, 6, j % 2 ? '#e7bb82' : shade);
    box(x + 1, y + 4, 3, 3, a);
  }
  poly(
    [
      [-29, -51],
      [-15, -59],
      [25, -39],
      [30, -30],
      [11, -31],
    ],
    'transparent',
  );
  box(7, -24, 13, 9, ink);
  box(8, -23, 11, 7, wet ? blue : green);
  box(10, -21, 6, 1, cream);
  box(10, -19, 4, 1, gold);
  for (const a of [-1, 1]) {
    const x = a * 24,
      y = -30 + a * 9;
    box(x, y, 1, 6, ink);
    box(x - 3, y + 5, 7, 8, ink);
    box(x - 2, y + 6, 5, 6, late ? gold : cream);
    box(x - 1, y + 7, 2, 3, late ? cream : col);
  }
  box(-7, -64, 2, 12, ink);
  box(-5, -63, 10, 6, col);
  box(4, -63 + r(Math.sin(t * 3)), 4, 5, gold);
  g.restore();
}
