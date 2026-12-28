// PixelForge indexed hair, garments and skin are remapped to actual Hearthside swatches.
export const images = {};
export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
export async function loadImages() {
  await Promise.all(
    Object.entries(ART).map(async ([name, url]) => {
      const i = new Image();
      i.src = url;
      images[name] = i;
      await i.decode();
    }),
  );
}
export const portraitKey = (a, o, l) => JSON.stringify([a, o, l]);
export const rgb = (s) =>
  typeof s === 'string' ? (s.slice(1).match(/../g) || []).map((v) => parseInt(v, 16)) : s;
export const clamp = (n, l, h) => Math.max(l, Math.min(n, h));
export function tone(color, k) {
  const [r, g, b] = rgb(color);
  return [r * k + 10, g * k - 3, b * k - 4].map((v) => clamp(Math.round(v), 0, 255));
}
const ramps = [
  '843f41 aa674f c68460 dc996c e9aa73 f2b979 fac98b ffdb9f ffe9bb',
  '382434 532d35 71393a 935041 b86545 d98755 f0a861 ffc77f ffe3a1',
  '23394b 305461 32747b 3f9993 50b8a2 74d1af 9ce6bc c9f7d8 e6fff0',
  '2c2d49 354365 43648a 538ab4 65aed1 7ad8e5 a3edf2 d5fbfb f4ffff',
].map((r) => r.split(' ').map((v) => parseInt(v, 16)));
let figures = new Map();
export function avatar(a, o, frame = 0, back = false, wet = false, profile = false) {
  const key = portraitKey(a, o, [frame, back, wet, profile]);
  if (figures.has(key)) return figures.get(key);
  let h = a.hair.styleId,
    style = /bun|ponytail|knot|updo/.test(h)
      ? 0
      : /curl|afro|coily|wavy|puff|locs/.test(h)
        ? 3
        : /long|bob|braid|medium|shoulder/.test(h)
          ? 2
          : 1;
  const { top, full, bottom, shoes, outer } = o.layers;
  const upper = outer || full || top,
    lower = full || bottom;
  const id = Object.values(o.layers)
    .map((m) => m.garmentId)
    .join(' ');
  const swim = wet || /swim|trunk|bikini/.test(id);
  let look = swim
    ? /trunk/.test(id)
      ? 4
      : 3
    : /skirt|dress|gown/.test(id)
      ? 2
      : /overall|dungaree|jumpsuit/.test(id)
        ? 0
        : 1;
  const c = canvas(40, 56),
    g = c.getContext('2d');
  g.drawImage(images['look' + look + frame], 0, 0);
  g.drawImage(images['hair' + style + Number(back)], 0, 0);
  const im = g.getImageData(0, 0, 40, 56),
    b = im.data;
  const color = swim ? (full || bottom || top)?.color : upper?.color;
  const colors = [a.skin, a.hair.color, color || '#3086ac', lower?.color || '#386589'];
  const map = new Map();
  ramps.forEach((list, j) =>
    list.forEach((v, k) => {
      if (v === 0x382434) return;
      map.set(
        v,
        tone(
          colors[j],
          [0.32, 0.48, 0.62, 0.78, 0.9, 1, 1.08, 1.15, 1.25][k] * (j === 0 ? 0.89 : j === 1 ? 1.12 : 1),
        ),
      );
    }),
  );
  const paint = (x, y, w, h, hex) => {
    g.fillStyle = hex;
    g.fillRect(x, y, w, h);
  };
  for (let i = 0; i < b.length; i += 4) {
    if (!b[i + 3]) continue;
    const x = (i / 4) % 40,
      y = Math.floor(i / 160),
      code = b[i] * 65536 + b[i + 1] * 256 + b[i + 2];
    let out = map.get(code);
    if (y > 45 && shoes && code !== 0x382434) out = rgb(shoes.color);
    if (y >= 31 && y < 40 && code === 0xfffff0 && !swim) out = tone(colors[2], 0.93);
    if (!swim && y >= 33 && y <= 42 && code !== 0x382434) {
      const garment = y < 40 ? upper : lower;
      if (
        garment?.pattern &&
        garment.pattern !== 'plain' &&
        garment.pattern !== 'solid' &&
        (/stripe/.test(garment.pattern) ? y % 3 === 0 : x % 4 === 0 && y % 3 === 0)
      )
        out = rgb(garment.patternColor);
    }
    if (out) b.set(out, i);
  }
  g.putImageData(im, 0, 0);
  if (!back) {
    const face = a.face,
      params = face.params;
    const eyeY = 23 - Math.round(params.eyeHeight || 0),
      spacing = Math.round(params.eyeSpacing || 0);
    for (const x of [18, 26]) paint(x - 1, 21, 3, 6, a.skin);
    if (profile) {
      paint(11, 21, 9, 7, a.hair.color);
      paint(18, 23, 4, 4, a.skin);
      paint(30, 25, 2, 2, a.skin);
      paint(22, 28, 2, 1, a.skin);
    }
    for (const x of profile ? [27] : [18 - spacing, 26 + spacing]) {
      const h = 4 + Math.round(params.eyeSize || 0);
      paint(x, eyeY, 2, h, '#33243c');
      paint(x, eyeY + h - 2, 2, 1, face.eyeColor);
      paint(x, eyeY, 1, 1, '#fffada');
      paint(x - 1, eyeY - 2 - Math.round(params.browHeight || 0), 3, 1, face.browColor);
    }
    if (face.blush > 0.38) for (const x of profile ? [23] : [15, 27]) paint(x, 27, 3, 1, '#f08372');
    paint(
      profile ? 28 : 22,
      28,
      2 + Math.round(params.mouthWidth || 0),
      1,
      face.lipTint > 0.38 ? face.lipColor : '#944a45',
    );
    if (a.hair.highlight) {
      paint(12, 14, 4, 1, a.hair.highlight);
      paint(17, 13, 4, 1, a.hair.highlight);
    }
    if (a.face.freckles > 0.3) for (const x of [16, 19, 25, 28]) paint(x, 27, 1, 1, '#a8523b');
    if (a.hair.facialHairId && !/none/.test(a.hair.facialHairId)) {
      paint(18, 28, 8, 2, a.hair.color);
      paint(20, 30, 4, 1, a.hair.color);
    }
    if (outer) {
      paint(19, 33, 3, 7, top?.color || '#fff3dc');
      paint(21, 34, 1, 4, '#e9b468');
    }
    if (/hood|jacket|coat|suit/.test(id) && !swim) {
      paint(17, 33, 1, 4, '#fff3dc');
      paint(24, 33, 1, 4, '#fff3dc');
    }
  }
  if (!swim && /shorts/.test(id)) for (let x of [15, 21]) paint(x, 45, 5, 2, a.skin);
  if (!swim) {
    if (/polo|button|henley|flannel/.test(id)) {
      paint(18, 33, 2, 2, '#ffecbb');
      paint(23, 33, 2, 2, '#ffecbb');
      for (let y = 35; y < 40; y += 2) paint(21, y, 1, 1, '#ffdfaa');
    }
    if (/tank|crop/.test(id) && !outer) {
      paint(11, 35, 3, 5, a.skin);
      paint(26, 35, 3, 5, a.skin);
    }
    if (/sleeve|sweater|knit|hoodie|turtle|flannel/.test(id) || outer) {
      paint(11, 36, 3, 5, colors[2]);
      paint(26, 36, 3, 5, colors[2]);
    }
    if (/jean|chino|trouser/.test(id)) {
      paint(14, 40, 13, 1, '#6a3d35');
      paint(20, 40, 3, 1, '#ffcd77');
    }
    if (/dress|gown/.test(id)) {
      paint(13, 44, 15, 2, colors[3]);
      paint(13, 45, 15, 1, '#fff0c7');
    }
    if (/puffer|blazer|jacket/.test(id)) {
      paint(16, 33, 2, 6, '#ffe7bb');
      paint(24, 33, 2, 6, '#ffe7bb');
    }
  }
  if (swim && top && !full) {
    paint(14, 34, 13, 4, top.color);
    paint(15, 32, 2, 3, top.color);
    paint(24, 32, 2, 3, top.color);
  }
  if (swim && bottom && !full) {
    paint(14, 40, 13, 4, bottom.color);
    paint(14, 40, 13, 1, '#fff4d1');
  }
  if (/ponytail|braid/.test(h)) paint(8, 19, 4, 16, a.hair.color);
  for (const ac of o.accessories) {
    let k = ac.accessoryId;
    if (/sun-?hat|hat|fedora|cap|beret|beanie/.test(k)) {
      paint(9, 11, 22, 6, ac.color);
      paint(12, 9, 16, 2, ac.color);
      paint(6, 16, 29, 2, '#633637');
      paint(6, 15, 29, 2, ac.color);
    }
    if (!back && /glass|shade|spectacle/.test(k)) {
      g.strokeStyle = ac.color;
      for (let x of profile ? [24] : [15, 24]) g.strokeRect(x + 0.5, 22.5, 6, 5);
      paint(22, 24, 2, 1, ac.color);
    }
    if (/ear/.test(k)) paint(11, 26, 2, 3, ac.color);
    if (/neck|scarf|chain/.test(k)) paint(15, 32, 12, 2, ac.color);
    if (/bag/.test(k)) paint(11, 37, 5, 5, ac.color);
  }
  const shape = a.body;
  const cut = a.frame === 'b' ? -1 : 1;
  const breadth = (shape.build || 0) * 0.16 + (shape.muscle || 0) * 0.06;
  const body = canvas(40, 56),
    ctx = body.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (const [top, bottom, delta] of [
    [31, 36, (shape.shoulders || 0) + cut * 0.6],
    [36, 41, (shape.waist || 0) + cut * 0.45],
    [41, 45, (shape.hips || 0) - cut * 0.6],
    [45, 53, shape.legs],
  ]) {
    const half = Math.round(20 * (1 + breadth + 0.09 * (delta || 0)) * (profile ? 0.79 : 1));
    ctx.drawImage(c, 0, top, 40, bottom - top, 20 - half, top, half * 2, bottom - top);
  }
  g.clearRect(0, 31, 40, 25);
  g.drawImage(body, 0, 0);
  if (figures.size > 480) figures.clear();
  figures.set(key, c);
  return c;
}
export class Portraits {
  cache = new Map();
  cached(key) {
    return this.cache.get(key);
  }
  async request(a, o, l) {
    if (!images.hair00?.naturalWidth) return '';
    const c = canvas(34, 34),
      g = c.getContext('2d');
    g.fillStyle = '#ffdc90';
    g.fillRect(0, 0, 34, 34);
    g.drawImage(avatar(a, o), -3, -4);
    const url = c.toDataURL();
    this.cache.set(portraitKey(a, o, l), url);
    return url;
  }
}
