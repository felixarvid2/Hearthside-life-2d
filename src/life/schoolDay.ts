import type { WorldState, Person } from '../core/types';
import {postOf} from '../world/city/body';
import { profile } from './arc';
import { type LifeContext, fail, ok } from './shared';
import { buildNavGrid, isFree, findPathGrid } from '../world/navgrid';
export const stations = [
  [8, 10],
  [12, 10],
  [16, 10],
  [10, 15],
  [15, 19],
  [8, 6],
] as const;
export const attending = (p: Person) =>
  p.location.kind === 'offlot' && p.location.place === 'school' && !p.location.transit;
export function pupilPosition(s: WorldState, p: Person) {
  const d=postOf(p);
  if(d?.type==='school')return {x:Math.floor(d.x),z:Math.floor(d.z)};
  const z = s.journal?.arc?.people[p.id]?.score;
  const lot = s.lots[p.school?.campusId??s.journal!.chapters.school];
  const day = Math.floor(s.clock.minutes / 1440);
  return z?.walkDay === day
    ? { x: z.schoolX, z: z.schoolZ }
    : { x: lot?.entry.x ?? 12, z: lot?.entry.z ?? 23 };
}
export function schoolWalk(c: LifeContext, p: Person, n: number, v: string, other?: string) {
  const { s } = c,
    b = profile(s, p),
    z = b.score,
    lot = s.lots[p.school?.campusId??s.journal!.chapters.school];
  if (!p.school || !attending(p) || !lot || !Number.isInteger(n) || n<0 || n > 6 || z.lesson > s.clock.minutes)
    return fail('Wait for a free school period.');
  const [x, y] = n === 6 ? v.split(',').map(Number) : stations[n];
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= lot.width || y < 0 || y >= lot.depth)
    return fail('Choose a school tile.');
  if(n===4&&other&&(!s.people[other]||!attending(s.people[other])||s.people[other].location.lotId!==lot.id))return fail('Choose a classmate here.');
  const grid = buildNavGrid(lot, c.db, 0);
  const goals = [{ x, z: y }];
  if (n !== 6)
    for (const [dx, dz] of [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ])
      if (!isFree(grid, x, y)) goals.push({ x: x + dx, z: y + dz });
  const post=postOf(p);
  const from = post?.back ? {x:Math.floor(post.back.x),z:Math.floor(post.back.z)} : pupilPosition(s, p),
    path = findPathGrid(
      grid,
      from,
      goals.filter((t) => isFree(grid, t.x, t.z)),
    );
  if (!path || path.length > 80) return fail('Choose an accessible spot.');
  z.walkDay = Math.floor(s.clock.minutes / 1440);
  z.schoolX = from.x;
  z.schoolZ = from.z;
  z.walkTo = n;
  b.choice.seatmate = other || '';
  if(post?.type==='school'){
    const dest=path.at(-1)??from;
    post.manual={x:dest.x,z:dest.z,station:n};
    post.key='';post.change=s.clock.minutes;delete post.reached;
    delete b.choice.steps;
    return ok;
  }
  b.choice.steps = path.map((t) => t.x.toString(36) + t.z.toString(36)).join('');
  return ok;
}
export function schoolStep(s: WorldState, p: Person) {
  const b = s.journal!.arc.people[p.id];
  if (!b || b.score.walkTo === undefined) return;
  const z = b.score;
  if (!attending(p) || z.walkDay !== Math.floor(s.clock.minutes / 1440)) {
    delete z.walkTo;
    delete b.choice.steps;
    return;
  }
  const d=postOf(p);
  if(d?.type==='school'){
    z.schoolX=Math.floor(d.x);
    z.schoolZ=Math.floor(d.z);
    if(!d.manual){
      // Resume a pre-city classroom walk from the real position.
      const legacy=b.choice.steps?.slice(-2);
      const n=z.walkTo??0;
      const [x,y]=legacy?.length===2?[parseInt(legacy[0],36),parseInt(legacy[1],36)]:(stations[n]??[z.schoolX,z.schoolZ]);
      d.manual={x,z:y,station:n};d.key='';
    }
    delete b.choice.steps;
    if(d.key!=='request'||d.reached===undefined)return;
  }
  const route = b.choice.steps || '';
  if (route.length >= 2) {
    z.schoolX = parseInt(route[0], 36);
    z.schoolZ = parseInt(route[1], 36);
    b.choice.steps = route.slice(2);
    if (route.length > 2) return;
  }
  const n = z.walkTo;
  delete z.walkTo;
  delete b.choice.steps;
  if (n === 5) {
    z.focus = s.clock.minutes + 60;
    return;
  }
  if (n < 5) return { n, other: b.choice.seatmate };
}
