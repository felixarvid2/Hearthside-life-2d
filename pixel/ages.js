// Coordinates are in the same 40 x 56 local space as the wardrobe sprites.
export const stages = {
  baby: { lift: 7, shoulders: 0.65, waist: 0.8, hips: 0.7, legs: 0.7, chin: 0 },
  toddler: { lift: 5, shoulders: 0.75, waist: 0.85, hips: 0.79, legs: 0.78, chin: -1 },
  preteen: { lift:2, shoulders:.83,waist:.82,hips:.85,legs:.87,chin:0 },
  child: { lift: 3, shoulders: 0.78, waist: 0.82, hips: 0.81, legs: 0.81, chin: -1 },
  teen: { lift: 1, shoulders: 0.85, waist: 0.8, hips: 0.87, legs: 0.9, chin: 0 },
  youngAdult: { lift: 0, shoulders: 0.98, waist: 0.88, hips: 0.95, legs: 0.94, chin: 0 },
  adult: { lift: 0, shoulders: 1.04, waist: 1.07, hips: 1.03, legs: 1.02, chin: 1 },
  elder: { lift: 1, shoulders: 0.94, waist: 1.12, hips: 1.07, legs: 0.96, chin: 1 },
};
const ink = '#422537',
  ivory = '#fff2cd';
export function mix(a, b, r) {
  const v = parseInt(a.slice(1), 16),
    w = parseInt(b.slice(1), 16);
  return (
    '#' +
    [16, 8, 0]
      .map((k) =>
        Math.round(((v >> k) & 255) * (1 - r) + ((w >> k) & 255) * r)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
function shapes(g) {
  const box = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  const oval = (x, y, w, h, c) => {
    for (let j = -h; j <= h; j++) {
      const k = Math.round(w * Math.sqrt(1 - (j / (h + 0.25)) ** 2));
      box(x - k, y + j, 2 * k + 1, 1, c);
    }
  };
  const pad = (x, y, w, h, c) => {
    oval(x, y, w, h, ink);
    oval(x, y, w - 1, h - 1, c);
  };
  return { box, oval, pad };
}
// Seated infant in a quilted romper. The single curl shares the family's hair colour.
export function infant(g, a, o, back, side, mood, frame) {
  const { box, oval, pad } = shapes(g),
    skin = a.skin,
    hair = a.hair.color,
    shade = mix(skin, '#7c293c', 0.4),
    light = mix(skin, ivory, 0.42),
    blush = mix(skin, '#ed5c6e', 0.54);
  const suit = /^#[a-f0-9]{6}$/i.test(a.onesie||'')?a.onesie:o.layers.full?.color || o.layers.top?.color || '#6eaec7',
    rim = mix(suit, ink, 0.44),
    lace = mix(suit, ivory, 0.65);
  g.clearRect(0, 0, 40, 56);
  pad(20, 35, 10, 8, rim);
  oval(20, 34, 8, 7, suit);
  for (const i of [-1, 1]) {
    const u = 20 + i * 9,
      v = 35 + (frame === 1 ? i : 0);
    pad(u, v - 1, 4, 4, suit);
    pad(u + i, v + 2, 3, 3, skin);
    pad(20 + i * 6, 39, 5, 4, rim);
    pad(20 + i * 7, 40, 4, 3, lace);
    box(12 + i * 7 + 7, 39, 3, 1, ivory);
  }
  if (!back) {
    oval(21, 31, 5, 5, ivory);
    box(19, 32, 2, 2, suit);
    box(22, 32, 2, 2, suit);
    box(20, 33, 3, 2, suit);
    box(21, 35, 1, 1, suit);
  }
  if(a.growthStage==='newborn'){
    g.clearRect(0,0,40,56)
    pad(20,29,13,16,rim)
    oval(20,29,12,15,suit)
    oval(20,18,14,12,lace)
    pad(20,20,11,9,shade)
    oval(20,20,10,8,skin)
    if(!back){
      box(14,20,4,1,ink);box(23,20,4,1,ink)
      box(19,24,3,1,shade);box(13,22,4,1,blush);box(24,22,4,1,blush)
    }
    for(let i=0;i<8;i++){
      box(9+i,27+i,4,2,lace)
      box(28-i*2,27+i,4,2,ivory)
    }
    box(15,38,10,1,lace)
    return
  }
  for (const i of [-1, 1]) pad(20 + i * 12, 23, 3, 3, shade);
  pad(20, 20, 13, 11, shade);
  oval(20, 19, 12, 10, skin);
  oval(18, 16, 8, 5, light);
  oval(20, 19, 11, 7, skin);
  for (const [x, y, w] of [
    [15, 10, 5],
    [19, 8, 4],
    [22, 7, 3],
    [23, 9, 2],
  ]) {
    oval(x, y, w, 2, ink);
    oval(x, y, w - 1, 1, hair);
  }
  box(16, 8, 4, 1, mix(hair, ivory, 0.55));
  if (back) {
    oval(20, 26, 6, 2, mix(skin, hair, 0.28));
    return;
  }
  for (const i of side ? [1] : [-1, 1]) {
    const x = side ? 28 : 21 + i * 6;
    oval(x + i, 25, 3, 1, blush);
    box(x - 1, 18, 3, 1, mix(hair, skin, 0.42));
    if (mood === 'sleep' || mood === 'joy') box(x - 2, 23, 5, 1, ink);
    else {
      oval(x, 22, 2, 2, ink);
      box(x, 23, 1, 1, a.face.eyeColor);
      box(x - 1, 20, 2, 2, '#fffdf4');
    }
  }
  const mouth = side ? 29 : 22;
  box(mouth, 24, 1, 1, shade);
  if (mood === 'sleep') {
    oval(mouth, 27, 3, 2, ivory);
    oval(mouth, 27, 2, 1, suit);
  } else {
    oval(mouth, 27, 2, 1, ink);
    box(mouth - 1, 28, 2, 1, '#ff9b87');
    if (mood === 'joy') box(mouth, 26, 1, 1, ivory);
  }
}
export function toddlerBody(g, a, o, back, frame, wet) {
  const { pad, box, oval } = shapes(g);
  const cloth = o.layers.full?.color || o.layers.top?.color || '#388bb2',
    shorts = o.layers.bottom?.color || mix(cloth, ink, 0.25),
    shoe = o.layers.shoes?.color || ivory;
  g.clearRect(0, 30, 40, 26);
  for (const d of [-1, 1]) {
    const x = 20 + d * 5,
      y = 42 - (frame === (d > 0 ? 1 : 2) ? 2 : 0);
    pad(x, y - 2, 3, 4, a.skin);
    pad(x + 1, y + 1, 4, 2, wet ? a.skin : shoe);
  }
  pad(20, 35, 9, 7, cloth);
  oval(20, 38, 8, 3, shorts);
  for (const d of [-1, 1]) {
    const x = 20 + d * 9,
      y = 34 + (frame === 1 ? d : frame === 2 ? -d : 0);
    pad(x, y, 3, 4, cloth);
    pad(x + d, y + 3, 2, 2, a.skin);
    box(19 + d * 4, 31, 2, 6, shorts);
    box(19 + d * 4, 34, 2, 2, ivory);
  }
  if (!back) {
    box(17, 34, 6, 5, shorts);
    box(19, 35, 2, 3, ivory);
    box(18, 36, 4, 1, ivory);
  }
}
export function tailoring(g, a, o, stage, frame, back, wet) {
  if (stage === 'toddler') return toddlerBody(g, a, o, back, frame, wet);
  if (wet) return;
  const { box } = shapes(g),
    cloth = o.layers.outer?.color || o.layers.full?.color || o.layers.top?.color || '#348879';
  const seam = mix(cloth, ink, 0.32),
    trim = mix(cloth, ivory, 0.65);
  if(stage==='child'&&a.growthStage==='preteen'){
    for(let k=0;k<8;k++)box(back?13+k:25-k,33+k,3,2,seam)
    box(back?22:12,40,7,5,ink);box(back?23:13,41,5,3,trim)
    box(12,35,3,2,trim);box(25,35,3,2,trim)
  }else if (stage === 'child') {
    for (const x of [13, 24]) {
      box(x, 37, 4, 1, trim);
      box(x, 38, 4, 1, seam);
    }
    if (!back) {
      box(18, 34, 5, 4, seam);
      box(18, 34, 5, 1, trim);
      box(20, 36, 1, 1, ivory);
    }
  } else if (stage === 'teen') {
    for (const x of [14, 23]) {
      box(x, 39, 4, 1, trim);
      box(x, 40, 4, 1, seam);
    }
    if (!back) {
      box(17, 31, 1, 5, trim);
      box(22, 31, 1, 4, trim);
      box(17, 36, 1, 1, ivory);
      box(22, 35, 1, 1, ivory);
    }
  } else if (stage === 'youngAdult' && !back) {
    for (let i = 0; i < 4; i++) {
      box(16 + i, 31 + i, 2, 1, trim);
      box(23 - i, 31 + i, 2, 1, seam);
    }
  } else if (stage === 'adult' && !back) {
    for (const i of [34, 37, 40]) box(21, i, 1, 1, trim);
  } else if (stage === 'elder') {
    for (let j = 0; j < 4; j++) {
      box(15 + j, 32 + j, 2, 1, trim);
      box(24 - j, 32 + j, 2, 1, trim);
    }
    if (!back) {
      box(20, 36, 2, 5, seam);
      box(20, 37, 1, 1, ivory);
      box(20, 40, 1, 1, ivory);
    }
  }
}
