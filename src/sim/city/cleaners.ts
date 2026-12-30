import type { WorldState, Lot } from '../../core/types';
import type { SimCtx, LotLocation } from '../context';
import type { Tile } from '../../core/nav';
import type { Entry } from '../../life/square/model';
import { cell, occupiedTiles, claimBody, stairRun, floorNode } from '../cafeTraffic';
import { TICK_MINUTES } from '../../core/clock';
import { dist } from '../../world/free/math';
import { isStairStep, progressHeight, arriveHeight, STAIR_SLOWDOWN } from '../stairs';
import { routeFromPath } from '../movement';

export type Machine = LotLocation & {
  id: string;
  owner: string;
  docked: boolean;
  task: string;
  route: Tile[];
  next: number;
  blocked: number;
  remaining: number;
  visited: string[];
};
export function restoreMachines(s: WorldState) {
  const list = s.cleaners;
  if (!list) return;
  s.cleaners = {};
  for (const [owner, r] of Object.entries(list)) {
    const lot = s.lots[s.households[owner]?.homeLotId ?? ''];
    if (
      !lot ||
      !r ||
      r.kind !== 'lot' ||
      r.owner !== owner ||
      !r.id ||
      r.id !== s.journal?.square.books[owner]?.t.machine ||
      r.lotId !== lot.id ||
      !Array.isArray(r.route) ||
      r.route.length > 4096 ||
      typeof r.task !== 'string' ||
      r.task.length > 128 ||
      ![r.next, r.blocked, r.remaining].every(Number.isFinite) ||
      ![r, ...r.route].every(
        (t) =>
          t &&
          t.x >= 0 &&
          t.x < lot.width &&
          t.z >= 0 &&
          t.z < lot.depth &&
          Number.isFinite(t.x) &&
          Number.isFinite(t.z) &&
          (t.level === undefined || (Number.isInteger(t.level) && t.level >= 0 && t.level < lot.levels)) &&
          (t.rise === undefined || (Number.isFinite(t.rise) && Math.abs(t.rise) <= 5)),
      )
    )
      continue;
    if (!Array.isArray(r.visited) || !r.visited.every((t) => typeof t === 'string' && t.length < 40))
      r.visited = [];
    s.cleaners[owner] = r;
  }
}
function create(owner: string, id: string, l: Lot): Machine {
  return {
    kind: 'lot',
    id,
    owner,
    lotId: l.id,
    level: l.entry.level,
    x: l.entry.x + 0.5,
    z: l.entry.z + 0.5,
    posture: 'standing',
    facing: 0,
    docked: true,
    task: '',
    route: [],
    next: 0,
    blocked: 0,
    remaining: 0,
    visited: [],
  };
}
// A different target on each circuit prevents a locked room from starving
// the others. Dust is removed from the actual floor the machine traverses.
function alreadyCleaning(s: WorldState, id: string, except: string) {
  return (
    Object.values(s.people).some((p) =>
      p.queue.some(
        (a) =>
          !a.cancelRequested &&
          ((a.interactionId === 'cleanObject' && a.target.kind === 'object' && a.target.objectId === id) ||
            (a.interactionId === 'housekeeping' && a.data.equipment === id)),
      ),
    ) || Object.values(s.cleaners ?? {}).some((bot) => bot.id !== except && bot.task === id)
  );
}
function plan(ctx: SimCtx, r: Machine, lot: Lot, b: Entry, duty: boolean) {
  const { n, t } = b;
  const start = floorNode(r);
  const from = { ...start, at: { x: r.x, z: r.z } };
  const blocked = occupiedTiles(ctx.state, lot.id, r.id);
  blocked.delete(cell(r));
  const privateAreas = new Set<string>();
  for (const lease of ctx.state.journal?.square.leases ?? []) {
    if (!lease.tenant || lease.lot !== lot.id || lease.tenant === r.owner) continue;
    for (const tile of lease.tiles) {
      blocked.add(tile);
      privateAreas.add(tile);
    }
  }
  const choose = (task: string, goals: Tile[]) => {
    const access = goals.filter((q) => !blocked.has(cell(q, r.level)));
    if (!access.length) return false;
    const path = ctx.nav.findPath(lot.id, r.level, from, access, { blocked });
    if (!path) return false;
    r.task = task;
    r.route = routeFromPath(r, start, path);
    r.docked = false;
    r.remaining = 0;
    t.robotGoal = task;
    return true;
  };
  if (duty) {
    const dirty = Object.values(lot.objects).filter(
      (o) => o.condition.dirt > 0 && !privateAreas.has(cell(o)) && !alreadyCleaning(ctx.state, o.id, r.id),
    );
    for (let i = 0; i < Math.min(4, dirty.length); i++) {
      const target = dirty[((n.attempt || 0) + i) % dirty.length];
      if (choose(target.id, ctx.nav.standTilesNear(lot.id, target.id))) return;
    }
    if (dirty.length) n.attempt = ((n.attempt || 0) + 1) % dirty.length;
    for (let i = 0; i < lot.levels; i++) {
      const level = (i + r.level) % lot.levels;
      if (!n['dust' + level]) continue;
      const options: Tile[] = [];
      const index = n['sweep' + level] || 0;
      for (let k = 0; k < Math.min(24, lot.width * lot.depth); k++) {
        const pos = (index + k) % (lot.width * lot.depth);
        const z = lot.depth - 1 - Math.floor(pos / lot.width);
        const x = z % 2 ? pos % lot.width : lot.width - 1 - (pos % lot.width);
        const tile = { x, z, level };
        if (
          ctx.nav.isWalkable(lot.id, level, x, z) &&
          !r.visited.includes(cell(tile)) &&
          !blocked.has(cell(tile))
        )
          options.push(tile);
      }
      n['sweep' + level] = (index + 6) % (lot.width * lot.depth);
      if (choose('floor', options)) return;
    }
  }
  if (!r.docked && choose('dock', [lot.entry])) return;
  if (r.docked) r.task = 'dock';
  r.next = ctx.now + 3;
}
function scrub(ctx: SimCtx, r: Machine, b: Entry) {
  const current = cell(r);
  if (r.rise || r.visited.includes(current)) return;
  r.visited.push(current);
  if (r.visited.length > 22) r.visited.shift();
  const key = 'dust' + r.level;
  b.n[key] = Math.max(0, (b.n[key] || 0) - 2);
}
function advance(ctx: SimCtx, r: Machine, b: Entry, lot: Lot) {
  let budget = TICK_MINUTES * 1.35;
  const blocked = occupiedTiles(ctx.state, lot.id, r.id);
  while (r.route.length && budget > 0) {
    const t = r.route[0];
    const stairs = isStairStep(r, t);
    if (
      !claimBody(ctx.state, r.id, r, t, blocked, r.rise ? [] : stairRun(r.route)) ||
      (!stairs && ctx.nav.isClear?.(lot.id, r.level, r, t) === false)
    ) {
      r.posture = 'standing';
      if (++r.blocked >= 6 && !r.rise) {
        r.blocked = 0;
        r.task = '';
        r.route = [];
        r.next = ctx.now + 0.5;
      }
      return;
    }
    const cost = dist(r, t) * (stairs ? STAIR_SLOWDOWN : 1);
    r.posture = 'walking';
    r.blocked = 0;
    if (cost > budget + 0.00001) {
      const f = budget / cost;
      r.x += (t.x - r.x) * f;
      r.z += (t.z - r.z) * f;
      progressHeight(r, t, f);
      return;
    }
    budget -= cost;
    r.x = t.x;
    r.z = t.z;
    arriveHeight(r, t);
    r.route.shift();
    scrub(ctx, r, b);
  }
  if (r.route.length) return;
  r.posture = 'standing';
  if (r.task === 'dock') {
    r.docked = true;
    r.next = ctx.now + 4;
  } else if (r.task === 'floor') {
    scrub(ctx, r, b);
    r.next = ctx.now + 0.5;
  } else if (r.task && lot.objects[r.task]) {
    const target = lot.objects[r.task];
    if (!r.remaining) r.remaining = 10;
    if (--r.remaining > 0) return;
    target.condition.dirt = 0;
    b.n.scrubbed = (b.n.scrubbed || 0) + 1;
    ctx.events.emit({ type: 'object.changed', objectId: target.id, lotId: lot.id, what: 'condition' });
  }
  r.task = '';
  delete b.t.robotGoal;
}
export function machines(ctx: SimCtx) {
  const { state: s, now } = ctx;
  if (!s.journal) return;
  for (const [id, b] of Object.entries(s.journal.square.books)) {
    if (!b.t.machine || !b.n.robot || !b.n.service) continue;
    const lot = s.lots[s.households[id]?.homeLotId ?? ''];
    if (!lot) continue;
    const current = s.cleaners?.[id];
    const r =
      current && current.id === b.t.machine && current.lotId === lot.id
        ? current
        : ((s.cleaners ??= {})[id] = create(id, b.t.machine, lot));
    const duty = now % 1440 >= 480 && now % 1440 < 1200;
    if (now < r.next || (!duty && r.docked)) continue;
    if (
      r.task &&
      lot.objects[r.task] &&
      !r.rise &&
      (!lot.objects[r.task].condition.dirt || alreadyCleaning(s, r.task, r.id))
    ) {
      r.task = '';
      r.route = [];
      r.remaining = 0;
    }
    if (!r.task || r.docked) plan(ctx, r, lot, b, duty);
    if (!r.docked && r.task) advance(ctx, r, b, lot);
    b.n.botX = Math.floor(r.x);
    b.n.botZ = Math.floor(r.z);
    b.n.botLevel = r.level;
    b.t.robotLot = r.lotId;
  }
  if (s.cleaners)
    for (const [id, r] of Object.entries(s.cleaners)) {
      const h = s.journal.square.books[id];
      if (!h?.n.robot || !h.n.service || h.t.machine !== r.id) delete s.cleaners[id];
    }
}
