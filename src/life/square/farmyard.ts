import { type View, type Entry, clamp, add } from './model';
import { type LifeContext, fail } from '../shared';
import { type Lot, type WorldState } from '../../core/types';
import { tileKey } from '../../core/ids';
import { formatMoney } from '../../core/money';
import { pastures, assign, assigned, type Pasture, sizeFor } from '../../world/pasture';
import { herd, type Stock } from '../../sim/animals/body';
import { penRequest, planExterior, virtualExteriorLot } from '../../building/exteriorPlans';
import { exteriorCommand } from '../../building/exteriorCommands';
import { buildNavGrid, isFree, reachableMask, canStepGrid, type NavGrid } from '../../world/navgrid';
import { exteriorOf } from '../../content/exterior';
import { outdoorsAt } from '../../sim/weather';
import { poolAt } from '../../world/pools';

const starterRail = 'picket-white';
function present(v: View, k: Stock) {
  return Object.values(v.s.animals ?? {}).filter((a) => a.house === v.home.id && a.species === k);
}
// Quick placement looks only on clear ground. It never evicts furniture,
// covers a pool or trades in a pre-existing gate. Hand-drawn enclosures use
// exactly the same planner under the hammer.
function corner(v: View, grid: NavGrid, k: Stock) {
  const { lot, h } = v,
    broad = k === 'horse' || k === 'cow' ? 5 : 4,
    long = k === 'horse' ? 5 : k === 'hen' || k === 'goat' ? 3 : 4;
  const need = sizeFor(k, h.n[k]);
  const alternatives = [] as [number, number][];
  for (let i = 2; i <= Math.max(broad, Math.ceil(Math.sqrt(need)) + 1); i++)
    for (let j = 2; j <= Math.max(long, broad, Math.ceil(Math.sqrt(need)) + 1); j++) {
      if (i * j >= need) alternatives.push([i, j]);
    }
  const weight = ([w, d]: [number, number]) =>
    Math.abs(w * d - Math.max(need, broad * long)) * 2 + Math.abs(w - broad) + Math.abs(d - long);
  alternatives.sort((a, b) => weight(a) - weight(b));
  const blocked = new Set<number>(),
    fields = pastures(lot);
  for (const q of [...Object.values(lot.walls), ...Object.values(lot.fences ?? {})]) {
    if (q.level) continue;
    for (const dx of [-1, 0]) for (const dz of [-1, 0]) blocked.add((q.z + dz) * lot.width + q.x + dx);
  }
  for (let z = 0; z < lot.depth; z++)
    for (let x = 0; x < lot.width; x++) {
      if (
        !isFree(grid, x, z) ||
        !outdoorsAt(v.s, lot.id, 0, x, z) ||
        lot.floors[tileKey(0, x, z)] ||
        poolAt(lot, 0, x, z) ||
        fields.some((f) => f.contains({ x, z })) ||
        Math.hypot(lot.entry.x - x, lot.entry.z - z) < 2
      )
        blocked.add(z * lot.width + x);
    }
  const mask = reachableMask(grid, lot.entry);
  for (const [w, d] of alternatives)
    for (let z = lot.depth - d - 1; z >= 1; z--)
      for (let x = 1; x < lot.width - w; x++) {
        if (!mask[z * lot.width + x]) continue;
        let good = true;
        for (let j = 0; j < d && good; j++)
          for (let i = 0; i < w; i++) {
            if (blocked.has((z + j) * lot.width + x + i)) {
              good = false;
              break;
            }
          }
        if (!good) continue;
        const plan = penRequest(lot, { x, z }, { x: x + w, z: z + d }, starterRail);
        if (!plan.ok || plan.request.kind !== 'fence' || !plan.request.gate) continue;
        const g = plan.request.gate;
        if (
          !mask[g.z * lot.width + g.x] ||
          !mask[(g.z - Number(g.dir === 'h')) * lot.width + g.x - Number(g.dir === 'v')]
        )
          continue;
        const design = exteriorOf(v.db);
        const cost = v.s.settings.unlimitedFunds
          ? 0
          : design.fences[starterRail].price * (2 * w + 2 * d - 1) + design.fences[g.defId].price;
        return { request: plan.request, x, z, cost };
      }
}
function capacity(h: Entry, lot: Lot, field: Pasture, grid: NavGrid, k: Stock) {
  const allocated = herd.reduce(
    (total, t) => total + (t !== k && assigned(h, lot, t) === field ? sizeFor(t, h.n[t]) - 1 : 0),
    0,
  );
  const free = field.tiles.filter((t) => isFree(grid, t.x, t.z) && !poolAt(lot, 0, t.x, t.z)).length;
  return free - allocated;
}
function herdHome(c: LifeContext, home: string, lot: Lot, b: Entry, k: Stock, f?: Pasture) {
  assign(b, lot, k, f);
  const count = new Set(herd.map((s) => assigned(b, lot, s)).filter(Boolean));
  b.n.pens = count.size;
  for (const a of Object.values(c.s.animals ?? {}))
    if (a.house === home && a.species === k && !a.term && !a.rise) {
      a.route = [];
      delete a.destination;
      a.change = c.s.clock.minutes;
    }
}
export function housing(v: View, i: number) {
  const { s, lot, db, home, h, show, act } = v,
    k = herd[i];
  const grid = buildNavGrid(lot, db, 0),
    mask = reachableMask(grid, lot.entry);
  const current = assigned(h, lot, k);
  const eligible = pastures(lot).filter(
    (f) =>
      f.gates.some(
        (g) => mask[g.inside.z * lot.width + g.inside.x] && canStepGrid(grid, g.inside, g.outside),
      ) && capacity(h, lot, f, grid, k) >= sizeFor(k, h.n[k]),
  );
  const choices = eligible.filter((f) => f !== current);
  if (current) {
    show(
      '⌂ ' +
        current.area +
        ' m² · ' +
        current.id.replace('.', ',') +
        (eligible.includes(current) ? '' : ' · ⚠'),
    );
    act('freeRange' + i, 'Släpp ut · ' + h.t[k] + '|Release · ' + h.t[k], (c) =>
      herdHome(c, home.id, lot, h, k),
    );
  } else {
    const offer = corner(v, grid, k);
    if (offer) {
      const what = ' · ' + h.t[k] + ' · ' + offer.x + ',' + offer.z + ' · ' + formatMoney(offer.cost);
      act('pen' + i, 'Bygg fålla' + what + '|Build pen' + what, (c) => {
        if (!c.build) return fail('Open Build mode first.');
        const plan = planExterior(s, db, lot.id, home.id, offer.request);
        if (!plan.ok) return fail(plan.reasons[0]);
        const test = pastures(virtualExteriorLot(lot, plan.diff)).find((f) => f.contains(offer));
        if (!test || test.area < sizeFor(k, h.n[k])) return fail('Choose a larger pen.');
        const result = c.build(exteriorCommand(lot.id, home.id, offer.request));
        if (!result.ok) return result;
        const f = pastures(lot).find((f) => f.contains(offer));
        herdHome(c, home.id, lot, h, k, f);
      });
    }
  }
  if (choices.length) {
    act(
      'assignPen' + i,
      'Välj fålla · ' + h.t[k] + '|Assign pen · ' + h.t[k],
      (c, id) => {
        const f = choices.find((f) => f.id === id);
        if (!f) return fail('Choose a larger pen.');
        herdHome(c, home.id, lot, h, k, f);
      },
      {
        options: choices.map((f) => [
          f.id,
          f.area + ' m² · ' + f.id.replace('.', ',') + ' · ' + f.gates.length + ' ↔',
        ]),
      },
    );
  }
  if (!current && !choices.length)
    show(
      'Hammaren → Staket → Fålla · ' +
        sizeFor(k, h.n[k]) +
        ' m²|Build → Fences → Pen · ' +
        sizeFor(k, h.n[k]) +
        ' m²',
    );
}

const goods = ['🥚', '🥛', '🧶'];
export function consume(h: Entry, good: string) {
  const i = goods.indexOf(good);
  if (i < 0 || !(h.n[good] > 0)) return;
  const id = h.n['batch' + i] || 0,
    slot = 'store' + i + '.' + id;
  const next = 'store' + i + '.' + (id + 1);
  const quality = h.n[slot] ?? h.n['quality' + i] ?? 60,
    source = h.t[slot] ?? h.t['source' + i] ?? good;
  delete h.n[slot];
  delete h.t[slot];
  add(h, good, -1);
  if (h.n[good]) {
    h.n['batch' + i] = id + 1;
    h.n['quality' + i] = h.n[next] ?? quality;
    h.t['source' + i] = h.t[next] ?? source;
  } else {
    delete h.n['batch' + i];
    delete h.n['quality' + i];
    delete h.t['source' + i];
  }
  return { quality, source };
}
export function produce(h: Entry, good: string, source: string, quality: number) {
  const i = goods.indexOf(good);
  if (i >= 0) {
    const held = h.n[good] || 0,
      slot = 'store' + i + '.' + ((h.n['batch' + i] || 0) + held);
    h.n[slot] = quality;
    h.t[slot] = source;
    if (!held) {
      h.n['quality' + i] = quality;
      h.t['source' + i] = source;
    }
  }
  add(h, good);
}
// Leave the threshold free for the handler and the rest of the herd.
function workOutside(v: View, x: number, z: number) {
  const { s, db, lot } = v;
  const nav = buildNavGrid(lot, db, 0),
    mask = reachableMask(nav, lot.entry);
  const animals = Object.values(s.animals ?? {}).filter((a) => !a.level && a.lotId === lot.id && !a.bound);
  const fields = pastures(lot);
  for (let r = 1; r < Math.max(lot.width, lot.depth); r++) {
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++) {
        if (Math.max(Math.abs(j), Math.abs(i)) !== r) continue;
        const q = { x: Math.floor(x) + i, z: Math.floor(z) + j, level: 0 };
        if (!isFree(nav, q.x, q.z) || !mask[q.z * lot.width + q.x] || !outdoorsAt(s, lot.id, 0, q.x, q.z))
          continue;
        if (
          fields.some((f) => f.contains(q)) ||
          animals.some((a) => Math.floor(a.x) === q.x && Math.floor(a.z) === q.z)
        )
          continue;
        return q;
      }
  }
}
function workInside(v: View, f: Pasture) {
  const { s, db, lot } = v;
  const nav = buildNavGrid(lot, db, 0),
    mask = reachableMask(nav, lot.entry);
  const gate = f.gates.find(
    (g) => mask[g.inside.z * lot.width + g.inside.x] && canStepGrid(nav, g.inside, g.outside),
  );
  if (!gate) return;
  const { inside: g, outside: u } = gate;
  if (f.area === 2) return { ...g, level: 0 };
  const occupied = Object.values(s.animals ?? {}).filter((a) => !a.level && a.lotId === lot.id && !a.bound);
  const cost = (q: { x: number; z: number }) =>
    Math.hypot(q.x - (2 * g.x - u.x), q.z - (2 * g.z - u.z)) +
    (q.x === g.x && q.z === g.z ? 4 : 0) +
    (occupied.some((a) => Math.floor(a.x) === q.x && Math.floor(a.z) === q.z) ? 3 : 0);
  return f.tiles
    .filter((q) => mask[q.z * lot.width + q.x] && isFree(nav, q.x, q.z))
    .sort((a, b) => cost(a) - cost(b))[0];
}
export function saddlePlace(v: View) {
  const a = present(v, 'horse')[0],
    f = assigned(v.h, v.lot, 'horse');
  if (a) return (f && workInside(v, f)) || workOutside(v, a.x, a.z);
}
export function attend(v: View, i: number, product: string) {
  const { s, h, p, lot, day, home, act, work, train, show } = v,
    k = herd[i];
  const field = assigned(h, lot, k);
  const animals = present(v, k);
  const goal = field ? workInside(v, field) : undefined;
  const health = () =>
    Math.round(animals.reduce((acc, a) => acc + a.health, 0) / Math.max(1, animals.length));
  if (i > 0 && i !== 5 && animals.length < 8 && (!field || field.area >= sizeFor(k, animals.length + 1))) {
    act(
      'herd' + i,
      'Ytterligare djur|Add animal',
      (c, name) => {
        const index = h.n[k] || 1;
        h.t[k + 'name' + index] = name;
        h.n[k + 'born' + index] = day;
        add(h, k);
        c.sim.syncAnimals();
      },
      { input: 'Namn|Name', cost: [12, 90, 75, 30, 30, 120][i] },
    );
  }
  for (const a of animals) {
    const code = i + '.' + a.index;
    const cmd = a.index === 0 ? 'care' + i : i === 0 ? 'henCare' + a.index : 'care' + code;
    const aid = a.index === 0 ? 'tend' + i : 'tend' + code;
    const meeting = goal ?? workOutside(v, a.x, a.z);
    const last = a.care ?? (a.index === 0 ? h.n[k + 'care'] : undefined);
    const busy =
      !!a.ride ||
      s.journal!.chapters.jobs.some(
        (j) => j.house === home.id && ['square.' + cmd, 'square.' + aid].includes(j.key) && j.who[0] !== p.id,
      );
    const ready = last !== day + 1;
    const young = k === 'hen' && a.index > 0 && day - a.born < 2;
    show(
      a.name +
        ' · ' +
        Math.max(0, day - a.born) +
        ' d · ♥ ' +
        Math.floor(a.health) +
        ' · ☀ ' +
        Math.round(a.energy) +
        ' · ♧ ' +
        Math.round(a.hunger),
    );
    if (a.index)
      act(
        'name' + code,
        'Namn · ' + a.name + '|Name · ' + a.name,
        (_, name) => {
          h.t[k + 'name' + a.index] = a.name = name;
        },
        { input: 'Namn|Name' },
      );
    work(
      cmd,
      'Sköt om · ' + a.name + '|Care for · ' + a.name,
      93,
      () => {
        const feed = (h.n.feed || 0) > 0;
        if (feed) add(h, 'feed', -1);
        a.care = day + 1;
        if (a.index === 0) h.n[k + 'care'] = day + 1;
        a.health = clamp(a.health + (feed ? 9 : 5));
        a.mood = clamp(a.mood + 12);
        a.hunger = 100;
        const enclosed = !!(field && field.contains(a));
        const quality = clamp(
          Math.round(0.7 * a.health + 0.3 * a.mood) + (feed ? 6 : 0) + (enclosed ? 6 : 0),
        );
        h.n[k + 'health'] = health();
        if (!young && a.health >= 35) {
          const source = a.name + ' · ' + lot.name + ' · D' + (day + 1);
          h.t['origin' + k] = source;
          produce(h, product, source, quality);
        }
        train('ranch');
      },
      { goal: meeting, minutes: k === 'hen' ? 12 : 25, cost: 2, why: busy ? '…' : ready ? '' : '✓' },
    );
    if (a.health < 75)
      work(
        aid,
        '✚ ' + a.name,
        93,
        () => {
          a.health = clamp(a.health + 25);
          h.n[k + 'health'] = health();
        },
        { goal: meeting, cost: 6, why: busy ? '…' : '' },
      );
  }
}
export function careDay(s: WorldState, house: string, h: Entry, day: number) {
  for (const k of herd) {
    if (!h.t[k]) continue;
    const group = Object.values(s.animals ?? {}).filter((a) => a.house === house && a.species === k);
    for (const a of group) {
      const cared = (a.care ?? (a.index ? undefined : h.n[k + 'care'])) === day;
      const feed = !cared && h.n.feed > 0;
      if (feed) {
        add(h, 'feed', -1);
        a.hunger = Math.max(a.hunger, 85);
      }
      a.health = clamp(a.health + (cared ? 4 : feed ? 1 : a.hunger < 30 ? -14 : -7));
      a.mood = clamp(a.mood + (cared ? 6 : feed ? -3 : -9));
    }
    if (group.length)
      h.n[k + 'health'] = Math.round(group.reduce((sum, a) => sum + a.health, 0) / group.length);
  }
}
