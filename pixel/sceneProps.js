// Crisp, integer-aligned miniature props shared by live view and the animation viewer.
const ink = '#442538',
  wood = '#c37943',
  gold = '#ffd357',
  paper = '#fff3d4',
  ice = '#a5e5ee',
  blue = '#4184ac',
  red = '#e35649',
  leaf = '#559951',
  mint = '#bde67b';
export function propArt(g, c, paint = red) {
  const { prop: p, verb: v, s, beat: b, e, u, x, y, l, h, scene: i } = c;
  const rect = (a, d, w, t, color) => {
    g.fillStyle = color;
    g.fillRect(Math.round(a), Math.round(d), Math.round(w), Math.round(t));
  };
  const block = (a, d, w, t, col) => {
    rect(a - 1, d - 1, w + 2, t + 2, ink);
    rect(a, d, w, t, col);
  };
  const dot = (a, d, col) => rect(a, d, 2, 2, col);
  const disk = (a, d, r, col) => {
    for (let j = -r; j <= r; j++) {
      const k = Math.round(Math.sqrt(r * r - j * j));
      rect(a - k, d + j, 2 * k + 1, 1, col);
    }
  };
  const ball = (a, d, r, col) => {
    disk(a, d, r + 1, ink);
    disk(a, d, r, col);
    dot(a - 1, d - r + 1, paper);
  };
  const line = (a, d, j, k, col, width = 1) => {
    const n = Math.max(Math.abs(j - a), Math.abs(k - d), 1);
    for (let z = 0; z <= n; z++) rect(a + ((j - a) * z) / n, d + ((k - d) * z) / n, width, width, col);
  };
  const mid = (x + l) * 0.5,
    high = (y + h) * 0.5;
  if (
    [
      'offer',
      'take',
      'pinch',
      'place',
      'shake',
      'lift',
      'steady',
      'pass',
      'carry',
      'hold',
      'raise',
      'lower',
      'close',
      'twist',
      'inspect',
      'catch',
      'warm',
      'compare',
      'unwrap',
      'spread',
      'fold',
      'read',
      'write',
      'clasp',
      'sniff',
      'turn',
      'pour',
    ].includes(v)
  )
    g.translate(Math.round(mid), Math.round(high));
  else g.translate(Math.round(x), Math.round(y));
  if (v === 'fade') g.globalAlpha *= 1 - u;
  if (p === 'ears' || v === 'ears') {
    rect(-2, -5, 2, 6, paper);
    rect(2, -5, 2, 6, paper);
  }
  if (v === 'blow' || v === 'puff') {
    for (let j = 0; j < 3; j++) rect(3 + u * 12, -6 + j * 2 + b, 3, 1, paper);
  }
  if (v === 'cry' || v === 'giggle' || v === 'pant' || v === 'gasp')
    for (let j = 0; j < 3; j++) rect(7 + j * 3, -12 + Math.abs(j - 1) * 3 - 2 * s, 1, 3, gold);
  if (v === 'drum' || v === 'hammer' || v === 'stamp')
    if (Math.abs(b) < 0.35) {
      dot(-2, 1, paper);
      dot(4, 1, gold);
    }
  switch (p) {
    case 'chair':
    case 'seat':
    case 'bench':
    case 'table':
      if (c.realSeat) return;
      for (const a of [-4, 6]) block(a, 4, 2, 7, wood);
      if (p === 'chair') block(6, -6, 2, 11, wood);
      block(-6, 2, p === 'table' ? 21 : 15, 3, wood);
      rect(-6, 2, 14, 1, gold);
      break;
    case 'crate':
    case 'box':
    case 'gift':
    case 'block':
    case 'case':
    case 'bag':
    case 'bags':
    case 'basket':
    case 'till': {
      const gift = p === 'gift',
        bag = ['bag', 'bags', 'basket', 'case'].includes(p);
      const w = p === 'block' ? 4 : p === 'bag' ? 8 : 12;
      if (bag) {
        block(-3, -8, 6, 6, wood);
        rect(-2, -7, 4, 5, paper);
      }
      block(-w / 2, -5, w, 9, gift ? paint : p === 'till' ? blue : wood);
      rect(-w / 2, -5, w, 2, gift ? gold : '#f4b65b');
      rect(-w / 2 + 1, 2, w - 2, 1, '#6f3c35');
      if (gift) {
        rect(-1, -5, 2, 9, gold);
        const a = v === 'unwrap' ? s * 9 : 0;
        block(-7, -6 - a, 14, 2, paint);
        rect(-1, -8 - a, 2, 5, gold);
        for (const j of [-3, 2]) block(j, -9 - a, 2, 2, gold);
        if (a > 3) ball(0, -6, 2, mint);
      }
      if (p === 'bags') block(-17, -2, 7, 9, '#db924e');
      if (p === 'till') block(2, -9, 6, 4, mint);
      break;
    }
    case 'cake':
    case 'light': {
      block(-10, 1, 21, 3, paper);
      block(-8, -5, 17, 6, '#ef9174');
      rect(-8, -5, 17, 2, paper);
      for (const j of [-5, 0, 5]) {
        rect(j, -9, 1, 4, blue);
        const on =
          c.lit ??
          (v === 'light' ? u > (j + 5) / 16 : !(v === 'blow' || v === 'puff') || u < 0.42 + j * 0.02);
        if (on) {
          rect(j - 1, -12, 3, 3, red);
          rect(j, -13 + (j ? b : e), 1, 4, gold);
        } else dot(j + b, -10 - u * 5, ice);
      }
      break;
    }
    case 'glass':
    case 'cup':
    case 'jug':
    case 'pot':
    case 'can':
    case 'bucket':
      block(2, -3, 4, 4, wood);
      block(-4, -5, 8, 7, p === 'glass' ? ice : blue);
      rect(-4, -5, 8, 2, paper);
      if (v === 'pour' || p === 'can')
        for (let j = 0; j < 5; j++) dot(5 + j, -4 + j * j * 0.4 + e, p === 'jug' ? paper : ice);
      else if (p !== 'glass') for (let j = 0; j < 3; j++) dot(-3 + j * 2 + b, -9 - j * 2 - u * 3, paper);
      break;
    case 'plate':
    case 'bread':
    case 'soil':
    case 'puddle':
      if (p === 'puddle') {
        rect(-7 * s, 8, 15 * s, 2, ice);
        rect(-3 * s, 7, 8 * s, 1, blue);
        break;
      }
      block(-7, 0, 14, 2, paper);
      rect(-4, 2, 8, 1, blue);
      if (p === 'bread') {
        block(-5, -4, 10, 4, wood);
        for (let j = -4; j <= 3; j += 3) rect(j, -4, 2, 2, gold);
      }
      if (v === 'stack') for (let j = 0; j < 3; j++) rect(-6, -2 - j * 2, 12, 1, paper);
      if (p === 'soil') for (let j = 0; j < 6; j++) dot(j * 1.5, j * u * 2, wood);
      break;
    case 'photo':
    case 'card':
    case 'news':
    case 'book':
    case 'books':
    case 'page':
    case 'paper':
    case 'ticket':
    case 'letter':
    case 'receipt':
    case 'plan':
    case 'vote':
    case 'score':
      block(-6, -5, 12, 9, paper);
      rect(-5, -4, 10, 2, p === 'plan' ? blue : red);
      if (p === 'photo') {
        rect(-5, -4, 10, 6, ice);
        disk(-1, -1, 2, leaf);
        dot(3, -4, gold);
      } else {
        for (let j = 0; j < 3; j++) rect(-5, -1 + j * 2, 5 + j * 2, 1, wood);
        if (p.startsWith('book')) rect(0, -5, 1, 9, ink);
        if (v === 'write' || v === 'trace') line(3 + b * 4, -1, 8 + b * 4, -8, gold, 2);
      }
      break;
    case 'sign':
    case 'clock':
    case 'mail':
    case 'window':
    case 'blind':
    case 'curtain':
    case 'door':
    case 'gate':
    case 'ramp':
    case 'awning':
      block(0, -13, 15, 22, wood);
      rect(1, -12, 13, 19, p === 'window' && u > 0.55 ? ink : ice);
      rect(7, -12, 1, 19, wood);
      rect(1, -4, 13, 1, wood);
      if (['curtain', 'gate', 'door'].includes(p)) {
        rect(0, -13, 15 - 11 * s, 22, red);
        dot(11 - 10 * s, -2, gold);
      } else if (['sign', 'clock', 'mail'].includes(p)) {
        block(-1, -10, 17, 14, paper);
        rect(0, -9, 15, 3, red);
        rect(2, -4, 10, 2, leaf);
        dot(6, 0, gold);
      } else for (let j = 0; j < 5; j++) rect(j * 3, -13, 3, 4 + 12 * s, j % 2 ? paper : red);
      break;
    case 'bow':
    case 'heart':
    case 'badge':
    case 'coin':
    case 'wheel':
    case 'rattle':
    case 'ball':
    case 'watch':
    case 'tag':
    case 'stone':
    case 'apple':
    case 'pinwheel': {
      const a = v === 'roll' ? u * 18 : 0,
        d = p === 'ball' ? 6 - 12 * Math.abs(b) : 0;
      if (p === 'rattle' || p === 'pinwheel') rect(a, -6, 2, 8, wood);
      ball(
        a,
        p === 'rattle' ? -6 : d,
        p === 'stone' ? 2 : 4,
        p === 'wheel' ? blue : ['heart', 'apple', 'bow'].includes(p) ? red : gold,
      );
      if (p === 'wheel' || p === 'pinwheel') {
        line(-4 * b, -4 * Math.cos(u * 6), 4 * b, 4 * Math.cos(u * 6), paper, 2);
        dot(0, 0, red);
      }
      if (p === 'bow' || p === 'heart') {
        disk(-3, -3, 2, red);
        disk(3, -3, 2, red);
      }
      break;
    }
    case 'engine':
    case 'lever':
      block(-8, -5, 15, 7, paint);
      block(-7, -9, 6, 6, paint);
      rect(-6, -8, 4, 4, ice);
      block(4, -8, 2, 4, ink);
      rect(-8, -2, 15, 1, gold);
      for (const j of [-5, 4]) {
        ball(j, 3, 2, ink);
        dot(j + b, 2, gold);
      }
      dot(6 + b, -11 - 4 * s, paper);
      break;
    case 'camera':
    case 'scope':
      block(-7, -5, 14, 8, ink);
      ball(0, -1, 3, blue);
      rect(-4, -7, 4, 2, gold);
      if (s > 0.94) disk(6, -6, 3, paper);
      break;
    case 'sock':
    case 'shoe':
    case 'boots':
    case 'glove':
    case 'scarf':
    case 'coat':
    case 'blanket':
    case 'shirt':
    case 'cloth':
    case 'hanger':
    case 'cap':
    case 'helmet':
    case 'sleeve':
      if (p === 'cap' || p === 'helmet') {
        disk(0, 0, 5, blue);
        block(-5, 0, 13, 2, gold);
        break;
      }
      if (p === 'shoe' || p === 'boots') {
        block(0, 1, 4, 5, red);
        block(0, 6, 7, 3, ink);
        break;
      }
      if (p === 'hanger' || p === 'shirt') {
        line(-7, 0, 0, -6, wood, 2);
        line(7, 0, 0, -6, wood, 2);
        rect(0, -9, 1, 5, ink);
      }
      block(-5, 0, 10, 8 + s * 3, p === 'cloth' ? ice : paint);
      rect(-5, 5, 10, 2, paper);
      rect(-7, 0, 14, 3, p === 'scarf' ? gold : paint);
      break;
    case 'key':
    case 'bolt':
    case 'tool':
    case 'ruler':
    case 'pencil':
    case 'brush':
    case 'hammer':
    case 'post':
    case 'cue':
    case 'chalk':
    case 'hook':
    case 'mop':
      line(-2, 4, 5, -8, ink, 3);
      line(-1, 4, 6, -8, p === 'tool' ? ice : gold, 1);
      if (p === 'key') {
        ball(5, -6, 2, gold);
        rect(-1, 1, 4, 1, gold);
      }
      if (p === 'brush') dot(-2, 5, paint);
      if (p === 'mop') {
        line(-2, 2, -6, 12, wood, 2);
        rect(-12, 10, 13, 3, ice);
      }
      break;
    case 'flag':
    case 'banner':
    case 'garland':
    case 'net':
    case 'rope':
    case 'rail':
    case 'track':
    case 'branch':
      line(-11, 0, 13, -2, wood, 2);
      if (p === 'flag') {
        rect(-8, -13, 2, 16, wood);
        rect(-6, -12, 9, 6, red);
        break;
      }
      if (['garland', 'banner'].includes(p))
        for (let j = -2; j < 3; j++) rect(j * 5, -1, 4, 5 + Math.cos(j + b), [gold, ice, red][(j + 3) % 3]);
      else if (p === 'track' || p === 'net') for (let j = -2; j <= 2; j++) rect(j * 4, -3, 2, 7, ink);
      break;
    case 'flower':
    case 'leaf':
    case 'weed':
    case 'carrot':
    case 'reed':
      plant(g, 0, 3, p === 'leaf' ? s : 1, p === 'carrot' ? gold : paint);
      break;
    case 'umbrella':
    case 'shade':
      rect(0, -20, 2, 23, wood);
      for (let j = -15; j <= 15; j++)
        rect(j, -22 + Math.round((j * j) / 42), 1, 4, Math.abs(j) < 6 ? paper : red);
      break;
    case 'bike':
    case 'cart':
    case 'pram': {
      const dy = 6 - y - 10;
      for (const a of [-17, 3]) {
        disk(a, dy, 6, ink);
        disk(a, dy, 4, ice);
        line(a, dy, a + 4 * b, dy + 4 * Math.cos(u * 6), blue);
      }
      line(-17, dy, -2, dy - 9, paint, 2);
      line(-2, dy - 9, 3, dy, paint, 2);
      line(-17, dy, -3, dy, red, 2);
      if (p !== 'bike') block(-18, dy - 13, 18, 8, wood);
      break;
    }
    case 'boat':
    case 'wake':
      block(-11, -3, 23, 6, red);
      rect(-7, -9, 13, 6, paper);
      rect(-5, -8, 8, 3, blue);
      for (let j = 0; j < 3; j++) rect(-14 + b * 4 + j * 5, 4 + j, 8, 1, ice);
      break;
    case 'lamp':
    case 'lantern':
    case 'sun':
    case 'stars':
    case 'moon':
    case 'shine':
      ball(0, -4, 4, gold);
      if (p === 'lantern') block(-4, -10, 8, 2, ink);
      for (let j = 0; j < 4; j++)
        dot(Math.cos(j * 1.57) * (6 + s * 3), -4 + Math.sin(j * 1.57) * (6 + s * 3), gold);
      break;
    case 'chess':
    case 'knight':
      chess(g, 0, 0, Math.floor(u * 8));
      break;
    case 'water':
    case 'foam':
    case 'snow':
    case 'rain':
    case 'cloud':
    case 'seed':
    case 'crumb':
    case 'prints':
    case 'snowprints':
      for (let j = 0; j < 7; j++)
        rect(
          j * 3 - 9 + b,
          -12 + ((u * 20 + j * 11) % 20),
          p === 'cloud' ? 6 : 2,
          p === 'rain' ? 5 : 2,
          ['seed', 'crumb'].includes(p) ? gold : p === 'water' ? ice : paper,
        );
      break;
    case 'child':
    case 'bear':
      ball(0, -6, 6, p === 'bear' ? wood : '#eaa877');
      dot(-3, -6, ink);
      dot(2, -6, ink);
      block(-4, 0, 8, 5, mint);
      break;
    default:
      if (wild.has(p)) animal(g, p, 0, 0, u);
  }
}
export function plant(g, x, y, k, col) {
  const h = Math.round(5 + 10 * k);
  g.fillStyle = leaf;
  g.fillRect(x, y - h, 2, h);
  g.fillRect(x - 4, y - h + 5, 5, 3);
  g.fillRect(x + 1, y - h + 2, 5, 3);
  g.fillStyle = mint;
  g.fillRect(x + 2, y - h + 2, 4, 1);
  if (k > 0.6) {
    g.fillStyle = col;
    g.fillRect(x - 3, y - h - 2, 8, 4);
    g.fillRect(x - 1, y - h - 4, 4, 8);
    g.fillStyle = gold;
    g.fillRect(x, y - h, 2, 2);
  }
}
export function chess(g, x, y, n, fen) {
  if (fen) {
    const rows = fen.split(' ')[0].split('/');
    for (let i = 0; i < 8; i++) {
      const rank = rows[i].replace(/[1-8]/g, (k) => '.'.repeat(+k));
      for (let j = 0; j < 8; j++) {
        const a = x - 12 + j * 3,
          b = y - 8 + i * 2,
          piece = rank[j];
        g.fillStyle = (i + j) % 2 ? wood : paper;
        g.fillRect(a, b, 3, 2);
        if (piece !== '.') {
          g.fillStyle = piece === piece.toUpperCase() ? gold : ink;
          g.fillRect(a, b - 1, 2, 2);
          if (piece.toLowerCase() !== 'p') g.fillRect(a, b - 3, 1, 2);
        }
      }
    }
    return;
  }
  for (let j = 0; j < 4; j++)
    for (let k = 0; k < 6; k++) {
      g.fillStyle = (j + k) % 2 ? wood : paper;
      g.fillRect(x - 9 + 3 * k, y - 4 + 2 * j, 3, 2);
    }
  for (const i of [0, 1, 2]) {
    g.fillStyle = i ? ink : gold;
    g.fillRect(x - 7 + 3 * ((i * 3 + n) % 6), y - 6 + i * 2, 2, 4);
  }
}
export const wild = new Set(
  'bird cat bee butterfly bug moth duck ducks fish squirrel dog hedgehog flock cone'.split(' '),
);
export function animal(g, p, x, y, u) {
  const a = u * Math.PI * 2,
    b = Math.sin(a),
    w = Math.round(b * 3),
    r = Math.round;
  const f = (i, j, l, h, c) => {
    g.fillStyle = c;
    g.fillRect(r(i + x), r(j + y), l, h);
  };
  if (p === 'flock' || p === 'ducks') {
    for (let j = 0; j < 3; j++)
      animal(g, p === 'flock' ? 'bird' : 'duck', x + j * 11, y + (j % 2) * 5, (u + j * 0.18) % 1);
    return;
  }
  if (['bee', 'butterfly', 'bug', 'moth'].includes(p)) {
    y += w;
    x += Math.cos(a) * 4;
    for (const d of [-1, 1])
      f(d * 3 - 2, -4 - Math.abs(w), 4, 3 + Math.abs(w), p === 'butterfly' ? red : ice);
    f(-2, -3, 5, 4, ink);
    f(-1, -3, 2, 3, p === 'bug' ? red : gold);
    return;
  }
  if (p === 'fish') {
    y -= Math.abs(w) * 3;
    f(-6, -3, 11, 5, blue);
    f(-8, -4, 3, 7, ice);
    f(2, -2, 2, 2, ink);
    f(-9, 2 - y + r(y), 4, 1, paper);
    return;
  }
  if (['duck', 'bird'].includes(p)) {
    const k = p === 'bird' ? w : 0;
    f(-7, -6, 12, 6, ink);
    f(-6, -5, 10, 4, paper);
    f(1, -10 + k, 6, 7, ink);
    f(2, -9 + k, 4, 5, p === 'duck' ? leaf : blue);
    f(4, -8 + k, 1, 1, paper);
    f(6, -6 + k, 4, 2, gold);
    f(-7, -4 - Math.abs(w), 7, 4, p === 'duck' ? wood : blue);
    f(-4, 0, 2, 2, gold);
    f(2, 0, 2, 2, gold);
    return;
  }
  const dark = p === 'hedgehog',
    body = p === 'cat' ? wood : dark ? ink : '#be6236';
  if (!dark) {
    f(-10, -10 - w, 4, 8, ink);
    f(-9, -9 - w, 2, 7, body);
  }
  f(-8, -8, 13, 7, ink);
  f(-7, -7, 11, 5, body);
  f(1, -11, 9, 9, ink);
  f(2, -10, 7, 7, dark ? wood : body);
  if (!dark) {
    f(2, -13, 2, 4, ink);
    f(8, -13, 2, 4, ink);
  }
  f(7, -9, 1, 2, ink);
  f(6, -6, 5, 3, paper);
  f(10, -6, 2, 2, ink);
  for (const i of [-5, 3]) f(i + Math.sign(i) * b, -2, 3, 3, ink);
}
