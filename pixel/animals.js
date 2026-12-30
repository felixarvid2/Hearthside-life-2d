// Animals occupy metres and floors, just like their carers. Draw a single
// copy at home, in a clinic, or on the actual transport service.
import { rotate } from './city/camera';
import { sample, passenger, vehicle, waterborne } from '../src/world/city/itinerary';
import { eventing, riderPose } from './equestrian';
import { stockSprite } from './stock';
import { petAt } from '../src/sim/animals/body';
import { petSprite } from './companions';
const edge = '#482638';
function stamp(view, s, a, x, y, dx, dz, walking, mounted = false) {
  const g = view.ctx;
  const pet = petAt(s, a);
  const [u, v] = rotate(dx, dz, view.r);
  const reduced = view.opts.reducedMotion;
  const age = Math.floor(s.clock.minutes / 1440) - a.born;
  const t = reduced ? 0 : view.clock;
  const cycle = t * (walking ? 8.6 : 4.7) + a.index * 1.17;
  const hop = walking ? Math.abs(Math.sin(cycle)) : 0;
  g.save();
  g.translate(Math.round(x), Math.round(y));
  g.scale(u - v < 0 ? -1 : 1, 1);
  if (!pet) {
    stockSprite(g, a, age, t, walking, u, v, riderPose(g, s, view, a, u, v, t, mounted));
    g.restore();
    return;
  }
  const look = s.journal?.square?.books[a.house]?.t['pet' + a.index] || '';
  const cat = a.species === 'cat';
  const rest = !walking && a.task === 'sleep';
  const food = !walking && a.task === 'eat';
  const move =
    !walking && a.term && (a.task === 'agility' ? a.goal || '1' : a.task === 'train' ? a.goal || '0' : '');
  const leap = move === '1' ? Math.round(13 * Math.max(0, Math.sin(cycle))) : 0;
  const weave = move === '2' ? Math.round(Math.sin(cycle) * 6) : 0;
  const frolic = !walking && a.task === 'play';
  const rect = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  rect(-9, 0, 20, 2, '#43273350');
  rect(-6, 2, 14, 1, '#43273338');
  if (food) {
    rect(5, -3, 11, 5, edge);
    rect(6, -2, 9, 3, '#da5453');
    rect(7, -4, 7, 2, '#f9c671');
  }
  if (frolic) {
    const f = Math.sin(3 * t),
      px = 12 + f * 10,
      py = -2 - Math.abs(Math.cos(t * 3)) * 9;
    rect(px, py - 2, 5, 5, edge);
    rect(px + 1, py - 3, 3, 7, edge);
    rect(px + 1, py - 2, 3, 5, '#ff994a');
    rect(px + 2, py - 1, 2, 2, '#ffecac');
  }
  if (move === '2')
    for (const i of [-14, 12]) {
      rect(i, -13, 3, 14, edge);
      rect(i + 1, -12, 1, 11, '#ffd055');
    }
  if (move === '1') {
    rect(-8, -9, 16, 2, edge);
    rect(-9, -12, 2, 13, '#dc7946');
    rect(6, -12, 2, 13, '#dc7946');
  }
  if (!walking && a.task === 'wash') {
    for (let i = 0; i < 5; i++) {
      const f = (t * 1.3 + i * 0.2) % 1;
      rect(-8 + i * 4, -8 - 10 * f, 4, 4, '#86d2ea');
      rect(-7 + i * 4, -7 - 10 * f, 2, 2, '#fffdda');
    }
  }
  g.translate(weave, -Math.round(hop * 2) - leap);
  const pose = {
    sleep: rest,
    rear: u + v < -0.12,
    face: Math.abs(u - v) < 0.18,
    eat: food && Math.sin(cycle) > -0.1,
    sit: !walking && (move === '0' || a.task === 'rest' || a.task === 'wait'),
    blink: t > 0 && (t + age * 0.63) % 4.4 < 0.16,
    paw: frolic ? Math.max(0, Math.round(4 * Math.sin(cycle))) : 0,
    breath: Math.round(Math.sin(2.6 * t)) * 0.65,
    tail: Math.round(Math.sin(cycle) * (cat ? 2 : 3)),
  };
  petSprite(g, pet, 0, 0, walking ? t * 1.25 : 0, age, look, pose);
  if (!walking && a.task === 'exam') {
    rect(-5, -28, 9, 9, edge);
    rect(-4, -27, 7, 7, '#fff9d6');
    rect(-3, -25, 5, 2, '#d95149');
    rect(-1, -27, 2, 6, '#d95149');
  }
  if (rest) {
    const climb = t ? Math.floor((t % 1.6) * 3) : 0;
    rect(5, -17 - climb, 4, 1, '#fff8dd');
    rect(7, -16 - climb, 1, 1, '#fff8dd');
    rect(6, -15 - climb, 1, 1, '#fff8dd');
    rect(5, -14 - climb, 4, 1, '#fff8dd');
  }
  g.restore();
}
export function localAnimals(v, s, lot, add) {
  eventing(v, s, lot, add);
  for (const a of Object.values(s.animals ?? {})) {
    if (a.bound || a.lotId !== lot.id || a.level !== v.level) continue;
    const walking = a.posture === 'walking';
    const [x, y] = v.project(a.x, a.z, a.rise || 0);
    add(y + (a.rise || 0) * 30 + 1, () => {
      stamp(v, s, a, x, y, Math.sin(a.facing), Math.cos(a.facing), walking);
      const large = a.species === 'horse' || a.species === 'cow';
      v.hits.push({p:{kind:'animal',animalId:a.id},
        test:(u,w)=>Math.abs(u-x)<(large?19:12)&&w<y+3&&w>y-(large?29:19)})
    });
  }
}
export function animalTravel(f, r) {
  const i = r.people.length - 1;
  const a = f.s.animals?.[r.people[i]];
  if (!a || r.id !== a.bound) return;
  const mounted =
    a.ride &&
    i === 1 &&
    r.people.every((id) => {
      const route = r.approaches?.[id];
      return f.now > (route?.leave?.at(-1)?.at ?? r.start) && f.now < (route?.arrive?.[0]?.at ?? r.end);
    });
  const q = mounted ? sample(r.stops, f.now) : passenger(r, f.now, i);
  if (vehicle(q.by) || waterborne(q.by)) return;
  const [x, y] = f.project(q.x, q.z, q.height);
  if (!f.visible(x, y, 70, 95)) return mounted;
  f.queue.push([
    y + q.height * 30 + 1,
    () => {
      if (i === 1 && a.species === 'dog') {
        const p = passenger(r, f.now, 0);
        const [u, v] = f.project(p.x, p.z, p.height);
        if (Math.hypot(u - x, v - y) < 46) {
          const g = f.v.ctx;
          g.save();
          g.beginPath();
          g.moveTo(u, v - 16);
          g.quadraticCurveTo((x + u) / 2, Math.max(v, y) - 4, x, y - 9);
          g.strokeStyle = '#6b3850';
          g.lineWidth = 1.5;
          g.stroke();
          g.restore();
        }
      }
      stamp(f.v, f.s, a, x, y, q.direction.x, q.direction.z, q.moving, mounted);
      if (mounted) f.v.visible.set(r.people[0], [x, y - 24]);
    },
  ]);
  return mounted;
}
