import type { WorldState, Person, Lot } from '../../core/types';
import type { ContentDB } from '../../content/types';
import { hashString } from '../../sim/context';
import { captureHouse } from '../studio/district';
import { flatten } from '../../world/free/math';
import { type LifeContext, fail } from '../shared';
import { keeper } from '../heirlooms';
import { addMemory } from '../../sim/relationships';
import { type Entry, type View, type Option, book, add, bond, log } from './model';
import { startDinner, type Dinner } from '../home';
import type { Cafe } from '../arc';
import type { Shop } from '../enterprise';

export type Stamp = { ink: string; version: number; legend: string };
export function impression(lot: Lot, db: ContentDB): Stamp {
  const a = captureHouse(lot, db, '', true);
  const grid = new Array(256).fill('0');
  const dot = (x: number, z: number, code: number) => {
    const i = Math.min(15, Math.floor((16 * x) / a.width)),
      j = Math.min(15, Math.floor((16 * z) / a.depth));
    if (i < 0 || j < 0) return;
    grid[16 * j + i] = String(Math.max(+grid[16 * j + i], code));
  };
  const mark = (x: number, z: number, u: number, v: number, code: number) => {
    const count = Math.max(1, Math.ceil(Math.hypot(u - x, v - z) * 2));
    for (let i = 0; i <= count; i++) dot(x + ((u - x) * i) / count, z + ((v - z) * i) / count, code);
  };
  for (const tile of a.cells) if (tile.finish) dot(tile.x + 0.5, tile.z + 0.5, tile.level === 4 ? 9 : 1);
  for (const tile of a.terrainHeights || [])
    if (tile.offset) dot(tile.x + 0.5, tile.z + 0.5, tile.offset > 0 ? 7 : 8);
  for (const key of Object.keys(lot.terrain || {})) {
    const [, x, z] = key.split(':').map(Number);
    if (Number.isFinite(x + z)) dot(x + 0.5, z + 0.5, 7);
  }
  for (const lake of a.pools || [])
    for (let z = lake.z0; z <= lake.z1; z++)
      for (let x = lake.x0; x <= lake.x1; x++) dot(x + 0.5, z + 0.5, 2);
  for (const desk of a.objects) dot(desk.pose?.x ?? desk.x + 0.5, desk.pose?.z ?? desk.z + 0.5, 3);
  for (const wall of a.walls) dot(wall.x, wall.z, 4);
  for (const f of [...(a.patches || []), ...(a.platforms || [])])
    for (const loop of f.rings)
      for (let i = 0; i < loop.length; i++) {
        const p = loop[i],
          q = loop[(i + 1) % loop.length];
        mark(p.x, p.z, q.x, q.z, 4);
      }
  for (const w of a.strokes || [])
    for (const { a, b } of flatten(w.points, 0.06)) mark(a.x, a.z, b.x, b.z, 5);
  for (const d of a.openings) dot(d.x, d.z, 6);
  const version = hashString(JSON.stringify([a, lot.ground, lot.terrain || {}, lot.elevations || {}]));
  const legend = [
    a.walls.length + (a.strokes?.length || 0),
    a.openings.length,
    a.objects.length,
    lot.levels,
  ].join(' · ');
  return { ink: grid.join(''), version, legend };
}
export const duties = [
  'Samla familjen kring receptet|Share the family dish',
  'Sätt din prägel på huset|Make the home your own',
  'Ta emot första kunden|Serve a first customer',
  'Berätta om arvegodset|Tell the heirloom’s story',
];
export function beginPledge(v: View, property: Lot) {
  const { h } = v;
  const stamp = impression(property, v.db);
  h.t.before = stamp.ink;
  h.n.baseDesign = stamp.version;
  h.t.beforeInfo = stamp.legend;
  h.n.duty = 0;
  delete h.t.token;
  delete h.t.shop;
  delete h.n.businessIndex;
}
export function firmAt(v: View) {
  const { s, home, h } = v;
  const stores = s.journal!.trades[home.id]?.shops || [];
  const shops = stores
    .map((shop, index) => ({ shop, index }))
    .filter(({ shop }) => shop.owner === v.p.id || !s.people[shop.owner]);
  const rest = shops.map(({ shop, index }) => ['shop.' + index, shop.name + ' · ' + shop.sales] as Option);
  const candidate =
    h.t.shop && shops.find((z) => h.t.shop === 'shop.' + z.index && z.shop.name === h.t.business);
  return { rest, shops, own: candidate ? candidate.shop : undefined };
}
export function pledgeControls(v: View) {
  const { s, home, p, h, act, show } = v;
  const items = s.journal!.heirlooms.filter(
    (q) =>
      q.history.length < 100 &&
      q.history.at(-1)?.personId === p.id &&
      (s.lots[home.homeLotId || '']?.objects[q.objectId] ||
        home.inventory.some((i) => i.object.id === q.objectId)),
  );
  if (items.length || h.t.token)
    act(
      'token',
      'Arvegods som följer med|An heirloom to pass down',
      (_, id) => {
        if (id === 'none') {
          delete h.t.token;
          if (h.n.duty === 3) h.n.duty = 0;
        } else h.t.token = id;
      },
      { options: [['none', 'Inget|None'], ...items.map((q) => [q.objectId, q.name] as Option)] },
    );
  const token = items.find((a) => a.objectId === h.t.token);
  if (token) show('❖ ' + token.name);
  act(
    'duty',
    'Nästa generations uppgift|The next generation’s task',
    (_, id) => {
      h.n.duty = +id;
    },
    {
      options: duties.map((title, i) => [String(i), title] as Option).filter(([id]) => id !== '3' || token),
    },
  );
  if (!items.length && !token) v.link('heirlooms', 'Namnge ett arvegods|Name a family heirloom');
  return token;
}
export function signKeys(v: View, heir: Person, site: Lot, business: Cafe | Shop, after: Stamp) {
  const { h, s, p, day, x } = v;
  const file = book(x, site.id);
  let n = h.n.generation;
  // Deed numbers belong to the property, generations belong to the family.
  while (file.t['heir.' + n] || file.t['key.' + n + '.start']) n++;
  const k = 'key.' + n + '.';
  file.t[k + 'family'] = v.home.id;
  file.n[k + 'generation'] = h.n.generation;
  file.t[k + 'address'] = site.name;
  const kid = book(x, heir.id);
  file.t[k + 'start'] = h.t.before || after.ink;
  file.t[k + 'end'] = after.ink;
  file.t[k + 'legend'] = after.legend;
  file.t[k + 'initial'] = h.t.beforeInfo || after.legend;
  file.t[k + 'names'] = p.firstName + ' → ' + heir.firstName;
  file.t[k + 'phrase'] = h.t.promise;
  file.t[k + 'firm'] = business.name;
  file.t[k + 'recipe'] = h.t.recipe;
  file.n[k + 'submitted'] = day + 1;
  file.n[k + 'duty'] = h.n.duty || 0;
  kid.n.pledgeNo = n;
  kid.n.duty = h.n.duty || 0;
  kid.n.baseline = after.version;
  kid.n.firstDay = day + 1;
  kid.t.donor = p.id;
  kid.t.inheritedTrade = h.t.shop || 'cafe.' + String((h.n.businessIndex || 1) - 1);
  kid.n.saleStart = 'sales' in business ? business.sales : business.closed;
  delete kid.t.held;
  delete kid.n.kept;
  const token = s.journal!.heirlooms.find((q) => q.objectId === h.t.token);
  if (token) {
    token.history.push(keeper(s, heir));
    kid.t.held = token.objectId;
    file.t[k + 'keepsake'] = token.name;
    addMemory(s, heir, { kind: 'gift', importance: 3, withId: p.id, text: token.name + ' · ' + token.story });
  }
  if ('sales' in business) {
    business.owner = heir.id;
    business.history.unshift(('D' + (day + 1) + ' · ' + file.t[k + 'names']).slice(0, 100));
    business.history.length = Math.min(24, business.history.length);
  } else business.manager = heir.id;
  delete h.t.token;
  return n;
}
function fulfil(s: WorldState, p: Person, b: Entry, duty: number) {
  const x = s.journal!.square;
  if (!b.t.pledge || b.n.kept || b.n.duty !== duty || !b.n.pledgeNo) return;
  const h = book(x, p.householdId);
  const lot = s.lots[b.t.house];
  if (!lot) return;
  const day = Math.floor(s.clock.minutes / 1440) + 1;
  const file = book(x, lot.id),
    key = 'key.' + b.n.pledgeNo + '.';
  if (file.n[key + 'kept']) return;
  b.n.kept = file.n[key + 'kept'] = day;
  const text = '★ ' + b.t.pledge + ' · ' + p.firstName + ' · ' + lot.name;
  addMemory(s, p, { kind: 'other', importance: 3, text });
  const giver = s.people[b.t.donor];
  if (giver && giver !== p) {
    addMemory(s, giver, { kind: 'other', importance: 3, text, withId: p.id });
    bond(s, p, giver, 12);
  }
  log(s, p.householdId, p.firstName, text);
  add(h, 'unity', 4);
  add(h, 'prestige', 3);
}
export function familyTable(s: WorldState, d: Dinner) {
  const p = s.people[d.cook],
    b = s.journal?.square?.books[d.cook];
  if (!p || !b || b.t.recipe !== d.recipeId || d.householdId !== p.householdId) return;
  const fed = d.diners.filter(
    (x) => x.status === 'done' && s.people[x.personId]?.householdId === d.householdId,
  );
  if (
    fed.length >=
      Math.min(
        2,
        s.households[d.householdId].memberIds.filter((id) => s.people[id]?.lifeStage !== 'baby').length,
      ) &&
    fed.some((a) => a.personId === p.id)
  )
    fulfil(s, p, b, 0);
}
export function heirBuild(c: LifeContext, lot: Lot) {
  const p = c.s.people[c.builder || ''];
  if (!p) return;
  const b = c.s.journal?.square?.books[p.id];
  if (!b?.t.pledge || b.n.kept || b.n.duty !== 1 || b.t.house !== lot.id) return;
  if (impression(lot, c.db).version !== b.n.baseline) fulfil(c.s, p, b, 1);
}
export function firstSales(s: WorldState) {
  const x = s.journal!.square;
  for (const home of Object.values(s.households)) {
    const id = x.books[home.id]?.t.leader,
      p = id && s.people[id];
    if (!p) continue;
    const b = x.books[p.id];
    if (!b?.t.pledge || b.n.kept || b.n.duty !== 2 || !b.t.inheritedTrade) continue;
    const [type, index] = b.t.inheritedTrade.split('.');
    const shop = s.journal!.trades[home.id]?.shops[+index];
    const cafe = s.journal!.arc.cafes[home.id]?.[+index];
    const value =
      type === 'shop'
        ? shop?.owner === p.id && shop.name === b.t.business && shop.sales
        : cafe?.manager === p.id && cafe.name === b.t.business && cafe.closed;
    if (value && value > b.n.saleStart) fulfil(s, p, b, 2);
  }
}
export function nextGeneration(v: View) {
  const { s, p, u, home, lot, show, work, act, local, link } = v;
  if (!u.t.pledge || !u.n.pledgeNo) return;
  const found = u.n.kept ? '✓ ' : '□ ';
  show(found + u.t.pledge);
  show(
    (duties[u.n.duty] || duties[0])
      .split('|')
      .map((z) => found + z)
      .join('|'),
  );
  if (u.n.kept) return;
  switch (u.n.duty) {
    case 0:
      act(
        'dish',
        'Laga familjereceptet|Cook the family dish',
        (c) => {
          const result = startDinner(c, p.id, u.t.recipe);
          if (!result.ok) return result;
          const dinner = s.journal!.dinners.find((d) => !d.finished && d.cook === p.id);
          if (dinner) dinner.shared = true;
          return result;
        },
        { why: lot.id === home.homeLotId ? '' : 'Kom hem först|Return home first' },
      );
      break;
    case 1:
      link('atelier', 'Bygg om hemma|Renovate your home');
      break;
    case 2:
      if (u.t.inheritedTrade?.startsWith('shop.')) link('shops', 'Öppna verksamheten|Open business');
      else link('cafe', 'Gå till kaféet|Go to café');
      break;
    case 3: {
      const piece = s.journal!.heirlooms.find((q) => q.objectId === u.t.held);
      const obj = lot.objects[u.t.held];
      if (piece && obj) {
        show(piece.name + ' · ' + piece.story);
        const family = local.filter((q) => q !== p);
        work(
          'unfold',
          'Berätta vid arvegodset|Tell the story here',
          17,
          (_, __, ___, attendees) => {
            if (!attendees?.includes(p.id) || piece.history.at(-1)?.personId !== p.id)
              return fail('Choose an available option.');
            for (const id of attendees)
              if (id !== p.id) {
                const q = s.people[id];
                if (q)
                  addMemory(s, q, {
                    kind: 'other',
                    importance: 2,
                    text: piece.name + ' · ' + piece.story,
                    withId: p.id,
                  });
              }
            fulfil(s, p, u, 3);
          },
          { minutes: 22, goal: { level: obj.level, x: obj.x, z: obj.z }, group: family.slice(0, 2) },
        );
      } else link('heirlooms', 'Placera ut arvegodset|Place your heirloom');
      break;
    }
  }
}
