import {splitHeight,groundHeight} from '../world/free/steps';
import { exact,position } from '../world/free/pose';
import {privateSpace} from '../life/square/privacy'
// Walking: route planning through the NavProvider, per-tick movement at a fixed speed (diagonal steps
// cover sqrt 2 tiles), bounded replanning when the way gets blocked, and freeing people who end up on
// a blocked tile after a build change.

import {insertAction,makeAction} from './queue'
import { makeRoom } from './animals/path'
import { obstacle,occupiedTiles, claimStep, stairRun, cell } from './cafeTraffic'
import { TICK_MINUTES } from '../core/clock';
import { facingTo } from '../core/geometry';
import {buildNavGrid,isFree} from '../world/navgrid'
import {stairLinks} from '../world/levels'
import {findPathAll,usableLinks} from '../world/levelNav'
import type { Tile } from '../core/nav';
import type { ActionInstance, Person } from '../core/types';
import type { LotLocation, SimCtx } from './context';
import { dist, lotLoc, setAnim, tileOfLoc } from './context';
import type { Goal } from './steps';
import { arriveHeight, isStairStep, progressHeight, settleOnStairs, STAIR_SLOWDOWN, tagWaypoints } from './stairs';
import { MAX_REPLANS, WALK_TILES_PER_MINUTE } from './tuning';

const EPS = 1e-6;

/** Plans a path from the person's tile to any of the goals (frees them first when standing on a blocked tile). */
export function planRoute(ctx: SimCtx, p: Person, goals: Tile[], blocked?:Set<string>): Tile[] | null {
  const loc = lotLoc(p);
  if (!loc || goals.length === 0) return null;
  unstick(ctx, p);
  return planFrom(ctx,p,loc,goals,blocked);
}

export function planFrom(ctx:SimCtx,p:Person,loc:LotLocation,goals:Tile[],blocked?:Set<string>):Tile[]|null{
  ctx.counters.routeRequests++;
  const alarm=ctx.state.journal?.square?.alarms?.[loc.lotId]
  // The attending rescue team has master keys. The route still has to go
  // through actual doors, landings and clear passages.
  const official=alarm?.team===p.id;
  const lot=ctx.state.lots[loc.lotId]
  const privacy=official||!lot?undefined:privateSpace(ctx.state,p,lot,ctx.nav),access=privacy?.access
  if(privacy?.blocked.size)blocked=new Set([...(blocked||[]),...privacy.blocked])
  const start=ctx.nav.isClear?.(loc.lotId,loc.level,loc)!==undefined?exact(loc):tileOfLoc(loc);
  if(!official&&lot&&ctx.state.households[p.householdId]?.homeLotId!==lot.id){
    const doors=Object.entries(lot.openings)
    const lines=Object.values(lot.strokes??{});
    if(doors.some(([,o])=>o.access)||lines.some(w=>w.insets.some(o=>o.access))){
      const visit=ctx.state.journal?.family?.stays.some(x=>x.here&&x.child===p.id)
      const staff=Object.entries(ctx.state.journal?.square.books??{}).some(([id,b])=>b.t.worker===p.id&&b.n.staffUntil>=ctx.now&&ctx.state.households[id]?.homeLotId===lot.id)||p.location.kind==='offlot'&&p.location.post?.type==='shop'||Object.values(ctx.state.journal?.trades||{}).some(t=>t.shops.some(x=>x.branch?.lot===lot.id&&x.branch.manager===p.firstName+' '+p.lastName))
      const permitted=(o:{access?:number;guestKey?:string})=>!o.access||o.guestKey===p.id||(o.access===1&&(visit||p.isNpc))||(o.access===3&&staff);
      const openings=Object.fromEntries(doors.filter(([,o])=>permitted(o)));
      const strokes=Object.fromEntries(lines.map(w=>[w.id,{...w,insets:w.insets.filter(permitted)}]));
      const grids=Array.from({length:lot.levels},(_,i)=>buildNavGrid({...lot,openings,strokes},ctx.content,i));
      return findPathAll({grids,links:usableLinks(grids,stairLinks(lot,ctx.content))},{...start,level:loc.level},
        goals.map(t=>({...t,level:t.level??loc.level})),l=>{
          const permit=(x:number,z:number)=>!blocked?.has(cell({x,z,level:l}));
          return Object.assign((x:number,z:number)=>isFree(grids[l],x,z)&&permit(x,z),{permit,pass:access?.bind(null,l)});
        });
    }
  }
  return ctx.nav.findPath(loc.lotId, loc.level, start, goals, {blocked,access});
}

/**
 * Converts a nav path into tile-centre waypoints, starting with the current tile's centre when off-centre. A path that crosses
 * levels (sim/stairs.ts) gives every waypoint its level and stair rise.
 */
export function routeFromPath(loc: { x: number; z: number; level?: number; rise?: number }, cur: Tile, path: Tile[]): Array<{ x: number; z: number; level?: number; rise?: number }> {
  const out: Array<{ x: number; z: number; level?: number; rise?: number }> = [];
  const cx = cur.x + 0.5, cz = cur.z + 0.5;
  const here = { level: loc.level ?? 0, rise: loc.rise };
  const tags = tagWaypoints(here, path);
  const crossing = tags.some((t) => t.level !== undefined);
  if (!path[0]?.at && (Math.abs(loc.x - cx) > EPS || Math.abs(loc.z - cz) > EPS)) out.push(crossing ? { x: cx, z: cz, level: here.level } : { x: cx, z: cz });
  path.forEach((t, i) => out.push({ ...position(t), ...tags[i]! }));
  return out;
}

/** Key of a goal or waypoint tile that tells floors apart. */
const lvKey = (level: number, t: { x: number; z: number }) => `${level}:${t.x},${t.z}`;

/** Tiles that satisfy a goal, or a failure reason. */
export function goalTiles(ctx: SimCtx, p: Person, goal: Goal): Tile[] | string {
  const loc = lotLoc(p);
  if (!loc) return `${p.firstName} isn't here.`;
  switch (goal.kind) {
    case 'here': return [tileOfLoc(loc)];
    // slots carry their floor (absent = ground floor); tile goals without a level are on the person's floor
    case 'slot': return [{ ...goal.slot.approach, level: goal.slot.approach.level ?? 0 }];
    case 'tile': return [goal.tile];
    case 'person': {
      const other = ctx.state.people[goal.personId];
      const oloc = other ? lotLoc(other) : null;
      if (!other || !oloc || oloc.lotId !== loc.lotId) return `${other?.firstName ?? 'They'} left.`;
      const t = tileOfLoc(oloc);
      const ol = oloc.level;
      const out: Tile[] = [];
      // orthogonal neighbours first so conversations prefer facing each other squarely
      const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]] as const;
      for (const [dx, dz] of dirs) {
        const n = { x: t.x + dx, z: t.z + dz };
        if (!ctx.nav.isWalkable(loc.lotId, ol, n.x, n.z)) continue;
        if (dx !== 0 && dz !== 0) {
          // diagonal neighbours only when both orthogonal steps are open (no talking through wall corners)
          if (!ctx.nav.canStep(loc.lotId, ol, t, { x: t.x + dx, z: t.z }) || !ctx.nav.canStep(loc.lotId, ol, t, { x: t.x, z: t.z + dz })) continue;
        } else if (!ctx.nav.canStep(loc.lotId, ol, t, n)) continue;
        out.push(ol === loc.level ? n : { ...n, level: ol });
      }
      return out;
    }
  }
}

function unreachableText(goal: Goal): string {
  switch (goal.kind) {
    case 'slot': return `Can't reach the ${goal.label}.`;
    case 'tile': return goal.label === 'there' ? "Can't get there." : `Can't reach the ${goal.label}.`;
    case 'person': return `Can't reach ${goal.label}.`;
    case 'here': return "Can't move.";
  }
}

function blockedText(goal: Goal): string {
  const what = goal.kind === 'person' ? goal.label : goal.kind === 'here' ? 'there' : goal.label === 'there' ? 'there' : `the ${goal.label}`;
  return `Couldn't get to ${what}: the way is blocked.`;
}

// A standing neighbour may be the only thing blocking a doorway or a seat.
// Take an ordinary step to the side. Never interrupt a task, force a door,
// move a carried child or start the step from the middle of a staircase.
function giveWay(ctx:SimCtx,other:Person,a:ActionInstance,traffic:Set<string>,here:LotLocation){
 const u=lotLoc(other)
 if(!u||ctx.state.journal?.square?.alarms?.[u.lotId]?.people[other.id]||u.rise||u.posture!=='standing'||other.carriedBy||other.cafeVisit||other.queue.length||other.lifeStage==='baby')return false
 const level=u.level,avoid=new Set(traffic)
 avoid.add(cell(here))
 avoid.delete(cell(u))
 for(const t of a.route.slice(1,4))avoid.add(cell(t,here.level))
 const tile=stepAside(ctx,other,u,avoid)?.at(-1)
 if(!tile)return false
 return insertAction(ctx,other,makeAction(ctx,other,{interactionId:'goHere',target:{...tile,kind:'tile',level},data:{sidestep:true}},'schedule'))
}
function stepAside(ctx:SimCtx,other:Person,u:LotLocation,avoid:Set<string>){
 const at=tileOfLoc(u),level=u.level
 const candidates:Tile[]=[]
 for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]]){
   const t={x:at.x+dx,z:at.z+dz,level}
   if(!avoid.has(cell(t))&&ctx.nav.canStep(u.lotId,level,at,t))candidates.push(t)
 }
 if(!candidates.length)return
 const path=planFrom(ctx,other,u,candidates,avoid)
 if(path?.length&&path.length<=3&&!path.some(t=>t.rise))return path
}
function passingBay(ctx:SimCtx,p:Person,a:ActionInstance,loc:LotLocation,traffic:Set<string>,other:Person){
 const escape=ctx.state.journal?.square?.alarms?.[loc.lotId]?.people[other.id]
 const line=escape?escape.route:other.queue[0]?.route
 if(!line?.length||p.id>other.id&&(!escape||Number(a.data.trafficWait)<5)||!line.slice(0,2).some(t=>cell(t,loc.level)===cell(loc)))return false
 // Two neighbours swapping cells have no initially unoccupied goal.
 // Walk into a passing space, then replan when the other has gone by.
 const avoid=new Set(traffic)
 for(const t of line.slice(0,3))avoid.add(cell(t,loc.level))
 avoid.delete(cell(loc))
 const path=stepAside(ctx,p,loc,avoid)
 if(!path)return false
 const prefix=routeFromPath(loc,tileOfLoc(loc),path)
 const q=prefix.at(-1)!
 a.data.bayX=q.x;a.data.bayZ=q.z
 a.route=[...prefix,...prefix.slice(0,-1).reverse(),{x:loc.x,z:loc.z,level:loc.level},...a.route]
 return true
}

export type RouteResult = 'arrived' | 'moving' | { fail: string };

/**
 * Advances the person along the action's route for one tick. Plans (or replans) when needed:
 * a route whose last waypoint no longer satisfies the goal is dropped; a step that became impossible
 * counts as a blocked replan (at most MAX_REPLANS, then the action fails with a readable reason).
 */
export function routeTick(ctx: SimCtx, p: Person, a: ActionInstance, goal: Goal): RouteResult {
  const loc = lotLoc(p);
  if (!loc) return { fail: `${p.firstName} isn't here.` };
  if (goal.kind === 'here') { stopWalking(p, ctx); return 'arrived'; }
  if(Number(a.data.letPass)>ctx.now)return 'moving'
  delete a.data.letPass
  const goals = goalTiles(ctx, p, goal);
  if (typeof goals === 'string') return { fail: goals };
  if (goals.length === 0) return { fail: unreachableText(goal) };
  const reached=(q:{x:number;z:number;level?:number})=>goals.some(t=>{
    const goal=position(t);
    return (t.level??loc.level)===(q.level??loc.level)&&Math.abs(q.x-goal.x)<=EPS&&Math.abs(q.z-goal.z)<=EPS;
  });
  const last = a.route.at(-1);
  if(last&&!reached(last))a.route=[];
  if(!a.route.length){
    if(!loc.rise&&reached(loc)){stopWalking(p,ctx);return 'arrived'}
    const path=planRoute(ctx,p,goals);
    if(!path)return {fail:unreachableText(goal)};
    if(!path.length&&reached(loc)){stopWalking(p,ctx);return 'arrived'}
    a.route=routeFromPath(loc,tileOfLoc(loc),path);
  }

  // An action can ask for another gait (a jog along the park track): `moveAnim` and `pace` in its data.
  const pace = typeof a.data.pace === 'number' && a.data.pace > 0 ? a.data.pace : 1;
  let budget = WALK_TILES_PER_MINUTE * TICK_MINUTES * pace;
  loc.posture = 'walking';
  setAnim(p, a.data.moveAnim === 'jog' ? 'jog' : 'walk', ctx.now);
  const traffic = occupiedTiles(ctx.state,loc.lotId,p.id)
  while (budget > EPS && a.route.length > 0) {
    const wp = a.route[0]!;
    if(!isStairStep(loc,wp)&&ctx.nav.isClear?.(loc.lotId,loc.level,loc,wp)===false){
      a.route=[];
      if(++a.replans>MAX_REPLANS)return {fail:blockedText(goal)};
      return 'moving';
    }
    if(traffic&&!claimStep(ctx.state,p,wp,traffic,loc.rise?[]:stairRun(a.route))){
      // Reroute from a floor, never from the middle of a flight. A person
      // already on the stairs keeps the lane until they reach the landing.
      if(!loc.rise){
        const waits=Number(a.data.trafficWait||0)+1
        a.data.trafficWait=waits
        const other=obstacle(ctx.state,loc.lotId,wp,loc.level,p.id)
        // Break symmetry on a head-on meeting. Otherwise both walkers can
        // continuously choose the same detour and meet again a metre later.
        const otherPath=other&&(ctx.state.journal?.square?.alarms?.[loc.lotId]?.people[other.id]?.route??other.queue[0]?.route)
        const yieldFirst=other&&otherPath?.length&&p.id>other.id&&waits<4
        if(!yieldFirst&&(waits===1||waits%4===0)){
          const detour=planRoute(ctx,p,goals,traffic)
          if(detour){
            a.route=routeFromPath(loc,tileOfLoc(loc),detour)
            if(!a.route.length){stopWalking(p,ctx);return 'arrived'}
          }else if(other&&!a.data.sidestep&&!passingBay(ctx,p,a,loc,traffic,other)){
            giveWay(ctx,other,a,traffic,loc)
          }else if(!other)makeRoom(ctx,loc,a.route)
        }
        if(waits>48||a.data.sidestep&&waits>3)return {fail:blockedText(goal)}
      }
      stopWalking(p,ctx)
      return 'moving'
    }
    delete a.data.trafficWait
    const d = dist(loc.x, loc.z, wp.x, wp.z);
    // stairs are slower: the same stride costs more of the tick's walking budget
    const lot=ctx.state.lots[loc.lotId];
    const change=lot?.platforms?.length||lot?.elevations?
      Math.abs(splitHeight(lot,loc.level,wp)-splitHeight(lot,loc.level,loc)+groundHeight(lot,loc.level,wp.x,wp.z)-groundHeight(lot,loc.level,loc.x,loc.z)):0;
    const cost = isStairStep(loc, wp)?d*STAIR_SLOWDOWN:change>EPS?Math.hypot(d,change)*STAIR_SLOWDOWN:d;
    if (d > EPS) loc.facing = facingTo(loc.x, loc.z, wp.x, wp.z);
    if (cost <= budget) {
      loc.x = wp.x; loc.z = wp.z;
      arriveHeight(loc, wp);
      budget -= cost;
      a.route.shift();
      if(wp.x===a.data.bayX&&wp.z===a.data.bayZ){
        delete a.data.bayX;delete a.data.bayZ
        a.data.letPass=ctx.now+0.75
        stopWalking(p,ctx)
        return 'moving'
      }
      const nxt = a.route[0];
      if (nxt) {
        const from = { x: Math.floor(wp.x), z: Math.floor(wp.z) };
        const to = { x: Math.floor(nxt.x), z: Math.floor(nxt.z) };
        const toLevel = nxt.level ?? loc.level;
        if (!isStairStep(loc, nxt) && !(ctx.nav.isClear?.(loc.lotId,toLevel,wp,nxt) ?? (ctx.nav.isWalkable(loc.lotId, toLevel, to.x, to.z) && ctx.nav.canStep(loc.lotId, toLevel, from, to)))) {
          a.replans += 1;
          a.route = [];
          if (a.replans > MAX_REPLANS) return { fail: blockedText(goal) };
          return 'moving';
        }
      }
    } else {
      const f = budget / cost;
      loc.x += (wp.x - loc.x) * f;
      loc.z += (wp.z - loc.z) * f;
      progressHeight(loc, wp, f);
      budget = 0;
    }
  }
  if (a.route.length === 0) {
    if (!loc.rise && reached(loc)) {
      stopWalking(p, ctx);
      return 'arrived';
    }
  }
  return 'moving';
}

function stopWalking(p: Person, ctx: SimCtx): void {
  const loc = lotLoc(p);
  if (loc && loc.posture === 'walking') loc.posture = 'standing';
  if (p.anim.id === 'walk' || p.anim.id === 'jog') setAnim(p, 'idle', ctx.now);
}

/**
 * Moves a standing person off a tile that is no longer walkable (an object was placed or a wall built
 * there) to the nearest walkable tile within a few steps. Seated or lying people are left alone.
 */
export function unstick(ctx: SimCtx, p: Person): void {
  const loc = lotLoc(p);
  if (!loc || loc.posture === 'seated' || loc.posture === 'lying') return;
  if (loc.rise) settleOnStairs(ctx, p);
  const cur = tileOfLoc(loc);
  if (ctx.nav.isClear?.(loc.lotId,loc.level,loc) ?? ctx.nav.isWalkable(loc.lotId, loc.level, cur.x, cur.z)) return;
  const t = nearestWalkable(ctx, loc, cur);
  if (t) { loc.x = t.x + 0.5; loc.z = t.z + 0.5; return; }
  // Milestone 9: the floor they stood on is gone (an undo took the upper floor or the stairs away): they end up on the floor below
  for (let level = loc.level - 1; level >= 0; level--) {
    const below = nearestWalkable(ctx, loc, cur, 6, level);
    if (below) { loc.level = level; loc.x = below.x + 0.5; loc.z = below.z + 0.5; delete loc.rise; return; }
  }
}

export function nearestWalkable(ctx: SimCtx, loc: LotLocation, from: Tile, radius = 6, level = loc.level): Tile | null {
  for (let r = level === loc.level ? 1 : 0; r <= radius; r++) {
    let best: Tile | null = null, bestD = Infinity;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = from.x + dx, z = from.z + dz;
        if (!ctx.nav.isWalkable(loc.lotId, level, x, z)) continue;
        const d = dx * dx + dz * dz;
        if (d < bestD) { bestD = d; best = { x, z }; }
      }
    }
    if (best) return best;
  }
  return null;
}
