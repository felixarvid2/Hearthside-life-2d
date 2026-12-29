import {stages,mix} from './ages'
export function head(g, a, back, side, hat, mood, stage) {
  const { hair, skin, face: f } = a,
    p = f.params,
    id = hair.styleId;
  const ink = '#392336',
    base = stage==='elder'?mix(hair.color,'#e1e2db',.68):hair.color,
    edge = mix(base, '#241326', 0.74),
    shade = mix(base, '#391d37', 0.4),
    light = mix(base, '#ffd9a3', 0.24),
    shine = stage==='elder'?'#fffae5':hair.highlight || mix(base, '#ffeab8', 0.44);
  const box = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  function oval(x, y, w, h, c) {
    for (let i = -h; i <= h; i++) {
      const k = Math.round(w * Math.sqrt(1 - (i / (h + 0.28)) ** 2));
      box(x - k, y + i, 2 * k + 1, 1, c);
    }
  }
  function tuft(x, y, w, h, glint = true) {
    oval(x, y, w, h, edge);
    oval(x, y, w - 1, h - 1, shade);
    oval(x, y - 1, w - 1, Math.max(1, h - 2), base);
    if (glint) {
      box(x - Math.floor(w * 0.6), y - h + 2, Math.max(1, w - 1), 1, light);
      box(x - 1, y - h + 2, Math.max(1, w >> 2), 1, shine);
    }
  }
  function puff(x, y, r) {
    oval(x, y, r, r, shade);
    for (let j = 0; j < 9; j++)
      tuft(
        x + Math.round(r * 0.74 * Math.cos(j * 0.7)),
        y + Math.round(r * 0.74 * Math.sin(j * 0.7)),
        Math.ceil(r * 0.46),
        Math.ceil(r * 0.46),
        j > 4,
      );
    oval(x, y, r - 1, r - 2, base);
    for (let i = -1; i <= 1; i++) {
      box(x + i * 3 - 1, y - 2 + i * i, 2, 1, light);
      box(x + i * 3, y + 1 + i * i, 2, 1, shade);
    }
  }
  function braid(x, y, n, wide = false) {
    for (let i = n - 1; i >= 0; i--) {
      const u = x + (i % 2 ? 1 : -1);
      tuft(u, y + i * 3, wide ? 3 : 2, 3, i % 2 === 0);
    }
    box(x - 2, y + n * 3 - 2, 5, 2, '#ee9860');
    box(x - 1, y + n * 3 - 2, 2, 1, '#ffec92');
  }
  const tiny=stage==='toddler',kid=stage==='child',teen=stage==='teen',young=stage==='youngAdult',grown=stage==='adult',old=stage==='elder'
  const both = (fn) => {
    fn(1);
    if (!side) fn(-1);
  };
  const tail = () => {
    switch (id) {
      case 'bun-top':
        tuft(18, 6, 7, 6);
        box(12, 9, 13, 2, '#d96a56');
        break;
      case 'bun-messy':
        tuft(15, 6, 8, 6);
        tuft(20, 5, 5, 4);
        tuft(10, 9, 5, 3);
        box(6, 5, 3, 1, edge);
        box(8, 6, 2, 2, shade);
        break;
      case 'man-bun':
        tuft(back ? 20 : 13, 8, 5, 4);
        box(back ? 16 : 10, 10, 8, 2, ink);
        break;
      case 'space-buns':
        both((d) => tuft(20 - 10 * d, 9, 5, 5));
        break;
      case 'afro-puffs':
        both((d) => puff(20 - 12 * d, 11, 6));
        break;
      case 'ponytail-high':
        tuft(back ? 20 : 10, 10, 6, 6);
        tuft(back ? 20 : 6, 18, 5, 10);
        tuft(back ? 21 : 8, 26, 4, 6);
        break;
      case 'ponytail-low':
        tuft(back ? 24 : 9, 32, 5, 9);
        tuft(back ? 27 : 6, 38, 4, 4);
        box(back ? 20 : 6, 26, 8, 3, '#da5856');
        break;
      case 'twin-tails':
        both((d) => {
          tuft(20 - d * 14, 23, 4, 10);
          tuft(20 - d * 16, 31, 3, 5);
          box(17 - d * 13, 15, 7, 3, '#ea786e');
        });
        break;
      case 'braids-twin':
        both((d) => braid(20 - 11 * d, 25, 5, true));
        break;
    }
  };
  if (!back && !hat) tail();
  const vol = /afro-coily|curly-top|pompadour/.test(id);
  const buzz = /buzz|fade-crop|man-bun/.test(id);
  const top = buzz ? 11 : vol ? 6 : 9;
  const radius = (buzz?11:13)+(tiny||kid?1:teen?-1:0);
  const rear = () => {
    switch (id) {
      case 'long-straight':
      case 'bob-bangs':
      case 'bob-chin': {
        const end = id === 'long-straight' ? 41 : id === 'bob-bangs' ? 33 : 29;
        box(7, 18, 27, end - 18, edge);
        box(8, 18, 25, end - 19, shade);
        for (const x of [9, 11, 14, 18, 23, 26, 30]) box(x, 18, 2, end - 20, base);
        if (id === 'bob-chin') both((d) => tuft(20 - d * 11, 23, 3, 7));
        break;
      }
      case 'waves-long':
      case 'waves-shoulder':
      case 'layered-shoulder':
      case 'wolf-cut':
        for (let i = 0; i < (id === 'waves-long' ? 4 : id === 'wolf-cut' ? 2 : 3); i++) {
          const y = 23 + i * 5;
          if (back) oval(20, y, 11, 6, shade);
          both((d) =>
            tuft(
              20 - d * (id === 'layered-shoulder' ? 9 + i : id === 'wolf-cut' ? 12 + i : 10 + (i % 2) * 2),
              y,
              5,
              5,
              i > 0,
            ),
          );
        }
        break;
      case 'box-braids':
      case 'locs-medium':
        both((d) => {
          for (let i = 0; i < (back ? 3 : 2); i++) {
            const x = 20 - d * (13 - 4 * i);
            if (id === 'box-braids') braid(x, 19, 7 + (i % 2));
            else {
              tuft(x, 26 + i, 2, 9);
              box(x - 1, 29 + i * 3, 3, 2, '#f9b262');
            }
          }
        });
        break;
      case 'afro-coily':
        puff(20, 18, 15);
        break;
    }
  };
  rear();
  tuft(20, 20, radius, 20 - top, false);
  if (!back) {
    const shadow = mix(skin, '#922f38', 0.36),
      blush = mix(skin, '#ee645a', 0.26 + 0.48 * f.blush),
      rim = mix(skin, ink, 0.68);
    const ear = side ? 16 : 10;
    oval(ear, 25, 2 + Math.round(p.earSize), 3, rim);
    oval(ear, 25, 1 + Math.round(p.earSize), 2, shadow);
    const chin = 31 + stages[stage].chin + Math.round((p.faceLength || 0) + (p.chin || 0));
    for (let y = 15; y <= chin; y++) {
      const h = chin - y;
      const w =
        Math.min(11, [5, 8, 9, 10][h] ?? (y < 18 ? 8 : 10)) +
        (tiny?(h<4?3:2):kid?(h<4?2:1):teen?(h<4?-2:-1):young?(h<3?-1:0):grown?(h<3?1:0):old?(h<4?1:-1):0)+
        Math.round(p.faceWidth + (h < 3 ? p.jawWidth * 2 : h < 6 ? p.cheeks * 1.6 : p.cheekbones));
      const x = side ? 17 : 21 - w,
        end = Math.min(kid||tiny?34:32, 21 + w);
      box(x, y, end - x + 1, 1, h === 0 ? rim : shadow);
      if (h) box(x + 1, y, end - x - 1, 1, h === 1 ? shadow : skin);
    }
    const ex = side ? 29 : 22,
      ey = (old?23:tiny||kid?21:22) - Math.round(p.eyeHeight);
    const nose = side ? 31 : 23;
    box(nose, 25 + Math.round(p.noseLength), tiny||kid?1:Math.max(1, 2 + Math.round(p.noseWidth)), old?2:1, shadow);
    if (p.noseBridge > 0.3 || side) box(nose, 24, 1, 2, mix(skin, '#ffe4bb', 0.5));
    for (const d of side ? [1] : [-1, 1]) {
      const x = side ? 27 : ex + d * ((tiny||kid?6:old?4:5) + Math.round(p.eyeSpacing * 1.6));
      const cheek = side ? 24 : x + d;
      if(tiny||kid)oval(cheek,26,tiny?3:2,1,mix(skin,'#ff7461',.48))
      else box(cheek-1,26,3,1,blush)
      if(kid||teen){box(cheek-1,26,1,1,shadow);box(cheek+1,27,1,1,shadow)}
      if(grown){box(cheek+d,25,2,1,shadow);box(cheek-d,27,1,1,shadow)}
      if(young)box(cheek,25,2,1,mix(skin,'#ffe6c8',.38))
      if (f.freckles > 0.18) {
        box(cheek - 1, 26, 1, 1, rim);
        box(cheek + 1, 27, 1, 1, rim);
        if (f.freckles > 0.6) box(cheek + 2, 25, 1, 1, rim);
      }
      const b = f.browStyle,
        by = ey - 2 - Math.round(p.browHeight);
      const size = tiny||kid?1:old?2:b === 'thin' || b === 'natural' ? 1 : 2;
      for (let j = -size; j <= size; j++) {
        const arch =
          b === 'soft-arch'
            ? +(Math.abs(j) === 2)
            : b === 'high-arch'
              ? Math.abs(j) - 1
              : b === 'angled'
                ? -(j > 0)
                : b === 'natural'
                  ? +(j === 1)
                  : 0;
        box(
          x + d * j,
          Math.min(ey - 2, by + arch - Math.round(j * p.browTilt * 0.7)),
          1,
          b === 'thick' || (b === 'bushy' && j % 2) ? 2 : 1,
          old?mix(f.browColor,'#bfc4be',.55):tiny?mix(f.browColor,skin,.42):f.browColor,
        );
      }
      const h=Math.max(2,Math.min(5,(tiny||kid?5:old?2:grown?3:4)+Math.round(p.eyeSize*1.6)))
      if (stage === 'elder') {
        box(x + d * 2, 25, 2, 1, shadow);
        box(x + d * 3, 23, 1, 1, shadow);
        box(x-1,26,3,1,shadow);box(x+d*2,27,1,2,shadow)
        box(x-2,19,4,1,mix(skin,rim,.3))
        box(x+2*d,29,1,1,rim)
      }
      if (mood === 'sleep' || mood === 'joy') {
        box(x - 1, ey + 2, 3, 1, ink);
        box(x + d * 2, ey + (mood === 'sleep' ? 1 : 3), 1, 1, ink);
      } else {
        if(tiny||kid){oval(x,ey+2,2,2,ink);box(x-1,ey+3,3,1,x>20&&f.rightEye||f.eyeColor)}
        if(teen){box(x-2,ey,4,1,ink);box(x+2*d,ey-1,1,1,ink)}
        if(young)box(x+2*d,ey,1,1,ink)
        box(x - 1, ey, 2, h, ink);
        box(x - 1, ey + h - 2, 2, 1, mix(x>20&&f.rightEye||f.eyeColor, ink, 0.28));
        box(x - 1, ey, tiny||kid?2:1, tiny?2:1, '#fff6dc');
        if (Math.abs(p.eyeTilt) > 0.23 || p.eyeSize > 0.3)
          box(x + (d > 0 ? 1 : -2), ey - Math.round(p.eyeTilt), 1, 1, ink);
      }
    }
    const lip = mix(
        parseInt(skin.slice(1, 3), 16) < 105 ? '#cd7770' : mix(skin, ink, 0.76),
        f.lipColor,
        f.lipTint,
      ),
      mw = 2 + Math.round(p.mouthWidth),
      mx = ex - (mw >> 1),
      my = Math.min(28, chin - 2);
    const beard = !tiny&&!kid&&!teen&&hair.facialHairId;
    if (beard) {
      if (beard === 'stubble') {
        for (let i = -6; i < 7; i += 2) box(ex + i, my + 2 - Math.abs(i) / 4, 1, 1, shade);
      }
      if (beard.includes('beard')) {
        const full = beard === 'beard-full';
        oval(ex, 29, side ? 5 : 9, full ? 6 : 3, edge);
        oval(ex, 28, side ? 4 : 8, full ? 6 : 3, base);
        oval(ex, 27, 4, 2, skin);
      }
      if (beard === 'goatee') tuft(ex, 31, 4, 2, false);
      if (beard !== 'stubble') {
        box(ex - 3, my - 1, 7, 1, base);
        box(ex - 4, my, 2, 1, shade);
        box(ex + 3, my, 2, 1, shade);
      }
    }
    box(mx, my, mw, mood === 'joy' || p.lipFullness > 0.45 ? 2 : 1, lip);
    if (mood !== 'sleep') {
      for (const k of [mx - 1, mx + mw]) box(k, my + (mood === 'sad' ? 1 : -1), 1, 1, lip);
    }
    if((kid||tiny)&&mood!=='sleep'){box(mx-1,my,4,2,ink);box(mx,my,tiny?1:2,1,'#fff2dc')}
    if(old){box(mx-2,my,1,2,shadow);box(mx+mw+1,my,1,2,shadow);box(mx,31,2,1,shadow)}
    if (side) tuft(12, 19, 5, 8, false);
  }
  // Each cut has its own outline, part and fringe.
  const bangs = (widths, start = 9) =>
    widths.forEach((v, i) => {
      const x = start + i * 2;
      box(x, 14, 2, v, shade);
      box(x, 13, 2, v, base);
      box(x, 13 + (i % 2), 2, 1, i % 3 ? light : shine);
    });
  const sweep = (reverse = false) => {
    tuft(reverse ? 24 : 16, 14, 9, 5);
    tuft(reverse ? 13 : 27, 15, 5, 4);
    tuft(reverse ? 30 : 10, 18, 3, 6, false);
  };
  if (!back || /curly|afro|pompadour|quiff/.test(id)) {
    switch (id) {
      case 'buzz':
        oval(20, 15, 10, 5, edge);
        oval(20, 15, 9, 4, base);
        for (let x = 12; x < 30; x += 2) box(x, 14 + (x % 3), 1, 1, light);
        break;
      case 'fade-crop':
        tuft(20, 13, 10, 4);
        box(12, 15, 18, 2, base);
        break;
      case 'crop-side-part':
        sweep();
        box(23, 11, 2, 5, shade);
        break;
      case 'pixie':
        tuft(22, 12, 10, 5);
        bangs([8, 6, 7, 5, 6, 4, 4, 3, 4, 2]);
        break;
      case 'quiff':
        tuft(25, 10, 8, 6);
        tuft(17, 12, 7, 5);
        tuft(11, 16, 3, 5);
        break;
      case 'pompadour':
        tuft(22, 10, 13, 7);
        tuft(27, 10, 9, 6);
        box(18, 10, 12, 1, light);
        break;
      case 'slick-back':
        tuft(18, 13, 12, 5);
        for (let i = 0; i < 4; i++) box(9 + i, 13 + i, 9, 1, light);
        break;
      case 'curly-crop':
      case 'curly-top': {
        const big = id === 'curly-top';
        if (big) for (let i = 0; i < 4; i++) tuft(11 + i * 6, 10 - (i % 2), 5, 5);
        for (let i = 0; i < 6; i++) tuft(10 + i * 4, 15 + (i % 3) - 1, big ? 4 : 3, big ? 5 : 3);
        break;
      }
      case 'bob-bangs':
        bangs([10, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 10]);
        break;
      case 'bob-chin':
        sweep(true);
        break;
      case 'long-straight':
        tuft(14, 15, 7, 6);
        tuft(27, 14, 6, 5);
        both((d) => tuft(21 - 11 * d, 27, 2, 11));
        break;
      case 'waves-shoulder':
        sweep();
        tuft(11, 24, 3, 4);
        break;
      case 'waves-long':
        tuft(16, 12, 10, 6);
        tuft(26, 15, 6, 5);
        both((d) => tuft(20 - d * 12, 32, 4, 5));
        break;
      case 'layered-shoulder':
        bangs([10, 9, 7, 6, 5, 4, 3, 4, 5, 7, 9, 10]);
        break;
      case 'wolf-cut':
        tuft(19, 12, 11, 5);
        bangs([10, 9, 6, 8, 6, 5, 7, 4, 6, 5, 8, 9]);
        both((d) => tuft(20 - 12 * d, 20, 3, 5));
        break;
      case 'box-braids':
      case 'locs-medium':
        for (let i = 0; i < 6; i++)
          tuft(10 + i * 4, 14, 3, 4 + (id === 'box-braids' ? i % 2 : Math.abs(i - 2)));
        break;
      case 'braids-twin':
        tuft(14, 14, 7, 5);
        tuft(27, 14, 6, 5);
        box(20, 10, 1, 5, shade);
        break;
      case 'ponytail-low':
        sweep(true);
        break;
      case 'ponytail-high':
        bangs([9, 7, 6, 5, 4, 4, 4, 4, 4, 4, 5, 6]);
        break;
      case 'bun-top':
        sweep();
        break;
      case 'bun-messy':
        bangs([11, 6, 7, 4, 5, 3, 6, 5, 4, 6, 8, 11]);
        break;
      case 'space-buns':
        bangs([10, 5, 5, 5, 6, 5, 5, 6, 5, 5, 5, 10]);
        break;
      case 'twin-tails':
        bangs([7, 6, 5, 4, 6, 7, 7, 6, 5, 4, 5, 7]);
        break;
      case 'afro-coily':
        for (let i = 0; i < 5; i++) tuft(10 + 5 * i, 14, 4, 4);
        break;
      case 'afro-puffs':
      case 'man-bun':
        tuft(20, 13, 10, 4);
        break;
    }
  } else {
    for (let i = -2; i <= 2; i++) box(19 + i * 3, 14 + i * i * 0.5, 3, 1, light);
    if (id === 'pixie') both((d) => tuft(20 - d * 10, 20, 3, 6));
    if (id === 'crop-side-part') tuft(24, 16, 8, 4);
    if (id === 'slick-back') for (let i = 0; i < 4; i++) box(13, 16 + 2 * i, 14, 1, shade);
    if (id === 'fade-crop') tuft(20, 14, 11, 6);
    if (id === 'buzz') for (let i = 0; i < 12; i++) box(13 + i, 17 + (i % 4), 1, 1, light);
    if (id === 'bob-bangs') for (let x = 10; x < 33; x += 4) box(x, 21, 1, 10, base);
    if (id === 'braids-twin') box(20, 12, 1, 16, shade);
    if (!hat) tail();
  }
  if(!hat&&tiny){
    tuft(16,top,4,3);tuft(19,top-2,3,2)
    if(!back){box(9,17,5,2,'#ee875e');box(10,17,2,1,'#ffe9a7')}
  }else if(!hat&&kid){
    tuft(23,top-1,3,2);box(25,top-3,3,1,edge)
    if(!back){box(11,17,2,2,base);box(12,18,1,2,shade)}
  }else if(!hat&&teen&&!back&&!buzz){
    tuft(14,top,5,4);tuft(18,top-2,4,3);tuft(12,top+4,4,3)
    box(9,top+10,1,3,shade)
    box(9,25,2,2,'#ffd472')
    for(let i=0;i<5;i++){box(11+i,15+i,2,3,shade);box(11+i,15+i,1,2,light)}
  }else if(young&&!hat&&!buzz&&!/braid|afro|bun|pigtail|ponytail|curly|locs/.test(id)){
    tuft(24,top,6,3);tuft(18,top-1,4,3)
    if(!back){tuft(29,14,4,4);box(30,18,2,4,base);box(30,18,1,3,light)}
  }else if(old){
    both(d=>{const x=20-10*d;box(x,17,2,6,'#d7d4cb');box(x+d,17,1,5,shine);box(x-d,19,1,3,shade)})
  }
  if (hat) {
    g.clearRect(0, 0, 40, 6);
    const c = hat.color,
      k = hat.accessoryId;
    oval(20, 13, 14, 7, ink);
    oval(20, 13, 13, 6, c);
    box(8, 14, 25, 3, mix(c, ink, 0.3));
    if (/beanie/.test(k)) tuft(20, 6, 3, 3);
    else if (/cap/.test(k)) box(19, 16, 18, 2, c);
    else if (/beret/.test(k)) oval(14, 12, 10, 5, c);
    else {
      box(3, 17, 35, 2, ink);
      box(4, 16, 33, 2, c);
    }
  }
}
