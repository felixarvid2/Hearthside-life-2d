// Coordinates use the same local pixel grid and depth order as the base furniture sprites.
export function details(v, o, x, y) {
  const s = v.displayed,
    ch = s?.journal?.chapters;
  if (!ch) return;
  const b = (...a) => v.box(...a);
  const w = ch.weeks[s.activeHouseholdId];
  if (w?.table === o.id)
    for (const d of [-10, 10]) {
      v.oval(x + d, y - 24, 7, 3, '#90553f');
      v.oval(x + d, y - 25, 7, 3, '#fff2d6');
      v.oval(x + d, y - 25, 4, 2, '#d7e5d6');
    }
  if (w?.light === o.id) {
    v.oval(x, y - 20, 25, 23, '#ffe27345');
    b(x - 3, y - 25, 6, 9, '#ffd164');
    b(x - 2, y - 24, 4, 5, '#fff9b0');
  }
  if (w && Object.values(w.bag).some((a) => a.bed === o.id && a.left.length)) bag(v, x + 13, y + 1);
  const piece = v.pieces?.get(o.id);
  if (!piece) return;
  const p = piece.plan,
    front = (o.rot + v.r) % 4,
    dx = [-1, 1, 1, -1][front],
    dy = front < 2 ? 1 : -1;
  const wood = ['#c68444', '#753830', '#e8bd80'][p.wood];
  for (const d of [-1, 1]) {
    const u = x + dx * 8 + d * 8,
      top = y + dy * 4 - d * dx * dy * 4;
    if (p.legs) b(u - 1, top - 5, p.legs === 1 ? 3 : 6, 6, wood);
    if (p.legs === 1) b(u - 2, top - 3, 5, 2, '#f1bf74');
  }
  if (piece.display) {
    b(x + 8, y - 29, 9, 6, '#ffe891');
    b(x + 9, y - 27, 5, 1, '#963d2f');
  }
  if (dy < 0) return;
  const u = x + dx * 10,
    z = y - 8;
  for (let i = -9; i < 10; i++) b(u + i, z - Math.round(i * dx * 0.5), 1, 2, p.trim);
  if (p.drawer) {
    const offset = piece.open ? 9 : 0;
    for (let i = -8; i <= 8; i++) {
      const a = u + i + dx * offset,
        j = z - Math.round(i * dx * 0.5) + offset / 2 + 5 - p.drawer * 3;
      if (piece.open) b(a, j - 5, 1, 6, '#5f3434');
      b(a, j, 1, 6, '#713e30');
      b(a, j + 1, 1, 4, wood);
      if (Math.abs(i) < 3) b(a, j + 2, 1, 2, '#ffda79');
    }
    if (piece.stored && piece.open) for (let i = 0; i < 17; i++) b(u + dx * 9 + i, z - i, 2, 2, '#442d34');
  }
  if (p.motif) {
    b(u - 1, z - 8, 3, 7, p.trim);
    b(u - 3, z - 6, 7, 3, p.trim);
    b(u - 1, z - 6, 3, 3, '#a8423b');
  }
  if (piece.scar) for (let i = 0; i < 5; i++) b(x + i, y - 11 - i, 1, 2, '#734035');
}
export function bag(v, x, y) {
  v.box(x - 5, y - 14, 10, 7, '#6c3a34');
  v.box(x - 8, y - 11, 16, 12, '#713642');
  v.box(x - 7, y - 10, 14, 10, '#c7533e');
  v.box(x - 5, y - 7, 10, 6, '#f39950');
  v.box(x - 2, y - 8, 4, 3, '#fff2ac');
}
export function summer(v, s, lot, add) {
  const ch = s.journal?.chapters;
  v.pieces = new Map();
  if (!ch) return;
  for (const w of Object.values(ch.shops))
    for (const p of w.placed) if (p.lot === lot.id) for (const id of p.ids) v.pieces.set(id, p);
  const k = ch.camps[s.activeHouseholdId];
  if (v.level || lot.id !== ch.island || !k) return;
  const b = (...a) => v.box(...a),
    t = k.trip,
    ink = '#643c36';
  const place = (p, draw) => {
    const [x, y] = v.project(p.x + 0.5, p.z + 0.5);
    add(y, () => draw(x, y));
  };
  v.tile(22, 17, 10, 12, '#e7c688', '#d3ac69');
  v.tile(24, 18, 8, 10, '#65c5ca', '#fff4ba');
  for (let j = 0; j < 90; j++) {
    const [x, y] = v.project(24.2 + ((j * 13) % 76) / 10, 18.3 + ((j * 23) % 91) / 10);
    b(
      x,
      y,
      3 + (j % 9),
      1,
      Math.sin(j + (v.opts.reducedMotion ? 0 : v.clock * 2)) > 0 ? '#99ece3' : '#52b2be',
    );
  }
  for (const q of k.paths) v.tile(q.x, q.z, 1, 1, '#e7c491');
  for (let i = 0; i < 7; i++)
    v.tile(k.pier.x - 0.5, k.pier.z - 1 + i * 0.36, 2, 0.34, i % 2 ? '#b97446' : '#d18b53', ink);
  place(k.pier, (x, y) => {
    b(x - 16, y - 36, 4, 38, ink);
    b(x - 14, y - 36, 16, 10, '#f76b49');
    b(x - 12, y - 34, 2, 6, '#ffeabc');
    v.oval(x + 11, y - 4, 9, 8, '#dc623c');
    v.oval(x + 11, y - 4, 5, 4, '#fff4cf');
  });
  place(k.kitchen, (x, y) => {
    b(x + 14, y - 30, 4, 32, ink);
    b(x + 4, y - 32, 24, 17, ink);
    b(x + 5, y - 31, 22, 15, '#468373');
    for (let i = 0; i < 3; i++) b(x + 9 + i * 3, y - 28, 1, 6, '#fff2cb');
    b(x + 9, y - 23, 7, 2, '#fff2cb');
    b(x + 12, y - 23, 1, 6, '#fff2cb');
    b(x + 20, y - 28, 3, 11, '#fff2cb');
  });
  if (t?.castle)
    place({ x: 23, z: 22 }, (x, y) => {
      for (const a of [-10, 0, 10]) {
        b(x + a, y - 14, 9, 16, ink);
        b(x + a + 1, y - 14, 7, 15, '#efbb70');
        b(x + a, y - 16, 3, 3, ink);
        b(x + a + 6, y - 16, 3, 3, ink);
      }
      b(x + 3, y - 5, 4, 7, ink);
    });
  k.sites.forEach((q, i) => {
    const guest = k.guests.find((g) => g.site === i),
      mine = i === t?.site && !guest,
      tent = mine ? t.tent : guest?.tent;
    v.tile(q.x - 0.6, q.z - 0.6, 2.2, 2.2, '#b2c565', '#f9e4ac');
    place(q, (x, y) => {
      v.oval(x, y + 3, 28, 8, '#54363545');
      if (!tent) {
        b(x - 2, y - 20, 4, 23, ink);
        b(x - 1, y - 19, 13, 7, '#fbd688');
        b(x + 1, y - 17, 7, 2, '#ba6140');
        return;
      }
      for (let j = 0; j < 36; j++) {
        const w = 1 + Math.round(0.59 * j);
        b(x - w - 9, y + j - 35, 2 * w + 23, 2, ink);
        b(x - w - 8, y + j - 34, 2 * w + 21, 1, mine ? '#df6c41' : '#408579');
        b(x - w - 7, y + j - 34, 2 * w, 1, mine ? '#f9b350' : '#84c392');
        if (j > 8) b(x - Math.floor(j * 0.35) - 7, y + j - 34, Math.floor(j * 0.7), 1, '#623b3f');
      }
      if ((mine && t.bags) || guest)
        for (let a of [-1, 1]) {
          b(x + a * 6 - 12, y - 5, 10, 12, ink);
          b(x + a * 6 - 11, y - 4, 8, 10, '#529fa0');
          b(x + a * 6 - 11, y - 4, 8, 3, '#fbe7b2');
        }
      if (mine && t.light) {
        v.oval(x - 6, y - 10, 30, 26, '#ffdb6545');
        b(x - 8, y - 17, 4, 7, '#fff0a1');
      }
      if (mine && t.tarp) {
        b(x - 35, y - 39, 2, 38, ink);
        b(x + 35, y - 39, 2, 38, ink);
        b(x - 37, y - 40, 74, 6, '#275e66');
        b(x - 33, y - 39, 66, 2, '#83cfbf');
      }
    });
  });
}

// A continuous bench with the standard one-tile seating anchors. Each segment has
// a separate back layer so it occludes the sitter only from the rear.
const cache = new Map();
export function bench(p, r) {
  const key = JSON.stringify([p, r]);
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'),
    layer = document.createElement('canvas');
  for (const v of [c, layer]) {
    v.width = 60;
    v.height = 58;
  }
  const g = c.getContext('2d'),
    h = layer.getContext('2d'),
    ink = '#60393a',
    wood = ['#d59350', '#90472f', '#e3c88a'][p.wood];
  const u = [1, 1, -1, -1][r],
    v = [1, -1, -1, 1][r];
  const paint = (x, z, y, w, d, height, color) => {
    const pos = (i, j, k) => [
      Math.round(30 + 24 * (i * u - j * v)),
      Math.round(44 + 12 * (i * v + j * u) - k),
    ];
    const poly = (a, c) => {
      h.beginPath();
      a.forEach(([i, j, k], n) => {
        const [x, y] = pos(i, j, k);
        n ? h.lineTo(x, y) : h.moveTo(x, y);
      });
      h.closePath();
      h.fillStyle = c;
      h.fill();
      h.strokeStyle = ink;
      h.lineWidth = 0.85;
      h.stroke();
    };
    const right = x + (v > 0 ? w : 0),
      front = z + (u > 0 ? d : 0),
      top = y + height;
    poly(
      [
        [right, z, y],
        [right, z + d, y],
        [right, z + d, top],
        [right, z, top],
      ],
      color,
    );
    poly(
      [
        [x, front, y],
        [x + w, front, y],
        [x + w, front, top],
        [x, front, top],
      ],
      color,
    );
    poly(
      [
        [x, z, top],
        [x + w, z, top],
        [x + w, z + d, top],
        [x, z + d, top],
      ],
      color,
    );
  };
  const back = () => {
    if (!p.back) return;
    for (const x of [-0.42, 0.34]) paint(x, -0.37, 12, 0.09, 0.08, 17, wood);
    paint(-0.5, -0.4, 18, 1, 0.1, 10, p.cushion ? p.color : wood);
    paint(-0.5, -0.4, 28, 1, 0.1, 2, p.trim);
    if (p.motif)
      for (let i = -1; i < 2; i++) paint(i * 0.055, -0.26, 22 - Math.abs(i), 0.05, 0.05, i ? 3 : 6, p.trim);
  };
  const flush = () => {
    g.drawImage(layer, 0, 0);
    h.clearRect(0, 0, 60, 58);
  };
  if (u > 0) {
    back();
    flush();
  }
  for (const x of [-0.43, 0.32])
    for (const z of [-0.3, 0.19]) {
      paint(x, z, 0, p.legs === 2 ? 0.18 : 0.1, 0.11, 11, wood);
      if (p.legs === 1) paint(x - 0.03, z - 0.03, 3, 0.16, 0.17, 3, p.trim);
    }
  paint(-0.5, -0.36, 9, 1, 0.72, 3, wood);
  paint(-0.5, -0.35, 12, 1, 0.7, 1, p.trim);
  if (p.cushion) paint(-0.49, -0.33, 13, 0.98, 0.66, 3, p.color);
  flush();
  if (u < 0) {
    back();
    g.drawImage(layer, 0, 0);
  }
  const out = { c, w: 60, h: 58, dx: -30, dy: -44, mask: g.getImageData(0, 0, 60, 58).data, layer };
  if (cache.size > 120) cache.clear();
  cache.set(key, out);
  return out;
}
export function benchPlan(view, o) {
  const piece = view.pieces?.get(o.id);
  return piece?.plan.kind < 2 && !piece.restored && /chair|bench/.test(o.defId) ? piece.plan : null;
}
