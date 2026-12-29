import { petSprite } from './companions';
// All dimensions are local sprite pixels. Use the same camera transforms as people and furniture.
const edge = '#4e2d38',
  cream = '#fff0c8';
function brush(g) {
  const r = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const patch = (x, y, w, h, c) => {
    r(x + 1, y, w - 2, h, edge);
    r(x, y + 1, w, h - 2, edge);
    r(x + 1, y + 1, w - 2, h - 2, c);
  };
  return { r, patch };
}
export function characterDetails(g, b, form, t, front = false) {
  const { r, patch } = brush(g),
    pulse = Math.round(Math.sin(t * 5) * 1.5);
  if (!front) {
    if (form === 'ghost') {
      g.globalAlpha *= 0.56;
      g.filter = 'brightness(1.45)';
      g.translate(0, pulse - 2);
    }
    if (form === 'fairy')
      for (const side of [-1, 1]) {
        const dx = side * (11 + pulse);
        patch(dx - 5, -25 + pulse, 11, 13, '#86e4e6');
        patch(dx - 5, -14, 9, 7, '#c6f5ea');
        r(dx - 2, -22 + pulse, 3, 7, cream);
      }
    if (form === 'vampire') {
      patch(-11, -18, 22, 17, '#572038');
      r(-8, -16, 16, 13, '#9b2743');
    }
    if (form === 'wolf' && b.n.changed)
      for (const side of [-1, 1])
        for (let i = 0; i < 8; i++) r(side * 8 - i / 2, -40 + i, i + 1, 1, i < 3 ? edge : '#975840');
    return;
  }
  if (form === 'plant' || form === 'witch') {
    patch(-4, -38, 8, 5, '#588c40');
    patch(1, -41, 7, 6, '#93ce60');
    if (form === 'witch') {
      patch(-14, -35, 28, 5, '#634586');
      for (let i = 0; i < 10; i++) r(-i, -45 + i, 2 * i, 1, '#563768');
      r(-6, -36, 13, 2, '#efaf50');
    }
  }
  if (form && b.t.familiar) {
    const x = 18 + Math.round(Math.sin(t * 2) * 4),
      y = -25 + pulse * 2;
    patch(x - 5, y, 11, 9, '#65468a');
    r(x - 5, y - 3, 3, 5, edge);
    r(x + 3, y - 3, 3, 5, edge);
    r(x - 3, y + 3, 2, 2, '#b3ff96');
    r(x + 2, y + 3, 2, 2, '#b3ff96');
    r(x + 6, y + 4, 3, 2, edge);
    r(x + 8, y + pulse, 2, 6 - pulse, edge);
  }
  if (form === 'alien')
    for (const dir of [-1, 1]) {
      r(dir * 7, -40, 1, 7, edge);
      patch(dir * 7 - 2, -42 + pulse, 5, 5, '#95f290');
    }
  if (form === 'mermaid') {
    patch(-5, -10, 10, 9, '#409ba0');
    patch(-1, -6 + pulse, 10, 5, '#7bd3c7');
    r(-3, -8, 6, 1, cream);
  }
  if (b?.t.jewel) patch(-1, -16, 4, 4, '#47edea');
  if (b?.n.warm) {
    r(-6, -17, 13, 3, '#da4041');
    r(3, -16, 3, 6, '#a03148');
  }
  if (b?.t.ink?.length === 64) {
    const [x, y] = b.t.placement === 'leg' ? [1, -8] : b.t.placement === 'neck' ? [-2, -19] : [4, -14];
    for (let j = 0; j < 16; j++) {
      const i = (j % 4) * 2 + Math.floor(j / 4) * 16;
      if ([0, 1, 8, 9].some((z) => b.t.ink[i + z] === '1'))
        r(x + (j % 4), y + Math.floor(j / 4), 1, 1, '#343045');
    }
  }
}
function animal(g, name, x, y, t, age) {
  const { patch, r } = brush(g);
  g.save();
  g.translate(Math.round(x), Math.round(y));
  const step = Math.round(Math.sin(t * 4)),
    hen = name === 'hen',
    horse = name === 'horse',
    cow = name === 'cow',
    fluffy = name === 'sheep' || name === 'llama';
  const color = hen ? '#e49545' : horse ? '#a95f3a' : fluffy ? '#fff0c6' : cow ? '#f7eaca' : '#c59166';
  if ((horse && age < 3) || name === 'goat' || name === 'sheep' || (hen && age < 2)) g.scale(0.73, 0.73);
  r(-10, 0, 22, 2, '#35421b60');
  if (hen) {
    for (const i of [-3, 2]) r(i, -4, 1, 5, edge);
    patch(-7, -11, 13, 9, color);
    patch(-5, -9, 7, 5, '#fee193');
    patch(1, -15 + step, 8, 9, color);
    r(3, -16 + step, 4, 2, '#c42d33');
    r(6, -12 + step, 1, 2, edge);
    r(9, -10 + step, 3, 2, '#faca3c');
  } else {
    for (const i of [-9, -5, 4, 8]) {
      patch(i, -10, 4, 10 + Math.sign(i) * step, color);
      r(i, -2 + Math.sign(i) * step, 4, 2, edge);
    }
    patch(-14, -18 + step, 6, 12, color);
    patch(-11, -19, 23, 14, color);
    if (cow) {
      patch(-10, -17, 8, 7, edge);
      patch(0, -12, 6, 6, edge);
    }
    if (fluffy) for (let i = 0; i < 3; i++) r(-9 + i * 6, -20, 5, 3, cream);
    const high = horse || name === 'llama' ? 8 : 2;
    patch(4, -17 - high, 7, 10 + high, color);
    if (horse) r(3, -25, 4, 12, edge);
    g.translate(0, step - high);
    patch(3, -21, 5, 7, color);
    patch(11, -22, 4, 7, color);
    patch(5, -18, 12, 11, color);
    patch(10, -12, 10, 6, cow ? '#e79b8a' : '#d6a676');
    r(13, -15, 2, 3, edge);
    r(16, -10, 1, 1, edge);
  }
  g.restore();
}
export function yard(view, s, lot, add) {
  const records = s.journal?.square,
    home = s.households?.[s.activeHouseholdId],
    g = view.ctx;
  if (!records || !home) return;
  const b = records.books[home.id],
    land = records.books[lot.id],
    t = view.opts.reducedMotion ? 0 : view.clock;
  const { r, patch } = brush(g);
  if (b?.n.fire && b.t.kitchen === lot.id) {
    const o = lot.objects[b.t.fire];
    if (o && o.level === view.level) {
      const [x, y] = view.project(o.x + 0.5, o.z + 0.5);
      add(y + 20, () => {
        for (let i = 0; i < 5; i++) {
          const h = 12 + Math.round(6 * Math.sin(t * 8 + i * 3));
          r(x - 10 + i * 4, y - 15 - h, 6, h, '#e45327');
          r(x - 9 + i * 4, y - 9 - h, 4, h - 4, '#ffb22f');
          r(x - 9 + i * 4, y - 20, 3, 6, '#ffff94');
        }
      });
    }
  }
  if (b?.n.fire && b.t.kitchen === lot.id)
    for (const o of Object.values(lot.objects)) {
      if (!b.n['char.' + o.id] || o.level !== view.level) continue;
      const [x, y] = view.project(o.x + 0.5, o.z + 0.5);
      add(y + 20, () => {
        for (let i = 0; i < 5; i++) {
          const h = 14 + Math.round(6 * Math.sin(t * 7 + i));
          r(x + i * 3 - 8, y - h - 12, 5, h, '#e6502b');
          r(x + i * 3 - 7, y - h - 5, 3, h - 4, '#ffb932');
          r(x - 8 + i * 4, y - 22 - ((t * 12 + 7 * i) % 32), 7, 5, '#6251519c');
        }
      });
    }
  if (b?.n.robot && home.homeLotId === lot.id && view.level === (b.n.botLevel || 0)) {
    const [x, y] = view.project((b.n.botX ?? lot.entry.x) + 0.5, (b.n.botZ ?? lot.entry.z) + 0.5);
    add(y + 1, () => {
      patch(x - 8, y - 9, 15, 9, '#86abc2');
      r(x - 5, y - 7, 9, 3, edge);
      r(x - 2 + Math.sin(t * 5) * 3, y - 7, 2, 2, b.n.service < 20 ? '#f25938' : '#aff275');
      for (const d of [-1, 1]) r(x + d * 7 - 1, y - 2, 4, 2, '#443440');
    });
  }
  if (view.level) return;
  districtArt(view, s, lot, add, t, b, records.books.town);
  if (b?.n.rocket && (lot.id === records.books.town?.t.site4 || home.homeLotId === lot.id)) {
    const station = lot.id === records.books.town?.t.site4;
    const [rx, base] = view.project(station ? 12 : 2.5, station ? 8 : lot.depth - 5);
    const flight = Object.values(s.people)
      .map((q) => q.queue[0])
      .find((a) => a?.phase === 'perform' && a.data?.chapter === 'square.space');
    const lift =
      flight && !view.opts.reducedMotion
        ? Math.round(Math.sin(Math.PI * Math.min(1, flight.elapsed / (flight.duration || 1))) * 140)
        : 0;
    add(base, () => {
      const ry = base - lift;
      patch(rx - 15, base - 3, 30, 5, '#635569');
      if (lift)
        for (let j = 0; j < 12; j++) r(rx - 5 + j * 0.4, ry + j - 1, 11 - j, 2, j % 2 ? '#ff8b38' : cream);
      patch(rx - 9, ry - 8, 20, 8, '#b44b47');
      patch(rx - 6, ry - 11 * b.n.rocket, 14, 11 * b.n.rocket - 3, cream);
      if (b.n.rocket >= 3) {
        patch(rx - 4, ry - 26, 10, 10, '#4e9aaf');
        for (let j = 0; j < 7; j++) r(rx - j + 1, ry - 39 + j, j * 2, 1, '#b34147');
      }
    });
  }
  if (records.books.town?.t.harbour === lot.id) {
    // The trade counters fly a different pennant for each guild.
    for (const east of [false, true]) {
      const [x, y] = view.project(east ? 22.5 : 6.5, 9.5);
      const colour = east ? '#414d92' : '#b9433a',
        accent = east ? '#d8fbff' : '#ffce4d';
      const wins = (b?.n[east ? 'moon' : 'sun'] || 0) / 3;
      add(y + 2, () => {
        patch(x - 3, y - 65, 5, 62, '#ae6a37');
        patch(x - 4, y - 69, 7, 7, '#ffb63f');
        for (let i = 0; i < 24; i++) {
          const wave = Math.round(Math.sin(i * 0.22 - t * 3) * 1.5);
          const height = 21 - Math.max(0, i - 18);
          r(x + 2 + i, y - 61 + wave, 1, height, edge);
          if (i !== 23) r(x + 2 + i, y - 60 + wave, 1, height - 2, colour);
        }
        const top = y - 50 + Math.round(Math.sin(2.4 - t * 3) * 1.5);
        r(x + 10, top - 5, 7, 11, accent);
        r(x + 8, top - 3, 11, 7, accent);
        if (east) {
          r(x + 13, top - 5, 5, 8, colour);
          r(x + 11, top - 4, 8, 6, colour);
        } else
          for (const [a, d] of [
            [6, 0],
            [20, 0],
            [13, -7],
            [13, 7],
          ])
            r(x + a, top + d, 2, 2, accent);
        for (let j = 0; j < Math.min(5, wins); j++) patch(x + 3 + j * 5, y - 37, 5, 6, accent);
      });
    }
    for (let i = 0; i < 15; i++) view.tile(15, 32 + i * 0.26, 3, 0.26, i % 2 ? '#b87949' : '#d18b53', edge);
    for (const dx of [15.1, 17.9])
      for (const dz of [32.1, 35.6]) {
        const [x, y] = view.project(dx, dz);
        add(y, () => {
          patch(x - 4, y - 19, 9, 21, '#8e4f37');
          patch(x - 5, y - 20, 11, 6, '#e1a465');
          r(x - 3, y - 10, 7, 3, cream);
        });
      }
  }
  if (records.books.town?.t.office === lot.id) {
    for (const id of home.memberIds) {
      const file = records.books[id]?.t,
        patient = file?.case19;
      if (!patient) continue;
      const [owner, i] = patient.split('.'),
        pet = s.journal.years[owner]?.pets[+i];
      if (pet && pet.name === file.patient) {
        const [x, y] = view.project(15.7, 14.4);
        add(y + 38, () =>
          petSprite(
            g,
            pet,
            x,
            y - 14,
            t,
            Math.floor(s.clock.minutes / 1440) - pet.day,
            records.books[owner]?.t['pet' + i],
          ),
        );
        break;
      }
    }
  }
  if (land?.n.green >= 55) {
    for (let i = 0; i < Math.floor((land.n.green - 50) / 2); i++) {
      const [x, y] = view.project(0.6 + ((i * 7) % (lot.width - 1)), lot.depth - 1.6 + (i % 3) * 0.35);
      add(y, () => {
        r(x, y - 4, 2, 5, '#557431');
        r(x - 2, y - 6, 5, 4, i % 2 ? cream : '#e78482');
        r(x, y - 5, 2, 2, '#eead3c');
      });
    }
  }
  if (!b || home.homeLotId !== lot.id) return;
  let i = 0;
  for (const name of ['hen', 'cow', 'llama', 'goat', 'sheep', 'horse']) {
    if (!b.t[name]) continue;
    for (let j = 0; j < Math.min(b.n[name], 5); j++) {
      const slot = i++,
        [x, y] = view.project(
          2 + ((slot * 2) % (lot.width - 4)) + 0.24 * Math.sin(t + slot),
          lot.depth - 2.6 + (slot % 2),
        );
      if (b.t['pen' + name])
        add(y + 3, () => {
          for (const d of [-1, 1]) patch(x + d * 16, y - 10, 4, 14, '#975233');
          for (const line of [-7, -2]) patch(x - 16, y + line, 36, 4, '#de9250');
        });
      add(y, () => animal(g, name, x, y, t + slot, Math.floor(s.clock.minutes / 1440) - b.n[name + 'born']));
    }
  }
  const [x, y] = view.project(lot.entry.x + 1.6, lot.entry.z - 0.4);
  if (b.t.display)
    add(y, () => {
      const pumpkin = b.t.display.startsWith('art35');
      patch(x - 18, y - 11, 13, 11, pumpkin ? '#ed852a' : '#6da4b2');
      r(x - 14, y - 14, 4, 4, '#457436');
      r(x - 16, y - 7, 3, 2, cream);
      r(x - 10, y - 7, 3, 2, cream);
    });
}
export function stationImage(id, rotation, tick, dyes) {
  const w = 168,
    h = 150,
    c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d'),
    { r, patch } = brush(g),
    ink = '#462838',
    teal = '#268689',
    wood = dyes?.body || '#b46843';
  const at = (a, b, y) => {
    const [x, z] = [
      [a, b],
      [b, -a],
      [-a, -b],
      [-b, a],
    ][rotation];
    return [Math.round(w / 2 + x - z), Math.round(98 + (x + z) / 2 - y)];
  };
  const dot = (x, z, y, color, width = 2, height = 1) => {
    const [u, v] = at(x, z, y);
    r(u, v, width, height, color);
  };
  const block = (x, z, dx, dz, bottom, top, color, side = wood) => {
    for (let y = bottom; y <= top; y++) {
      const a = y === bottom || y === top ? ink : side;
      for (let i = 0; i < dx; i++) for (const j of [0, dz - 1]) dot(x + i, z + j, y, a);
      for (let j = 0; j < dz; j++) for (const i of [0, dx - 1]) dot(x + i, z + j, y, a);
    }
    for (let i = 1; i < dx - 1; i++) for (let j = 1; j < dz - 1; j++) dot(x + i, z + j, top, color);
  };
  if (id === 'bowling') {
    block(-22, -47, 44, 94, 0, 3, '#ebb976');
    for (const x of [-21, 16]) block(x, -47, 5, 94, 3, 5, '#694659');
    for (const z of [-20, 17, 39]) for (let x = -15; x < 16; x++) dot(x, z, 3, '#ac654d');
    for (const x of [-10, -5, 0, 5, 10]) dot(x, 5 + Math.abs(x), 4, '#653b30', 2, 2);
    const pins = [];
    for (let j = 0; j < 4; j++) for (let i = 0; i <= j; i++) pins.push(at((i - j / 2) * 7, -19 - 7 * j, 4));
    for (const [x, y] of pins.sort((a, b) => a[1] - b[1])) {
      if (tick > 6) {
        patch(x - 2, y - 3, 9, 4, cream);
        r(x + 1, y - 2, 2, 2, '#dc4141');
      } else {
        patch(x - 3, y - 9, 6, 9, cream);
        patch(x - 2, y - 13, 4, 7, cream);
        r(x - 2, y - 9, 4, 2, '#d63732');
      }
    }
    const [x, y] = at(1, 37 - 9 * tick, 8);
    patch(x - 4, y - 4, 9, 9, '#534982');
    r(x - 2, y - 3, 3, 2, '#bdafe7');
  } else if (id === 'wall') {
    block(-21, -10, 42, 19, 0, 4, '#729798');
    block(-20, -8, 40, 6, 4, 65, '#d78b54', '#da9965');
    for (let j = 0; j < 7; j++)
      for (let i = 0; i < 3; i++) {
        const [x, y] = at(-13 + i * 12 + (j % 2) * 4, rotation < 2 ? -2 : -8, 10 + j * 8);
        patch(x - 3, y - 2, 7, 5, ['#f8cb4f', '#de5044', '#318b80'][(i + j) % 3]);
      }
  } else if (id === 'stars') {
    for (let i = 0; i <= 24; i++)
      for (const dir of [-1, 0, 1]) dot(dir * i * 0.5, (dir === 0 ? 1 : -1) * i * 0.32, 26 - i, ink, 3, 3);
    for (let i = -15; i <= 15; i++) {
      const [x, y] = at(i, 0, 29 + i * 0.6);
      patch(x - 5, y - 6, 11, 12, i % 11 === 0 ? ink : '#5c929d');
    }
  } else {
    block(-21, -10, 42, 20, 0, 18, cream, id === 'stage' ? '#913647' : teal);
    if (id === 'laundry') {
      for (const i of [-10, 10]) {
        const [x, y] = at(i, rotation < 2 ? 9 : -10, 10);
        patch(x - 8, y - 8, 16, 16, '#f3bf85');
        patch(x - 6, y - 6, 12, 12, '#325674');
        for (let j = 0; j < 5; j++) r(x - 2 + j, y + Math.sin(j + tick) * 2, 2, 3, '#b3eeed');
      }
    } else if (id === 'stage') {
      for (const x of [-19, 15]) block(x, -5, 5, 7, 18, 44, '#efbf53', '#b64246');
      block(-20, -6, 41, 9, 43, 48, '#ec9046', '#ba3636');
      for (const i of [-1, 1]) {
        const [x, y] = at(i * 7, 0, 30 + Math.round(3 * Math.sin(tick * i)));
        patch(x - 5, y - 3, 11, 11, i < 0 ? teal : '#cd483a');
        patch(x - 5, y - 8, 11, 10, '#ffc386');
        r(x - 2, y - 5, 1, 2, ink);
        r(x + 2, y - 5, 1, 2, ink);
      }
    } else if (id === 'dj') {
      for (const i of [-10, 10]) {
        for (let a = -8; a <= 8; a++)
          for (let b = -8; b <= 8; b++)
            if (a * a + b * b <= 64) dot(a + i, b, 20, a * a + b * b < 10 ? '#fa6755' : ink);
        dot(i + Math.cos(tick) * 6, Math.sin(tick) * 6, 21, cream, 3, 2);
      }
      for (let i = -4; i <= 4; i++) dot(0, i, 21, i % 2 === 0 ? '#e06b3b' : teal, 3, 2);
    } else if (id === 'studio') {
      for (let i = 0; i <= 18; i++) {
        const radius = i < 3 ? 10 : i < 12 ? 8 : 5;
        for (let a = 0; a < 36; a++)
          dot(
            Math.cos(a) * radius,
            Math.sin(a) * radius,
            19 + i,
            i < 3 ? ink : i % 6 === 0 ? cream : '#b85b47',
            2,
            3,
          );
      }
    } else {
      block(-16, -7, 15, 12, 18, 30, '#80e5c4', '#45445d');
      for (let i = 0; i < 4; i++) dot(-15 + i * 3, 3, 27, '#88eca4', 2, 4);
      for (let i = 0; i < 16; i++) dot(11 + Math.sin(tick) * i * 0.3, 0, 18 + i, ink, 4, 3);
      block(6, -6, 11, 9, 18, 23, '#d27a34');
    }
  }
  return { c, w, h, dx: -84, dy: -98, mask: g.getImageData(0, 0, w, h).data };
}

// Props follow the actor's transform, facing and age scale. Progress is frozen on pause.
export function actionProps(g, p, act, clock, still) {
  const { r, patch } = brush(g),
    key = act.data.chapter.slice(7),
    role = Number(act.data.roleIndex) || 0;
  const f = still ? 0.5 : Math.min(1, act.elapsed / Math.max(1, act.duration));
  const t = still ? 0 : clock * (p.lifeStage === 'elder' ? 3 : p.lifeStage === 'child' ? 6 : 4) + role;
  const lift = Math.round(Math.sin(t) * 3);
  if (key === 'pass') {
    const x = role ? -14 + 6 * f : 6 + 8 * f;
    if ((role === 0) === f < 0.5) {
      patch(x, -16 + lift, 6, 6, '#ffb535');
      r(x + 3, -13 + lift, 7, 2, '#ffce42');
      r(x + 8, -12 + lift, 2, 3, '#ec9420');
    }
  } else if (key === 'duel') {
    const dir = role ? -1 : 1;
    for (let i = 0; i < 17; i++)
      r(dir * (8 + i), -13 + Math.floor((lift - 2) * i * 0.25), 2, 2, i < 3 ? '#e1a34b' : '#d0edf6');
    r(dir * 11, -17, 2, 8, '#ffbc47');
  } else if (key === 'bowl') {
    const release = Math.max(0, (f - 0.46) * 2),
      x = 5 + 23 * release,
      y = -11 + Math.min(1, f * 2) * 9 - release * 8;
    patch(x, y, 9, 8, '#794987');
    r(x + 2, y + 2, 2, 1, cream);
    r(x + 4, y + 4, 2, 1, edge);
  } else if (/^(exam|treat|prepare|resolve|vet|diagnos|medic)/.test(key)) {
    if (role) {
      r(-7, -17, 14, 2, cream);
      return;
    }
    patch(5, -16 + lift, 10, 12, '#598785');
    r(7, -14 + lift, 6, 7, cream);
    r(9, -13 + lift, 2, 5, '#c73647');
    r(8, -11 + lift, 4, 1, '#c73647');
  } else if (/^(snow|peak)/.test(key)) {
    for (const dir of [-1, 1]) {
      const x = dir * (4 + lift);
      patch(x - 10, -3 + dir, 22, 4, '#ce5353');
      r(x + 10, -5 + dir, 2, 4, edge);
      r(dir * (9 + lift), -16, 1, 14, edge);
    }
  } else if (/^(bow$|round)/.test(key)) {
    for (let i = -9; i <= 9; i++) r(13 - i * i * 0.07, -14 + i, 2, 1, '#a26539');
    r(7, -23, 1, 19, cream);
    r(2 + 20 * Math.max(0, f - 0.5), -14, 15, 1, edge);
  } else if (/^(card|puppets|pack|trade)/.test(key)) {
    for (let i = 0; i < 3; i++) {
      patch(3 + i * 4, -14 + lift - (i % 2) * 2, 6, 8, cream);
      r(5 + i * 4, -12 + lift - (i % 2) * 2, 2, 3, ['#dd4757', '#4b838b', '#d48731'][i]);
    }
  } else if (/^(gift|moon|form|brew|ward|seance|spirit|journey|clue|concert|perform|dance)/.test(key)) {
    for (let i = 0; i < 5; i++) {
      const x = Math.cos(t * 0.55 + i * 5) * 17,
        y = -5 - ((clock * (still ? 0 : 13) + i * 9) % 45);
      r(x - 1, y, 4, 2, '#f8cb57');
      r(x, y - 1, 2, 4, cream);
    }
  } else if (/^(dig|fix|pen|repair|build|upgrade|drill|labor|proto|restore)/.test(key)) {
    const x = 9 + lift;
    r(x, -20 + lift * 2, 2, 12, '#7f4828');
    patch(x - 4, -23 + lift * 2, 10, 5, '#789499');
    if (lift === 3) for (let i = 0; i < 3; i++) r(16 + i * 2, -16 - i, 1, 2, '#fabe4a');
  } else if (/^(tub|spa0|reef|slide|dive)/.test(key)) {
    for (let i = 0; i < 9; i++)
      r(i * 3 - 13, -5 + Math.round(Math.sin(t + i)), 4, 2, i % 2 ? cream : '#6bcfde');
  }
}
function districtArt(view, s, lot, add, t, b, town) {
  if (!town) return;
  const { r, patch } = brush(view.ctx);
  if (lot.id === town.t.site0) {
    for (const [i, [tx, tz]] of [
      [6, 5],
      [14, 5],
      [17, 5],
      [6, 14],
      [12, 10],
    ].entries()) {
      const [x, y] = view.project(tx + 0.5, tz + 0.5);
      add(y + 4, () => {
        patch(x - 10, y - 19, 21, 6, '#986342');
        if (!town.n['find' + i]) return;
        const dye = ['#ffbf35', '#c15955', '#368c9e', '#72cceb', '#be7549'][i];
        patch(x - 8, y - 37, 17, 19, '#c5f8ff70');
        for (let j = 0; j < 12; j++) {
          const w = Math.round(
            [
              2 + 2 * Math.sin(j / 4),
              6 - j / 3,
              6 * Math.sin(j / 3.6),
              6 - Math.abs(j - 6) * 0.8,
              2 + Math.sin(j * 0.5 - 2) * 2 + 2,
            ][i],
          );
          r(x - w, y - 32 + j, w * 2 + 1, 1, dye);
        }
        r(x - 6, y - 35, 1, 14, '#f1ffff');
        r(x - 3, y - 35, 3, 1, cream);
        r(x - 1, y - 17, 5, 2, '#f8d480');
      });
    }
  }
  if (lot.id === b?.t.site && b.n.campBack) {
    for (let i = 0; i < Math.min(6, (b.n.hired || 0) + (b.n.tents || 0)); i++) {
      const [x, y] = view.project(3 + i * 2.7, lot.depth - 4);
      add(y, () => {
        const color = i % 2 ? '#d06036' : '#358071';
        for (let row = 0; row < 25; row++) {
          const w = 2 + row * 0.8;
          r(x - w, y - 25 + row, w * 2, 1, color);
          r(x - w, y - 25 + row, 3, 1, '#fac06a');
          if (row > 7) r(x - w * 0.4, y - 25 + row, w * 0.8, 1, edge);
        }
        r(x - 3, y - 29, 2, 6, '#54312f');
        r(x - 1, y - 29, 9, 4, cream);
      });
    }
  }
  if (lot.id === town.t.site1) {
    for (const [i, start] of [6, 9, 12].entries()) {
      for (let j = 0; j < 10; j++) {
        const tx = start + Math.floor(Math.sin(j * 0.5)),
          tz = 4 + j;
        view.tile(tx, tz, 3, 1, j % 2 ? '#eaf6ff' : '#e0f0f8');
        if (j % 3) continue;
        const [x, y] = view.project(tx + (j % 2 ? 2.75 : 0.25), tz);
        add(y, () => {
          r(x, y - 22, 2, 22, edge);
          patch(x, y - 22, 11, 8, ['#338369', '#3562af', '#b84045'][i]);
          r(x + 2, y - 20, 2, 4, cream);
        });
      }
    }
    view.tile(15, 11, 5, 3.8, '#7a615a');
    view.tile(15.25, 11.25, 4.5, 3.3, '#5bbbbd', '#cae7d5');
    for (let i = 0; i < 12; i++) {
      const [x, y] = view.project(15.5 + (i % 4), 11.5 + Math.floor(i / 4));
      add(y + 1, () => {
        r(x, y, 8, 2, '#b3f6e5');
        for (let j = 0; j < 3; j++)
          r(x + Math.sin(t + i + j) * 3, y - ((t * 8 + i * 7 + j * 3) % 24), 4, 3, '#ffffff90');
      });
    }
  }
  if (lot.id === town.t.site2) {
    for (let i = 0; i < 24; i++) {
      const waves = 0.15 * Math.sin(i * 3 + t * 2);
      if (i !== 12) view.tile(i, 22 + waves, 1, 2.1 - waves, '#ecc582');
      view.tile(i, 23.6 + waves, 1, 0.65, '#ffe4a3');
      view.tile(i, 24.2 + waves, 1, 0.16, '#e1fded');
      const [x, y] = view.project(i + 0.5, 23 + 0.25 * Math.cos(i * 13));
      r(x, y, 3, 2, i % 4 ? '#dca969' : cream);
      r(x + 5, y + 4, 3, 1, '#da9a64');
    }
    for (let i = 0; i < 11; i++)
      view.tile(11.7, 23.25 + 0.22 * i, 1.2, 0.22, i % 3 ? '#ae633c' : '#d18b53', '#643c35');
    for (let i = 0; i < 4; i++) {
      const [x, y] = view.project(11.8 + (i % 2), 23.5 + 1.9 * Math.floor(i / 2));
      add(y, () => {
        patch(x - 3, y - 15, 7, 17, '#8e4a32');
        r(x - 2, y - 14, 5, 3, '#ecba85');
        r(x - 3, y - 7, 7, 2, cream);
      });
    }
    const bx = b?.n.boatX || 0,
      bz = b?.n.boatY || 0;
    for (let i = 0; i < Math.floor((b?.n.island || 0) / 10); i++) {
      const [x, y] = view.project(8 + (i % 6) + Math.sin(t * 0.6 + i), 24.5 + (i % 4));
      patch(x, y, 9, 5, i % 2 ? '#fabe4b' : '#de7568');
      r(x - 3, y, 4, 4, '#ffdb7b');
      r(x + 6, y + 2, 1, 1, edge);
    }
    const [x, y] = view.project(8.5 + bx, 24.5 + bz);
    const [mx, my] = view.project(13.5, 26.5);
    add(my, () => {
      patch(mx, my - 12, 7, 12, '#e34e3c');
      r(mx + 1, my - 8, 5, 3, cream);
      r(mx - 4, my, 14, 2, '#9bedea');
    });
    add(y + 5, () => {
      const z = y + Math.round(Math.sin(t * 3) * 2);
      r(x - 18, z, 42, 3, '#84e1de');
      r(x - 11, z + 3, 22, 2, '#cff8f9');
      for (let i = 0; i < 7; i++) r(x - 18 + i, z - 8 + i, 36 - i * 2, 1, i < 2 ? cream : '#9e5736');
      r(x - 2, z - 39, 2, 32, edge);
      for (let i = 0; i < 25; i++)
        r(x, z - 38 + i, 1 + Math.floor(i * 0.63), 1, i % 10 < 4 ? '#d15351' : cream);
      patch(x - 10, z - 16, 6, 7, '#ffc980');
    });
    for (const [tx, tz] of [
      [6, 4],
      [15, 4],
      [6, 10],
      [15, 10],
    ]) {
      const [x, y] = view.project(tx + 0.5, tz + 0.5);
      add(y + 2, () => {
        for (let i = 0; i < 5; i++) {
          patch(x - 10, y - 9 * i - 9, 21, 10, i % 2 ? '#c29860' : '#b69360');
          r(x - 8, y - 9 * i - 8, 4, 7, '#ebc98f');
        }
        patch(x - 13, y - 52, 27, 9, '#6b8640');
        r(x - 8, y - 50, 11, 3, '#a5cb50');
      });
    }
    for (const tx of [8, 14]) {
      const [xx, yy] = view.project(tx, 8);
      add(yy, () => {
        patch(xx - 7, yy - 42, 14, 42, '#85765c');
        patch(xx - 10, yy - 48, 20, 9, '#a0a577');
        r(xx - 4, yy - 39, 2, 31, '#c2af8a');
        r(xx + 3, yy - 34, 2, 22, '#615952');
      });
    }
  }
}
