import {isVisitPending} from '../sim/visitors';
import {localOrGuest} from '../sim/city/residents';
import type { WorldState, Person, PlacedObject, TilePos, Rot, Lot } from '../core/types';
import type { ContentDB } from '../content/types';
import { active, members, member, fail, ok, ref, natural, type LifeContext } from './shared';
import { type Choice, type Job, task, nearby, spot, free, local, stopKey, point } from './chapter';
import { adult } from './kinship';
import { transact } from '../core/state';
import { newId } from '../core/ids';
import { rotatedSize, rotateCell } from '../core/geometry';
import { validatePlacement } from '../world/placement';
import { makePlacedObject, itemsOnObject } from '../world/objects';
import { buildNavGrid, isFree, edgeOpen } from '../world/navgrid';
import { frontDir } from '../world/slots';
import { LotNav } from '../world/nav';
import { ensureLotBuilt } from '../world/lotBuilders';
import { neighbours, scheduleVisit } from '../sim/visitors';
import { log } from './year';
import { type Module, linked, copyLayout, isSeat, partCost } from './modules';
export type Plan = {
  layout?: Module[];
  name: string;
  kind: number;
  seats: number;
  legs: number;
  back: boolean;
  wood: number;
  color: string;
  trim: string;
  cushion: boolean;
  drawer: number;
  motif: boolean;
};
type Piece = {
  restored?: boolean;
  plan: Plan;
  ids: string[];
  maker: string;
  lot: string;
  display: boolean;
  openedAt?: string;
  open: boolean;
  extended: boolean;
  stored: string;
  scar: boolean;
  customer?: string;
};
type Order = {
  buyer: string;
  lot: string;
  plan: Plan;
  quote: number;
  measured?: TilePos;
  rot: Rot;
  trial?: string;
  delivered?: string;
};
export type Workshop = {
  library: Plan[];
  stock: Piece[];
  work?: Piece;
  step: number;
  placed: Piece[];
  open: boolean;
  order?: Order;
  sold: number;
  corner: boolean;
  show: string;
  shared: boolean;
  visited: boolean;
};
export const basic: Plan = {
  name: 'Alva',
  kind: 0,
  seats: 2,
  legs: 0,
  back: true,
  wood: 0,
  color: '#409a84',
  trim: '#f9cd7e',
  cushion: true,
  drawer: 1,
  motif: false,
};
export const woods = ['#dc985a', '#854331', '#e9c999'];
export const blankShop = (): Workshop => ({
  library: [],
  stock: [],
  placed: [],
  step: 0,
  open: false,
  sold: 0,
  corner: false,
  show: '',
  shared: false,
  visited: false,
});
export const shop = (s: WorldState, h = s.activeHouseholdId) =>
  (s.journal!.chapters.shops[h] ??= blankShop());
export function validPlan(p: Plan) {
  return (
    !!p &&
    typeof p.name === 'string' &&
    p.name.trim().length > 0 &&
    p.name.length <= 30 &&
    [p.color, p.trim].every((c) => /^#[0-9a-f]{6}$/i.test(c)) &&
    natural(p.kind) &&
    p.kind < 5 &&
    (p.layout === undefined
      ? [1, 2, 3].includes(p.seats)
      : p.kind === 1 &&
        linked(p.layout) &&
        (!p.drawer || p.layout.some((m) => m.part === 'bench' || m.part === 'corner')) &&
        p.seats === p.layout.filter(isSeat).length) &&
    [0, 1, 2].includes(p.legs) &&
    [0, 1, 2].includes(p.wood) &&
    [0, 1, 2, 3].includes(p.drawer) &&
    [p.back, p.motif, p.cushion].every((x) => typeof x === 'boolean')
  );
}
// Whitelist only design parameters. Belongings, occupants, contracts and identifiers never leave the world.
export function cleanPlan(p: Plan): Plan {
  const { name, kind, seats, legs, back, wood, color, trim, cushion, drawer, motif } = p;
  return {
    name,
    kind,
    seats,
    legs,
    back,
    wood,
    color,
    trim,
    cushion,
    drawer,
    motif,
    ...(p.layout ? { layout: copyLayout(p.layout) } : {}),
  };
}
export const seriesFile = (plans: Plan[]) =>
  JSON.stringify({ format: 'Hearthside furniture 1', plans: plans.map(cleanPlan) });
export function readSeries(data: string): Plan[] {
  try {
    const x = JSON.parse(data);
    if (
      x.format === 'Hearthside furniture 1' &&
      Array.isArray(x.plans) &&
      x.plans.length <= 40 &&
      x.plans.every(validPlan)
    )
      return x.plans.map(cleanPlan);
  } catch {}
  return [];
}
export function validShop(w: Workshop) {
  const piece = (p: Piece) =>
    p && validPlan(p.plan) && Array.isArray(p.ids) && p.ids.every(ref) && ref(p.maker);
  return (
    w &&
    Array.isArray(w.library) &&
    w.library.every(validPlan) &&
    Array.isArray(w.placed) &&
    w.placed.every(piece) &&
    Array.isArray(w.stock) &&
    w.stock.every(piece) &&
    (!w.work || piece(w.work)) &&
    (!w.order || validPlan(w.order.plan)) &&
    natural(w.step) &&
    natural(w.sold)
  );
}
export function components(db: ContentDB, p: Plan, r: Rot, extended = false) {
  const parts: { defId: string; x: number; z: number; rot: Rot }[] = [];
  function add(defId: string, u: number, v: number, turn = 0) {
    const rot = ((r + turn) % 4) as Rot,
      { w, d } = rotatedSize(db.objects[defId].footprint, turn as Rot);
    const cells = [rotateCell(u, v, { w: 6, d: 6 }, r), rotateCell(u + w - 1, v + d - 1, { w: 6, d: 6 }, r)];
    parts.push({ defId, x: Math.min(...cells.map((t) => t.x)), z: Math.min(...cells.map((t) => t.z)), rot });
  }
  if (p.kind === 4) add('bookcase-open', 0, 0);
  else if (p.kind === 3) add(extended ? 'table-dining-drop-leaf' : 'table-side-two-tier', 0, 0);
  else if (p.kind === 2) add(extended ? 'bed-double-oak' : 'sofa-tweed', 0, 0);
  else {
    const seat = p.back
      ? p.cushion
        ? 'chair-dining-cushion'
        : 'chair-dining-oak'
      : p.cushion
        ? 'bench-low-cushion'
        : 'bench-entry-storage';
    if (p.layout) {
      for (const m of p.layout) {
        const id =
          m.part === 'table'
            ? 'table-dining-oak'
            : m.part === 'round'
              ? 'table-dining-round'
              : m.part === 'chair'
                ? 'chair-dining-oak'
                : seat;
        add(id, m.x, m.z, m.r);
      }
    } else {
      for (let i = 0; i < p.seats; i++) add(seat, i + 1, 0);
      if (p.kind === 1) {
        add(seat, 0, 1, 1);
        add('table-dining-oak', 1, 1);
        add('chair-dining-oak', 2, 2, 2);
      }
    }
  }
  const x = Math.min(...parts.map((o) => o.x)),
    z = Math.min(...parts.map((o) => o.z));
  return parts.map((o) => ({ ...o, x: o.x - x, z: o.z - z }));
}
export function fitting(
  s: WorldState,
  db: ContentDB,
  l: Lot,
  p: Plan,
  at: TilePos,
  r: Rot,
  extended = false,
  remove: string[] = [],
) {
  if (p.layout && !linked(p.layout))
    return { ok: false as const, reason: 'Connect the seats and tables.', at };
  const lot = { ...l, objects: { ...l.objects } },
    copy = { ...s, lots: { ...s.lots, [l.id]: lot } },
    parts: PlacedObject[] = [];
  for (const id of remove) delete lot.objects[id];
  for (const k of components(db, p, r, extended)) {
    const req = { ...k, x: at.x + k.x, z: at.z + k.z, level: at.level };
    const test = validatePlacement(copy, db, l.id, req);
    if (!test.ok) return { ok: false as const, reason: test.reasons[0], at: req };
    const o = makePlacedObject(copy, db.objects[k.defId], req, {
      ownerHouseholdId: l.ownerHouseholdId,
      purchasePrice: 0,
    });
    o.dyes = { body: p.cushion ? p.color : woods[p.wood], detail: p.cushion ? woods[p.wood] : p.color };
    lot.objects[o.id] = o;
    parts.push(o);
  }
  if (p.layout) {
    const grid = buildNavGrid(lot, db, at.level);
    const cells = parts.flatMap((o) => {
      const size = rotatedSize(db.objects[o.defId].footprint, o.rot);
      return Array.from({ length: size.w * size.d }, (_, i) =>
        point(o.x + (i % size.w), o.z + Math.floor(i / size.w), o.level),
      );
    });
    for (const a of cells)
      for (const b of cells)
        if (Math.abs(a.x - b.x) + Math.abs(a.z - b.z) === 1 && !edgeOpen(grid, a, b))
          return { ok: false as const, reason: 'A wall divides this set.', at: b };
  }
  const nav = new LotNav(() => copy, db);
  const seats = parts
    .filter((o) => db.objects[o.defId].slots.some((x) => x.kind === 'sit' || x.kind === 'sleep'))
    .map((o) => {
      const slots = nav.slotsOf(l.id, o.id);
      return slots.some((t) => nav.findPath(l.id, lot.entry.level, lot.entry, [t.approach]) !== null);
    });
  if (seats.some((y) => !y)) return { ok: false as const, reason: 'No clear path.', at };
  return { ok: true as const, parts, seats, next: copy.nextId };
}
function busy(c: LifeContext, l: Lot, p: Piece) {
  if (c.s.journal!.chapters.jobs.some((j) => ['folding', 'drawer'].includes(j.key) && p.ids.includes(j.id)))
    return true;
  return p.ids.some((id) => {
    const on = itemsOnObject(c.s, l, id);
    return (
      !l.objects[id] ||
      on.objects.length ||
      on.itemIds.length ||
      Object.values(c.s.people).some((q) =>
        q.queue.some(
          (a) =>
            a.data.seatObj === id ||
            a.data.useObj === id ||
            (a.target.kind === 'object' && a.target.objectId === id),
        ),
      )
    );
  });
}
export function drawerSpace(l: Lot, db: ContentDB, o: PlacedObject) {
  const g = buildNavGrid(l, db, o.level),
    dir = frontDir(o.rot),
    size = rotatedSize(db.objects[o.defId].footprint, o.rot);
  const a = point(o.x + Math.max(0, dir.x) * (size.w - 1), o.z + Math.max(0, dir.z) * (size.d - 1), o.level);
  const b = point(a.x + dir.x, a.z + dir.z, a.level);
  return isFree(g, b.x, b.z) && edgeOpen(g, a, b) ? b : undefined;
}
// A modular nook has one shared drawer. Use the selected bench if possible.
export function drawerAnchor(l: Lot, db: ContentDB, x: Piece, selected = x.ids[0]) {
  if (x.open && x.openedAt && x.ids.includes(x.openedAt)) return l.objects[x.openedAt];
  const a = [selected, ...x.ids].filter((id) => {
    const m = x.plan.layout?.[x.ids.indexOf(id)];
    return !!l.objects[id] && (!m || m.part === 'bench' || m.part === 'corner');
  });
  return l.objects[a.find((id) => drawerSpace(l, db, l.objects[id])) || a[0]];
}
export const fee = (p: Plan) =>
  30 +
  (p.layout ? partCost(p.layout) : p.seats * 12) +
  30 * p.kind +
  8 * p.wood +
  Number(p.cushion) * 15 +
  Number(!!p.drawer) * 12;
function sit(c: LifeContext, p: Person, x: Piece) {
  const l = c.s.lots[x.lot];
  for (const id of x.ids) {
    const o = l.objects[id];
    if (!o) continue;
    for (const slot of c.db.objects[o.defId].slots.filter((k) => k.kind === 'sit')) {
      if (
        Object.values(c.s.people).some((q) =>
          q.queue.some(
            (a) =>
              a.target.kind === 'object' &&
              a.target.objectId === id &&
              (!a.target.slotId || a.target.slotId === slot.id),
          ),
        )
      )
        continue;
      const r = c.sim.queue(p.id, {
        interactionId: 'sit',
        target: { kind: 'object', objectId: id, slotId: slot.id },
        source: p.isNpc ? 'schedule' : 'player',
      });
      if (r.ok) return r;
    }
  }
  return fail('No free seat.');
}
export function runShop(c: LifeContext, a: Choice, completing = false) {
  const { s, db } = c,
    p = member(s, a.personId),
    l = s.lots[s.activeLotId],
    w = shop(s),
    h = active(s),
    r = (a.rot || 0) as Rot,
    n = a.n || 0,
    at = a.point,
    id = a.id || '',
    piece = w.placed.find((x) => x.ids.includes(id)),
    o = l.objects[id],
    order = w.order,
    client = s.people[order?.buyer || ''];
  const bad = fail('Select a valid design and a free space.'),
    blocked = fail('Clear the marked space first.');
  if (!p || ![0, 1, 2, 3].includes(r)) return bad;
  const paid = (v: number) => transact(s, c.events, h.id, v * 100, 'family', 'Snickeri').ok;
  const change = () => c.events.emit({ type: 'lot.changed', lotId: l.id, what: 'objects' });
  const owns =
    l.id === h.homeLotId ||
    l.id === s.journal!.chapters.island ||
    (s.journal!.coast.owners.includes(h.id) && l.id === s.journal!.coast.lots[0]);
  const bench = Object.values(l.objects).find((o) => /workbench|table-dining|desk-/.test(o.defId));
  const plan = a.plan && validPlan(a.plan) ? cleanPlan(a.plan) : undefined;
  switch (a.action) {
    case 'library':
    case 'import': {
      const plans = plan ? [plan] : a.plans;
      if (!plans?.length || plans.length > 40 || !plans.every(validPlan)) return bad;
      const unique = new Map(w.library.map((x) => [JSON.stringify(x), x]));
      for (const x of plans) {
        const value = cleanPlan(x);
        unique.set(JSON.stringify(value), value);
      }
      if (unique.size > 40) return fail('Library full.');
      w.library = [...unique.values()];
      return ok;
    }
    case 'start': {
      if (a.plan?.layout && !plan) return fail('Connect the seats and tables.');
      if (!owns || !plan || !adult(p) || w.work || !bench || !free(s, p))
        return fail('Choose a free adult, a workbench or a table.');
      if (!paid(-fee(plan))) return fail('Not enough funds.');
      w.step = 0;
      w.work = {
        plan,
        ids: [],
        maker: p.id,
        display: false,
        lot: '',
        stored: '',
        extended: false,
        open: false,
        scar: false,
      };
      return ok;
    }
    case 'work': {
      if (
        !w.work ||
        !bench ||
        !owns ||
        s.journal!.chapters.jobs.some((j) => j.key === 'craft' && j.house === h.id)
      )
        return bad;
      if (!adult(p) && w.step !== 2) return fail('An adult handles the tools.');
      const result = task(
        c,
        [p],
        'craft',
        [35, 36, 37, 36][w.step],
        18,
        spot(c, p, bench),
        bench.id,
        w.step,
        'build',
      );
      if (result.ok && w.step === 2 && plan && !adult(p) && !w.order) {
        w.work.plan.color = plan.color;
        w.work.plan.trim = plan.trim;
        w.work.plan.cushion = plan.cushion;
      }
      return result;
    }
    case 'pause':
      stopKey(c, 'craft');
      return ok;
    case 'rebuild': {
      if (
        !piece ||
        !piece.ids.includes(id) ||
        !piece.ids.every((k) => l.objects[k]) ||
        piece.customer ||
        piece.open ||
        piece.restored ||
        !plan?.layout ||
        piece.plan.kind !== 1 ||
        !owns ||
        !adult(p) ||
        !local(s, p) ||
        !at ||
        busy(c, l, piece) ||
        (piece.stored && !plan.drawer)
      )
        return blocked;
      const test = fitting(s, db, l, plan, at, r, false, piece.ids);
      if (!test.ok) return fail(test.reason);
      const extra = Math.max(0, fee(plan) - fee(piece.plan));
      if (extra && !paid(-extra)) return fail('Not enough funds.');
      for (const key of piece.ids) delete l.objects[key];
      for (const item of test.parts) l.objects[item.id] = item;
      piece.ids = test.parts.map((o) => o.id);
      piece.plan = plan;
      s.nextId = test.next;
      change();
      return ok;
    }
    case 'place':
    case 'deliver':
    case 'fold': {
      const fold = a.action === 'fold',
        delivery = a.action === 'deliver';
      const x = fold ? piece : w.stock[n];
      if (
        !x ||
        (!at && !fold && !delivery) ||
        (!owns && !delivery) ||
        !local(s, p) ||
        (delivery && !!x.stored)
      )
        return bad;
      if (
        delivery &&
        (!order ||
          !order.measured ||
          !order.quote ||
          order.delivered ||
          order.lot !== l.id ||
          !client ||
          x.plan.seats !== order.plan.seats ||
          x.plan.color !== order.plan.color ||
          x.plan.kind !== order.plan.kind ||
          JSON.stringify(x.plan.layout) !== JSON.stringify(order.plan.layout))
      )
        return fail('Check the order, measurements and quote.');
      if (fold && (!o || ![2, 3].includes(x.plan.kind) || busy(c, l, x) || x.open)) return blocked;
      const loc = fold ? point(o.x, o.z, o.level) : delivery ? order!.measured! : at!,
        turn = fold ? o.rot : delivery ? order!.rot : r;
      const test = fitting(s, db, l, x.plan, loc, turn, fold && !x.extended, fold ? x.ids : []);
      if (!test.ok) return fail(test.reason + ' (' + test.at.x + ', ' + test.at.z + ')');
      if (fold && !completing) {
        const occupied = [o, ...test.parts].flatMap((part) => {
          const { w, d } = rotatedSize(db.objects[part.defId].footprint, part.rot);
          return Array.from({ length: w * d }, (_, i) =>
            point(part.x + (i % w), part.z + Math.floor(i / w), part.level),
          );
        });
        const q = nearby(c, p, loc, occupied);
        if (!q) return blocked;
        return task(c, [p], 'folding', 9, 7, q, id, Number(!x.extended), 'build');
      }
      if (fold) {
        for (const key of x.ids) delete l.objects[key];
        x.extended = !x.extended;
      } else {
        w.stock.splice(n, 1);
        w.placed.push(x);
      }
      x.ids = test.parts.map((o) => o.id);
      x.lot = l.id;
      s.nextId = test.next;
      for (const item of test.parts) l.objects[item.id] = item;
      if (delivery) {
        order!.delivered = x.ids[0];
        x.customer = client.id;
      } else if (x.plan.kind === 1) w.corner = true;
      change();
      return ok;
    }
    case 'undo': {
      if (!piece || !o || piece.restored || piece.customer || piece.open || busy(c, l, piece)) return blocked;
      for (const k of piece.ids) delete l.objects[k];
      w.placed.splice(w.placed.indexOf(piece), 1);
      piece.ids = [];
      piece.lot = '';
      piece.display = false;
      piece.extended = false;
      w.stock.push(piece);
      change();
      return ok;
    }
    case 'try': {
      if (!piece || !o || piece.open) return bad;
      const party = members(s).filter((q) => free(s, q));
      let count = 0;
      for (const q of party) if (sit(c, q, piece).ok) count++;
      return count ? ok : fail('No free seat.');
    }
    case 'drawer':
    case 'store': {
      if (!piece || !o || !piece.plan.drawer || piece.customer) return bad;
      if (a.action === 'store') {
        if (!piece.open || !local(s, p)) return bad;
        if (!piece.stored && [...w.stock, ...w.placed].some((x) => x.stored))
          return fail('Take the rod out of its drawer first.');
        piece.stored = piece.stored ? '' : 'rod';
        return ok;
      }
      const anchor = drawerAnchor(l, db, piece, id);
      if (!anchor) return blocked;
      const q = drawerSpace(l, db, anchor);
      if ((!q && !piece.open) || busy(c, l, piece)) return blocked;
      if (!adult(p) && p.lifeStage !== 'teen' && piece.plan.drawer > 1)
        return fail('Too high. Ask for help or lower the drawer.');
      return task(c, [p], 'drawer', 9, 4, q || spot(c, p, anchor), anchor.id, Number(!piece.open), 'box');
    }
    case 'repair': {
      if (!owns || !plan || !o || n > 4 || !adult(p) || busy(c, l, piece || ({ ids: [id] } as Piece)))
        return blocked;
      if (!piece) {
        if (!db.objects[o.defId].tags.some((t) => ['seat', 'chair', 'bench', 'table'].includes(t)))
          return bad;
        w.placed.push({
          restored: true,
          ids: [id],
          plan: { ...plan, kind: 0, seats: 1 },
          maker: p.id,
          lot: l.id,
          open: false,
          display: false,
          scar: true,
          extended: false,
          stored: '',
        });
      }
      const x = piece || w.placed.at(-1)!;
      if (n === 0) {
        x.plan.legs = plan.legs;
        x.plan.wood = plan.wood;
      }
      if (n === 1) {
        x.plan.color = plan.color;
        x.plan.trim = plan.trim;
        x.plan.cushion = plan.cushion;
      }
      if (n === 2) {
        if (!plan.drawer && x.stored) return blocked;
        x.plan.drawer = plan.drawer;
        x.open = false;
      }
      if (n === 3) x.plan.motif = plan.motif;
      if (n === 4) x.scar = false;
      for (const key of x.ids) {
        const b = l.objects[key];
        b.condition.broken = false;
        b.condition.wear = 0;
        b.dyes = { body: x.plan.color, detail: woods[x.plan.wood] };
      }
      change();
      return ok;
    }
    case 'shop':
      if (!adult(p)) return bad;
      w.open = !w.open;
      return ok;
    case 'display':
      if (!piece || !o || piece.customer || ![0, 1, 2].includes(piece.plan.kind)) return bad;
      piece.display = !piece.display;
      return ok;
    case 'invite': {
      const x = w.placed.find((q) => q.display && q.lot === l.id),
        buyer = neighbours(s).find(
          (q) =>
            adult(q) &&
            s.households[q.householdId]?.homeLotId &&
            localOrGuest(s, q) && q.location.lotId !== l.id && !isVisitPending(s,q.id),
        );
      if (
        w.show &&
        !local(s, s.people[w.show]) &&
        !s.schedule.some((e) => e.kind === 'visitArrive' && e.personId === w.show)
      )
        w.show = '';
      if (order || !w.open || !x || !buyer || w.show || l.id !== h.homeLotId)
        return fail('Open the shop and display a seat at home.');
      w.show = buyer.id;
      scheduleVisit(s, buyer.id, s.clock.minutes + 5, 'furniture:' + newId(s, 'evt'), {
        invitedBy: p.id,
        lotId: l.id,
      });
      return ok;
    }
    case 'order': {
      const buyer = s.people[w.show],
        x = w.placed.find((q) => q.display && q.lot === l.id);
      if (!w.open || !x || !buyer || !local(s, buyer) || order) return fail('Wait for a customer.');
      const dest = s.households[buyer.householdId].homeLotId;
      if (!dest || !ensureLotBuilt(s, db, dest).ok) return bad;
      const trial = sit(c, buyer, x);
      if (!trial.ok) return trial;
      w.order = {
        buyer: buyer.id,
        lot: dest,
        plan: {
          ...x.plan,
          name: buyer.firstName,
          kind: x.plan.layout ? 1 : 0,
          seats: x.plan.layout ? x.plan.seats : 1 + (w.sold % 2),
          color: ['#da755a', '#499ab6'][w.sold % 2],
        },
        quote: 0,
        rot: 0,
      };
      w.show = '';
      return ok;
    }
    case 'visit': {
      const dest = order?.lot || piece?.lot || w.placed.find((x) => x.customer)?.lot;
      if (!dest) return bad;
      return c.sim.travel([p.id], dest);
    }
    case 'measure': {
      if (!at || !order || l.id !== order.lot || order.delivered) return bad;
      const test = fitting(s, db, l, order.plan, at, r);
      if (!test.ok) return fail(test.reason);
      order.measured = at;
      order.rot = r;
      order.quote = 0;
      return ok;
    }
    case 'quote':
      if (!order?.measured || order.delivered || !natural(n) || n < 1 || n > fee(order.plan) * 4)
        return fail('Measure first and check the price.');
      order.quote = n;
      return ok;
    case 'inspect': {
      const x =
        w.placed.find((p) => p.lot === l.id && p.ids.includes(order?.delivered || id)) ||
        w.placed.find((p) => p.customer && p.lot === l.id);
      if (!x?.customer) return bad;
      const q = s.people[x.customer];
      if (!local(s, q)) return fail('Wait for a customer.');
      const r = sit(c, q, x);
      if (!r.ok) return r;
      if (order?.delivered && order.buyer === q.id) order.trial = r.actionId;
      else w.visited = true;
      return ok;
    }
  }
  return bad;
}
export function shopFinish(c: LifeContext, j: Job) {
  const w = shop(c.s, j.house);
  if (j.key === 'craft' && w.work && j.n === w.step) {
    if (j.n === 2 && !adult(c.s.people[j.who[0]])) w.work.plan.motif = true;
    if (++w.step >= 4) {
      w.stock.push(w.work);
      delete w.work;
      w.step = 0;
    }
  }
  if (j.key === 'folding' && j.lot === c.s.activeLotId && j.house === c.s.activeHouseholdId) {
    const piece = w.placed.find((p) => p.ids.includes(j.id));
    if (piece && Number(!piece.extended) === j.n)
      runShop(c, { kind: 'chapter', page: 'shop', action: 'fold', personId: j.who[0], id: j.id }, true);
  }
  if (j.key === 'drawer') {
    const x = w.placed.find((p) => p.ids.includes(j.id)),
      l = c.s.lots[j.lot],
      o = l.objects[j.id];
    if (x && o && (!j.n || drawerSpace(l, c.db, o))) {
      x.open = !!j.n;
      x.openedAt = x.open ? o.id : undefined;
    }
  }
}
export function sale(c: LifeContext, id: string, done: boolean) {
  for (const [hid, w] of Object.entries(c.s.journal!.chapters.shops)) {
    const a = w.order;
    if (!a || a.trial !== id) continue;
    delete a.trial;
    if (!done || !a.delivered || !c.s.lots[a.lot]?.objects[a.delivered]) continue;
    if (
      transact(c.s, c.events, hid, 100 * a.quote, 'sale', 'Snickeri', { occurrence: 'wood:' + a.delivered })
        .ok
    ) {
      w.sold++;
      delete w.order;
      log(
        c.s,
        c.s.people[c.s.households[hid].memberIds[0]],
        'Leverans till ' + c.s.people[a.buyer].firstName,
        'Delivered to ' + c.s.people[a.buyer].firstName,
      );
    }
  }
}
