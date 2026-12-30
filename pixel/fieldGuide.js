import { fieldGuide, biomes } from '../src/world/wildcards';
// 18 by 18 stamps shared by album pages, cards and the puppet stage.
// The drawing remains at integer pixels even with one-frame expressions.
export function creature(c, i, x = 0, y = 0, t = 0) {
  const a = fieldGuide[i];
  if (!a) return;
  const fur = a[6],
    light = a[7],
    ink = '#392638',
    milk = '#fff5d8',
    rose = '#ff8d8a';
  c.save();
  c.translate(Math.round(x) + 8, Math.round(y) + 8);
  const b = (x, y, w, h, col = ink) => {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  };
  const p = (x, y, col) => b(x, y, 1, 1, col);
  const m = (fn) => {
    fn(-1);
    fn(1);
  };
  const blob = (x, y, w, h, col) => {
    for (let j = -h; j <= h; j++) {
      const n = Math.floor(Math.sqrt(1 - (j * j) / (h * h)) * w + 0.35);
      b(x - n, y + j, n * 2 + 1, 1, col);
    }
  };
  const oval = (x, y, w, h, col) => {
    blob(x, y, w, h, ink);
    if (w > 1 && h > 1) blob(x, y, w - 1, h - 1, col);
  };
  const eyes = (w = 3, y = 0, glint = milk) =>
    m((d) => {
      const blink = t && (Math.floor(t * 4) + i) % 16 === 0;
      b(w * d, y, 1, blink ? 1 : 2, ink);
      if (!blink) p(w * d, y - 1, glint);
    });
  const tooth = (x, y) => {
    b(x - 1, y, 3, 1);
    p(x, y + 1);
    p(x, y + 2, rose);
  };
  const lift = Math.round(Math.sin(t * 7));
  const whiskers = () =>
    m((d) => {
      b(d < 0 ? -8 : 5, 3, 4, 1);
      b(d < 0 ? -7 : 5, 5, 3, 1);
    });
  const ears = (h = 6) =>
    m((d) => {
      for (let n = 0; n < 5; n++) {
        const off = d * (5 - (n === 4 ? 1 : 0));
        const w = Math.min(3, Math.floor(n / 2) + 1);
        b(off - w, -h + n, 2 * w + 1, 1);
        if (n > 0) b(off - w + 1, -h + n, 2 * w - 1, 1, n > 2 ? light : fur);
      }
    });
  const round = () =>
    m((d) => {
      oval(d * 5, -3 + lift, 3, 3, fur);
      blob(d * 5, -3 + lift, 1, 1, light);
    });
  if ([0, 18, 19, 26, 29].includes(i)) {
    ears(i === 18 ? 5 : 7);
    if (i === 19)
      m((d) => {
        p(d * 6, -8);
        p(d * 6, -7);
      });
    oval(0, 1, 7, 6, fur);
    if (i === 26) {
      m((d) => {
        b(d * 3 - 1, 0, 3, 2, '#fee97c');
        p(d * 3, 0);
      });
      whiskers();
      p(0, 3, light);
      p(0, 4);
    } else {
      m((d) => {
        blob(d * 3, 3, 3, 2, light);
        b(d * 5, 2, 1, 2, light);
      });
      if (i === 29) {
        m((d) => {
          b(d < 0 ? -5 : 2, -1, 4, 1);
          p(d * 2, 0);
        });
        b(-1, -3, 3, 6, light);
      }
      if (i === 19)
        m((d) => {
          p(d * 5, -2);
          p(d * 2, -3);
          p(d * 4, 2);
        });
      if (i === 18) blob(0, 4, 4, 2, milk);
      eyes(3, i === 29 ? 1 : 0);
      tooth(0, 3);
    }
  } else if (i === 1) {
    oval(0, 2, 8, 5, fur);
    m((d) => {
      oval(d * 4, -2, 3, 4, fur);
      blob(d * 4, -2, 2, 2, milk);
    });
    eyes(4, -2);
    blob(0, 4, 5, 2, light);
    b(-3, 4, 7, 1);
    m((d) => {
      p(d * 4, 3);
      p(d, 1);
      p(d * 5, 2, rose);
    });
  } else if (i === 2) {
    m((d) => {
      p(2 * d, -6);
      p(d, -5);
      p(3 * d, -6);
      const gap = lift;
      oval(d * 5, -2 + gap, 4, 4, fur);
      oval(d * 4, 4 - gap, 3, 3, light);
      blob(d * 5, -3 + gap, 2, 1, light);
      p(4 * d, 4 - gap, fur);
      p(5 * d, 4 - gap, fur);
    });
    b(-1, -3, 3, 8);
    p(0, 5);
    b(-1, -3, 3, 1, milk);
    p(0, -3);
  } else if ([3, 6, 7, 27].includes(i)) {
    if (i === 6) {
      oval(-4, -2, 4, 6, fur);
      oval(-3, -4, 2, 2, light);
      ears(5);
    } else round();
    oval(i === 6 ? 1 : 0, 1, 6, 6, fur);
    if (i === 7)
      m((d) => {
        blob(d * 2, -1, 1, 4, ink);
        blob(d * 5, 2, 1, 2, light);
      });
    if (i === 27) blob(0, 5, 4, 3, light);
    blob(0, 3, 3, 2, light);
    eyes(i === 7 ? 4 : 3);
    tooth(0, 2);
    if (i === 6) b(-1, 4, 2, 2, milk);
  } else if ([4, 15, 17, 22].includes(i)) {
    if (i !== 22) {
      const tail = lift;
      for (let j = 0; j < 4; j++) b(5 + j, 1 - j + tail, 1, 2 * j + 1, j === 3 ? ink : fur);
      for (let j = 0; j < 4; j++) b(-3 + j, -3 - j, 1, j + 2, j === 3 ? ink : fur);
    } else
      m((d) => {
        oval(d * 6, 4 + lift, 2, 3, fur);
      });
    oval(i === 22 ? 0 : -1, 1, 6, 5, fur);
    blob(-1, 3, 4, 1, light);
    if (i === 17) {
      b(-1, -3, 2, 9, milk);
      b(3, -1, 1, 5, milk);
      b(-8, 2, 2, 1);
      p(-4, -1, milk);
      p(-4, 0);
      p(-4, 1);
    } else if (i === 22) {
      eyes();
      p(0, 3);
      whiskers();
    } else {
      if (i === 4) {
        b(-8, 2, 4, 2, fur);
        b(-8, 4, 3, 1);
        p(-8, 3);
      }
      if (i === 15) {
        b(-5, 2, 6, 2);
        for (let n = 0; n < 3; n++) p(n * 2 - 5, 2, milk);
      }
      b(-4, -1, 1, 2);
      p(-4, -2, milk);
      b(0, 2, 2, 1, ink);
    }
  } else if ([5, 12, 20, 21].includes(i)) {
    m((d) => {
      oval(5 * d, -2, 3, 2, fur);
      if (i !== 12) {
        b(d * 4, -7, 1, 7);
        b(d > 0 ? 4 : -6, -5, 3, 1);
        b(6 * d, -7, 1, 3);
        if (i === 5) {
          b(d > 0 ? 4 : -8, -6, 5, 2);
          b(d > 0 ? 5 : -7, -6, 3, 1, light);
          p(d * 8, -7);
        }
        if (i === 21) {
          b(4 * d, -7, 1, 3, light);
          b(6 * d, -5, 1, 3, light);
        }
      } else {
        b(d * 3, -6, 1, 4);
        b(d * 3, -5, 1, 3, light);
      }
    });
    oval(0, 1, 5, 6, fur);
    if (i === 12) {
      blob(-1, -4, 3, 2, ink);
      b(0, -3, 1, 6, light);
    }
    if (i === 21) b(-1, 6, 3, 2, ink);
    oval(0, 4, i === 5 ? 5 : 3, i === 21 ? 2 : 3, light);
    m((d) => p(d * 2, 4));
    eyes();
    if (i === 20) blob(0, 4, 2, 1, '#da473c');
  } else if (i === 8) {
    for (let k = 0; k < 8; k++) {
      const a = k * 0.82 + 3,
        bx = Math.round(Math.cos(a) * 6),
        by = Math.round(Math.sin(a) * 5) - 1;
      oval(bx, by, 2, 2, fur);
    }
    oval(0, 1, 6, 5, light);
    eyes();
    tooth(0, 2);
  } else if (i === 9) {
    m((d) => {
      oval(d * 3, -3 + lift, 2, 5, fur);
      b(d * 3, -6 + lift, 1, 5, light);
    });
    oval(0, 3, 6, 5, fur);
    eyes(3, 2);
    p(0, 4, rose);
    b(-1, 5, 3, 1);
    b(-1, 6, 2, 1, milk);
  } else if ([10, 11, 28].includes(i)) {
    m((d) => {
      if (i !== 11) oval(d * 5, -1 - lift, 3, 4, light);
      b(d * 2, -6, 1, 3);
      p(d * 3, -7);
      for (let k = 0; k < 3; k++) p(d * (i === 11 ? 7 : 4), k * 2 + 1);
    });
    if (i === 11) {
      oval(0, -3, 4, 3, ink);
      m((d) => {
        p(d * 2, -4, milk);
        oval(d * 3, 2, 3, 5, fur);
        b(d * 3, 2, 1, 2);
        p(d * 4, 0);
      });
    } else {
      oval(0, 2, 4, 6, fur);
      b(-3, 1, 7, 2);
      if (i === 10) b(-2, 5, 5, 2);
      else {
        blob(0, 5, 2 + lift, 2, light);
        p(0, 4, milk);
      }
      eyes(2, -2);
    }
  } else if (i === 13 || i === 23) {
    oval(0, 0, 6, 7, fur);
    if (i === 23) m((d) => blob(d * 2, 1, 3, 4, light));
    else {
      b(-2, -7, 3, 2, fur);
      p(1, -8);
    }
    eyes(3, -1);
    oval(0, 3, i === 13 ? 5 : 3, 2, i === 13 ? light : '#ec7540');
    b(-2, 3, 5, 1);
    if (i === 23) p(0, 4, '#ffb73c');
  } else if (i === 14) {
    for (let j = -3; j <= 3; j += 2) oval(2 * j, 4 + (j < 0 ? lift : -lift), 2, 3, fur);
    oval(0, -1, 6, 6, fur);
    eyes(3, 0);
    oval(0, 3, 2, 2, light);
    p(0, 3);
    m((d) => p(4 * d, 3, rose));
  } else if (i === 16) {
    m((d) => {
      oval(d * 6, -3 + lift, 2, 3, fur);
      b(6 * d, -5 + lift, 1, 2);
      oval(d * 3, -2, 2, 2, light);
      for (let j = 0; j < 3; j++) b(d > 0 ? 5 : -7, 2 * j + 2, 3, 1);
    });
    oval(0, 2, 6, 4, fur);
    eyes(3, -2);
    b(-2, 4, 5, 1);
  } else if (i === 24) {
    ears(6);
    oval(0, 0, 7, 7, fur);
    m((d) => {
      oval(d * 3, -1, 3, 3, light);
      blob(d * 3, -1, 1, 2, ink);
    });
    eyes(3, -1);
    b(-1, 2, 3, 1, '#ffbb43');
    p(0, 3);
    m((d) => p(d * 2, 5, light));
  } else if (i === 25) {
    m((d) => {
      for (let j = 0; j < 7; j++) {
        const h = Math.round(4 + Math.sin(j * 0.5) * 3);
        const top = -1 - Math.floor(j * 0.65) + lift;
        b((j + 2) * d, top, 1, h);
        b((j + 2) * d, top + 1, 1, h - 2, fur);
      }
      b(d * 2, -4, 1, 4);
    });
    oval(0, 1, 4, 4, light);
    eyes(2, 0);
    m((d) => p(d, 4, milk));
  }
  c.restore();
}
export function tradingCard(i, known = true) {
  const a = fieldGuide[i],
    card = document.createElement('canvas');
  card.width = 24;
  card.height = 30;
  const c = card.getContext('2d');
  const [, , border, field] = biomes[a[2]];
  c.fillStyle = known ? border : '#90624a';
  c.fillRect(1, 0, 22, 30);
  c.fillRect(0, 1, 24, 28);
  c.fillStyle = known ? field : '#c1a17f';
  c.fillRect(2, 2, 20, 26);
  c.fillStyle = known ? '#fff5cd' : '#edc9a6';
  c.fillRect(2, 22, 20, 6);
  if (known) {
    creature(c, i, 3, 3);
    for (let j = 0; j < 3; j++) {
      c.fillStyle = ['#2178a4', '#307f55', '#bd4949'][j];
      c.fillRect(3 + j * 6, 25 - Math.floor(a[j + 3] * 0.28), 5, 1 + Math.floor(a[j + 3] * 0.28));
    }
  } else {
    c.fillStyle = '#885c50';
    c.fillRect(9, 8, 6, 2);
    c.fillRect(14, 9, 2, 4);
    c.fillRect(11, 12, 4, 2);
    c.fillRect(11, 12, 2, 4);
    c.fillRect(11, 18, 2, 2);
  }
  return card;
}
