import {validBout,boutLength,type Bout} from '../world/fencing'
import {bathLayout} from '../world/baths'
import {validTrek,type Trek} from '../world/ridge'
import {type Descent,validRun} from '../world/downhill'
import {type Practice,checkPractice} from '../world/woodland'
import {rangeClosed} from './square/forest'
import {type FlightPlan,checkPlan} from '../world/flightPlan'
import {readyAnimal} from '../sim/animals/tasks'
import {tileKey} from '../core/ids';
import {atVenue} from './venueContext';
import type { WorldState, Person, TilePos, PlacedObject } from '../core/types';
import { active, fail, ok, type LifeContext, ref, natural } from './shared';
import type { Week } from './week';
import type { Workshop, Plan } from './workshop';
import type { Camp } from './tallskar';
export type Choice = {
  kind: 'chapter';
  page: 'week' | 'shop' | 'camp';
  action: string;
  personId: string;
  id?: string;
  other?: string;
  ids?: string[];
  n?: number;
  days?: number[];
  point?: TilePos;
  plan?: Plan;
  plans?: Plan[];
  rot?: number;
};
export type Job = {
  house: string;
  lot: string;
  who: string[];
  pending: string[];
  key: string;
  id: string;
  n: number;
  at: number;
  duration: number;
  started?: number;
  ascent?:Trek;
  descent?:Descent;
  bout?:Bout;
  practice?:Practice;
  orbit?:FlightPlan;
  design?:string;
  station?:string;
};
export type Chapters = {
  jobs: Job[];
  weeks: Record<string, Week>;
  shops: Record<string, Workshop>;
  school: string;
  rides: import('../core/types').ScheduledEvent[];
  schoolModes: Record<string, number>;
  island: string;
  camps: Record<string, Camp>;
};
export function chapters(s: WorldState, x?: Chapters): Chapters {
  const out: Chapters = {
    school: '',
    rides: [],
    schoolModes: {},
    jobs: [],
    weeks: {},
    shops: {},
    island: '',
    camps: {},
  };
  if (!x) return out;
  if (ref(x.school) && s.lots[x.school]?.venueType === 'school') out.school = x.school;
  for (const [id, n] of Object.entries(x.schoolModes || {}))
    if (ref(id) && s.people[id] && [0, 1, 2].includes(n)) out.schoolModes[id] = n;
  for (const e of Array.isArray(x.rides) ? x.rides : []) {
    if (
      e?.kind === 'custom' &&
      ref(e.personId) &&
      s.people[e.personId] &&
      Number.isFinite(e.at) &&
      e.data &&
      ['meet', 'out', 'back'].includes(String(e.data.leg)) &&
      ref(e.data.lotId) &&
      s.lots[e.data.lotId] &&
      ref(e.data.fromLotId) &&
      s.lots[e.data.fromLotId] &&
      typeof e.data.personIds === 'string' &&
      e.data.personIds.split(',').every((id: string) => ref(id) && s.people[id]) &&
      Number.isFinite(e.data.until) &&
      Number.isFinite(e.data.start)
    )
      out.rides.push(e);
  }
  if (ref(x.island) && s.lots[x.island]) out.island = x.island;
  for (const a of Array.isArray(x.jobs) ? x.jobs : []) {
    if (
      a &&
      ref(a.house) &&
      s.households[a.house] &&
      ref(a.lot) &&
      s.lots[a.lot] &&
      Array.isArray(a.who) &&
      a.who.every((id) => ref(id) && s.people[id]) &&
      Array.isArray(a.pending) &&
      a.pending.length &&
      a.pending.every((id) =>
        a.who.some((w) => s.people[w].queue.some((q) => q.id === id && q.interactionId === 'chapterTask')),
      ) &&
      Number.isFinite(a.at) &&
      natural(a.duration) &&
      (a.bout===undefined||(a.who.length===2&&a.who[0]!==a.who[1]&&a.key==='court.foil'&&a.duration===boutLength&&validBout(a.bout)))&&
      (a.ascent===undefined||(a.who.length>0&&validTrek(a.ascent)&&a.key==='mountain.team'))&&
      (a.descent===undefined||(a.who.length===1&&validRun(a.descent)&&a.key==='square.snow'+a.descent.sport))&&
      (a.practice===undefined||(['square.bow','square.round','square.plants'].includes(a.key)&&checkPractice(a.practice,a.who,s.lots[a.lot].width,s.lots[a.lot].depth))) &&
      (a.orbit===undefined||(a.key==='square.space'&&a.who.length>=1&&a.who.length<=4&&new Set(a.who).size===a.who.length&&
        checkPlan(a.orbit,a.started===undefined?0:s.clock.minutes-a.started,s.lots[a.lot].width,s.lots[a.lot].depth,a.duration))) &&
      ref(a.key)
    )
      out.jobs.push(a);
  }
  return out;
}
export const local = (s: WorldState, p?: Person) =>
  !!p && p.location.kind === 'lot' && p.location.lotId === s.activeLotId;
export const free = (s: WorldState, p?: Person) =>
  local(s, p) &&
  !p!.queue.some((a) => a.source !== 'autonomy' && !a.cancelRequested) &&
  p!.lifeStage !== 'baby';
export const point = (x: number, z: number, level = 0): TilePos => ({
  x: Math.floor(x),
  z: Math.floor(z),
  level,
});
// The seat is inside the furniture. Plan a subsequent task from the
// position the person will occupy after standing up.
export function walkingStart(p:Person){
 const l=p.location,a=p.queue[0]?.data
 if(l.kind!=='lot')return
 const x=typeof a?.backX==='number'?a.backX:l.x,z=typeof a?.backZ==='number'?a.backZ:l.z
 return {...point(x,z,l.level),at:{x,z}}
}
export function nearby(c: LifeContext, p: Person, center: TilePos, used: TilePos[] = [], exact = false, keepClear?:Set<string>) {
  const l = p.location,
    nav = c.sim.nav;
  if (l.kind !== 'lot') return;
  // A partner who has already arrived cannot step out of the way of the
  // next one. Prefer reachable positions on this side of the group.
  const from=walkingStart(p)!;
  const blocked = new Set(used.map(t=>tileKey(t.level,t.x,t.z)));
  let fallback:TilePos|undefined;
  for (let r = 0; r <= (exact ? 0 : 4); r++) {
    let best:TilePos|undefined,bestN=Infinity;
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++) {
        if (Math.abs(i) + Math.abs(j) !== r) continue;
        const q = point(center.x + i, center.z + j, center.level);
        if (blocked.has(tileKey(q.level,q.x,q.z)) || !nav.isWalkable(l.lotId, q.level, q.x, q.z))
          continue;
        const path=nav.findPath(l.lotId, l.level, from, [q],{blocked});
        if(!path)continue
        if(keepClear?.has(tileKey(q.level,q.x,q.z))){fallback??=q; continue}
        if(path.length<bestN){best=q;bestN=path.length}
      }
    if(best)return best
  }
  return fallback
}
export function spot(c: LifeContext, p: Person, obj?: PlacedObject) {
  const l = p.location;
  if (l.kind !== 'lot') return;
  if (obj)
    return (
      c.sim.nav
        .standTilesNear(l.lotId, obj.id)
        .map((t) => point(t.x, t.z, obj.level))
        .find((t) => nearby(c, p, t, [], true)) || point(obj.x, obj.z, obj.level)
    );
  return point(l.x, l.z, l.level);
}
export function task(
  c: LifeContext,
  who: Person[],
  key: string,
  scene: number,
  duration: number,
  goal?: TilePos,
  id = '',
  n = 0,
  icon = 'family',
  station?:string,
  design?:string,
  marks?:TilePos[],
) {
  const { s } = c,
    j = s.journal!.chapters;
  // A local employee having a meal can accept the next appointment.
  // Leave their plate in the queue and wait for both people to arrive.
  const afterMeal=(p:Person)=>p!==who[0]&&p.isNpc&&local(s,p)&&
    (n===56||n===58)&&p.queue.every(a=>a.source==='autonomy'||a.cancelRequested||
       a.source==='chain'&&a.interactionId==='eatMeal')
  if (!who.length || new Set(who).size !== who.length || who.some((p) => !free(s, p)&&!afterMeal(p)))
    return fail('Someone is busy or away.');
  const slot=station?c.sim.nav.slotsOf(s.activeLotId,station).find(z=>z.kind==='use'):undefined
  if(station&&(!slot||!c.sim.cafeSeatFree(slot,'')||j.jobs.some(z=>z.station===station)))return fail('Already in use.')
  const where = slot?{...slot.approach,level:slot.level||0}:goal || spot(c, who[0])!;
  const stations=bathLayout(key)
  const positions: TilePos[] = [];
  const approach = new Set<string>();
  // Do not aim at an occupied workplace or send somebody to stand on a
  // group already forming. Keep a last-resort route if the crowd can move.
  for(const other of Object.values(s.people)){
    const at=other.location
    if(at.kind!=='lot'||at.lotId!==s.activeLotId||who.includes(other))continue
    approach.add(tileKey(at.level,Math.floor(at.x),Math.floor(at.z)))
    const action=other.queue[0]
    if(action?.target.kind==='tile'&&action.interactionId==='chapterTask'&&!action.cancelRequested){
       const g=action.target
       approach.add(tileKey(g.level,g.x,g.z))
    }
  }
  for (const p of who) {
    const stationTile=marks?.[positions.length]||stations?.[positions.length]
    if(stations&&!stationTile)return fail('No free space nearby.')
    const next = stationTile?nearby(c,p,stationTile,positions,true):slot&&p===who[0]?where:nearby(c, p, where, positions,false,approach);
    if (!next) return fail('No clear path.');
    const l=p.location;
    if(l.kind==='lot'&&who.length>1){
      const path=c.sim.nav.findPath(l.lotId,l.level,walkingStart(p)!,[next],{blocked:new Set(positions.map(t=>tileKey(t.level,t.x,t.z)))});
      for(const q of path??[])approach.add(tileKey(q.level??l.level,q.x,q.z))
    }
    positions.push(next);
  }
  const job: Job = {
    house: active(s).id,
    lot: s.activeLotId,
    who: who.map((p) => p.id),
    pending: [],
    key,
    id,
    n,
    station,
    at: s.clock.minutes,
    duration,
    ...(design?{design}:{}),
  };
  for (const [i, p] of who.entries()) {
    const r = c.sim.queue(p.id, {
      interactionId: 'chapterTask',
      target: { kind: 'tile', ...positions[i] },
      source: p.isNpc ? 'schedule' : 'player',
      data: { chapter: key, scene, minutes: duration, icon, roleIndex: i, propIndex: n, ...(slot&&i===0?{station,useObj:station,useSlot:slot.slotId}:{}) },
    });
    if (!r.ok) {
      job.pending.forEach((v, k) => c.sim.cancel(who[k].id, v));
      return r;
    }
    job.pending.push(r.actionId);
  }
  j.jobs.push(job);
  if(job.key==='square.spa0')suit(c,job,true)
  return ok;
}
import {suit} from './square/outings'
export function stop(c: LifeContext, job: Job) {
  const jobs = c.s.journal!.chapters.jobs;
  if (!jobs.includes(job)) return;
  jobs.splice(jobs.indexOf(job), 1);
  if(job.descent){
    const l=c.s.people[job.who[0]]?.location
    if(l?.kind==='lot'&&l.lotId===job.lot)delete l.rise
  }
  suit(atVenue(c,job.house,job.lot),job,false)
  for (const who of job.who)
    for (const a of [...(c.s.people[who]?.queue || [])])
      if (job.pending.includes(a.id)) c.sim.cancel(who, a.id);
}
export function stopKey(c: LifeContext, key: string) {
  for (const job of [...c.s.journal!.chapters.jobs])
    if (job.house === c.s.activeHouseholdId && job.key === key) stop(c, job);
}
export function syncJobs(c: LifeContext) {
  const { s } = c;
  for (const job of [...s.journal!.chapters.jobs]) {
    const who = job.who.map((id) => s.people[id]);
    const here=atVenue(c,job.house,job.lot);
    if(job.practice&&rangeClosed(s)){stop(c,job);continue}
    if(job.station){
      const o=s.lots[job.lot]?.objects[job.station]
      if(!o||o.condition.broken){stop(c,job);continue}
    }
    if(job.key==='arc.exercise' || job.key==='first.movie'){
      const screen=s.lots[job.lot]?.objects[job.id]
      if(!screen||screen.condition?.broken||s.households[job.house]?.powerOff){stop(c,job);continue}
    }
    if (
      who.some((p) => !local(here.s, p)) ||
      (!job.started && s.clock.minutes - job.at > 90) ||
      job.pending.some((id) => !who.some((p) => p.queue.some((a) => a.id === id && !a.cancelRequested)))
    ) {
      stop(c, job);
      continue;
    }
    if (
      job.started === undefined &&readyAnimal(s,job)&&
      who.every((p) => p.queue[0]?.phase === 'perform' && job.pending.includes(p.queue[0].id))
    ) {
      job.started = s.clock.minutes;
      if(job.key!=='square.spa0')suit(here,job,true)
      for (const [i, p] of who.entries()) {
        const a = p.queue[0];
        a.data.ready = true;
        a.elapsed = 0;
        const l = p.location,
          t = who[(i + 1) % who.length].location;
        const obj = s.lots[job.lot].objects[job.id];
        if(job.practice&&l.kind==='lot')l.facing=Math.atan2(job.practice.tx+.5-l.x,job.practice.tz+.5-l.z)
        else if ((who.length === 1||job.key==='arc.exercise'||job.key==='first.movie') && l.kind === 'lot' && obj)
          l.facing = Math.atan2(obj.x + 0.5 - l.x, obj.z + 0.5 - l.z);
        else if (who.length > 1 && l.kind === 'lot' && t.kind === 'lot')
          l.facing = Math.atan2(t.x - l.x, t.z - l.z);
      }
    }
  }
}
