import { programme, plaza, liveNow } from '../src/world/city/calendar';

// Coloured pennants run between two posts either side of the open entrance.
// The cord sags in world space, including when viewed from behind.
export function flags(v, s, lot, add, t) {
  if (lot.kind !== 'venue' || v.level !== lot.entry.level) return;
  const { venue, theme } = programme(s);
  if (venue !== lot && venue?.id !== lot.id) return;
  const { x, z } = plaza(s);
  const g = v.ctx,
    on = liveNow(s),
    bright = on && s.clock.minutes % 1440 >= 1080;
  const px = (a, b, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(Math.round(a), Math.round(b), w, h);
  };
  const dark = '#643732',
    rope = '#7d4939',
    wood = '#cf7642',
    honey = '#ffe2a1',
    glow = '#fff4c4';
  const point = (i) => v.project(x + 0.5 + i, z + 1.62);
  const pick = (test) => v.hits.push({ p: { kind: 'festival', lotId: lot.id }, test });
  for (let i of [-3.6, 3.6]) {
    const [a, b] = point(i);
    add(b, () => {
      px(a - 3, b - 3, 7, 5, dark);
      px(a - 2, b - 2, 5, 3, wood);
      px(a - 2, b - 60, 5, 58, dark);
      px(a - 1, b - 59, 3, 57, wood);
      px(a - 1, b - 59, 1, 57, honey);
      px(a - 3, b - 62, 7, 4, dark);
      px(a - 2, b - 61, 5, 2, honey);
      px(a - 6, b - 50, 13, 16, dark);
      px(a - 5, b - 49, 11, 14, theme[i > 0 ? 7 : 8]);
      px(a - 3, b - 43, 7, 2, glow);
      px(a - 1, b - 46, 3, 8, glow);
      px(a - 2, b - 44, 5, 4, glow);
      if (bright) {
        px(a - 8, b - 69, 17, 14, '#ffb14f42');
        px(a - 3, b - 66, 7, 5, glow);
      }
      pick((u, w) => Math.abs(u - a) < 9 && w < b && w > b - 64);
    });
  }
  for (let i = 0; i < 13; i++) {
    const k = i / 13;
    const [a, b] = point((k - 0.5) * 7.2);
    add(b + 0.15, () => {
      const [c, d] = point((k + 1 / 13 - 0.5) * 7.2);
      const n = Math.ceil(Math.abs(c - a));
      for (let j = 0; j <= n; j++) {
        const y = b + ((d - b) * j) / n - 57 + Math.sin((Math.PI * (i + j / n)) / 13) * 8;
        px(a + ((c - a) * j) / n, y, 1, 2, rope);
      }
      const mid = (c + a) * 0.5;
      const l = (b + d) * 0.5 - 55 + Math.sin((Math.PI * (i + 0.5)) / 13) * 8;
      for (let j = 0; j < 10; j++) {
        const radius = 4 - Math.floor(j * 0.5),
          drift = Math.sin(3 * t + i * 0.82) * j * 0.24;
        px(mid - radius + drift, l + j, 2 * radius + 1, 1, dark);
        if (radius)
          px(mid - radius + drift + 1, l + j, 2 * radius - 1, 1, [theme[7], theme[8], honey][i % 3]);
      }
      if (bright) {
        px(mid - 5, l - 6, 9, 9, '#ffd24a55');
        px(mid - 2, l - 4, 4, 4, glow);
      }
      pick((u, w) => Math.abs(u - mid) < 8 && w > l - 6 && w < l + 12);
    });
  }
}
