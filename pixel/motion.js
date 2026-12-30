import { gait, ageHands, littleOne } from './ageMotion';
// Discrete pixel poses. The simulation owns positions, turns and time. No gameplay mutations here.
import { activity, petSprite } from './companions';
const ink = '#4c2b36',
  cream = '#fff0c8',
  red = '#d34c37',
  gold = '#ffc345';
const round = Math.round,
  sin = Math.sin;
const seed = (p) => parseInt(p.id.split('_').at(-1), 36) % 97 || 0;
// The striker and the balls share this phase. Waiting for input leaves the table still.
const strokes = new WeakMap();
export function tableFrame(view, pair, now) {
  if (view.opts.reducedMotion) return 0;
  if (pair?.kind !== 'pool') return Math.floor(view.clock * 9) % 32;
  if (!pair.shot || now - pair.shot >= 2) return 0;
  if (strokes.get(pair)?.shot !== pair.shot) strokes.set(pair, { shot: pair.shot, at: view.clock });
  return Math.min(31, Math.floor((view.clock - strokes.get(pair).at) * 20));
}
export function motion(view, p, s, id, act, moving, lying, water, age = p.lifeStage) {
  const e = s.journal?.evening,
    now = s.clock.minutes,
    still = view.opts.reducedMotion;
  const pair = act?.data.duet && e?.pairs.find((r) => r.start && r.ids.includes(act.id));
  const club = Object.values(e?.clubs || {}).find((k) => k.until > now && k.lot === view.lot.id);
  const dance =
    pair?.kind === 'dance' ||
    (club &&
      p.lifeStage === 'child' &&
      !act &&
      !moving &&
      e.pairs.some((r) => r.kind === 'dance' && r.lot === club.lot));
  const other = pair && s.people[pair.players.find((i) => i !== p.id)];
  const sy = seed(p) / 11,
    clock = still ? 0 : view.clock;
  const t = still ? 0 : clock + (dance ? 0 : sy);
  const party = club && !moving && !act && !lying && !water;
  const talk =
    (p.cafeVisit && /talk/i.test(id)) ||
    (act?.phase === 'perform' &&
      (/talk|chat|greet|joke|social|compliment|laugh|story|apolog/i.test(id) || act.data.social));
  const rhythm = still ? 0 : Math.sin(t * 5);
  const sprint = p.lifeStage === 'child' || p.needs.bladder < 15 || p.walkStyle === 'fast';
  const tired = p.needs.energy < 30;
  const stride = gait(age, t, moving, tired, sprint, still);
  const walking = stride.frame;
  const idle = !moving && !act && !p.carriedBy && !p.cafeVisit && !still && id === 'idle' && t % 12 < 1.8;
  const yawn = !moving && !act && tired && t % 7 < 1.6 && !still;
  const blink = !still && t % 4.3 < 0.13;
  const beat = round(2 * rhythm);
  const cheer = party && (club.until - now < 25 || (club.champ && t % 5 < 2));
  const trophy = cheer && club.champ === p.id;
  const isPool = id === 'playBilliards' || pair?.kind === 'pool';
  const shooting = pair?.shot && now - pair.shot < 2;
  const strike =
    isPool && (!pair || pair.players[shooting && !pair.end ? 1 - pair.turn : pair.turn] === p.id);
  const cue = strike ? tableFrame(view, pair, now) : 0;
  const carrying =
    moving &&
    ((act?.interactionId === 'eatMeal' && act.data.itemTaken) ||
      (act?.interactionId === 'cookMeal' && act.data.stage === 2));
  const bow = pair?.kind === 'hug' && other?.lifeStage === 'child' && p.lifeStage !== 'child';
  const reach = pair?.kind === 'hug' || act?.data.carried;
  const climb = water && ['enter', 'exit'].includes(act?.data.stage);
  const stove = id === 'cookMeal' || id === 'grillFood';
  const train = pair?.kind === 'train' || id === 'runTrain';
  const lift = round(dance ? Math.abs(sin(t * 4)) * 3 : stride.lift);
  const lean =
    (!still && dance ? sin(t * 4) * 0.11 : 0) +
    (bow ? 0.14 : strike ? 0.28 : train ? 0.13 : tired && !moving ? 0.04 : 0);
  const nod = still ? 0 : talk ? round(sin(t * 7)) : round(0.6 * sin(t * 2.7));
  return {
    p,
    age,
    moving,
    lying,
    gait: stride,
    idle,
    t,
    id,
    act,
    now,
    carrying,
    cue,
    party,
    cheer,
    trophy,
    train,
    strike,
    isPool,
    pair,
    stove,
    reach,
    climb,
    talk,
    dance,
    blink,
    yawn,
    beat,
    lean,
    walking,
    lift,
    nod,
    bow,
    still,
  };
}
function tools(g, p, color, tattoos) {
  const box = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(round(x), round(y), round(w), round(h));
  };
  const line = (x, y, u, v, size, c) => {
    const n = Math.max(Math.abs(x - u), Math.abs(y - v), 1);
    for (let i = 0; i <= n; i++)
      box(x + ((u - x) * i) / n - size / 2, y + ((v - y) * i) / n - size / 2, size, size, c);
  };
  const hand = (side, x, y) => {
    const from = side * 6,
      ex = round((x + from) / 2) + side * 2,
      ey = Math.max(-17, round((-16 + y) / 2) + 2);
    line(from, -16, ex, ey, 5, ink);
    line(ex, ey, x, y, 4, ink);
    line(from, -16, ex, ey, 3, color);
    line(ex, ey, x, y, 2, p.appearance.skin);
    box(x - 2, y - 2, 5, 5, ink);
    box(x - 1, y - 1, 3, 3, p.appearance.skin);
    tattoos?.arm(side,from,-16,ex,ey,x,y);
  };
  return { box, hand, line };
}
export function pose(g, fig, m, outfit, seat, lying, water, back, tattoos = null) {
  const { t, id, p, act, beat } = m;
  const { box, hand, line } = tools(
    g,
    p,
    (outfit.layers.outer || outfit.layers.top || outfit.layers.full)?.color || p.appearance.skin,
    tattoos,
  );
  if (p.lifeStage === 'baby') {
    littleOne(g, fig, m, hand, back);
    return;
  }
  const side = sin(t * 4),
    wave = round(3 * side);
  if (lying) {
    // Local origin is the bed's sleep slot. Pillow and quilt remain on its long axis.
    box(-14, -35, 26, 15, '#966653');
    box(-13, -34, 24, 13, '#fff3d4');
    g.drawImage(fig, -20 + round(side), -36);
    const top = -6 + (m.still ? 0 : round(sin(t * 2)));
    box(-13, top, 27, 24, ink);
    box(-12, top + 1, 25, 22, '#bb4441');
    box(-12, top + 1, 25, 4, '#ffded1');
    for (let j = 0; j < 3; j++) box(-10 + 8 * j, top + 6, 3, 14, '#de6351');
    return;
  }
  const fold = m.bow ? 6 : seat ? 3 : 0;
  const ageAction = !m.still && (m.moving || m.idle) && !p.carriedBy && !seat && !water;
  const special =
    ageAction ||
    m.carrying ||
    m.dance ||
    m.reach ||
    m.cheer ||
    water ||
    m.strike ||
    m.train ||
    m.yawn ||
    m.stove ||
    m.talk ||
    m.party ||
    id === 'bakeryStep' ||
    /eatMeal|^eat$|snack|standUp|getUp|read/i.test(id) ||
    m.pair?.kind === 'read';
  g.save();
  g.translate(0, fold);
  const base = water ? -40 : -50;
  const lift = { child: 3, teen: 1, toddler: 5, baby: 7, elder: 1 }[p.lifeStage] || 0;
  if (!water && (seat || m.bow)) {
    g.drawImage(fig, 11, 41, 17, 10, -5, -11, 17, 7);
    box(6, -6, 5, 3, '#453243');
  } else if (!water) {
    g.drawImage(fig, 0, 41 + lift, 40, 12 - lift, -20, base + 41 + lift, 40, 12 - lift);
  }
  // Separate shoulder, head and leg poses keep shoes planted during gestures.
  const shift = round(10 * m.lean) + (ageAction ? m.gait.shift : 0);
  if (special && !water) g.drawImage(fig, 12, 31 + lift, 16, 10, shift - 8, -19 + lift, 16, 11);
  else g.drawImage(fig, 0, 31 + lift, 40, 11, shift - 20, base + 31 + lift, 40, 11);
  g.drawImage(fig, 0, 0, 40, 32 + lift, shift * 2 - 20, base + m.nod, 40, 32 + lift);
  if(tattoos&&!water){
    tattoos.core(shift,-17+lift)
    for(const side of [-1,1]){
      tattoos.leg(side,side*3+(seat?3:0),seat?-8:-5)
      if(!special)tattoos.arm(side,shift+side*7,-16,shift+side*8,-13,shift+side*9,-9)
    }
  }
  const baby = p.lifeStage === 'toddler';
  if (water) {
    if (!seat)
      for (const i of [-1, 1]) {
        const v = sin(t * 5 + i * 1.57),
          u = i * (m.climb ? 8 : 11 + 4 * v);
        hand(i, u, m.climb ? -12 + 6 * v : -3 - Math.max(0, 7 * v));
        if (!m.still && v > 0.25) {
          box(u + i * 2, -6 - v * 6, 2, 2, cream);
          box(u + i * 4, -3 - v * 5, 1, 3, '#82e5ed');
        }
      }
    if (act?.data.stage === 'exit') {
      box(-10, -13, 20, 8, '#faf4e5');
      box(-9, -7, 18, 1, '#da6252');
    }
  } else if (m.carrying) {
    hand(-1, -4, -12);
    hand(1, 11, -12);
    box(-6, -14, 19, 3, ink);
    box(-5, -14, 17, 2, cream);
    box(-2, -17, 11, 3, '#c47032');
    box(0, -18, 6, 2, gold);
    box(6, -16, 3, 2, '#6dad64');
  } else if (m.trophy) {
    box(-3, -29, 7, 8, ink);
    box(-6, -32, 13, 7, gold);
    box(-4, -25, 9, 3, '#e59732');
    box(-1, -23, 3, 6, gold);
    box(-6, -18, 13, 3, ink);
    hand(-1, -5, -19);
    hand(1, 5, -19);
  } else if (m.cheer) {
    const u = 2 + round(4 * Math.abs(sin(t * 9)));
    hand(-1, -u, -18);
    hand(1, u, -18);
  } else if (m.dance) {
    hand(-1, -11, -18 - wave);
    hand(1, 12, -16 + wave);
  } else if (m.reach || /hug|cuddle/i.test(id)) {
    hand(-1, 6, -14 + beat);
    hand(1, 13, -17 + beat);
  } else if (m.strike) {
    const f = m.cue / 32,
      dx = f < 0.3 ? -5 + round(f * 30) : 4 - round((f - 0.3) * 7);
    line(-17 + dx, -18, 21 + dx, -10, 3, ink);
    line(-17 + dx, -18, 21 + dx, -10, 1, '#f8cb86');
    box(21 + dx, -11, 2, 2, '#8bd5dc');
    hand(-1, -9 + dx, -17);
    hand(1, 11, -12);
    if (f > 0.81) {
      box(14, -16, 5, 5, '#3f7cba');
      hand(1, 16, -14);
    }
  } else if (m.train) {
    hand(-1, -5, -10);
    hand(1, 12 + wave, -12 + beat);
  } else if (m.stove || id === 'bakeryStep') {
    const stage = m.stove ? Math.floor((t % 6) / 2) : act.data.phase;
    const dough = round(sin(t * (p.skills.baking?.level >= 4 ? 8 : 4)) * 3);
    if (stage === 0) {
      box(-10, -11, 24, 5, ink);
      box(-9, -11, 22, 3, '#e29e57');
      if (m.stove) {
        for (let i = 0; i < 5; i++) box(i * 2, -13, 1, 3, i % 2 ? red : '#9cbe57');
        box(2, -17 - dough, 7, 3, '#d7e6ea');
      } else {
        box(-4, -14, 12, 4, cream);
        box(-7, -15 + dough, 17, 3, '#b7673a');
      }
      hand(-1, -5, -13);
      hand(1, 8, -14 - dough);
    } else if (stage === 1 && m.stove) {
      box(-7, -13, 18, 7, ink);
      box(-6, -12, 16, 5, '#93b7ba');
      box(-5, -13, 14, 2, '#ec8e42');
      line(2 + wave, -13, 4 + wave, -20, 2, '#a46b39');
      hand(-1, -9, -11);
      hand(1, 5 + wave, -18);
    } else if (stage === 3) {
      box(2, -19, 12, 13, ink);
      box(3, -18, 10, 11, '#e4ab65');
      box(5, -16, 6, 3, cream);
      hand(-1, 2, -10);
      hand(1, 12, -12);
    } else {
      const d = stage === 1 ? wave : 0;
      box(-9 + d, -11, 23, 4, '#4d4651');
      box(-8 + d, -11, 21, 2, '#d9f0e2');
      for (let i = -1; i < 2; i++) {
        box(5 * i + d, -14, 4, 3, '#dc8236');
        box(5 * i + d, -14, 3, 1, cream);
      }
      hand(-1, -8 + d, -10);
      hand(1, 12 + d, -10);
    }
  } else if (m.pair?.kind === 'read' || /read|book/i.test(id)) {
    if (!back) activity(g, 'read', t, p);
    box(1 + wave, -16, 2, 8, cream);
  } else if (m.yawn || /getUp|standUp/.test(id)) {
    hand(-1, -11, -23 - beat);
    hand(1, m.yawn ? 4 : 11, -24 + beat);
  } else if (/eatMeal|^eat$|snack/i.test(id)) {
    if (!back) activity(g, 'eat', t, p);
    const pace =
      { toddler: 3, child: 6, preteen: 5.5, teen: 5, youngAdult: 4.7, adult: 4, elder: 2.6 }[m.age] || 4;
    const k = round((sin(t * pace) + 1) * (baby ? 3 : 5));
    hand(1, 6 - round(k / 3), -12 - k);
    box(4, -14 - k, 3, 2, cream);
    if (baby) hand(-1, -3, -12 - k);
    else hand(-1, m.age === 'child' ? -5 : -8, m.age === 'elder' ? -12 : -10);
  } else if (m.talk || ageAction) ageHands(m, hand, box, line, back);
  else if (m.party) {
    hand(1, 10 + beat, -17 + wave);
    hand(-1, -8, -11);
  } else if (!back) activity(g, id, t, p);
  g.restore();
}
export function petPlay(g, pet, x, y, t, age) {
  const cat = pet.species === 'cat',
    k = (t % 4) / 4,
    h = cat ? Math.max(0, sin((k - 0.35) * Math.PI * 4)) * (k > 0.35 && k < 0.6 ? 1 : 0) : 0;
  const ball = cat ? 28 + 9 * sin(t * 5) : 36 * Math.min(1, k * 4, 2 - 2 * k);
  const chase = cat
    ? k < 0.35
      ? 10
      : 12 + 16 * sin(((k - 0.35) * Math.PI) / 0.65)
    : 36 * Math.max(0, Math.min(1, (k - 0.08) * 3, 2 - 2 * k));
  g.save();
  g.translate(round(x), round(y));
  if (cat) {
    g.fillStyle = '#efe6c8';
    g.fillRect(round(ball), -2, 18, 1);
  }
  g.fillStyle = cat ? '#dd5c67' : gold;
  g.fillRect(
    round(ball) + 2,
    round(-5 - (cat ? 0 : k < 0.25 ? sin(k * Math.PI * 4) * 14 : k > 0.5 ? 6 : 0)),
    5,
    5,
  );
  g.translate(round(chase), -round(h * 9));
  if (k > 0.53) g.scale(-1, 1);
  if (cat && k < 0.35) g.scale(1, 0.8 + 0.04 * sin(t * 16));
  petSprite(g, pet, 0, 0, t, age);
  g.restore();
}

// A small exhibition plinth beside the entrance reflects the household's club and loans.
export function clubStand(g, x, y, club, projects) {
  g.save();
  g.translate(round(x), round(y));
  const rect = (a, b, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(a, b, w, h);
  };
  const entries = club.show ? club.entries.slice(0, 3) : [];
  rect(-12, -4, 25, 6, '#4c2b3666');
  rect(-2, -30, 5, 30, ink);
  rect(-1, -30, 2, 30, '#b8713c');
  rect(-8, -33, 17, 17, ink);
  rect(-7, -32, 15, 15, gold);
  rect(-6, -31, 13, 13, '#226458');
  for (let i = 0; i < 25; i++)
    if (club.badge[i] === '1') rect((i % 5) * 2 - 5, Math.floor(i / 5) * 2 - 30, 2, 2, cream);
  if (entries.length || club.trophies.length) {
    rect(-18, -10, 36, 10, ink);
    rect(-17, -9, 34, 8, '#b67349');
    rect(-17, -9, 34, 2, cream);
  }
  entries.forEach((id, i) => {
    const at = -16 + i * 9,
      paint = [red, '#6aa8db', gold, '#75c46d'][projects[id]?.color] || '#e28252';
    rect(at, -15, 8, 6, ink);
    rect(at + 1, -14, 6, 3, paint);
    rect(at, -17, 4, 4, ink);
    rect(at + 1, -16, 2, 2, cream);
    rect(at + 2, -10, 2, 1, gold);
    rect(at + 6, -10, 2, 1, gold);
  });
  if (club.trophies.length) {
    rect(10, -19, 8, 6, ink);
    rect(11, -18, 6, 4, gold);
    rect(12, -18, 1, 3, cream);
    rect(13, -14, 2, 4, gold);
    rect(11, -11, 6, 2, gold);
  }
  g.restore();
}
