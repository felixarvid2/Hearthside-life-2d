import { ruins } from '../src/world/ruins';
import { pixels, inside } from './piste';

const deep = '#623b46',
  stone = '#877370',
  light = '#e8cc94',
  gold = '#ecb34b',
  pale = '#fff3c9',
  oak = '#894b39',
  jade = '#46917c';
export function artifact(g, id, x, y, scale = 1) {
  const kind = ruins[id >> 2].ink;
  g.save();
  g.translate(Math.round(x), Math.round(y));
  g.scale(scale, scale);
  const dot = pixels(g);
  const edge = (x, y, w, h, c) => {
    dot(x - 1, y - 1, w + 2, h + 2, deep);
    dot(x, y, w, h, c);
  };
  const orb = (x, y, n, c) => {
    for (let j = -n; j <= n; j++) {
      const d = Math.round(Math.sqrt(n * n - j * j));
      dot(x - d - 1, y + j, d * 2 + 3, 1, deep);
      dot(x - d, y + j, 2 * d + 1, 1, j === n ? deep : j > n * 0.45 ? kind : c);
    }
    dot(x - n * 0.45, y - n * 0.6, 2, 1, pale);
  };
  if (id === 0) {
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      edge(7 * Math.cos(a) - 1, 7 * Math.sin(a) - 1, 2, 2, gold);
    }
    orb(0, 0, 5, gold);
    orb(0, 0, 2, oak);
  } else if (id === 1) {
    edge(-7, -3, 14, 4, kind);
    edge(-5, 1, 10, 3, gold);
    edge(-3, 4, 6, 2, kind);
    edge(-8, -5, 16, 2, pale);
    for (let i = 0; i < 4; i++) dot(-6 + i * 3, -1, 2, 2, pale);
  } else if (id === 2) {
    for (let i = 0; i < 11; i++) dot(i - 7, 7 - i, 2, 2, deep);
    orb(3, -3, 4, gold);
    orb(4, -3, 2, '#de6a35');
  } else if (id === 3) {
    edge(-7, -5, 14, 10, gold);
    edge(-4, -2, 8, 4, deep);
    edge(0, -1, 7, 2, pale);
    for (let i of [-5, 5]) dot(i, -4, 1, 6, pale);
  } else if (id === 4) {
    orb(0, 0, 7, '#c7e3ed');
    orb(-2, -2, 3, pale);
    dot(-4, 0, 7, 2, '#c7e3ed');
  } else if (id === 5) {
    edge(-1, -1, 2, 10, oak);
    for (let j = 0; j < 14; j++) {
      const a = (j * Math.PI) / 14;
      dot(Math.cos(a) * 7 - 1, -1 - Math.sin(a) * 6, 3, 3, deep);
    }
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 12;
      dot(Math.cos(a) * 6, -1 - Math.sin(a) * 6, 2, 2, '#b3d2e3');
    }
  } else if (id === 6) {
    edge(-4, -7, 4, 15, pale);
    edge(0, -7, 4, 14, gold);
    orb(0, -2, 5, '#c04150');
    dot(-1, -3, 3, 3, gold);
  } else if (id === 7) {
    edge(-3, -8, 6, 5, kind);
    edge(-6, -5, 12, 10, kind);
    edge(-4, -4, 8, 8, gold);
    edge(-5, 6, 10, 2, kind);
    for (let i = -1; i <= 1; i++) dot(i * 3, -4, 1, 8, deep);
  } else if (id === 8) {
    orb(0, -3, 4, light);
    orb(0, -3, 2, deep);
    edge(-5, 2, 10, 4, kind);
    edge(-7, 6, 14, 2, gold);
  } else if (id === 9) {
    for (let i = 0; i < 5; i++) dot(-8 + i, -5 + i, 1, 11 - i * 2, deep);
    edge(-7, -2, 4, 5, kind);
    orb(2, 0, 5, jade);
    dot(4, -1, 2, 2, deep);
    dot(-1, 1, 3, 1, gold);
  } else if (id === 10) {
    edge(-6, -5, 12, 10, kind);
    edge(-2, -7, 4, 14, light);
    edge(-7, 0, 14, 1, gold);
    orb(0, 0, 3, kind);
  } else if (id === 11) {
    for (let i = 0; i < 12; i++) {
      const w = Math.ceil(i * 0.54 + 1);
      dot(i - 7, -w, 1, 2 * w, deep);
      dot(i - 7, -w + 1, 1, 2 * w - 2, i % 3 === 0 ? kind : pale);
    }
    edge(5, -7, 2, 14, light);
  } else if (id === 12) {
    edge(-7, -6, 14, 12, kind);
    for (const [a, b] of [
      [-5, -3],
      [-1, 0],
      [4, -4],
      [2, 4],
      [-4, 3],
    ]) {
      dot(a - 1, b, 3, 1, gold);
      dot(a, b - 1, 1, 3, pale);
    }
  } else if (id === 13) {
    edge(-6, -7, 12, 2, gold);
    edge(-1, -4, 2, 6, kind);
    for (let i = 0; i < 5; i++) dot(-4 + i, i + 2, 9 - 2 * i, 2, deep);
    dot(-2, 3, 5, 1, gold);
    dot(-1, 4, 3, 2, gold);
  } else if (id === 14) {
    edge(-2, -1, 4, 9, kind);
    orb(0, -3, 5, '#bcdae0');
    for (let i = 0; i < 5; i++) dot(i - 2, -i, 2, 1, pale);
  } else {
    edge(-6, 0, 12, 6, gold);
    for (let i = -1; i <= 1; i++) {
      edge(i * 5 - 1, -5 - Math.abs(i), 3, 8, gold);
      orb(i * 5, -6, 2, kind);
    }
    dot(-6, 4, 12, 1, oak);
  }
  g.restore();
}
export function drawRuin(v, s, lot, add, t) {
  const g = v.ctx,
    p = pixels(g);
  const h = s.journal.square.books[s.activeHouseholdId]?.n || {};
  const project = (x, z) => v.project(x, z);
  for (const [i, r] of ruins.entries()) {
    const { x, z, w, d, door, dig } = r;
    const open = !!h[r.open];
    const lit = !!h.temple;
    const floor = [project(x, z), project(x + w, z), project(x + w, z + d), project(x, z + d)];
    const hit = (pts) =>
      v.hits.push({ test: (u, b) => inside(u, b, pts), p: { kind: 'ruin', lotId: lot.id, room: i } });
    hit(floor);
    const brick = (a, b, high, gate = false) => {
      const [px, py] = project(a, b);
      add(py + 1, () => {
        for (let j = 0; j < high; j++) {
          const u = px - 14 + (j % 2),
            v = py - j * 8 - 5;
          p(u, v, 28, 8, deep);
          p(u + 1, v, 26, 7, j % 2 ? '#977568' : '#a48570');
          p(u + 2, v + 1, 3, 5, '#d7b17e');
          p(u + 17, v + 1, 9, 3, '#755855');
          p(u + 1, v, 26, 1, light);
        }
        const cap = py - high * 8 + 2;
        p(px - 14, cap - 2, 28, 4, deep);
        p(px - 13, cap - 1, 26, 2, gate ? gold : '#668a52');
        if (gate) {
          p(px - 9, cap - 14, 19, 17, deep);
          p(px - 8, cap - 13, 17, 15, lit ? r.ink : '#83796a');
          g.font = 'bold 11px sans-serif';
          g.textAlign = 'center';
          g.fillStyle = pale;
          g.fillText(lit ? r.glyph : '?', Math.round(px), Math.round(cap - 1));
          if (lit && !open) p(px - 1, cap - 19 - Math.round(Math.sin(t * 4) * 2), 3, 3, gold);
        }
        hit([
          [px - 15, cap - 14],
          [px + 15, cap - 14],
          [px + 15, py + 4],
          [px - 15, py + 4],
        ]);
      });
    };
    for (let a = 0; a < w; a++)
      for (let b = 0; b < d; b++) {
        const q = x + a,
          k = z + b;
        v.tile(
          q,
          k,
          1,
          1,
          open ? ((a + b) % 2 ? '#d8bd8c' : '#d6b682') : (a + b) % 2 ? '#8f9174' : '#87866b',
          '#837259',
        );
        if (b === d - 1 && q === door[0]) {
          if (!open) brick(q + 0.5, k + 0.5, 3, true);
          else v.tile(q + 0.07, k + 0.04, 0.86, 0.92, r.ink);
        } else if (!a || !b || a === w - 1 || b === d - 1) {
          const tall = (a === 0 || a === w - 1) && (b === 0 || b === d - 1);
          brick(q + 0.5, k + 0.5, tall ? 4 : 1 + ((a * 47 + b * 19) % 2), tall && b === d - 1 && q < door[0]);
        }
      }
    if (!open) continue;
    const [a, b] = dig;
    const [u, y] = project(a + 0.5, b + 0.5);
    v.tile(a - 0.1, b - 0.05, 1.2, 1.11, '#84564b', deep);
    v.tile(a + 0.09, b + 0.08, 0.82, 0.79, '#aa7855');
    let n = 0;
    while (n < 4 && h['antique.' + (i * 4 + n)]) n++;
    if (n === 4) {
      p(u - 4, y - 4, 9, 5, light);
      continue;
    }
    const sparkle = t * 2 + i;
    artifact(g, i * 4 + n, u, y - 1, 1);
    p(u + 8 * Math.cos(sparkle), y - 6 + Math.sin(sparkle) * 4, 3, 2, pale);
    const aJob = s.journal.chapters.jobs.find(
      (j) => j.lot === lot.id && j.key === 'square.dig' + (i || '') && j.started !== undefined,
    );
    if (aJob)
      add(y + 7, () => {
        for (let j = 0; j < 10; j++) {
          const a = (t * 2 + j * 0.13) % 1;
          p(u + 4 + 11 * a, y - 11 * Math.sin(a * 3.14) + (j % 4), 2, 2, j % 2 ? light : stone);
        }
      });
  }
}
