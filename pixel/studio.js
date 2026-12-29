// Cache a low-resolution dressing room. Anchor the wall and floor to the preview, not the panel.
let room, key;
export function dressingRoom(g, cx, cy, aw, ah) {
  const s = Math.max(2, Math.ceil(ah / 174)),
    w = Math.ceil(g.canvas.width / s),
    h = Math.ceil(g.canvas.height / s);
  const mark = [w, h, cx, cy, aw, ah].join();
  if (key !== mark) {
    key = mark;
    room = document.createElement('canvas');
    room.width = w;
    room.height = h;
    const q = room.getContext('2d');
    q.translate(Math.round(cx / s), Math.round(cy / s));
    const box = (x, y, b, d, c) => {
      q.fillStyle = c;
      q.fillRect(x, y, b, d);
    };
    const border = (x, y, b, d, c, e = '#784039') => {
      box(x, y, b, d, e);
      box(x + 1, y + 1, b - 2, d - 2, c);
    };
    const wood = '#bc6e49',
      gold = '#ffd07e',
      sun = '#fff2c9',
      dark = '#784039';
    box(-w, -h, 2 * w, h + 35, '#f8d9a2');
    for (let x = -w; x < w; x += 9) {
      box(x, -h, 3, h + 35, '#f4c996');
      for (let y = -h; y < 30; y += 24) {
        box(x + 5, y, 1, 3, '#ecbe88');
        box(x + 4, y + 1, 3, 1, '#ecbe88');
      }
    }
    for (let y = 35; y < h; y += 8)
      for (let x = -w - (y % 16) * 3; x < w; x += 55) {
        border(x, y, 56, 9, y % 16 === 3 ? '#eda869' : '#e69b61', '#b86a49');
        box(x + 1, y + 1, 54, 1, '#ffcc83');
        box(x + 9, y + 5, 23, 1, '#df8c5a');
      }
    border(-w, 26, 2 * w, 10, wood);
    box(-w, 27, 2 * w, 2, gold);
    const edge = Math.max(52, Math.round((aw / s) * 0.41));
    // Arched mirror with sunlit glass.
    for (let y = -69; y <= 39; y++) {
      const b = Math.round(Math.sqrt(1 - (Math.max(0, -29 - y) / 41) ** 2) * 44);
      for (const [d, c] of [
        [0, dark],
        [1, wood],
        [3, gold],
        [5, wood],
        [6, '#ad7361'],
        [7, '#a1c9c6'],
        [9, '#c6e4da'],
      ])
        box(-b + d, y, 2 * b - 2 * d, 1, c);
      if (y > -60 && y < 26) {
        const x = -18 - Math.round(y * 0.52);
        box(x, y, 9, 1, '#e3f6db');
        box(x + 12, y, 2, 1, '#eff9df');
      }
    }
    border(-45, 34, 90, 6, wood);
    box(-44, 35, 88, 1, gold);
    // Folded clothes and hanging dresses.
    const x = edge - 5;
    border(x, -52, 54, 96, wood);
    border(x + 4, -48, 46, 74, dark);
    border(x - 2, -55, 58, 6, '#dc8851');
    box(x, -54, 54, 1, gold);
    box(x + 5, -39, 44, 2, gold);
    for (let i = 0; i < 5; i++) {
      const a = x + 8 + 8 * i,
        c = ['#628993', '#efa554', '#e77860', '#87b596', '#f6d292'][i];
      box(a + 3, -40, 1, 7, sun);
      border(a, -34, 10, 32 + i * 3, c);
      box(a + 1, -33, 2, 29 + i * 3, '#ffffff50');
      border(a + 1, -30, 3, 29 + i * 3, c);
      box(a + 5, -33, 3, 1, sun);
    }
    for (let i = 0; i < 2; i++) {
      border(x + 4, 26 + 8 * i, 46, 9, '#df8b53');
      box(x + 24, 29 + 8 * i, 5, 2, gold);
    }
    const l = -edge - 31;
    border(l, -54, 53, 53, wood);
    border(l + 2, -52, 49, 49, sun);
    box(l + 4, -50, 45, 45, '#91dce4');
    for (let i = 0; i < 8; i++) {
      box(l + 4 + i * 5, -17 - ((i * 5) % 9), 6, 12 + ((i * 5) % 9), i % 2 ? '#9ac466' : '#bedb76');
      box(l + 4 + i * 5, -31 - i, 5, 2, sun);
    }
    box(l + 25, -51, 3, 48, sun);
    box(l + 3, -32, 47, 3, sun);
    border(l - 3, -4, 59, 5, '#eeaa69');
    for (const a of [l - 2, l + 44]) {
      border(a, -56, 12, 53, '#e87a60');
      box(a + 3, -55, 3, 51, '#ffa981');
      box(a, -13, 12, 4, gold);
    }
    const pot = -edge + 4;
    border(pot - 9, 24, 19, 19, '#b3634e');
    border(pot - 11, 23, 23, 5, '#ec9766');
    box(pot - 6, 29, 3, 11, '#e58e61');
    for (let i = 0; i < 13; i++) {
      const dx = ((i * 17) % 27) - 13,
        dy = (i * 9) % 21;
      box(pot + Math.round(dx / 2), dy, 1, 23 - dy, '#497052');
      border(pot + dx - 4, dy - 5, 10, 11, i % 2 ? '#5c985c' : '#82b65b', '#436754');
      box(pot + dx - 2, dy - 4, 5, 2, '#bcd96a');
    }
  }
  g.imageSmoothingEnabled = false;
  g.drawImage(room, 0, 0, w * s, h * s);
}
