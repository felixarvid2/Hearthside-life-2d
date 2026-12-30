import { avatar } from './figures';
import { outfitFor } from '../src/characters/outfits';
const ink = '#492734',
  cream = '#fff0c4',
  teal = '#347a72',
  red = '#c85042',
  gold = '#ffd159';
function pen(g) {
  const r = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  function line(x, y, u, v, w, c) {
    const steps = Math.max(1, Math.ceil(Math.abs(x - u)), Math.ceil(Math.abs(y - v)));
    for (let i = 0; i <= steps; i++) r(x + ((u - x) * i) / steps, y + ((v - y) * i) / steps, w, w, c);
  }
  return { r, line };
}
export function eventing(v, s, lot, add) {
  for (const a of Object.values(s.animals ?? {})) {
    const ride = a.ride;
    if (!ride || ride.address !== lot.id || v.level !== 0 || ride.state === 'return') continue;
    const g = v.ctx,
      { r, line } = pen(g);
    ride.bars.forEach((q, i) => {
      const [x, y] = v.project(q.x + 0.5, q.z + 0.5);
      const next = i === ride.i,
        passed = i < ride.i;
      const color = passed ? teal : next ? red : '#855046';
      const jump = q.cue === 'jump',
        finish = q.cue === 'sprint';
      const stretch = finish ? 1.38 : jump ? 0.95 : 0.82;
      const posts = [1, -1].map((n) =>
        v.project(q.x + 0.5 + q.dz * n * stretch, q.z + 0.5 - q.dx * n * stretch),
      );
      const [[a, b], [c, d]] = posts;
      if (next)
        add(y - 28, () => {
          v.oval(x, y, 19, 10, '#ffc53974');
          v.oval(x, y, 15, 7, '#6a41285a');
          for (let i = 0; i < 8; i++) {
            const angle = i * Math.PI * 0.25 + (v.opts.reducedMotion ? 0 : v.clock * 1.5);
            r(x + Math.sin(angle) * 18 - 1, y + Math.cos(angle) * 9 - 1, 3, 2, gold);
          }
        });
      if (jump) {
        add(y - 0.1, () => {
          for (const k of [6, 12]) {
            line(a - 2, b - k - 1, c - 2, d - k - 1, 4, ink);
            line(a - 1, b - k, c - 1, d - k, 2, cream);
            for (let f = 0.05; f <= 0.98; f += 0.21)
              line(
                a - 1 + (c - a) * f,
                b - k + (d - b) * f,
                a - 1 + (c - a) * (f + 0.09),
                b - k + (d - b) * (f + 0.09),
                2,
                color,
              );
          }
        });
      }
      posts.forEach(([u, w], j) => {
        const height = finish ? 26 : jump ? 19 : 14;
        add(w + 0.25, () => {
          r(u - 5, w - 2, 11, 3, ink);
          r(u - 3, w - 3, 7, 3, '#cf874f');
          r(u - 2, w - height, 5, height, ink);
          r(u - 1, w - height + 1, 3, height - 3, cream);
          r(u - 1, w - height + 2, 1, height - 4, '#e3ac68');
          r(u - 3, w - height - 3, 7, 5, ink);
          r(u - 2, w - height - 2, 5, 3, next ? gold : color);
          if (finish) {
            r(u + 2, w - height - 2, 12, 9, ink);
            for (let a = 0; a < 3; a++)
              for (let b = 0; b < 2; b++)
                if ((a + b) % 2 === j) r(u + 3 + a * 3, w - height + b * 3, 3, 3, cream);
          } else if (!j || next) {
            for (let i = 0; i < 7; i++) {
              const sway = v.opts.reducedMotion ? 0 : Math.round(Math.sin(v.clock * 5 + i * 0.5));
              r(u + 2 + i, w - height + sway, 1, 7 - Math.floor(i / 2), color);
              r(u + 2 + i, w - height - 1 + sway, 1, 1, ink);
            }
          }
        });
      });
    });
  }
}
export function riderPose(g, s, view, a, u, v, t, mounted) {
  const race = a.ride;
  if (!race || (!mounted && race.state !== 'course')) return;
  const p = s.people[race.host];
  if (!p) return;
  const { r, line } = pen(g),
    back = u + v < 0,
    angle = Math.abs(u - v) < 0.4;
  const l = s.clock.minutes;
  const flight = view.opts.reducedMotion
    ? 0
    : Math.max(0, 1 - Math.abs(l - (race.leap ?? -99) - 0.65) / 0.65);
  const lift = Math.round(Math.sin(flight * Math.PI * 0.5) * 16);
  if (lift) {
    r(-15, 0, 30, 3, '#3a1c3366');
    g.translate(0, -lift);
  }
  const salute = race.action === 'salute' && l - race.turn < 1.6;
  const collect = race.action === 'collect' && l - race.turn < 0.75;
  return (x, y, step) => {
    const lean = lift ? 4 : collect ? -3 : salute ? 0 : race.gait === 2 ? 2 : 0;
    const bob = Math.round(Math.abs(step) * 2),
      hand = salute ? -26 : -9 + (lift ? 3 : 0);
    const kit = outfitFor(p, 'athletic');
    const body = avatar(p.appearance, kit, 0, back, false, !angle && Math.abs(u + v) < 0.37, '', p.lifeStage);
    g.save();
    g.translate(x, Math.round(y - bob));
    line(3, -9, 16, 6 + Math.round(step), 2, ink);
    line(3, -8, 16, 7 + Math.round(step), 1, '#c18355');
    const size = p.lifeStage === 'child' ? 31 : 36;
    g.drawImage(body, 0, 0, 40, 44, Math.round(-size / 2 + lean), -size + 1, size, size + 3);
    const helmet = -size + 6;
    r(lean - 9, helmet - 3, 18, 4, ink);
    r(lean - 7, helmet - 5, 14, 4, ink);
    r(lean - 6, helmet - 5, 10, 3, '#365071');
    r(lean - 8, helmet - 2, 17, 3, '#263452');
    r(lean - 10, helmet, 23, 2, ink);
    r(lean + 1, helmet - 4, 2, 4, cream);
    r(lean - 3, helmet - 4, 3, 1, '#758da2');
    const sleeve = kit.layers.top?.color ?? '#6a8a99';
    const handX = salute ? lean + 11 : lean + 7;
    line(lean - 6, -12, handX, hand, 4, ink);
    line(lean - 5, -12, handX, hand, 3, sleeve);
    r(handX, hand - 1, 5, 5, ink);
    r(handX + 1, hand, 3, 3, p.appearance.skin);
    for (const dir of angle ? [-1, 1] : [1]) {
      const z = dir * (angle ? 7 : 2);
      line(-3 + z, -2, z + 2, 2, 6, ink);
      line(-2 + z, -2, z + 3, 2, 4, '#445677');
      r(z, 4, 5, 8, ink);
      r(z + 1, 4, 2, 5, '#8e4a36');
      r(z - 1, 10, 8, 3, ink);
      r(z - 1, 12, 8, 1, gold);
    }
    if (view.selected === p.id) {
      const y = helmet - 15 - (view.opts.reducedMotion ? 0 : Math.round(1.7 * Math.sin(t * 4)));
      for (let i = -6; i <= 6; i++) {
        const w = 5 - Math.floor(0.78 * Math.abs(i));
        r(-w - 1, y + i, 2 * w + 2, 1, ink);
        r(-w, y + i, 2 * w, 1, i < 1 ? gold : '#ec812e');
      }
      r(-2, y - 2, 2, 4, cream);
    }
    g.restore();
  };
}
