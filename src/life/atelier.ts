import {coveredBy,roofProfile} from '../world/free/canopy';
import type { LifeContext } from './shared';
import { active, fail, ok, ref } from './shared';
import type { ContentDB } from '../content/types';
import { emptyPlan, drawRoom, changeOpening, furnish } from './studio/draw';
import { staircase, cover } from './studio/storeys';
import type { Blueprint, XY } from './studio/model';
import { exteriorOf } from '../content/exterior';
import type { Roof } from '../core/types';

export type FinishAction = {
  kind: 'detail';
  part: 'key' | 'window' | 'roof';
  id: string;
  n: number;
  guest?: string;
  dormer?: boolean;attic?:boolean; width?:number;
};
export function clearance(r: Roof) {
  let good = 0;
  if(r.rings){
     const profile=roofProfile(r);
     for(let x=r.x0+.125;x<r.x1;x+=.25)for(let z=r.z0+.125;z<r.z1;z+=.25)
       if(coveredBy(r,{x,z})&&profile.rise({x,z},true)>=1.8)good+=1/16;
     return Math.round(good*100)/100;
  }
  const width = r.ridge === 'h' ? r.z1 - r.z0 : r.x1 - r.x0,
    length = r.ridge === 'h' ? r.x1 - r.x0 : r.z1 - r.z0;
  for (let i = 0; i < width; i++)
    for (let j = 0; j < length; j++)
      if (
        Math.min(i + 0.5, width - i - 0.5) * Math.tan((r.pitch * Math.PI) / 180) >= 1.8 ||
        (r.dormer && Math.abs(j + 0.5 - length / 2) <= (r.dormerWidth||2)/2 && i >= width / 2)
      )
        good++;
  return good;
}
export function detail(c: LifeContext, a: FinishAction) {
  const { s } = c,
    l = s.lots[s.activeLotId],
    k = s.journal!.coast;
  const no = fail('Select a feature on your property.');
  if (
    !ref(a.id) ||
    !(active(s).homeLotId === l.id || (k.lots[0] === l.id && k.owners.includes(s.activeHouseholdId)))
  )
    return no;
  const o = l.openings[a.id],
    r = l.roofs?.[a.id];
  if (!Number.isInteger(a.n)) return no;
  let next, prev;
  if (a.part === 'roof') {
    if (!r) return no;
    const def = exteriorOf(c.db).roofStyles[r.styleId];
    if (!def || a.n < def.pitchMin || a.n > def.pitchMax) return no;
    prev = { pitch: r.pitch, dormer: r.dormer,attic:r.attic,dormerWidth:r.dormerWidth };
    next = { pitch: a.n, dormer: !!a.dormer,attic:!!a.attic,dormerWidth:Math.min(6,Math.max(1,a.width||2)) };
  } else {
    if (!o || a.n < 0 || a.n > 3) return no;
    if (a.part === 'key') {
      if (a.guest && (!ref(a.guest) || !s.people[a.guest])) return no;
      prev = { access: o.access, guestKey: o.guestKey };
      next = { access: a.n, guestKey: a.guest || '' };
    } else {
      prev = { trim: o.trim };
      next = { trim: a.n };
    }
  }
  const update = (patch: object) => {
    Object.assign(a.part === 'roof' ? r! : o, patch);
    c.events.emit({ type: 'lot.changed', lotId: l.id, what: a.part === 'roof' ? 'roofs' : 'openings' });
    return ok;
  };
  const after = next,
    before = prev;
  return (
    c.build?.({
      label: l.name,
      apply: () => update(after),
      revert: () => update(before),
      reapply: () => update(after),
    }) || no
  );
}
export function kitchen(db: ContentDB, a: Blueprint, p: XY, level: number) {
  const units: [number, number, string, 0 | 1 | 2 | 3][] = [
    [0, 0, 'fridge-standard', 0],
    [1, 0, 'counter-sink', 0],
    [2, 0, 'counter-drawers', 0],
    [3, 0, 'stove-basic', 0],
    [4, 0, 'counter-corner-round', 0],
    [4, 1, 'counter-basic', 3],
    [1, 3, 'counter-bar', 2],
    [2, 3, 'counter-bar', 2],
  ];
  for (const [x, z, id, rot] of units) {
    const res = furnish(db, a, { x: p.x + x, z: p.z + z }, level, id, rot);
    if (!res.ok) return res;
  }
  return ok;
}
export function bakery(db: ContentDB, name: string) {
  const a = emptyPlan(name, 16);
  for (const i of [0, 1]) drawRoom(a, { x: 1, z: 1 }, { x: 10, z: 8 }, i);
  kitchen(db, a, { x: 1, z: 1 }, 0);
  furnish(db, a, { x: 4, z: 6 }, 0, 'counter-basic', 0);
  furnish(db, a, { x: 3, z: 6 }, 0, 'counter-drawers', 0);
  staircase(db, a, { x: 8, z: 3 }, 0, 0, 'stair-landing');
  changeOpening(a, { x: 10, z: 6 }, 0, 'e', 'door-glazed');
  changeOpening(a, { x: 3, z: 8 }, 0, 's', 'window-sash');
  furnish(db, a, { x: 2, z: 2 }, 1, 'bed-double-oak', 0);
  furnish(db, a, { x: 5, z: 2 }, 1, 'bed-single-pine', 0);
  furnish(db, a, { x: 3, z: 6 }, 1, 'sofa-tweed', 0);
  cover(db, a, { x: 1, z: 1 }, { x: 10, z: 8 }, 1, 'gable', 'cedar-shake', 35);
  return a;
}

export function stationHouse(db:ContentDB,name:string){
 const a=bakery(db,name)
 drawRoom(a,{x:11,z:1},{x:14,z:4},0)
 drawRoom(a,{x:11,z:5},{x:14,z:8},0)
 furnish(db,a,{x:12,z:2},0,'billiard-table',0)
 furnish(db,a,{x:12,z:6},0,'model-railway',0)
 furnish(db,a,{x:14,z:1},0,'counter-basic',1)
 furnish(db,a,{x:14,z:5},0,'counter-basic',1)
 changeOpening(a,{x:13,z:8},0,'s','window-sash')
 changeOpening(a,{x:14,z:3},0,'e','door-glazed')
 changeOpening(a,{x:14,z:7},0,'e','door-glazed')
 cover(db,a,{x:11,z:1},{x:14,z:8},0,'gable','cedar-shake',28)
 return a
}
