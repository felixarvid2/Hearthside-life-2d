import {picture} from './screens'
export function petSprite(g, pet, x, y, t, days, look='') {
  const [breed,body,ears,tail,mark,clothes]=look.split(' ')
  g.save();
  g.translate(Math.round(x), Math.round(y));
  const cat = pet.species === 'cat',
    k = (cat ? 0.86 : 1) * (days < 4 ? 0.76 : 1);
  g.scale(k*(body==='●'?1.2:1), k*(body==='▮'?1.18:1));
  const ink = '#482538',
    coat = pet.coat,
    cream = days > 56 ? '#ddd7c3' : '#ffebc5';
  const box = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  const patch = (x, y, w, h, c) => {
    box(x + 1, y, w - 2, h, ink);
    box(x, y + 1, w, h - 2, ink);
    box(x + 1, y + 1, w - 2, h - 2, c);
  };
  const step = t ? Math.round(Math.sin(t * 7)) : 0;
  patch(-12, (tail==='↝'?-8:-12) + step, tail==='↝'?8:4, tail==='↝'?4:8, coat);
  patch(-10, -9, 5, 4, coat);
  for (const i of [-6, 3]) patch(i, -5, 5, 6 + (i > 0 ? step : -step), cream);
  patch(-8, -11, 16, 9, coat);
  patch(0, -10, 8, 7, cream);
  box(0, -9, 10, 2, '#ce4850');
  box(6, -8, 2, 2, '#ffca41');
  g.translate(0, step);
  patch(-2, -19, 14, 12, coat);
  if (ears?ears==='▲':cat)
    for (let i = 0; i < 5; i++) {
      box(-2, -22 + i, i + 1, 1, ink);
      box(11 - i, -22 + i, i + 1, 1, ink);
    }
  else {
    patch(-5, -19, 5, 9, ink);
    patch(10, -19, 4, 8, ink);
  }
  if(mark){patch(-7,-10,6,6,mark==='●'?ink:mark==='◆'?cream:'#cc6651')}
  if(clothes==='🧣'){box(-1,-9,12,3,'#4acbab');box(0,-8,4,6,'#428397')}
  if(clothes==='🎀'){patch(1,-21,5,5,'#eb8087');patch(6,-21,5,5,'#ed5665')}
  if(breed==='Tabby'||breed==='Collie')for(let i=0;i<3;i++)box(i*3,-18,2,2,ink)
  box(4, -18, 3, 7, cream);
  box(2, -13, 8, 4, cream);
  for (const i of [1, 9]) {
    box(i, -15, 2, 3, ink);
    box(i, -15, 1, 1, 'white');
  }
  box(5, -12, 2, 1, ink);
  if (!cat && pet.bond > 25) box(5, -10, 2, 2, '#f6796e');
  g.restore();
}
export function activity(g, id, t, p) {
  const beat = Math.round(2 * Math.sin(t * 6));
  const box = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  const ink = '#4c2b36',
    skin = p.appearance.skin;
  const hand = (x, y) => {
    box(x - 1, y - 1, 5, 5, ink);
    box(x, y, 3, 3, skin);
  };
  if (id === 'freelanceWork') {
    const job = p.career?.careerId;
    if (job === 'photo' && p.career.project?.step===1) {
      box(-7,-22,14,9,ink);
      box(-5,-24,5,3,ink);
      box(2,-21,4,2,beat===2?'#fffbd0':'#b2dae6');
      box(-3,-20,6,6,'#95c5ce');
      box(-2,-19,4,4,'#254257');
      hand(-9,-17); hand(6,-16);
    } else {
      box(-9,-9,21,3,ink);
      box(-8,-10,19,2,'#b4d9d4');
      hand(-6,-13+beat);hand(4,-13-beat);
      box(-5,-18,18,11,ink);
      const page = {illustrator:'art',photo:'art',coder:'code',translator:'book',blog:'article',composer:'mix',editor:'edit',assistant:'jobs'}[job] || 'research';
      g.drawImage(picture(page, Math.floor(t * 6)), -4, -17, 16, 9);
    }
  } else if (/read|book|homework/i.test(id)) {
    box(-8, -16, 16, 10, '#784543');
    box(-7, -15, 14, 8, '#f9d782');
    box(0, -15, 1, 8, '#ab6852');
    hand(-9, -12);
    hand(7, -12);
  } else if (/eat|drink|cook|bake|meal/i.test(id)) {
    box(-6, -11, 15, 4, ink);
    box(-5, -11, 13, 3, '#fffada');
    box(-3, -13, 9, 3, '#e47838');
    box(6, -19 + beat, 1, 7, ink);
    box(5, -20 + beat, 3, 3, '#fffada');
    hand(5, -16 + beat);
  } else if (/hug|kiss|embrace/i.test(id)) {
    hand(10, -18 + beat);
    hand(12, -10 + beat);
  } else if (/chat|talk|joke|greet|social/i.test(id)) hand(10, -16 + beat);
  else if (/sleep|nap/i.test(id)) {
    for (let i = 0; i < 3; i++) {
      const y = -30 - i * 4 + beat;
      box(12 + i * 4, y, 3, 1, ink);
      box(13 + i * 4, y + 1, 1, 1, ink);
      box(12 + i * 4, y + 2, 3, 1, ink);
    }
  }
}
