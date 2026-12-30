import type { WorldState, Person, PlacedObject } from '../../core/types';
import { type LifeContext, ref, fail } from '../shared';
import { type Square, type View, type Option, book, add, clamp, log, pay } from './model';
import { newId } from '../../core/ids';
import { artNames, artOf, artSymbol, artistLabel, artsOf, sign } from '../../world/handmade';
import { validatePlacement } from '../../world/placement';
import { busy, removeJewel } from './craft';
import { free, task, stop, type Job } from '../chapter';
import { atVenue } from '../venueContext';
import { addMemory } from '../../sim/relationships';
import { isAdult } from '../../core/relations';
import { pack } from '../moving';

export const cases = [
  [6, 5],
  [14, 5],
  [17, 5],
  [6, 14],
  [12, 10],
];
export const collections = [
  ['Skördefynd', 'Harvest'],
  ['Teatermask', 'Stage mask'],
  ['Fossil', 'Fish fossil'],
  ['Ädelsten', 'Gemstone'],
  ['Relik', 'Relic'],
  ...artNames,
];
const icons = ['🌽', '🎭', '🐟', '✦', '🏺', ...artSymbol];
const positions = [
  [7, 7],
  [15, 7],
  [4, 10],
  [14, 10],
  [18, 10],
  [4, 14],
  [10, 14],
  [17, 12],
  [4, 6],
  [8, 5],
  [16, 5],
  [14, 16],
  [11, 16],
  [9, 9],
  [15, 11],
  [8, 15],
  [7, 9],
  [18, 7],
  [5, 18],
  [8, 18],
  [11, 18],
  [14, 18],
  [17, 18],
];
export type Accession = {
  id: string;
  home: string;
  person: string;
  name: string;
  day: number;
  item: number;
  artifact?:number;
  object?: string;
  until?: number;
  seen: number;
};
export type Tour = {
  house: string;
  who: string[];
  order: string[];
  index: number;
  at: number;
  moving?: boolean;
};
export type Culture = { gifts?: Accession[]; tours?: Record<string, Tour> };
const given = (n: number) => Number.isInteger(n) && n >= 0 && n <= 1e9;
const text = (v: unknown) => typeof v === 'string' && v.length <= 200;
const museum = (s: WorldState, x: Square) => s.lots[x.books.town?.t.site0];
export function readMuseum(s: WorldState, x: Square, raw?: Culture) {
  const site = museum(s, x);
  const used = new Set<string>();
  if (Array.isArray(raw?.gifts))
    x.gifts = raw.gifts.filter((a) => {
      if (
        !a ||
        !ref(a.id) ||
        !ref(a.home) ||
        !ref(a.person) ||
        !text(a.name) ||
        !given(a.day) ||
        !given(a.seen) ||
        !given(a.item) ||
        !collections[a.item]
      )
        return false;
      if(a.artifact!==undefined&&(a.item!==4||!given(a.artifact)||a.artifact>=16))delete a.artifact
      if (a.item >= 5) {
        if (
          !a.object ||
          !ref(a.object) ||
          used.has(a.object) ||
          !artOf(site?.objects[a.object]) ||
          a.item !== 5 + site.objects[a.object].artwork!.kind ||
          (a.until !== undefined && !given(a.until))
        )
          return false;
        used.add(a.object);
      } else if (a.object || a.until !== undefined) return false;
      return true;
    });
  for (const [id, t] of Object.entries(raw?.tours || {})) {
    if (
      !site ||
      !ref(id) ||
      !t ||
      !ref(t.house) ||
      !s.households[t.house] ||
      !Array.isArray(t.who) ||
      t.who[0] !== id ||
      t.who.length > 8 ||
      t.who.some((z) => !ref(z) || s.people[z]?.householdId !== t.house) ||
      !given(t.at) ||
      !given(t.index) ||
      !Array.isArray(t.order) ||
      t.order.length > 32 ||
      t.order.some((k) => !ref(k)) ||
      t.index >= t.order.length
    )
      continue;
    (x.tours ??= {})[id] = t;
  }
}
export const caseNo = (o?: PlacedObject) =>
  o?.defId === 'table-coffee' ? cases.findIndex(([x, z]) => o.x === x && o.z === z && o.level === 0) : -1;
export const isGallery = (s: WorldState, o?: PlacedObject) =>
  !!o && (caseNo(o) >= 0 || s.journal?.square.gifts?.some((a) => a.object === o.id));
export function recordGift(v: View, item: number, o?: PlacedObject, until?: number) {
  const { x, s, p, home, day } = v;
  const gifts = (x.gifts ??= []);
  const id = newId(s, 'gallery');
  const record: Accession = {
    id,
    home: home.id,
    person: p.id,
    name: (p.firstName + ' ' + p.lastName).trim(),
    day,
    item,
    seen: 0,
    ...(o ? { object: o.id, until } : {}),
  };
  gifts.push(record);
  // Keep room for every attributed work and the most recent 400 finds.
  const finds = gifts.filter((a) => !a.object);
  for (const z of finds.slice(0, -400)) gifts.splice(gifts.indexOf(z), 1);
  return record;
}

function hang(v: View, c: LifeContext, o: PlacedObject, days: number) {
  const { p, lot, s, db, town, h, home, x, day } = v;
  if (lot.id !== town.t.site0 || p.location.kind !== 'lot' || p.location.lotId !== lot.id || !isAdult(p))
    return fail('Visit the museum as an adult.');
  if (!artOf(o) || busy(s, o) || lot.objects[o.id]) return fail('Already in use.');
  const at = positions.find(([x, z]) => {
    if (
      Object.values(s.people).some((q) => {
        const l = q.location;
        return (
          l.kind === 'lot' && l.lotId === lot.id && !l.level && Math.floor(l.x) === x && Math.floor(l.z) === z
        );
      })
    )
      return false;
    const placement = validatePlacement(s, db, lot.id, { defId: o.defId, x, z, rot: 0, level: 0 });
    return placement.ok && !placement.supportId;
  });
  if (!at) return fail('No free space in the gallery.');
  const parcel = pack(c, [o.id]);
  if (!parcel.ok) return parcel;
  const idx = home.inventory.findIndex((e) => e.object.id === o.id);
  if (idx < 0) {
    parcel.undo();
    return fail('The family no longer owns this piece.');
  }
  const piece = home.inventory[idx].object;
  const original = { ...piece };
  piece.x = at[0];
  piece.z = at[1];
  piece.rot = 0;
  piece.level = 0;
  delete piece.pose;
  delete piece.supportId;
  piece.ownerHouseholdId = null;
  lot.objects[piece.id] = piece;
  c.sim.nav.invalidate(lot.id);
  const near = c.sim.nav.standTilesNear(lot.id, piece.id);
  const usable = near.length && c.sim.nav.findPath(lot.id, lot.entry.level, lot.entry, near);
  if (!usable || !c.sim.canExit(p)) {
    delete lot.objects[piece.id];
    home.inventory[idx].object = original;
    c.sim.nav.invalidate(lot.id);
    parcel.undo();
    return fail('No path to a display case.');
  }
  home.inventory.splice(idx, 1);
  const a = piece.artwork!;
  removeJewel(s, a, o.id);
  recordGift(v, a.kind + 5, piece, days ? day + days : undefined);
  if (!days) {
    sign(a, lot.name);
    add(h, 'artsGiven');
    add(h, 'prestige', a.quality);
    add(town, 'find' + (a.kind + 5));
    add(h, 'museum' + (a.kind + 5));
    h.n.donor = 1;
  }
  log(
    s,
    home.id,
    p.firstName,
    '🎨 ' + artistLabel(piece) + ' → ' + lot.name + (days ? ' · D' + (day + days + 1) : ''),
  );
  c.events.emit({ type: 'lot.changed', lotId: lot.id, what: 'objects' });
  museumPrize(c);
}
function release(c: LifeContext, g: Accession) {
  const { s } = c,
    x = s.journal!.square;
  const lot = museum(s, x),
    home = s.households[g.home];
  const piece = g.object && lot?.objects[g.object];
  if (!g.until || !lot || !piece || !home || !artOf(piece) || !x.gifts?.includes(g))
    return fail('No loan found.');
  if (busy(s, piece) || s.journal!.chapters.jobs.some((j) => j.id === g.object))
    return fail('Already in use.');
  if (home.inventory.some((q) => q.object.id === piece.id)) return fail('Already in storage.');
  delete lot.objects[piece.id];
  piece.ownerHouseholdId = home.id;
  home.inventory.push({ storedAt: s.clock.minutes, object: piece });
  x.gifts.splice(x.gifts.indexOf(g), 1);
  log(s, home.id, lot.name, '🎨 ' + artistLabel(piece) + ' → ' + home.name);
  c.events.emit({ type: 'lot.changed', lotId: lot.id, what: 'objects' });
}
export function museumPrize(c: LifeContext) {
  const { s } = c,
    x = s.journal!.square,
    town = book(x, 'town');
  const groups = [
    { key: 'archive', kinds: [0, 1, 2, 3, 4], sum: 125 },
    { key: 'craft', kinds: artNames.map((_, i) => 5 + i), sum: 250 },
    { key: 'treasury', kinds: collections.map((_, i) => i), sum: 400 },
  ];
  for (const { key, kinds, sum } of groups) {
    if (town.n['prize.' + key] || !kinds.every((i) => town.n['find' + i])) continue;
    town.n['prize.' + key] = 1;
    for (const a of Object.values(s.households)) {
      if (!kinds.some((i) => x.books[a.id]?.n['museum' + i])) continue;
      pay(c, a.id, sum, 'Museum');
      log(s, a.id, '🏛', '🏆 ' + sum + ' · ' + kinds.map((i) => icons[i]).join(' '));
    }
  }
}
export const showPieces = (s: WorldState, x: Square) => {
  const lot = museum(s, x);
  if (!lot) return [];
  return Object.values(lot.objects).filter((o) => {
    const i = caseNo(o);
    if (i >= 0) return !!x.books.town?.n['find' + i];
    return !!artOf(o) && x.gifts?.some((g) => g.object === o.id);
  });
};
function isHere(p: Person, id: string) {
  return p.location.kind === 'lot' && p.location.lotId === id;
}
function inspect(c: LifeContext, who: Person[], o: PlacedObject) {
  const { s } = c,
    x = s.journal!.square;
  const gift = x.gifts?.find((g) => g.object === o.id || g.item === caseNo(o));
  const i = caseNo(o);
  const name = i < 0 ? artistLabel(o) : collections[i][0];
  if (gift) gift.seen += who.length;
  for (const q of who) {
    const u = book(x, q.id);
    add(u, 'research');
    const stamp = 'seen.' + (i >= 0 ? 'case' + i : o.id);
    if (!u.n[stamp]) {
      addMemory(s, q, { kind: 'other', importance: 1, text: '🏛 ' + name });
      c.sim.practice(q, q.lifeStage === 'child' ? 'creativity' : i >= 0 ? 'research' : 'painting', 18);
    }
    u.n[stamp] = 1;
    q.needs.fun = clamp(q.needs.fun + 12);
  }
}

export function museumView(v: View) {
  const { s, p, x, act, work, lot, home, town, local, show } = v;
  const present = lot.id === town.t.site0 && isHere(p, lot.id);
  const loan = (g: Accession) => g.until !== undefined && g.home === home.id;
  for (const g of x.gifts || [])
    if (loan(g))
      act('recall.' + g.object, 'Ta hem från museet|Recall loan', (c) => release(c, g), { piece: g.object });
  if (!present) return;
  if (isAdult(p))
    for (const { o } of artsOf(s, home)) {
      const props = {
        piece: o.id,
        options: [
          ['7', '7 dagar|7 days'],
          ['1', '1 dag|1 day'],
          ['28', '28 dagar|28 days'],
          ['0', 'Skänk till museet för alltid|Donate permanently'],
        ] as Option[],
      };
      act('exhibit.' + o.id, 'Ställ ut|Exhibit', (c, id) => hang(v, c, o, +id), props);
    }
  const tour = Object.values(x.tours || {}).find((a) => a.who.includes(p.id));
  const stage = showPieces(s, x);
  if (tour) {
    show('🏛 ' + (tour.index + 1) + '/' + tour.order.length);
    act('endTour', 'Avbryt visningen|Leave the tour', (c) => {
      const j = s.journal!.chapters.jobs.find((j) => j.key === 'museum.tour' && j.who[0] === tour.who[0]);
      delete x.tours![tour.who[0]];
      if (j) stop(c, j);
    });
  } else if (stage.length) {
    const team = local.filter((q) => q !== p && free(s, q) && q.lifeStage !== 'toddler');
    act(
      'guide',
      'Rundvandring|Gallery walk',
      (c, id) => {
        const who = [p, ...(id === 'family' ? team : [])];
        if (!free(s, p) || who.some((q) => Object.values(x.tours || {}).some((g) => g.who.includes(q.id))))
          return fail('Someone is busy or away.');
        const order = stage
          .slice(0, 32)
          .sort((a, b) => a.z - b.z || a.x - b.x)
          .map((o) => o.id);
        const t = {
          house: home.id,
          who: who.map((q) => q.id),
          order,
          index: 0,
          at: Math.floor(s.clock.minutes),
        };
        const r = next(c, t);
        if (!r.ok) return r;
        (x.tours ??= {})[p.id] = t;
      },
      {
        options: [
          ['solo', p.firstName],
          ...(team.length ? [['family', [p, ...team].map((q) => q.firstName).join(' · ')] as Option] : []),
        ],
      },
    );
  }
  for (const o of stage) {
    const a = artOf(o);
    const i = caseNo(o);
    const key = a ? 'inspect.' + o.id : 'study' + i;
    const title = a
      ? 'Studera konstverket|Study the artwork'
      : 'Studera ' + collections[i][0] + '|Study ' + collections[i][1];
    work(key, title, 43, (c) => inspect(c, [p], o), {
      piece: o.id,
      goal: { x: o.x, z: o.z, level: o.level },
      minutes: 10,
      binding: o.id,
    });
  }
}
function next(c: LifeContext, t: Tour) {
  const { s } = c,
    x = s.journal!.square;
  const site = museum(s, x);
  const o = site?.objects[t.order[t.index]];
  const who = t.who.map((id) => s.people[id]);
  if (!o || who.some((q) => !q || !isHere(q, site.id))) return fail('Wait until your group is together.');
  const here = atVenue(c, t.house, site.id);
  const result = task(here, who, 'museum.tour', 43, 6, { x: o.x, z: o.z, level: o.level }, o.id, 8, 'star');
  if (result.ok) t.moving = true;
  return result;
}
export function finishTour(c: LifeContext, j: Job) {
  const { s } = c,
    x = s.journal!.square,
    site = museum(s, x);
  const t = x.tours?.[j.who[0]];
  if (!site || !t || t.order[t.index] !== j.id || !site.objects[j.id]) return;
  const who = j.who.map((id) => s.people[id]).filter((q) => q && isHere(q, site.id));
  inspect(c, who, site.objects[j.id]);
  t.index++;
  delete t.moving;
  t.at = Math.floor(s.clock.minutes);
  if (t.index < t.order.length) return;
  delete x.tours![j.who[0]];
  for (const q of who) {
    add(book(x, q.id), 'tours');
    q.needs.social = clamp(q.needs.social + 6 * (who.length - 1));
    addMemory(s, q, { kind: 'other', importance: 2, text: '🏛 ' + site.name + ' · ' + t.order.length });
  }
  log(s, j.house, site.name, '🏛 ' + who.map((q) => q.firstName).join(' · ') + ' · ' + t.order.length);
}
export function tourTick(c: LifeContext) {
  const { s } = c,
    x = s.journal!.square;
  const now = s.clock.minutes;
  if (now % 10 === 0 && x.gifts)
    for (const g of [...x.gifts]) {
      if (!g.until || now < g.until * 1440) continue;
      if (!s.households[g.home]) delete g.until;
      else release(c, g);
    }
  const all = x.tours;
  if (!all) return;
  for (const [id, t] of Object.entries(all)) {
    if (t.moving) {
      if (!s.journal!.chapters.jobs.some((j) => j.key === 'museum.tour' && j.who[0] === id)) delete all[id];
      continue;
    }
    if (now <= t.at + 1) continue;
    const lot = museum(s, x);
    if (!lot || t.who.some((z) => !s.people[z] || !isHere(s.people[z], lot.id)) || now > t.at + 12) {
      delete all[id];
      continue;
    }
    if (!lot.objects[t.order[t.index]] && ++t.index >= t.order.length) {
      delete all[id];
      continue;
    }
    if (!next(c, t).ok) delete all[id];
  }
}
