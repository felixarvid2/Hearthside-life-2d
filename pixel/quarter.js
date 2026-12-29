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
const everyday = {
  sit: [1, 2, 3, 4],
  watchTv: [2, 3, 4],
  playWithToys: [10, 11, 12, 13],
  doHomework: [16, 17, 18, 19],
  toddleAround: [12, 13],
  babble: [10, 11],
  carePlay: [10, 11],
  careBirthday: [46, 47],
  careBed: [14],
  washDishes: [30, 31, 32, 33, 34],
  clean: [30, 31, 34],
  tidy: [30, 34],
  mop: [34],
  changeOutfit: [25, 26, 27, 28, 29],
  editOutfits: [25, 27, 28],
  unwrapGift: [48],
  goToSchool: [70],
  goToWork: [51],
  repair: [86],
  garden: [93, 94],
  ageUpNow: [45, 46, 47, 49],
  playChess: [55],
  care: [10, 11, 14],
  jogLoop: [51],
  phoneChat: [23],
  photo: [49],
  travelTo: [80],
  readBook: [57],
};
export function activityClip(view, s, m, seat, moving) {
  const { p, id, pair, now, act, still } = m,
    v = s.journal?.village;
  if (!v) return;
  const sec = still ? 0 : view.clock,
    seed = hash(p),
    cycle = Math.floor((sec + seed) / 3),
    local = p.location;
  const time = now % 1440,
    lot = view.lot,
    stage = ages.indexOf(p.lifeStage);
  const make = (i, j = 0, t = (sec + seed * 0.29) / 3) => {
    const a = clip(i, j, t, still);
    a.paint = colors[s.journal.evening.legacy.projects[p.id]?.color] || red;
    a.realSeat = seat;
    return a;
  };
  if (p.carriedBy) {
    const parent = s.people[p.carriedBy]?.queue[0];
    if (parent?.interactionId === 'carePlay') return make(10 + (cycle % 2), cycle % 4);
    return;
  }
  if (pair && pairs[pair.kind] !== undefined) {
    const giver = pair.players[0] === p.id;
    const c = make(pairs[pair.kind], giver ? 0 : 1, Math.min(0.999, (now - pair.start) / 14));
    if (pair.kind === 'parcel' || pair.kind === 'passCup' || pair.kind === 'bread') {
      c.prop = 'none';
      c.relay = true;
    }
    return c;
  }
  if (pair) return;
  const chosen = v.poses[p.id];
  if (chosen && now < chosen.at + chosen.duration && !moving) {
    const c = make(chosen.scene, chosen.variant);
    if (chosen.scene >= 35 && chosen.scene <= 37)
      c.paint = colors[s.journal.evening.legacy.projects[p.id]?.color] || red;
    return c;
  }
  if (moving) {
    if (act?.interactionId === 'goToSchool') return make(70, 0);
    return;
  }
  const list = everyday[act?.interactionId] || everyday[id];
  if (act?.phase === 'perform' && list) {
    const ratio = Math.min(0.999, act.elapsed / Math.max(1, act.duration || 24));
    const i = list[Math.floor(list.length * ratio)];
    const j =
      {
        1: 0,
        2: stage === 2 ? 2 : 0,
        3: stage === 2 ? 2 : 0,
        4: p.needs.energy < 30 ? 2 : 0,
        15: stage === 3 ? 2 : 0,
        17: cycle % 4 === 0 ? 3 : 0,
        18: stage === 3 ? 2 : 0,
        19: 0,
        34: id === 'mop' ? 3 : 1,
        49: 0,
      }[i] ?? (cycle % 7 === 0 ? 2 : 0);
    return make(i, id === 'carePlay' || id === 'careBed' ? 1 : id === 'toddleAround' ? 2 : j);
  }
  if (m.stove || m.strike || m.train || m.reach || m.dance || m.carrying || m.yawn) return;
  if (act && act.source !== 'autonomy') return;
  const party = Object.values(v.parties).find((b) => b.lot === lot.id && b.end > now && b.at <= now);
  if (party) {
    const n = Math.min(9, Math.floor((now - party.at) / 10)),
      host = party.who === p.id;
    const i = 40 + n,
      part = host ? [0, 1, 1, 0, 2, 1, 2, 0, 0, 1][n] : [1, 0, 0, 1, 1, 0, 0, 1, 1, 2][n];
    const c = make(i, part, (sec + (seed % 5) * 0.24) / 3);
    if (i === 47) c.lit = !party.lit;
    if (i >= 45 && i <= 47 && ['cake', 'light', 'table'].includes(c.prop)) c.prop = 'none';
    if (i === 48 && !host) c.prop = 'none';
    return c;
  }
  if (act && !seat) return;
  if (marketDay(s)?.lot === lot.id) {
    const i = time < 660 ? 95 : time < 840 ? 96 : time < 1080 ? 97 : time < 1240 ? 98 : 99;
    return make(i, (seed + cycle) % 3 === 0 ? 0 : 1);
  }
  if (v.regulars.lot === lot.id && v.regulars.people.includes(p.id) && time >= 600 && time < 810)
    return make(55, cycle % 4);
  if (v.school === lot.id && stage >= 2 && stage <= 3 && time >= 900 && time <= v.curfew)
    return make(70 + Math.min(4, Math.floor((time - 900) / 35)), cycle % 4);
  if (
    !act &&
    !seat &&
    stage >= 2 &&
    view.opts.weatherEffects &&
    cycle % 5 === 3 &&
    isOutdoors({ state: s }, p)
  ) {
    const sky = s.weather?.current;
    if (sky === 'rain') return make(62, seed % 2);
    if (sky === 'snow') return make(63, seed % 2);
  }
  if (s.journal.coast.lots.includes(lot.id) && cycle % 4 === 0) return make(81 + (cycle % 3), seed % 2);
  if (v.garden[lot.id] && p.householdId !== s.activeHouseholdId && cycle % 5 === 1)
    return make(90 + Math.min(4, v.garden[lot.id].step), seed % 2);
  if (lot.venueType && cycle % 3 === 0)
    return make(
      { park: 55, cafe: 56, library: 57, pool: 58, arts: 59, market: 77, gym: 73 }[lot.venueType] || 55,
      (cycle + seed) % 4,
    );
  if (!act && !seat && p.householdId !== s.activeHouseholdId && cycle % 7 === 1)
    return make(85 + (seed % 5), seed % 2);
  if (stage < 2 && cycle % 2 === 0) return make(stage ? 13 : 10, (cycle + seed) % 3);
  if (seat && stage === 2) return make(3, 2);
  if (!seat && cycle % 5 === 0) return make(...agePose(p.lifeStage, cycle % 2 === 0));
}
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
  if (!back || !baby) {
    arm(-1, l, h);
    arm(1, x, y);
  }
  g.save();
  propArt(g, c, c.paint);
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

// Attach props to people after projection so both actors touch the same parcel, even around a corner.
export function relay(view, s, p, m, u, y, size) {
  if (!m.pair || m.pair.players[0] !== p.id || !['parcel', 'passCup', 'bread'].includes(m.pair.kind)) return;
  const q = s.people[m.pair.players[1]],
    l = q?.location;
  if (l?.kind !== 'lot') return;
  const [a, b] = view.project(l.x, l.z, l.rise || 0),
    g = view.ctx;
  const t = Math.max(0, Math.min(1, (s.clock.minutes - m.pair.start - 2) / 8)),
    w = t * t * (3 - 2 * t);
  const c = clip(pairs[m.pair.kind], 0, 0.3);
  c.prop = m.pair.kind === 'parcel' ? 'gift' : m.pair.kind === 'bread' ? 'basket' : 'cup';
  g.save();
  g.translate(r(u + (a - u) * (0.16 + 0.68 * w)), r(y + (b - y) * w - 14 * size - 3 * Math.sin(w * Math.PI)));
  c.l = c.h = c.x = c.y = 0;
  propArt(g, c, colors[s.journal.evening.legacy.projects[p.id]?.color] || red);
  g.restore();
}
export function seatMotion(view, o) {
  if (view.opts.reducedMotion || !o.defId.includes('chair')) return [0, 0];
  const p = Object.values(view.displayed.people).find(
    (p) => p.queue[0]?.target.objectId === o.id && p.queue[0].interactionId === 'sit',
  );
  if (!p || p.queue[0].phase !== 'perform') return [0, 0];
  const a = p.queue[0],
    phase = Math.min(a.elapsed, (a.duration || 160) - a.elapsed);
  const pull = Math.sin(Math.PI * Math.min(1, Math.max(0, phase) / 3));
  const [x, y] = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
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
  const edge = sides.indexOf(Math.min(...sides)),
    length = edge % 2 ? lot.depth : lot.width;
  const street = (x, d) =>
    [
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
  if (v.crowd && island) {
    const flock = Math.sin(t * 0.16);
    drawAnimal(start + flock * 2, -1.7, 'ducks', (t * 0.36) % 1);
    drawAnimal(start + 2, -2.8, 'fish', (t * 0.22) % 1);
  }
  if (v.crowd && !island) {
    const k = r(t * 2) % 12;
    if (dark && k < 10) at(...street(start - 3, 1.1), () => animal(g, 'moth', -8, -36, (t * 0.72) % 1));
    if (time > 840 && time < 1020 && !wet)
      at(...street(start + 2, 4.7), () => animal(g, 'butterfly', 0, -8, (t * 0.35) % 1));
  }
  if (!island) {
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
          g.drawImage(fig, -20, -50);
          const c = clip(
            bike ? 80 : time < 420 ? 50 : time < 630 ? 51 : time < 900 ? 52 : time < 1190 ? 53 : 54,
            bike ? 0 : trip.via,
            t / 2,
            view.opts.reducedMotion,
          );
          if (!bike)
            c.prop =
              trip.to === 'school'
                ? 'bag'
                : time > 960 && time < 1190
                  ? 'bags'
                  : trip.via === 1
                    ? 'news'
                    : 'none';
          if (wet && !bike) {
            c.prop = 'umbrella';
            c.x = 7;
            c.y = -31;
            c.l = 7;
            c.h = -31;
          }
          g.save();
          propArt(g, c);
          g.restore();
          const [a, b] = view.project(x, z);
          view.hits.push({
            p: { kind: 'person', personId: p.id },
            test: (i, k) => Math.abs(i - a) < 11 && k < b && k > b - 40,
          });
        });
      }
    }
  } else {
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
  if (garden)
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
      chess(g, 0, -9, v.regulars.moves);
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
