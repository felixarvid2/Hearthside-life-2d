import type { Person, Lot, ActionInstance, PlacedObject } from '../../core/types';
import type { Tile } from '../../core/nav';
import type { Entry } from '../../life/square/model';
import type { SimCtx } from '../context';
import { isAdult } from '../../core/relations';
import { transact, addFeed } from '../../core/state';
import { type Behavior, syncReservations } from '../steps';
import { insertAction, makeAction } from '../queue';
import { planFrom } from '../movement';
import { cell, occupiedTiles } from '../cafeTraffic';
import { passageFor, travelFor } from './connections';
import { localOrGuest, neighbourTrip } from './residents';
import { booked } from './commitments';
import { inActiveEvent } from '../events';
import { currentWeather } from '../weather';

function job(ctx: SimCtx, p: Person, a: ActionInstance) {
  if (a.source !== 'schedule' || typeof a.data.home !== 'string' || a.target.kind !== 'tile') return;
  const h = ctx.state.households[a.data.home],
    b = ctx.state.journal?.square.books[a.data.home];
  if (
    !h?.homeLotId ||
    !b?.n.butler ||
    b.t.worker !== p.id ||
    p.location.kind !== 'lot' ||
    p.location.lotId !== h.homeLotId ||
    !(b.n.staffUntil >= ctx.now) ||
    !b.n.staffPaid
  )
    return;
  const lot = ctx.state.lots[h.homeLotId];
  if (!lot) return;
  const o = typeof a.data.equipment === 'string' ? lot.objects[a.data.equipment] : undefined;
  const what = a.data.duty;
  if (what === 'dust') return b.n.skip2 ? undefined : { b, lot, o, what };
  if (!o || o.level !== a.target.level) return;
  if (what === 'garden' ? b.n.skip1 : what === 'clean' ? b.n.skip2 : b.n.skip0) return;
  return { b, lot, o, what };
}
const unavailable = 'That duty has changed.';
export const housekeeping: Behavior = {
  check(ctx, p, a) {
    return job(ctx, p, a) ? null : unavailable;
  },
  reserve(ctx, p, a) {
    if (a.target.kind !== 'tile') return unavailable;
    const target = a.target;
    Object.assign(a.data, {
      useObj: String(a.data.equipment || 'broom'),
      useX: target.x,
      useZ: target.z,
      useLevel: target.level,
    });
    return syncReservations(ctx, a) ? null : 'In use.';
  },
  step(ctx, p, a) {
    const j = job(ctx, p, a);
    if (!j || a.target.kind !== 'tile') return unavailable;
    const { o, what } = j;
    const face = o && (o.pose ? { x: o.pose.x, z: o.pose.z } : { x: o.x + 0.5, z: o.z + 0.5 });
    return {
      goal: { kind: 'tile', tile: a.target, face, label: 'work area' },
      posture: 'standing',
      performAnim:
        what === 'garden' ? 'water' : what === 'wash' ? 'kneelFix' : what === 'dry' ? 'interact' : 'clean',
      duration: {
        kind: 'fixed',
        minutes: what === 'wash' ? 25 : what === 'dry' ? 14 : what === 'dust' ? 8 : 10,
      },
      rates: { energy: -1 },
    };
  },
  apply(ctx, p, a) {
    const j = job(ctx, p, a);
    if (!j || a.target.kind !== 'tile') return;
    const { b, what, o, lot } = j,
      n = b.n;
    if (what === 'garden' && o?.garden) {
      o.garden.water = Math.max(0.94, o.garden.water);
      o.garden.weeds = 0;
    } else if (what === 'wash' && n.laundry > 0 && !n.wet) {
      n.wet = n.laundry;
      n.laundry = 0;
      n.water = (n.water || 0) + 45;
    } else if (what === 'dry' && n.wet > 0) {
      n.wet = 0;
      if (['rain', 'snow'].includes(currentWeather(ctx.state)) && !o?.defId.includes('dryer'))
        n.indoor = Math.ceil(ctx.now) + 120;
      else n.fabric = Math.min(100, (n.fabric ?? 100) + 1);
    } else if (what === 'clean' && o?.condition.dirt) {
      o.condition.dirt = 0;
    } else if (what === 'dust') {
      const key = 'dust' + a.target.level;
      n[key] = Math.max(0, (n[key] || 0) - 16);
    } else return;
    n.duties = (n.duties || 0) + 1;
    if (o) ctx.events.emit({ type: 'object.changed', objectId: o.id, lotId: lot.id, what: 'condition' });
  },
};
function propose(ctx: SimCtx, owner: string, p: Person, lot: Lot, b: Entry) {
  const { n, t } = b;
  const loc = p.location;
  if (loc.kind !== 'lot' || loc.lotId !== lot.id || p.queue.some((a) => a.source !== 'autonomy')) return;
  const dayTime = ctx.now % 1440;
  if (dayTime < 540 || dayTime >= 1320) {
    if (dayTime >= 1320 && lot.objects[t.staffBed] && n.staffNight !== n.staffPaid) {
      const a = makeAction(
        ctx,
        p,
        { interactionId: 'sleep', target: { kind: 'object', objectId: t.staffBed, slotId: null } },
        'schedule',
      );
      if (insertAction(ctx, p, a)) n.staffNight = n.staffPaid;
    }
    return;
  }
  if (dayTime > 1080 || Math.min(p.needs.bladder, p.needs.hunger, p.needs.energy) < 13) return;
  const blocked = occupiedTiles(ctx.state, lot.id, p.id);
  const tasks: [string, PlacedObject | undefined, Tile[]][] = [];
  const objects = Object.values(lot.objects);
  const held = new Set(Object.values(ctx.state.cleaners ?? {}).map((r) => r.task));
  for (const u of Object.values(ctx.state.people))
    for (const a of u.queue) {
      if (a.target.kind === 'object') held.add(a.target.objectId);
      if (a.data.equipment) held.add(String(a.data.equipment));
    }
  const add = (what: string, o?: PlacedObject) => {
    if (!o || held.has(o.id) || o.condition.broken) return;
    tasks.push([what, o, ctx.nav.standTilesNear(lot.id, o.id).map((a) => ({ ...a, level: o.level }))]);
  };
  if (!n.skip0 && (n.wet || n.laundry)) {
    const machine =
      (n.wet && objects.find((o) => o.defId.includes('dryer'))) ||
      objects.find((o) => /square-laundry|washing-machine/.test(o.defId)) ||
      objects.find((o) => o.defId.includes('sink'));
    add(n.wet ? 'dry' : 'wash', machine);
  }
  if (!n.skip1)
    for (const o of objects) if (o.garden && (o.garden.weeds > 0 || o.garden.water < 0.66)) add('garden', o);
  if (!n.skip2) {
    for (const o of objects) if (o.condition.dirt > 0.01) add('clean', o);
    for (let level = 0; level < lot.levels; level++)
      if (n['dust' + level]) {
        const tiles: Tile[] = [];
        for (let i = 0; i < 24; i++) {
          const j = ((n.duties || 0) * 13 + i * 37) % (lot.width * lot.depth);
          const x = j % lot.width,
            z = Math.floor(j / lot.width);
          if (ctx.nav.isWalkable(lot.id, level, x, z)) tiles.push({ x, z, level });
        }
        tasks.push(['dust', undefined, tiles]);
      }
  }
  for (const [duty, o, goals] of tasks) {
    const choices = goals.filter((a) => !blocked.has(cell(a)));
    if (!choices.length) continue;
    const path = planFrom(ctx, p, loc, choices, blocked);
    if (!path) continue;
    const last = path.at(-1),
      at = last
        ? choices.find((t) => cell(t) === cell(last, loc.level))
        : choices.find((t) => cell(t) === cell(loc));
    if (!at) continue;
    const order = makeAction(
      ctx,
      p,
      {
        interactionId: 'housekeeping',
        target: { ...at, kind: 'tile', level: at.level ?? loc.level },
        data: { duty, home: owner, equipment: o?.id ?? null },
      },
      'schedule',
    );
    if (insertAction(ctx, p, order)) return;
  }
}

function offDuty(ctx: SimCtx, b: Entry, address?: string) {
  const { t, n } = b,
    q = ctx.state.people[t.worker];
  if (q?.location.kind === 'lot' && q.location.lotId === address && q.isNpc) {
    for (const a of q.queue)
      if (a.interactionId === 'housekeeping' || a.interactionId === 'sleep') a.cancelRequested = true;
    if (!q.queue.some((a) => a.interactionId === 'leaveLot' || a.interactionId === 'travelTo'))
      insertAction(
        ctx,
        q,
        makeAction(ctx, q, { interactionId: 'leaveLot', target: { kind: 'self' } }, 'schedule'),
      );
  }
  delete t.worker;
  delete n.staffUntil;
}

function available(ctx: SimCtx, q: Person, owner: string) {
  const s = ctx.state;
  return (
    q.isNpc &&
    isAdult(q) &&
    q.householdId !== owner &&
    !booked(s, q, 90) &&
    !inActiveEvent(s, q.id) &&
    localOrGuest(s, q) &&
    q.location.kind === 'lot' &&
    !q.queue.some((a) => a.source === 'player') &&
    !s.schedule.some((e) => e.kind === 'visitArrive' && e.personId === q.id && e.at < ctx.now + 100)
  );
}

export function domesticShifts(ctx: SimCtx) {
  const { state: s, now } = ctx;
  if (!s.journal) return;
  const time = now % 1440,
    day = now - time;
  for (const [owner, b] of Object.entries(s.journal.square.books)) {
    const { n, t } = b;
    if (!n.butler && !t.worker) continue;
    const h = s.households[owner],
      home = h?.homeLotId,
      lot = home && s.lots[home];
    if (
      t.worker &&
      (!n.butler || t.worker !== t.helper || now >= n.staffUntil || !lot || !s.people[t.worker])
    ) {
      offDuty(ctx, b, home ?? undefined);
    }
    if (!lot || !n.butler) continue;
    if (!t.worker) {
      if (n.staffPaid > day || time < 575 || time > 675 || time % 5 !== 0 || h.funds < 2500) continue;
      if (!s.people[t.helper]) {
        const helper = Object.values(s.people).find((q) => available(ctx, q, owner) && !q.career);
        if (helper) t.helper = helper.id;
      }
      const q = s.people[t.helper];
      if (!q || !available(ctx, q, owner) || q.location.kind !== 'lot') continue;
      const start = q.location;
      if (start.lotId !== lot.id && !neighbourTrip(ctx, q, start.lotId, lot.id, 'visiting', start)) continue;
      t.worker = q.id;
      n.staffUntil = day + (lot.objects[t.staffBed] ? 1860 : 840);
      n.duties = 0;
    }
    const p = s.people[t.worker];
    if (!p || passageFor(s, p.id)) continue;
    if (p.location.lotId !== lot.id || travelFor(s, p.id)) {
      offDuty(ctx, b, lot.id);
      continue;
    }
    if (p.location.kind !== 'lot' || time < 600) continue;
    if (!(n.staffPaid > day)) {
      const ref = 'housekeeping:' + owner + ':' + day;
      if (!transact(s, ctx.events, owner, -2500, 'bill', 'Housekeeping', { occurrence: ref }).ok) {
        offDuty(ctx, b, lot.id);
        continue;
      }
      transact(s, ctx.events, p.householdId, 2500, 'wage', 'Housekeeping', { occurrence: ref + ':pay' });
      n.staffPaid = now;
      if (h.isPlayable) addFeed(s, ctx.events, 'info', p.firstName + ' started housekeeping.', p.id);
    }
    if (time % 3 === 0) propose(ctx, owner, p, lot, b);
  }
}
