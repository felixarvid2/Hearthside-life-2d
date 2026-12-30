import { avatar } from './figures';
import { currentOutfit } from '../src/characters/outfits';
import { drawClip } from './quarter';
import { clip } from './gestures';

export function schoolyard(v, s, lot, add) {
  const box = (...a) => v.box(...a);
  const gold = '#f5b04a',
    paper = '#fff2c8',
    ink = '#58363b';
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 1 + (i % 2); j++)
      v.tile(
        15 + (j - 0.25 * (i % 2)) * 0.67,
        18 + i * 0.67,
        0.61,
        0.61,
        i % 2 ? '#c29778' : '#dea576',
        paper,
      );
  const [x, y] = v.project(11, 19);
  add(y, () => {
    box(x - 2, y - 46, 5, 47, ink);
    box(x - 14, y - 45, 29, 18, ink);
    box(x - 12, y - 43, 25, 14, '#287069');
    for (const d of [-1, 1]) {
      box(x + d * 5 - 4, y - 41, 9, 10, paper);
      box(x + d * 5 - 3, y - 38, 6, 1, gold);
      box(x + d * 5 - 3, y - 35, 5, 1, gold);
    }
    v.oval(x, y - 52, 12, 12, ink);
    v.oval(x, y - 52, 10, 10, paper);
    for (const [a, r] of [
      [s.clock.minutes / 720, 5],
      [s.clock.minutes / 60, 8],
    ])
      for (let i = 0; i <= r; i++)
        box(x + i * Math.sin(a * 2 * Math.PI), y - 52 - i * Math.cos(a * 2 * Math.PI), 2, 2, ink);
  });
  if(v.cityPart)return;
  const seats = Object.values(lot.objects).filter((o) => o.defId === 'chair-desk');
  const pupils = Object.values(s.people)
    .filter((p) => p.location.place === 'school' && (!p.location.lotId || p.location.lotId === lot.id))
    .sort(
      (a, b) => Number(b.householdId === s.activeHouseholdId) - Number(a.householdId === s.activeHouseholdId),
    );
  pupils.slice(0, seats.length).forEach((p, i) => {
    const o = seats[i],
      schedule=s.journal?.arc?.people[p.id]?.score,
      period=schedule?.lesson>s.clock.minutes?schedule.period:-1,
      yard=period===4,lunch=period===3,
      manual=schedule?.walkDay===Math.floor(s.clock.minutes/1440),
      [u,z] = manual?v.project(schedule.schoolX+.5,schedule.schoolZ+.5):yard?v.project(15.3+i%2,18.3+Math.floor(i/2)):v.project(o.x + 0.5, o.z + 0.5);
    add(z + 1, () => {
      const out = currentOutfit(p),
        back = v.r === 0 || v.r === 3;
      const a = avatar(p.appearance, out, manual&&schedule.walkTo!==undefined?1+Math.floor(v.clock*5)%2:0, back, false, false, '', p.lifeStage);
      const f = v.opts.reducedMotion ? 0.45 : ((s.clock.minutes + (v.betweenTicks || 0)) / 8 + i * 0.23) % 1;
      const c = clip(yard?88:lunch?3:period===2?35:period===0?17:20, 0, f, !!v.opts.reducedMotion);
      if(manual&&schedule.walkTo!==undefined){
        v.ctx.drawImage(a,u-20,z-50);return
      }
      if(period<0)Object.assign(c, {
        prop: 'none',
        x: 10,
        y: -15 - 14 * Math.max(0, Math.sin(f * Math.PI * 2)) ** 8,
        l: -5,
        h: -14,
        tilt: 0.04,
        foot: 0,
        down: 0,
      });
      v.ctx.save();
      v.ctx.translate(Math.round(u), Math.round(z) - (yard?0:7));
      v.ctx.scale(v.r % 2 ? -1 : 1, 1);
      drawClip(v.ctx, a, p, c, out, !yard&&!manual, back);
      v.ctx.restore();
    });
  });
}
