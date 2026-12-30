// Solsund's stone fountain doubles as a signal tower.
export function lightHouse(g, x, y, lit, t, mini = false) {
  const h = '#523243',
    red = '#bc443b',
    gold = '#ffd97a',
    sky = '#88dedb',
    paper = '#ffeac7';
  function r(u, v, w, d, c) {
    g.fillStyle = c;
    g.fillRect(Math.round(x + u), Math.round(y + v), w, d);
  }
  const spin = Math.sin(t * 1.35);
  if (lit && !mini) {
    for (let i = 8; i < 95; i += 2) {
      const place = spin * i;
      const rise = i * (0.18 * Math.cos(t * 1.35) - 0.24);
      r(place, -42 + rise, 3, Math.max(1, Math.round(i * 0.16)), '#ffe38520');
    }
  }
  for (let i = 0; i < 30; i++) {
    const w = 7 + Math.floor(i / 6);
    r(-w, -32 + i, 2 * w, 1, h);
    r(-w + 1, -32 + i, 2 * w - 3, 1, i < 3 || (i >= 11 && i < 19) ? red : paper);
    r(w - 4, -32 + i, 3, 1, i < 3 || (i >= 11 && i < 19) ? '#8f3442' : '#cfaa8a');
  }
  r(-13, -3, 26, 3, h);
  r(-12, -2, 24, 1, '#aa7262');
  for (const v of [-10, -28]) {
    r(-2, v, 5, 6, h);
    r(-1, v + 1, 3, 4, lit ? gold : '#65839c');
  }
  r(-12, -35, 24, 4, h);
  r(-10, -34, 20, 1, '#d19460');
  r(-8, -44, 16, 10, h);
  r(-6, -43, 12, 8, lit ? gold : sky);
  r(-4, -43, 1, 8, '#a66a45');
  r(4, -43, 1, 8, '#a66a45');
  if (lit) {
    const u = Math.round(spin * 4);
    r(u - 2, -41, 5, 3, '#fffae7');
    r(u, -43, 1, 7, '#fff');
  }
  for (let i = 0; i < 8; i++) {
    r(-i - 2, i - 52, 4 + i * 2, 1, h);
    r(-i - 1, i - 51, 2 + i * 2, 1, i === 7 ? h : red);
    if (i > 2 && i < 7) r(-i, i - 51, 3, 1, '#ee7652');
  }
  r(-1, -55, 2, 4, h);
  r(-1, -56, 2, 2, gold);
}
export function portLook(view, s, lot, add, t) {
  const x = s.journal.square.books,
    town = x.town,
    lit = town.n.beacon;
  const o = Object.values(lot.objects).find((o) => o.defId === 'fountain-park');
  if (o) {
    const [u, v] = view.project(o.x + 1, o.z + 1);
    add(v + 11, () => lightHouse(view.ctx, Math.round(u), Math.round(v - 13), lit, t));
  }
  const a = x[s.activeHouseholdId];
  if (!a?.n.magic || a.n.mystery >= 4) return;
  const stop = [
    [16, 28],
    [8, 18],
    [23, 19],
    [16, 9],
  ][a.n.mystery || 0];
  if (!stop) return;
  const [u, v] = view.project(stop[0] + 0.5, stop[1] + 0.5);
  add(v + 1, () => {
    const r = (x, y, w, h, c) => {
      view.ctx.fillStyle = c;
      view.ctx.fillRect(Math.round(x), Math.round(y), w, h);
    };
    if (!a.n.mystery) {
      for (let i = 0; i < 4; i++) {
        r(u - 3 + i, v - 3 - i, 6 - i, 1, '#346066');
        r(u - 2 + i, v - 4 - i, 3, 1, '#61ffe1');
      }
    }
    for (let i = 0; i < 3; i++) {
      const k = t * 1.8 + i * 2.094;
      const x = Math.round(u + 8 * Math.cos(k)),
        y = Math.round(v - 8 + 4 * Math.sin(k) - 3 * Math.cos(t * 3));
      r(x - 1, y, 3, 1, '#44cfbd');
      r(x, y - 2, 1, 5, '#fcfff3');
    }
  });
}
