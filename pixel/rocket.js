import { altitude, inOrbit, instruments, orbits } from '../src/world/flightPlan';

const rim = '#392336',
  red = '#bd4246',
  scarlet = '#f17452',
  cream = '#ffe8c7',
  light = '#fff9e0',
  silver = '#b8bdd1',
  ink = '#56415d',
  amber = '#ffba4e',
  blue = '#6dc9cf';
function brush(g) {
  return (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
}
function capsule(g, x, y, stage, boost, t, flame = false) {
  const px = brush(g);
  const r = (a, b, w, h, c) => px(x + a, y + b, w, h, c);
  // Two bolted landing skids below the tapered shell.
  if (flame)
    for (let k = 0; k < 14; k++) {
      const w = Math.max(0, Math.round((14 - k) * 0.42 + Math.sin(k * 7 - t * 18)));
      if (k < 11 + Math.sin(t * 18) * 3) r(-w, k, 2 * w + 1, 1, k < 4 ? light : k < 8 ? amber : scarlet);
    }
  for (const d of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const left = d === 1 ? 6 : -9 - Math.floor(i * 0.38);
      const w = 4 + Math.floor(i * 0.38);
      r(left, -14 + i, w, 1, rim);
      if (i) r(left + 1, -14 + i, w - 2, 1, i < 3 ? scarlet : d === 1 ? '#933041' : red);
    }
    r(d * 11 - 1, -3, 3, 3, rim);
    r(d * 11 - 2, -1, 5, 2, rim);
    r(d * 11 - 1, -1, 3, 1, silver);
    if (boost > 1) {
      r(d * 10 - 2, -21, 5, 13, rim);
      r(d * 10 - 1, -24, 3, 3, rim);
      r(d * 10 - 1, -20, 3, 10, cream);
      r(d * 10 - 1, -21, 3, 3, scarlet);
      if (flame) r(d * 10 - 1, -8, 3, 8 + Math.round(Math.sin(t * 7) * 2), amber);
    }
  }
  r(-5, -6, 11, 6, rim);
  r(-4, -4, 9, 3, ink);
  r(-7, -12, 15, 8, rim);
  r(-6, -12, 13, 6, red);
  r(-6, -7, 13, 1, amber);
  if (stage === 1) return;
  const stop = stage === 2 ? -24 : -37;
  r(-8, stop, 17, -stop - 9, rim);
  r(-7, stop + 1, 14, -stop - 11, cream);
  r(4, stop + 1, 3, -stop - 11, silver);
  r(-5, stop + 1, 3, -stop - 11, light);
  r(-7, -14, 14, 2, '#b76657');
  for (let i = -6; i <= 6; i += 3) r(i, -11, 1, 1, ink);
  if (boost) {
    r(-7, -17, 14, 2, '#e7953b');
    r(-5, -17, 4, 1, light);
  }
  if (stage === 2) {
    r(-4, -30, 2, 6, rim);
    r(3, -30, 2, 6, rim);
    r(-5, -28, 11, 1, amber);
    return;
  }
  for (let k = 0; k < 11; k++) {
    const w = Math.round(k * 0.8);
    r(-w, -47 + k, 2 * w + 1, 1, rim);
    if (k > 1) {
      r(-w + 1, -47 + k, 2 * w - 1, 1, red);
      r(-w + 1, -47 + k, Math.max(1, w - 1), 1, scarlet);
    }
  }
  r(-2, -43, 1, 3, cream);
  r(-7, -36, 14, 2, red);
  r(-5, -29, 11, 7, rim);
  r(-3, -31, 7, 11, rim);
  r(-4, -28, 9, 5, amber);
  r(-2, -30, 5, 9, amber);
  r(-3, -28, 7, 5, ink);
  r(-2, -29, 5, 7, ink);
  r(-2, -28, 5, 5, blue);
  r(-2, -28, 3, 2, light);
  r(0, -25, 2, 1, '#29728d');
}
export function padScene(v, s, lot, add, t) {
  const records = s.journal.square;
  const g = v.ctx,
    px = brush(g);
  const site = records.books.town?.t.site4 === lot.id;
  if (!site && !lot.ownerHouseholdId && !Object.values(s.households).some((h) => h.homeLotId === lot.id))
    return;
  for (const home of Object.values(s.households)) {
    const h = records.books[home.id];
    if (!h?.n.rocket || (h.t.padLot || home.homeLotId) !== lot.id) continue;
    const flight = s.journal.chapters.jobs.find(
      (j) => j.house === home.id && j.key === 'square.space' && j.lot === lot.id && j.orbit,
    );
    const pad = flight?.orbit.pad || { x: h.n.padX ?? 2, z: h.n.padZ ?? lot.depth - 5 };
    const [x, y] = v.project(pad.x + 0.5, pad.z + 0.5);
    const now = flight?.started !== undefined ? s.clock.minutes - flight.started : 0,
      d = flight?.duration || 1;
    const cruise = !!flight && inOrbit(now, d);
    const lift = flight && !v.opts.reducedMotion ? Math.round(altitude(now, d)) : 0;
    const flame = !v.opts.reducedMotion && flight && now > 1 && now < d - 1;
    const hit = (left, top, w, h) =>
      v.hits.push({
        p: { kind: 'rocket', lotId: lot.id },
        test: (u, b) => u >= left && u < left + w && b >= top && b < top + h,
      });
    add(y - 0.4, () => {
      v.oval(x, y + 3, 22, 6, '#45243e5a');
      for (let j = 0; j <= 5; j++) {
        const w = 23 - j * 2;
        px(x - w, y - 1 + j, 2 * w + 1, 1, rim);
        if (j > 0) px(x - w + 1, y - 1 + j, 2 * w - 1, 1, ink);
        if (j > 0 && j < 5) px(x - w + 1, y - 1 + j, 3, 1, amber);
      }
      px(x - 19, y - 4, 38, 5, rim);
      px(x - 18, y - 3, 36, 3, silver);
      for (let i = -15; i <= 15; i += 5) px(x + i, y, 3, 2, ink);
      for (let i = 0; i < 4; i++) {
        const a = x - 17,
          b = y - 4 - i * 8;
        px(a, b - 8, 7, 9, rim);
        px(a + 1, b - 7, 5, 7, '#ad7e68');
        for (let l = 0; l < 5; l++) px(a + l + 1, b - 6 + (i % 2 ? 4 - l : l), 1, 2, ink);
      }
      px(x - 18, y - 37, 10, 3, rim);
      px(x - 16, y - 40, 4, 3, rim);
      px(x - 15, y - 40, 2, 3, Math.floor(t * 4) % 2 || !flight ? scarlet : light);
      hit(x - 20, y - 40, 9, 42);
      hit(x - 20, y - 4, 40, 9);
      if (flame && !cruise && lift < 45)
        for (let i = 0; i < 7; i++) {
          const q = (t * 2 + i * 0.139) % 1;
          v.oval(
            x + Math.round((i % 2 ? 1 : -1) * q * 30),
            y - Math.round(3 + q * 8),
            3 + Math.floor(q * 4),
            4,
            q > 0.6 ? '#ebe4e0a1' : '#fff4dacc',
          );
        }
    });
    if (!cruise)
      add(y + 1, () => {
        capsule(g, x, y - lift - 3, h.n.rocket, h.n.boost || 0, t, flame);
        hit(
          x - 12,
          y - lift - 3 - [0, 14, 31, 47][Math.min(h.n.rocket, 3)],
          25,
          [0, 15, 32, 49][Math.min(h.n.rocket, 3)],
        );
      });
  }
}

// A fixed-size instrument view, redrawn only when a game tick or control changes.
export function flightScreen(g, f, state, t, still) {
  const r = brush(g);
  r(0, 0, 144, 72, '#211d40');
  const bg = orbits[f.target],
    tick = still ? 0 : t;
  const dot = (x, y, n, c) => {
    for (let j = -n; j <= n; j++) {
      const a = Math.round(Math.sqrt(n * n - j * j));
      r(x - a, y + j, 2 * a + 1, 1, c);
    }
  };
  for (let i = 0; i < 94; i++) {
    const x = (i * 67 + (i % 5) * 13) % 144,
      z = (i * 43 + (i % 7) * 29 + tick * ((i % 3) + 1) * 1.5) % 72;
    r(x, z, 1, 1, i % 4 ? '#5c5782' : '#ecd6c6');
    if (i % 19 === 0) {
      r(x - 1, z, 3, 1, '#ae93be');
      r(x, z - 1, 1, 3, cream);
    }
  }
  const sky = 15 - Math.round(6 * Math.cos(0.07 * tick));
  dot(131, sky, 21, bg[3]);
  dot(135, sky - 3, 19, bg[2]);
  if (f.target === 1)
    for (let i = -31; i < 28; i++) {
      if (i > 10 || i < -16 || i % 4 !== 0) r(132 + i, sky - i * 0.27, 1, 2, '#a4a7db');
    }
  else
    for (const [x, y, n] of [
      [126, -6, 3],
      [140, 2, 6],
      [133, 8, 2],
      [141, -13, 4],
    ])
      dot(x, y + sky, n, bg[3]);
  const lx = (i) => 20 + i * 52;
  for (const x of [46, 98]) for (let i = 0; i < 14; i++) r(x, i * 6, 1, 3, '#866ca44d');
  for (const m of state.marks) {
    const y = 49 - (m.at - t) * 5.5,
      x = lx(m.lane);
    if (y < -8 || y > 80) continue;
    if (m.debris !== undefined) {
      const u = lx(m.debris);
      dot(u, y, 6, '#db6756');
      dot(u, y, 5, '#863e51');
      for (let i = -3; i <= 3; i++) {
        r(u + i, y + i, 1, 1, light);
        r(u + i, y - i, 1, 1, light);
      }
    }
    const ink = instruments[m.instrument][3];
    dot(x, y, 7, '#130f26');
    dot(x, y, 6, ink);
    dot(x, y, 5, '#2b3455');
    if (!m.instrument) {
      dot(x, y, 3, ink);
      dot(x, y, 1, '#2b3455');
    }
    if (m.instrument === 1)
      for (let j = -3; j <= 3; j++) r(x - 3 + Math.abs(j), y + j, 7 - 2 * Math.abs(j), 1, ink);
    if (m.instrument === 2) {
      r(x, y - 4, 1, 9, ink);
      r(x - 4, y, 9, 1, ink);
      dot(x, y, 2, ink);
      dot(x, y, 1, cream);
    }
  }
  const ship = lx(state.x);
  const glow = instruments[state.instrument][3];
  for (const k of [-1, 1]) {
    r(ship + 7 * k, 51, 2, 8, glow);
    r(ship + 5 * k, 55, 2, 7, scarlet);
  }
  r(ship - 3, 62, 7, 3, amber);
  r(ship - 2, 65, 5, 2 + Math.round(Math.sin(tick * 9) * 2), scarlet);
  r(ship - 4, 53, 9, 10, rim);
  r(ship - 3, 52, 7, 10, cream);
  r(ship - 2, 54, 5, 5, '#38294e');
  r(ship - 1, 55, 3, 3, glow);
  for (let j = 0; j < 6; j++) {
    const a = Math.round(j * 0.7);
    r(ship - a, 47 + j, 2 * a + 1, 1, j < 4 ? scarlet : red);
  }
  const flash = state.passes.at(-1);
  if (flash && t - flash.mark.at < 1.6) {
    const c = flash.result === 'full' ? amber : flash.result === 'partial' ? light : scarlet;
    for (let i = 0; i < 10; i++) r(ship + Math.cos(i * 0.63) * 12, 54 + Math.sin(i * 0.63) * 11, 2, 2, c);
  }
}
