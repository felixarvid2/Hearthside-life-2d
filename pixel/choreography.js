// A shared clock keeps hands, props and world geometry together across a save/load.
const clamp = (f) => Math.min(1, Math.max(0, f));
export function ease(f) {
  f = clamp(f);
  return f * f * (3 - 2 * f);
}
export function choreograph(c, act, progress, age, still, work) {
  const { chapter: key, roleIndex: role = 0, propIndex: n = 0 } = act.data;
  const child = ['toddler', 'child'].includes(age);
  const delay = key === 'lesson' && !role ? 0.13 : 0;
  const f = still ? 0.45 : clamp((progress - delay) / (1 - delay));
  const reach = ease(f * 6) * ease((1 - f) * 6);
  const phase = 2 * Math.PI * (clamp((f - 0.12) / 0.76) * (child ? 3 : 4) + role * 0.25);
  const beat = Math.sin(phase),
    lift = (1 - Math.cos(phase)) / 2;
  const pose = (art, x, y, l, h, bend = 1, tilt = 0) => {
    const a = reach * (child ? 0.85 : 1);
    Object.assign(c, {
      art,
      prop: 'none',
      verb: '',
      x: 8 + (x - 8) * a,
      y: -9 + (y + 9) * a,
      l: -8 + (l + 8) * a,
      h: -9 + (h + 9) * a,
      down: bend * a,
      foot: 0,
      turn: 0,
      tilt: tilt * a,
      head: a * (child ? 2 : 1) * beat,
      motion: { f, reach, beat, lift, role, n, color: work?.plan.trim || '#488e85' },
    });
  };
  if (c.relay) {
    c.down = reach * (child ? 3 : 1);
    c.tilt = reach * 0.09;
    return c;
  }
  switch (key) {
    case 'arc.exercise':{
      const h=still?.5:(1-Math.cos(8*Math.PI*f))/2
      pose('',14,-11-h*22,-14,-11-h*22,3*(1-h))
      c.foot=3*h
      break
    }
    case 'first.movie':
      pose('',6,-15+beat,-6,-15,2)
      break
    case 'first.note':case 'arc.exam':case 'arc.assignment':case 'arc.support':
      pose('pages',10,-18+beat,-5,-16,1)
      break
    case 'arc.assembly':case 'arc.afterparty':
      pose('',12,-18+beat*10,-12,-18-beat*10,3*lift,.08*beat)
      c.foot=beat*6
      break
    case 'first.hands':
      pose('', 13, -13+beat, -7, -9, 0, .04)
      break
    case 'first.embrace':
      pose('', 13, -21+lift*2, 5, -12, 2, .08)
      break
    case 'first.peck':
      pose('', 8,-16,-4,-12,1,.14)
      break
    case 'first.steady':
      pose('', 2,-20,-2,-18,2*lift,.08)
      break
    case 'first.dance':case 'friends':case 'ball':
      pose('', 12,-20+beat*6,-12,-15-beat*6,2*lift,.09*beat)
      c.foot=beat*5
      break
    case 'arc.promise':case 'arc.meeting':
      if(key==='arc.meeting'&&n===0)pose('shirt',8,-19+4*beat,-8,-19+4*beat,0)
      else if(n===0)pose('pages',10,-17+beat,-6,-17,1)
      else if(n===1)pose('blocks',10,-7-10*lift,-3,-9,4-lift)
      else pose('brush',9+beat*6,-16+lift*4,-6,-12,2+lift,.08)
      break
    case 'arc.garden':
      pose('sand',11,-6-10*lift,-4,-6,8,.16)
      break
    case 'arc.tutor':
      pose('pages',8,-17+beat,-6,-17,1)
      break
    case 'layTable':
      pose('plate', 9 + 6 * lift, -19 + 6 * lift, -1, -15, 3 * lift, 0.08 * lift);
      break;
    case 'lesson':
    case 'demonstrate':
      if (n === 2)
        pose('quilt', 12 + 5 * beat, -11 + 4 * lift, -3 + 5 * beat, -9 + 2 * lift, 6 * lift, 0.14 * lift);
      else if (n === 1) pose('satchel', 7, -23 + 15 * lift, -4, -11, 5 * lift, 0.06);
      else pose('toast', 8 + beat * 6, -15 + lift * 3, -1, -12, 1 + lift, 0.05);
      break;
    case 'pack':
    case 'unpack':
    case 'collect':
    case 'campBags':
    case 'campArrive':
      pose('satchel', 8 - 6 * lift, -21 + 13 * (key === 'unpack' ? 1 - lift : lift), -4, -9, 4, 0.09);
      break;
    case 'toy':
      if (n === 4) pose('blocks', 10 - 6 * lift, -8 - 9 * lift, -3, -9, 6 - 4 * lift, 0.09);
      else pose('help', 12, -18 - 6 * lift, -10, -14 - 4 * lift, 1, 0.04);
      break;
    case 'wash':
    case 'campDry':
      pose('cloth', 7, -26 + beat * 4, -6, -26 - beat * 3, 2, 0.03);
      break;
    case 'pyjamas':
      pose('shirt', 9, -9 - 16 * lift, -9, -9 - 16 * lift, 2 * lift);
      break;
    case 'story':
      if (role) pose('listen', 6, -20, -4, -19, 5, -0.05);
      else pose('pages', 10, -18 + beat, -6, -17, 1, 0.02);
      break;
    case 'lamp':
      pose('switch', 14, -17 - 6 * lift, -8, -10, 2, 0.1);
      break;
    case 'craft':
      if (n === 0) pose('saw', 11 + beat * 5, -14 + beat * 2, -2, -10, 2 + lift, 0.09 + beat * 0.05);
      if (n === 1) pose('hammer', 11, -13 - 11 * lift, -1, -10, 2 - 2 * lift, 0.04);
      if (n === 2) pose('brush', 9 + beat * 6, -16 + lift * 4, -6, -12, 2 + lift, 0.08);
      if (n === 3) pose('measure', 4 + 12 * lift, -14, -5, -14, 2, 0.06);
      break;
    case 'folding':
    case 'drawer': {
      const sweep = n ? ease((f - 0.18) * 1.6) : 1 - ease((f - 0.18) * 1.6);
      pose(
        'pull',
        16 - sweep * 9,
        -12 - (key === 'folding' ? lift * 9 : 0),
        4 - 6 * sweep,
        -12,
        6 * (1 - sweep),
        0.13 - 0.19 * sweep,
      );
      break;
    }
    case 'campGuest':
    case 'campTent':
    case 'campTarp':
    case 'campPack': {
      const up = key === 'campPack' ? 1 - f : f;
      pose('rope', 11, -8 - 19 * up + beat * 2, -2, -9 - 14 * up, 7 * (1 - up), 0.09 * (1 - up));
      break;
    }
    case 'campcastle':
      pose('sand', 11, -7 - 12 * lift, -3, -6, 7, 0.13);
      break;
    case 'campwade':
    case 'campswim':
      pose('splash', 13 + 3 * beat, -16 - 9 * lift, -13 + 3 * beat, -25 + 9 * lift, 1, beat * 0.11);
      c.foot = beat * 5 * reach;
      break;
    case 'campMeal':
      pose('soup', 7, -15 - 10 * lift, -3, -14, 1, 0.06);
      break;
    case 'campCanoe':
    case 'campTour':
      if (key === 'campCanoe' || n) {
        pose('paddle', 11 + 5 * beat, -10 - 5 * lift, 2 - 5 * beat, -22, 2, 0.09 * beat);
        break;
      }
    // Walking tour
    case 'campWalk':
    case 'campPath':
      pose('map', 8, -14 - lift * 5, -6, -16 - lift * 3, 1, 0.05);
      c.foot = beat * 4 * reach;
      break;
    case 'campRest':
    case 'campbeach':
      pose('shade', 7, -31 + beat, -8, -8, 5, -0.06);
      break;
    case 'campParty':
    case 'campWelcome':
      pose('wave', 12 + 4 * beat, -24 - 5 * lift, -10, -12 - lift * 9, 2 * lift, 0.1 * beat);
      c.foot = 5 * beat * reach;
      break;
  }
  return c;
}
export function activityArt(g, c) {
  const {
    x,
    y,
    l,
    h,
    art,
    motion: { f, reach, beat, lift, n, color },
  } = c;
  if (reach < 0.2) return;
  const dark = '#54303a',
    oak = '#bd6942',
    honey = '#ffc065',
    cream = '#fff0c9',
    blue = '#5bc4cc',
    red = '#da5540';
  const b = (a, d, w, t, k) => {
    g.fillStyle = k;
    g.fillRect(Math.round(a), Math.round(d), Math.round(w), Math.round(t));
  };
  const line = (a, d, u, v, k, w = 1) => {
    const count = Math.ceil(Math.hypot(u - a, v - d)) || 1;
    for (let i = 0; i <= count; i++) b(a + ((u - a) * i) / count, d + ((v - d) * i) / count, w, w, k);
  };
  const panel = (a, d, w, t, k) => {
    b(a, d, w, t, dark);
    b(a + 1, d + 1, w - 2, t - 2, k);
  };
  const board = () => {
    panel(-6, -10, 25, 5, oak);
    b(-5, -9, 23, 1, honey);
  };
  switch (art) {
    case 'saw':
      board();
      line(x, y, 1 + beat * 5, -10, dark, 4);
      line(x, y, 1 + beat * 5, -10, '#c7d7d4', 2);
      for (let i = 0; i < 5; i++) b(x - i * 2, y + 3 + (i * (4 - 2 * beat)) / 10, 1, 2, cream);
      panel(x - 1, y - 2, 6, 5, red);
      b(5 + 3 * beat, -4 * lift, 2, 1, honey);
      break;
    case 'hammer':
      board();
      b(14, -14 + 3 * f, 2, 5, '#746078');
      line(x, y, x + 3, y - 3, dark, 2);
      panel(x - 2, y - 6, 10, 5, '#96a4a8');
      if (lift < 0.18) b(19, -16, 2, 2, honey);
      break;
    case 'brush':
      board();
      b(-4, -9, Math.ceil(f * 22), 3, color);
      panel(l - 3, h, 7, 7, color);
      line(x, y, x, -11, oak, 2);
      b(x - 2, -12, 6, 4, color);
      break;
    case 'measure':
      board();
      panel(l, h - 2, x - l + 2, 5, honey);
      for (let i = l + 2; i < x; i += 3) b(i, h - 1, 1, 2, dark);
      break;
    case 'rope':
      line(l - 4, -1, l, h, cream, 2);
      line(l, h, x, y, cream, 2);
      line(x, y, 18, 0, oak, 2);
      b(17, -4, 3, 5, dark);
      break;
    case 'paddle':
      line(l, h, x + 6, y + 11, oak, 2);
      b(x + 4, y + 7, 6, 7, honey);
      break;
    case 'satchel': {
      panel(l - 3, h - 2, 15, 12, red);
      panel(l - 2, h, 13, 6, honey);
      b(l + 3, h, 3, 4, cream);
      const items = [1, 2, 4].filter((i) => !n || n & i),
        item = items[Math.floor(f * items.length) % items.length];
      if (item === 1) {
        panel(x - 4, y - 4, 9, 8, honey);
        for (const d of [-3, 3]) {
          b(x + d, y - 5, 2, 2, oak);
          b(x + d * 0.6, y - 1, 1, 2, dark);
        }
      } else {
        panel(x - 4, y - 3, 10, 7, item === 2 ? cream : blue);
        b(x - 2, y, 6, 1, oak);
      }
      break;
    }
    case 'blocks':
      for (let i = 0; i < Math.floor(f * 4); i++) panel(3, -4 - i * 5, 7, 5, [red, blue, honey][i % 3]);
      panel(x, y - 4, 6, 6, blue);
      break;
    case 'plate':
      for (const [a, d] of [
        [x, y],
        [l, h],
      ]) {
        panel(a - 6, d, 13, 5, cream);
        b(a - 3, d + 1, 7, 1, blue);
      }
      break;
    case 'toast':
      panel(l - 3, h, 15, 6, honey);
      b(l - 2, h + 2, 13, 2, '#83bd53');
      line(x, y, x - 5, y + 4, cream, 2);
      break;
    case 'soup':
      panel(l - 3, h, 12, 6, blue);
      b(l - 2, h + 1, 10, 2, honey);
      line(x, y, x - 6, y, cream, 2);
      b(x - 6, y - 2, 4, 3, oak);
      break;
    case 'sand':
      panel(l - 2, h - 2, 9, 8, red);
      line(x, y, x + 4, y + 5, oak, 2);
      panel(x + 2, y + 3, 6, 5, honey);
      break;
    case 'pages':
    case 'map':
      panel(l, h - 6, x - l + 2, 11, art === 'map' ? '#9bd99f' : cream);
      for (let i = 0; i < 3; i++) b(l + 2, h - 4 + i * 3, 5, 1, oak);
      line(l + 8, h + 3, l + 8 + beat * 5, h - 6, honey, 2);
      break;
    case 'quilt':
    case 'cloth':
    case 'shirt':
      line(l, h, x, y, art === 'shirt' ? red : blue, 5);
      line(l, h + 4, x, y + 4, cream, 2);
      break;
    case 'splash':
      for (let i of [-1, 1]) {
        b(i * 14, -19 + beat * i * 6, 3, 2, cream);
        b(i * 17, -20 + lift * 6, 2, 2, blue);
      }
      break;
    case 'switch':
      if (f > 0.5) b(x, y, 4, 3, honey);
      break;
  }
}
