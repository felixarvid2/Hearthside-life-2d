import { phrases, expected, interval } from '../src/world/fencing';
export function foilPose(v, s, p, act, t, u, y, size, mirror) {
  if (act?.data?.chapter !== 'court.foil' || !act.data.ready || act.phase !== 'perform') return;
  const job = s.journal.chapters.jobs.find((j) => j.bout && j.pending.includes(act.id));
  if (!job) return;
  const b = job.bout,
    i = job.who.indexOf(p.id),
    q = s.people[job.who[1 - i]].location;
  if (q.kind !== 'lot') return;
  const [px, py] = v.project(q.x, q.z, q.rise || 0);
  const still = v.opts.reducedMotion;
  const action = expected(b, i);
  const at = still ? 0.05 : (Math.max(0, s.clock.minutes - job.started) / interval) % 1;
  const pulse = still ? 0 : Math.sin(v.clock * 5);
  const stretch = Math.max(0, 1 - Math.abs(at - 0.75) * 5);
  const attack = action === 0 ? stretch : action === 1 ? Math.max(0, 1 - Math.abs(at - 0.86) * 9) : 0;
  const feint = action === 2 ? Math.sin(at * Math.PI * 4) : 0;
  const guard = action === 1 ? Math.sin(at * Math.PI) ** 2 : 0;
  const back = action === 3 ? Math.sin(at * Math.PI) : 0;
  const salute = b.rounds.length >= phrases || s.clock.minutes - job.started < 1;
  const fraction = ((px - u) * mirror) / size;
  const hand = salute ? 8 : 9 + 8 * attack + feint * 3 + guard * 2 - 3 * back;
  const pitch = (py - y) / size;
  const rise = salute ? -16 : -14 + pulse + pitch * 0.12 - guard * 6 + feint * 3;
  const dx = Math.round(attack * 4 + feint - 3 * back);
  return {
    scene: -1,
    verb: 'foil',
    prop: '',
    down: 1 + 3 * attack + guard,
    foot: 3 + 5 * attack - 3 * back,
    tilt: 0.04 + attack * 0.16 + 0.055 * feint - back * 0.13,
    head: attack * 2 - 1,
    turn: guard * 0.4,
    x: hand,
    y: rise,
    l: -10 - attack * 6,
    h: -12 - stretch * 7 + back * 4,
    i,
    guard,
    salute,
    stretch,
    dx,
    bx: salute ? 6 : Math.max(hand + 5, 0.53 * fraction) + attack * 6 + feint * 2 - back * 5,
    by: salute ? -35 : pitch * 0.5 - 15 - guard * 10 + feint * 4 - 4 * (1 - stretch) + back * 8,
  };
}
const rect = (g, x, y, w, h, c) => {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), w, h);
};
function line(g, ax, ay, x, y, w, colour) {
  const n = Math.max(Math.abs(x - ax), Math.abs(y - ay)) || 1;
  for (let a = 0; a <= n; a++) rect(g, ax + ((x - ax) * a) / n, ay + ((y - ay) * a) / n, w, w, colour);
}
export function equipment(g, c, back) {
  const dark = '#3a293f',
    sash = c.i === 0 ? '#3775ad' : '#cd524c',
    lit = '#fff4d6';
  // Bib, coloured cuff and mesh mask.
  rect(g, -6, -17, 13, 9, dark);
  rect(g, -5, -16, 11, 7, '#e1e2d6');
  for (let x = -5; x < 6; x++) rect(g, x, -14 + Math.round(0.4 * x), 2, 3, sash);
  rect(g, -9, -34, 19, 12, dark);
  rect(g, -7, -36, 15, 16, dark);
  rect(g, -8, -33, 17, 9, back ? '#e1e2d6' : '#58627a');
  rect(g, -6, -35, 13, 2, lit);
  rect(g, -6, -24, 14, 3, sash);
  if (!back)
    for (let k = -6; k < 9; k += 3) for (let j = -33; j < -24; j += 3) rect(g, k, j, 1, 1, '#bcccd4');
  else rect(g, 0, -33, 2, 10, sash);
  g.save();
  g.translate(Math.round(c.foot * 0.35), Math.round(c.down * 0.5));
  g.rotate(c.tilt);
  const sx = c.x,
    sy = c.y;
  line(g, sx, sy, c.bx, c.by, 3, dark);
  line(g, sx + 1, sy + 1, c.bx + 1, c.by + 1, 1, '#dcf8ff');
  rect(g, sx - 1, sy - 2, 5, 6, dark);
  rect(g, sx, sy - 1, 3, 4, '#d7e8eb');
  rect(g, sx - 3, sy, 4, 3, sash);
  rect(g, c.bx, c.by, 3, 3, sash);
  if (c.stretch > 0.7 && !c.salute) {
    for (const [x, y] of [
      [-2, -3],
      [3, 4],
      [-1, 2],
      [5, -2],
    ])
      rect(g, c.bx + x, c.by + y, 2, 2, '#ffec89');
  }
  g.restore();
}
