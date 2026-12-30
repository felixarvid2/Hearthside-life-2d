import { siteNow, tentSites } from '../src/world/campRoute';
const edge = '#532c34',
  cream = '#ffecb9',
  honey = '#e5a84f';
const palettes = [
  ['#264a4a', '#387269', '#59a581', '#9ad096'],
  ['#823640', '#b75742', '#f5824e', '#ffcc70'],
  ['#443153', '#755b82', '#aa8aa7', '#e8aeba'],
  ['#495279', '#507898', '#7db6c1', '#b0e3de'],
];
export function insideTent(v, s, p, action) {
  if (!action.data.ready || action.phase !== 'perform') return false;
  const file = s.journal?.square.books[p.householdId];
  if (!file?.n.campBack || siteNow(file) !== p.location.lotId) return false;
  const pitch = tentSites(file).find((q) => q.people.includes(p.id));
  if (!pitch) return false;
  const [x, y] = v.project(pitch.x + 0.5, pitch.z + 0.5);
  v.visible.set(p.id, [x, y - 26]);
  return true;
}
export function campScene(v, s, lot, add, t) {
  const g = v.ctx;
  const mark = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const stitch = (x, y, u, b, c) => {
    let n = Math.max(Math.abs(x - u), Math.abs(y - b), 1);
    for (let i = 0; i <= n; i++) mark(x + ((u - x) * i) / n, y + ((b - y) * i) / n, 1, 1, c);
  };
  const hit = (test) => v.hits.push({ test, p: { kind: 'tents', lotId: lot.id } });
  for (const household of Object.values(s.households)) {
    const book = s.journal.square.books[household.id];
    if (!book?.n.campBack || siteNow(book) !== lot.id) continue;
    const rainfly = book.n.tarpDay === Math.floor(s.clock.minutes / 1440) + 1;
    const tent = tentSites(book);
    const group = s.journal.chapters.jobs.find(
      (j) =>
        j.house === household.id && j.key === 'outing.square' && j.started !== undefined && j.lot === lot.id,
    );
    for (const [i, pitch] of tent.entries()) {
      const [x, y] = v.project(pitch.x + 0.5, pitch.z + 0.5);
      const sleeping = pitch.people
        .map((id) => s.people[id]?.queue[0])
        .filter((a) => a?.data?.chapter === 'outing.rest' && a.data.ready);
      const [dark, cloth, light, tint] = palettes[i % 4];
      add(y + 0.27, () => {
        v.oval(x, y + 3, 31, 9, '#4325374d');
        const side = v.r === 1 || v.r === 2 ? -1 : 1;
        const back = v.r >= 2;
        const px = (a, b, w, h, c) => mark(x + (side > 0 ? a : -a - w + 1), y + b, w, h, c);
        const line = (a, b, c, d, col) => stitch(x + a * side, y + b, x + c * side, y + d, col);
        for (let d = -1; d <= 1; d += 2) {
          line(7, -32, 7 + d * 27, 6, edge);
          px(6 + d * 27, 2, 2, 7, edge);
          px(6 + d * 27, 3, 1, 4, cream);
        }
        for (let k = 0; k < 19; k++) {
          const step = Math.round(k * 0.45);
          for (let j = 0; j <= 32; j++) {
            const w = Math.round(j * 0.52);
            px(
              -11 + k - w,
              -36 + j + step,
              2 * w + 1,
              1,
              j === 0 || j === 32 || !k ? edge : k % 5 === 1 ? light : cloth,
            );
          }
        }
        line(-11, -37, 7, -29, cream);
        for (let j = 0; j <= 32; j++) {
          const w = Math.round(j * 0.52);
          px(7 - w, -28 + j, 2 * w + 1, 1, edge);
          if (w > 1 && j < 32) px(8 - w, -28 + j, 2 * w - 1, 1, j === 31 ? dark : j < 7 ? tint : light);
          if (w > 2 && j >= 7 && j < 31) {
            px(8 - w, -28 + j, 1, 1, cream);
            px(6 + w, -28 + j, 1, 1, honey);
            if (!back && j >= 11) {
              const opening = Math.round((j - 10) * 0.42);
              px(7 - opening, -28 + j, opening * 2 + 1, 1, edge);
              if (j > 15)
                px(8 - opening, -28 + j, opening * 2 - 1, 1, sleeping.length ? '#302740' : '#6d403c');
            }
          }
        }
        for (let k = 0; k < 4; k++)
          line(-11 - k * 5, -36 + k * 10, 7 - k * 5, -28 + k * 10, k === 0 ? cream : dark);
        if (rainfly)
          for (let k = 0; k < 3; k++) line(-14 - k, -39 + k, 10 - k, -28 + k, k === 2 ? dark : '#8dd3cc');
        px(6, -35, 2, 10, edge);
        const flutter = Math.round(1.3 * Math.sin(t * 5));
        px(7, -35, 8, 4, cream);
        px(12, -35 + flutter, 4, 4, honey);
        px(8, -34, 3, 1, honey);
        px(-24, -4, 7, 8, edge);
        px(-23, -3, 5, 5, honey);
        px(-22, -3, 3, 4, cream);
        if (sleeping.length) {
          if (!back)
            for (let k = 0; k < sleeping.length; k++) {
              px(1 + 6 * k, -3, 6, 5, cream);
              px(2 + 6 * k, -4, 4, 5, palettes[(k + i) % 4][1]);
              px(2 + 6 * k, -3, 4, 1, palettes[(k + i) % 4][3]);
            }
          for (let k = 0; k < sleeping.length + 1; k++) {
            const a = (t * 0.6 + k * 0.36) % 1;
            const u = -14 + Math.round(Math.sin(k * 2 + a * 3) * 4),
              b = -24 - Math.floor(a * 17);
            const c = a > 0.83 ? '#fffbd388' : lightest(k);
            px(u, b, 5, 1, c);
            px(u, b + 4, 5, 1, c);
            for (let j = 1; j < 4; j++) px(u + 4 - j, b + j, 1, 1, c);
          }
        }
        hit((u, b) => Math.abs(u - x) < 25 && b >= y - 32 && b <= y + 6);
      });
      if (i !== 0 || !group) continue;
      const [a, b] = v.project(pitch.x + 1.6, pitch.z + 1.93);
      add(b + 0.7, () => {
        v.oval(a, b, 13, 5, '#49263e4d');
        const r = (x, y, w, h, c) => mark(a + x, b + y, w, h, c);
        if (['fire', 'toast', 'soup', 'songs', 'story'].includes(group.id)) {
          for (let k = 0; k < 9; k++) {
            const w = (k * 2 * Math.PI) / 9;
            r(Math.cos(w) * 9 - 2, Math.sin(w) * 3 - 2, 4, 4, edge);
            r(Math.cos(w) * 9 - 2, Math.sin(w) * 3 - 3, 4, 3, k % 2 ? '#95777d' : '#c6a396');
          }
          for (let j = 0; j < 5; j++) {
            const h = 7 + Math.round(4 * Math.sin(j * 3 + t * 10));
            const x = j * 2 - 5;
            r(x, -h, 3, h, '#b5422d');
            r(x, -h + 2, 3, h - 2, '#ee6d35');
            r(x, -h + 3, 2, Math.max(1, h - 3), '#ffdf67');
          }
          for (let j = 0; j < 4; j++)
            r(Math.sin(j + t * 4) * 6, -8 - ((t * 12 + j * 4) % 12), 1, 2, j % 2 ? honey : cream);
          if (group.id === 'soup') {
            r(-8, -11, 16, 5, edge);
            r(-6, -6, 12, 2, edge);
            r(-7, -12, 14, 2, '#b86b47');
          }
        } else if (group.id === 'bow') {
          for (const d of [-1, 1]) r(d * 5, -14, 2, 14, edge);
          for (let j = 0; j < 5; j++)
            v.oval(a, b - 17, 10 - j * 2, 10 - j * 2, [edge, cream, '#db6551', cream, '#db6551'][j]);
        } else {
          r(-7, -6, 15, 7, edge);
          r(-6, -5, 13, 5, '#a9623b');
          r(-5, -6, 13, 2, cream);
          r(-1, -6, 3, 6, honey);
        }
        hit((u, y) => Math.abs(u - a) < 14 && y > b - 21 && y <= b + 6);
      });
    }
  }
}
const lightest = (k) => (k % 2 ? cream : '#fffbed');
