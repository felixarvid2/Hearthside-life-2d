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
  if (view.level) return;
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
      add(y, () => animal(g, name, x, y, t + slot, Math.floor(s.clock.minutes / 1440) - b.n[name + 'born']));
    }
  }
  const [x, y] = view.project(lot.entry.x + 1.6, lot.entry.z - 0.4);
  if (b.n.robot)
    add(y, () => {
      const dx = Math.round(10 * Math.sin(t));
      patch(x + dx, y - 9, 15, 9, '#86abc2');
      r(x + dx + 3, y - 7, 9, 3, edge);
      r(x + dx + 6, y - 7, 2, 2, '#aff275');
    });
  if (b.t.display)
    add(y, () => {
      const pumpkin = b.t.display.startsWith('art35');
      patch(x - 18, y - 11, 13, 11, pumpkin ? '#ed852a' : '#6da4b2');
      r(x - 14, y - 14, 4, 4, '#457436');
      r(x - 16, y - 7, 3, 2, cream);
      r(x - 10, y - 7, 3, 2, cream);
    });
  if (b.n.rocket) {
    const [rx, ry] = view.project(2.5, lot.depth - 5);
    add(ry, () => {
      patch(rx - 9, ry - 8, 20, 8, '#b44b47');
      patch(rx - 6, ry - 11 * b.n.rocket, 14, 11 * b.n.rocket - 3, cream);
      if (b.n.rocket >= 3) {
        patch(rx - 4, ry - 26, 10, 10, '#4e9aaf');
        for (let j = 0; j < 7; j++) r(rx - j + 1, ry - 39 + j, j * 2, 1, '#b34147');
      }
    });
  }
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
