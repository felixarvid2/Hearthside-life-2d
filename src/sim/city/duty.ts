import { workplace } from '../../world/city/employers';
import { campus } from '../schoolTravel';
import type { Person, Lot } from '../../core/types';
import type { WorldSlot, Tile } from '../../core/nav';
import type { AnimId } from '../../core/anim';
import { ANIM_IDS } from '../../core/anim';
import { TICK_MINUTES } from '../../core/clock';
import { facingTo } from '../../core/geometry';
import { postOf, bodyOf, validatePost, type Post, type Mark } from '../../world/city/body';
import { dist, point, type Point } from '../../world/free/math';
import { position } from '../../world/free/pose';
import { type SimCtx, hashString, setAnim } from '../context';
import { slotKey } from '../reservations';
import { entrySpots } from '../places';
import { registerBody, occupiedTiles, claimStep, cell, floorNode, stairRun } from '../cafeTraffic';
import { arriveHeight, progressHeight, isStairStep, STAIR_SLOWDOWN } from '../stairs';
import { planFrom, routeFromPath } from '../movement';
import { WALK_TILES_PER_MINUTE } from '../tuning';
import { passageFor } from './connections';
import { applyRelDelta } from '../relationships';

const claim = (p: Person) => 'post:' + p.id;
const equipment = (tool: string) => 'station:' + tool;
const seats = (slot: WorldSlot) =>
  [slot.slotId, ...(slot.excludes ?? [])].map((id) => slotKey(slot.objectId, id));
export function leaveDesk(ctx: SimCtx, p: Person) {
  const d = postOf(p);
  if (!d) return;
  ctx.res.release(claim(p));
  if (d.back) {
    Object.assign(d, d.back);
    delete d.back;
  }
  d.posture = 'standing';
  delete d.slot;
  delete d.tool;
}
export function leavePost(ctx: SimCtx, p: Person) {
  if (p.location.kind === 'lot') return;
  const seat = p.location.post;
  const standFrom = seat?.back ? { x: seat.x, z: seat.z, level: seat.level, rise: seat.rise } : undefined;
  leaveDesk(ctx, p);
  const d = p.location.post;
  delete p.location.post;
  return d && standFrom ? { ...d, standFrom } : d;
}
export function beginPost(ctx: SimCtx, p: Person, lot: Lot, type: Post['type'], exact?: Mark) {
  const l = p.location;
  if (l.kind === 'lot') return;
  const prev = l.post;
  if (prev?.lotId === lot.id && prev.type === type) return prev;
  if (prev) leavePost(ctx, p);
  const occupied = occupiedTiles(ctx.state, lot.id, p.id);
  const spots = entrySpots(ctx, lot, Math.min(16, occupied.size + 2));
  const free = (q: Mark) => !occupied.has(cell(q, lot.entry.level));
  const pos = exact && free(exact) ? exact : (spots.find(free) ?? spots[0] ?? position(lot.entry));
  l.lotId = lot.id;
  const d: Post = {
    kind: 'lot',
    type,
    lotId: lot.id,
    x: pos.x,
    z: pos.z,
    level: exact?.level ?? lot.entry.level,
    facing: Math.PI,
    posture: 'standing',
    activity: 'arrival',
    gesture: 'idle',
    since: ctx.now,
    change: ctx.now,
    key: '',
    route: [],
  };
  l.post = d;
  registerBody(ctx.state, p);
  setAnim(p, 'idle', ctx.now);
  return d;
}
export function restorePosts(ctx: SimCtx) {
  for (const p of Object.values(ctx.state.people)) {
    const d = postOf(p);
    if (!d || p.location.kind === 'lot') continue;
    if (passageFor(ctx.state, p.id) || !validatePost(ctx.state, p, d)) {
      delete p.location.post;
      continue;
    }
    if (!ANIM_IDS.includes(d.gesture)) d.gesture = 'idle';
    if (!ctx.res.acquire(claim(p), d.slot ? seats(d.slot) : d.tool ? [equipment(d.tool)] : [], () => 0)) {
      leaveDesk(ctx, p);
      d.change = ctx.now;
      d.key = '';
    }
  }
}
type Aim = {
  key: string;
  activity: string;
  gesture: AnimId;
  until: number;
  tool?: string;
  look?: Point;
  goals?: Tile[];
  seat?: WorldSlot;
  precise?: boolean;
};
const eq = (a: Tile, b: Tile) => cell(a) === cell(b);
const spot = (x: number, z: number, level = 0): Tile => ({ x, z, level });
export function nearby(ctx: SimCtx, lot: Lot, m: Tile, limit = 3) {
  const offers: Tile[] = [];
  for (let n = 0; n <= limit; n++)
    for (let dx = -n; dx <= n; dx++)
      for (let dz = -n; dz <= n; dz++) {
        if (Math.abs(dx) + Math.abs(dz) !== n) continue;
        const at = spot(m.x + dx, m.z + dz, m.level);
        if (ctx.nav.isWalkable(lot.id, at.level ?? 0, at.x, at.z)) offers.push(at);
      }
  return offers;
}
export function aimAt(ctx: SimCtx, p: Person, d: Post, aim: Aim) {
  const lot = ctx.state.lots[d.lotId];
  if (!lot) return false;
  const occupied = occupiedTiles(ctx.state, d.lotId, p.id);
  if (aim.tool && !aim.seat && !ctx.res.isFree(equipment(aim.tool), claim(p))) return false;
  if (d.back && occupied.has(cell(d.back, d.level))) return false;
  const start = d.back ?? d;
  const current = { ...floorNode(start, d.level), at: point(start.x, start.z) };
  const goals: Tile[] = aim.seat
    ? [aim.seat.approach]
    : (aim.goals ?? (aim.tool ? ctx.nav.standTilesNear(d.lotId, aim.tool) : []));
  const filtered = goals.filter((t) => !occupied.has(cell(t, d.level)));
  if (!filtered.length) return false;
  const path = planFrom(ctx, p, d.back ? { ...d, ...d.back } : d, filtered, occupied);
  if (path === null) return false;
  leaveDesk(ctx, p);
  if (!aim.seat && aim.tool && !ctx.res.acquire(claim(p), [equipment(aim.tool)], () => 0)) return false;
  if (aim.seat) {
    if (!ctx.res.acquire(claim(p), seats(aim.seat), () => 0)) return false;
    d.slot = aim.seat;
  }
  const stop = path.at(-1) ?? current;
  d.destination = filtered.find((t) => eq(stop, t)) ?? stop;
  d.route = routeFromPath(d, current, path);
  d.activity = aim.activity;
  d.gesture = aim.gesture;
  d.key = aim.key;
  d.change = aim.until;
  delete d.reached;
  const obj = aim.tool && lot.objects[aim.tool];
  d.tool = aim.tool;
  d.look =
    aim.look ??
    (obj ? (obj.pose ? point(obj.pose.x, obj.pose.z) : point(obj.x + 0.5, obj.z + 0.5)) : undefined);
  d.failed = 0;
  return true;
}
function walk(ctx: SimCtx, p: Person, d: Post) {
  const blocked = occupiedTiles(ctx.state, d.lotId, p.id);
  let budget = TICK_MINUTES * WALK_TILES_PER_MINUTE;
  while (d.route.length && budget > 0.00001) {
    const t = d.route[0];
    const stairs = isStairStep(d, t);
    if (
      !claimStep(ctx.state, p, t, blocked, d.rise ? [] : stairRun(d.route)) ||
      (!stairs && ctx.nav.isClear?.(d.lotId, d.level, d, t) === false)
    ) {
      d.posture = 'standing';
      setAnim(p, 'idle', ctx.now);
      d.failed = (d.failed ?? 0) + 1;
      if (d.failed >= 4 && !d.rise && d.destination) {
        const path = planFrom(ctx, p, d, [d.destination], blocked);
        if (path) {
          d.route = routeFromPath(d, floorNode(d), path);
          d.failed = 0;
        } else if (d.failed >= 10 || (d.slot && blocked.has(cell(d.slot)))) {
          leaveDesk(ctx, p);
          d.route = [];
          d.key = '';
          d.failed = 0;
          d.change = ctx.now;
        }
      }
      return;
    }
    const distance = dist(d, t),
      cost = distance * (stairs ? STAIR_SLOWDOWN : 1);
    if (distance > 0.001) d.facing = facingTo(d.x, d.z, t.x, t.z);
    d.failed = 0;
    if (cost <= budget + 0.00001) {
      d.x = t.x;
      d.z = t.z;
      arriveHeight(d, t);
      d.route.shift();
      budget -= cost;
    } else {
      const f = budget / cost;
      d.x += (t.x - d.x) * f;
      d.z += (t.z - d.z) * f;
      progressHeight(d, t, f);
      budget = 0;
    }
    d.posture = 'walking';
    setAnim(p, 'walk', ctx.now);
  }
  if (d.route.length || d.reached !== undefined || !d.key) return;
  d.reached = ctx.now;
  if (d.slot) {
    d.back = { x: d.x, z: d.z, level: d.level };
    d.x = d.slot.x;
    d.z = d.slot.z;
    d.facing = d.slot.facing;
    d.posture = d.slot.posture;
  } else {
    d.posture = 'standing';
    if (d.look) d.facing = facingTo(d.x, d.z, d.look.x, d.look.z);
  }
  if (d.manual && !d.manual.until) d.manual.until = ctx.now + 34;
  setAnim(p, d.gesture, ctx.now);
}
function seatAt(ctx: SimCtx, p: Person, d: Post, lot: Lot, test: RegExp, aim: Aim) {
  const list = Object.values(lot.objects).filter((o) => test.test(o.defId) && !o.condition.broken);
  const start = hashString(p.id + ' desk') % Math.max(1, list.length);
  for (let i = 0; i < list.length; i++) {
    const obj = list[(start + i) % list.length];
    for (const slot of ctx.nav.slotsOf(lot.id, obj.id)) {
      if (slot.kind !== 'sit' || !ctx.res.isFree(slotKey(obj.id, slot.slotId), claim(p))) continue;
      if (aimAt(ctx, p, d, { ...aim, seat: slot, tool: obj.id })) return true;
    }
  }
  return false;
}
// A full room should not retry every unavailable chair four times per
// minute. Stagger retries by pupil, and never delay a manual request.
const nextAttempt = new WeakMap<Post, { at: number; manual: Post['manual'] }>();
function lesson(ctx: SimCtx, p: Person, d: Post, lot: Lot) {
  const time = ctx.now % 1440;
  if (d.manual && d.manual.until !== undefined && d.manual.until <= ctx.now) delete d.manual;
  if (d.manual) {
    const m = d.manual;
    if (d.key === 'request') return true;
    const target = spot(m.x, m.z);
    const aim: Aim = {
      key: 'request',
      activity: 'class-' + m.station,
      gesture: (['read', 'computer', 'talk', 'eat', 'exercise', 'read', 'idle'] as AnimId[])[m.station],
      until: ctx.now + 40,
    };
    return (
      aimAt(ctx, p, d, { ...aim, goals: [target] }) ||
      aimAt(ctx, p, d, { ...aim, goals: nearby(ctx, lot, target, 1) })
    );
  }
  if (d.key && d.change > ctx.now) return true;
  const day = Math.floor(ctx.now / 1440) * 1440;
  const plan: [number, string, AnimId, number, number][] = [
    [580, 'school.read', 'read', 8, 8],
    [604, 'school.recess', 'exercise', 8, 19],
    [692, 'school.science', 'computer', 16, 10],
    [743, 'school.lunch', 'eat', 10, 15],
    [786, 'school.recess', 'talk', 14, 20],
    [870, 'school.art', 'interact', 12, 11],
    [906, 'school.practice', 'read', 9, 6],
    [1440, 'school.club', 'talk', 16, 10],
  ];
  const [end, activity, gesture, x, z] = plan.find((row) => time < row[0])!;
  const aim: Aim = { key: activity + end, activity, gesture, until: day + end, look: point(12.5, 6.6) };
  if (activity === 'school.lunch' && seatAt(ctx, p, d, lot, /chair-dining/, aim)) return true;
  if (
    !activity.endsWith('recess') &&
    activity !== 'school.lunch' &&
    seatAt(ctx, p, d, lot, /chair-desk/, aim)
  )
    return true;
  const center = spot(x + (hashString(p.id + activity) % 3) - 1, z);
  return aimAt(ctx, p, d, { ...aim, goals: nearby(ctx, lot, center, 2) });
}

function useTool(name: string): AnimId {
  if (/desk-|keyboard-|computer/.test(name)) return 'computer';
  if (/treadmill|weight-bench|exercise|yoga/.test(name)) return 'exercise';
  if (/service-counter|produce-stand|register/.test(name)) return 'talk';
  if (/telescope|filing|book|shelf|news/.test(name)) return 'read';
  if (/garden|planter/.test(name)) return 'water';
  if (/bench-wood|table-workbench|planter-/.test(name)) return 'kneelFix';
  if (/basin|sink|broom/.test(name)) return 'clean';
  if (/kitchen|bread|stove|oven/.test(name)) return 'cook';
  if (/drum/.test(name)) return 'dance';
  return 'interact';
}
const duties: [RegExp, RegExp][] = [
  [/culinary|cafeHelper|hospitality|pizza|dishes|ice/, /stove|counter|oven|sink|cafe|fridge/],
  [/education|tutor|babysit|archive|library/, /desk|bookcase|computer/],
  [/ref|bowling|lifeguard|athletics/, /treadmill|exercise|weight|yoga|pool/],
  [/museum|tour|music|ticket|visualArts/, /music|drum|keyboard|easel|painting|piano|display/],
  [/landscaping|dogWalker|stable|mowing|forestry|flowers/, /garden|tree|shrub|plant-/],
  [/shelfStocker/, /stand|shelf|display|counter/],
];
function work(ctx: SimCtx, p: Person, d: Post, lot: Lot) {
  const career = p.career?.careerId ?? '';
  const site = p.career?.site;
  const stations = lot.employment?.stations;
  const task = site?.until && stations?.[site.station];
  if (task && site) {
    if (d.key === 'station:' + site.station && d.tool === task) return true;
    const tool = lot.objects[task];
    if (!tool || tool.condition.broken) return false;
    return aimAt(ctx, p, d, {
      key: 'station:' + site.station,
      activity: career + '.' + site.station,
      tool: task,
      gesture: useTool(tool.defId),
      until: site.until,
    });
  }
  if (d.key && !d.key.startsWith('station:') && d.change > ctx.now) return true;
  const duration = p.career?.effort === 'hard' ? 66 : p.career?.effort === 'slack' ? 34 : 49;
  const phase = Math.floor((ctx.now - d.since) / duration);
  if (
    ctx.now >= (d.breakAt ?? d.since + 165) &&
    ctx.now + 16 <= (p.location.kind === 'offlot' ? (p.location.until ?? Infinity) : Infinity)
  ) {
    const meal = p.needs.hunger <= 74 || !d.breakAt;
    const aim: Aim = {
      key: 'rest' + phase,
      activity: meal ? 'work.lunch' : 'work.coffee',
      gesture: meal ? 'eat' : 'sitTalk',
      until: ctx.now + 22,
    };
    if (seatAt(ctx, p, d, lot, /chair-dining|bench-|sofa-|stool-/, aim)) {
      d.breakAt = ctx.now + 220;
      return true;
    }
  }
  const test = duties.find(([jobs]) => jobs.test(career))?.[1] ?? /desk|counter|bookcase/;
  const ids =
    stations ??
    Object.values(lot.objects)
      .filter((o) => test.test(o.defId))
      .map((o) => o.id);
  const offset = hashString(p.id + ' department') + phase;
  for (let n = 0; n < ids.length; n++) {
    const i = (offset + n) % ids.length;
    const tool = lot.objects[ids[i]];
    if (!tool || tool.condition.broken) continue;
    if (
      aimAt(ctx, p, d, {
        key: 'task:' + phase,
        activity: career + '.' + i,
        tool: tool.id,
        gesture: useTool(tool.defId),
        until: d.since + (phase + 1) * duration,
      })
    )
      return true;
  }
  const standby: Aim = { key: 'standby', activity: 'work.briefing', gesture: 'read', until: ctx.now + 10 };
  if (seatAt(ctx, p, d, lot, /bench-|chair-|sofa/, standby)) return true;
  return aimAt(ctx, p, d, { ...standby, goals: nearby(ctx, lot, spot(lot.entry.x, lot.entry.z - 3)) });
}
function respond(ctx: SimCtx, p: Person, d: Post) {
  if (d.reached === undefined) return;
  if (d.gesture === 'eat') p.needs.hunger = Math.min(100, p.needs.hunger + 3 * TICK_MINUTES);
  if (d.gesture === 'exercise' || d.activity === 'work.coffee')
    p.needs.fun = Math.min(100, p.needs.fun + 0.5 * TICK_MINUTES);
  if (!['talk', 'sitTalk', 'eat'].includes(d.gesture) || ctx.now % 10) return;
  for (const other of Object.values(ctx.state.people)) {
    const b = bodyOf(other);
    if (!b || other === p || b.lotId !== d.lotId || b.level !== d.level || dist(b, d) > 3) continue;
    applyRelDelta(ctx.state, p.id, other.id, { familiarity: 0.65, friendship: 0.25 }, ctx.now);
    p.needs.social = Math.min(100, p.needs.social + 3);
    if (d.gesture !== 'eat') d.facing = facingTo(d.x, d.z, b.x, b.z);
    break;
  }
}
export function runPosts(ctx: SimCtx) {
  const s = ctx.state;
  for (const p of Object.values(s.people)) {
    const l = p.location;
    if (l.kind === 'lot' || l.transit || passageFor(s, p.id)) continue;
    let d = l.post;
    if (!d && (l.place === 'work' || l.place === 'school')) {
      const lot =
        l.place === 'work' && p.career
          ? workplace(s, ctx.content, p.career.careerId)
          : l.place === 'school' && s.journal?.chapters
            ? campus(s, ctx.content, p)
            : l.lotId && s.lots[l.lotId];
      if (lot) d = beginPost(ctx, p, lot, l.place);
    }
    if (!d||d.key.startsWith('mount:')||s.journal?.square?.alarms?.[d.lotId]?.people[p.id]) continue;
    const lot = s.lots[d.lotId];
    if (!lot) {
      leavePost(ctx, p);
      continue;
    }
    if (!d.rise) {
      if (d.type === 'school') {
        const wait = nextAttempt.get(d);
        if (!wait || wait.manual !== d.manual || wait.at <= ctx.now) {
          if (!lesson(ctx, p, d, lot))
            nextAttempt.set(d, { manual: d.manual, at: ctx.now + 0.75 + (hashString(p.id) % 6) * 0.25 });
          else if (wait) nextAttempt.delete(d);
        }
      }
      if (d.type === 'work') work(ctx, p, d, lot);
      if (d.type === 'pickup' && !d.key)
        aimAt(ctx, p, d, {
          key: 'wait',
          activity: 'school.wait',
          gesture: 'phone',
          until: ctx.now + 1440,
          goals: nearby(ctx, lot, spot(11, 20), 2),
          look: point(12.5, 17),
        });
    }
    if (d.key && (d.route.length || d.reached === undefined)) walk(ctx, p, d);
    respond(ctx, p, d);
  }
}
