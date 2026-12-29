import {stages,infant,tailoring} from './ages'
import { head } from './heads.js';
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
export function avatar(
  a,
  o,
  frame = 0,
  back = false,
  wet = false,
  profile = false,
  mood = '',
  stage = 'adult',
) {
  const key = portraitKey(a, o, [frame, back, wet, profile, mood, stage]);
  if (figures.has(key)) return figures.get(key);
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
  if (!swim) {
    const seam = 'rgb(' + tone(colors[2], 0.7) + ')',
      trim = 'rgb(' + tone(colors[2], 1.22) + ')';
    if (/pajama|blouse/.test(id)) for (let y = 34; y < 40; y += 2) paint(21, y, 1, 1, '#ffecbe');
    if (/hoodie/.test(id)) {
      paint(17, 37, 8, 2, seam);
      paint(19, 33, 1, 3, '#ffdf9a');
      paint(23, 33, 1, 3, '#ffdf9a');
    }
    if (/cardigan|waistcoat|trench|zip/.test(id)) {
      paint(20, 33, 2, 7, seam);
      paint(21, 33, 1, 7, trim);
    }
    if (/puffer|knit/.test(id)) for (let y = 34; y <= 40; y += 2) paint(14, y, 12, 1, trim);
    if (/overall/.test(id)) {
      paint(17, 35, 7, 4, colors[3]);
      for (const x of [17, 23]) paint(x, 34, 1, 2, '#ffd85e');
    }
    if (/wrap|bathrobe|trench/.test(id)) {
      paint(14, 39, 12, 1, seam);
      paint(17, 39, 2, 3, trim);
    }
    if (/pleated/.test(id))
      for (let x = 14; x < 28; x += 3) paint(x, 41, 1, 4, 'rgb(' + tone(colors[3], 0.65) + ')');
    if (/cargo/.test(id)) for (let x of [14, 23]) paint(x, 42, 3, 2, 'rgb(' + tone(colors[3], 1.25) + ')');
    if (/maxi|nightgown/.test(id)) {
      paint(13, 44, 15, 4, colors[3]);
      paint(13, 47, 15, 1, trim);
    }
  }
  if (!swim && /^#[a-f0-9]{6}$/i.test(o.socks || '')) for (const x of [15, 22]) paint(x, 44, 4, 3, o.socks);
  if (shoes && !swim) {
    for (const x of [14, 21]) {
      if (/boots/.test(id)) {
        paint(x, /rain/.test(id) ? 43 : 45, 5, /rain/.test(id) ? 5 : 3, shoes.color);
        paint(x + 1, 45, 1, 2, '#ffdcac');
      }
      if (/running|sneakers/.test(id)) paint(x, 49, 6, 1, '#fff6dc');
      if (/sandals|pumps|flats/.test(id)) paint(x + 1, 46, 3, 2, a.skin);
      if (/loafers/.test(id)) paint(x + 1, 47, 3, 1, '#ffd689');
      paint(x, 48, 5, 1, 'rgb(' + tone(shoes.color, 0.72) + ')');
      if (!/loafers|sandals|pumps/.test(id)) paint(x + 1, 47, 3, 1, 'rgb(' + tone(shoes.color, 1.24) + ')');
    }
    if (!frame) paint(20, 46, 1, 4, '#402638');
  }
  const age=stages[a.growthStage]||stages[stage]||stages.adult
  const shape = a.body;
  const cut = a.frame === 'b' ? -1 : 1;
  const breadth = (shape.build || 0) * 0.16 + (shape.muscle || 0) * 0.06;
  const body = canvas(40, 56),
    ctx = body.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (const [top, bottom, delta] of [
    [31, 36, (shape.shoulders || 0) + (shape.chest || 0) * 0.46 + (shape.neck || 0) * 0.36 + cut * 0.6],
    [36, 41, (shape.waist || 0) + (shape.belly || 0) * 0.7 + (shape.arms || 0) * 0.55 + cut * 0.45],
    [41, 45, (shape.hips || 0) - cut * 0.6],
    [45, 53, shape.legs],
  ]) {
    const ratio=top===31?age.shoulders:top===36?age.waist:top===41?age.hips:age.legs
    const half = Math.round(20 * ratio * (1 + breadth + 0.09 * (delta || 0)) * (profile ? 0.79 : 1));
    ctx.drawImage(c, 0, top, 40, bottom - top, 20 - half, top, half * 2, bottom - top);
  }
  g.clearRect(0, 31, 40, 25);
  const lift = age.lift;
  g.imageSmoothingEnabled = false;
  g.drawImage(body, 0, 31, 40, 22, 0, 31, 40, 22 - lift);
  if(!swim&&a.leftSock)paint(15,44,4,3,a.leftSock)
  if(!swim&&a.rightSock)paint(22,44,4,3,a.rightSock)
  if(a.wristband){paint(11,39,4,2,'#58bea3');paint(12,39,2,2,'#fff0cc')}
  if(!back&&a.ostomy){paint(23,38,5,6,'#604047');paint(24,38,3,5,'#edd0ab');paint(24,39,3,1,'#be9979')}
  if(a.bodyHair&&['teen','youngAdult','adult','elder'].includes(stage)){
    for(const x of [11,27]){paint(x,37,1,1,'#734832');paint(x+1,36,1,1,'#895433')}
  }
  tailoring(g,a,o,stage,frame,back,wet)
  const hat = o.accessories.find((ac) => /hat|fedora|cap|beret|beanie/.test(ac.accessoryId));
  if(stage==='baby') infant(g,a,o,back,profile,mood,frame)
  else {
    g.save()
    if(stage==='elder')g.translate(back?0:1,1)
    head(g, a, back, profile, hat, mood, a.growthStage==='preteen'?'preteen':stages[stage]?stage:'adult');
    g.restore()
  }
  const glasses=a.glasses&&!o.accessories.some(ac=>ac.accessoryId==='round-glasses')
  for (const ac of glasses?[...o.accessories,{accessoryId:'round-glasses',color:'#55343c'}]:o.accessories) {
    if(stage==='baby')break
    const k = ac.accessoryId;
    if (!back && /glass|shade|spectacle/.test(k)) {
      const y = (stage==='elder'?23:stage==='child'||stage==='toddler'?20:21) - Math.round(a.face.params.eyeHeight || 0);
      for (let x of profile ? [24] : [14, 24]) {
        const round = k.includes('round'),
          cut = round ? 1 : 0;
        if (k.includes('sun')) paint(x + 1, y + 1, 5, 4, '#35293c');
        for (const v of [y, y + 5]) paint(x + cut, v, 7 - cut * 2, 1, ac.color);
        for (const u of [x, x + 6]) paint(u, y + cut, 1, 6 - cut * 2, ac.color);
        if (k.includes('sun')) paint(x + 1, y + 1, 2, 1, '#e1ba98');
      }
      if (!profile) paint(20, y + 2, 4, 1, ac.color);
    }
    const ear = profile ? 16 : 10;
    if (/ear/.test(k)) {
      paint(ear, 26, 2, 2, ac.color);
      if (k.includes('hoop')) {
        paint(ear - 1, 27, 1, 2, ac.color);
        paint(ear + 2, 27, 1, 2, ac.color);
        paint(ear, 29, 2, 1, ac.color);
      }
    }
    if (k === 'scarf') {
      paint(14, 31, 13, 3, ac.color);
      paint(15, 34, 3, 4, ac.color);
    }
    if (k === 'headband') {
      paint(10, 14, 21, 2, ac.color);
      paint(11, 13, 6, 4, ac.color);
      paint(13, 14, 2, 2, '#ffdb85');
    }
    if (k.includes('necklace') && !back) {
      for (let n = -4; n <= 4; n++)
        if (k.includes('pendant') || n % 2 === 0)
          paint(21 + n, 35 - Math.round(Math.abs(n) * 0.6), 1, 1, ac.color);
      if (k.includes('pendant')) paint(20, 35, 3, 2, ac.color);
    }
    if (/watch|bracelet/.test(k)) {
      const x = profile ? 13 : 11;
      paint(x, 39, 4, 2, ac.color);
      if (k === 'watch') paint(x + 1, 39, 2, 2, '#ffeece');
    }
  }
  if (lift) {
    const tmp = canvas(40, 56);
    tmp.getContext('2d').drawImage(c, 0, lift);
    g.clearRect(0, 0, 40, 56);
    g.drawImage(tmp, 0, 0);
  }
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
    g.drawImage(
      avatar(a, o, 0, false, false, false, '', l),
      -3,
      -4 - ({ baby: 7, toddler: 5, child: 3, teen: 1, elder: 1 }[l] || 0),
    );
    const url = c.toDataURL();
    this.cache.set(portraitKey(a, o, l), url);
    return url;
  }
}
