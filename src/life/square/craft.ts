import type { WorldState, Person, Household, PlacedObject } from '../../core/types';
import { type View, type Square, type Option, add, book, log, pay, bond, clamp } from './model';
import { free } from '../chapter';
import { inkPattern } from './ink';
import { type LifeContext, fail } from '../shared';
import { addMemory } from '../../sim/relationships';
import { makePlacedObject } from '../../world/objects';
import { HANDMADE_POT } from '../../content/furnishingUse';
import { placeFromInventory } from '../../building/commands';
import { pack } from '../moving';
import { storeCrop } from '../produce';
import {
  type WorkOfArt,
  artNames,
  artSymbol,
  artColours,
  trimColours,
  materials,
  mediums,
  artsOf,
  sign,
} from '../../world/handmade';

const scenes = [35, 36, 37, 41, 36, 37, 36, 41];
const value = (a: WorkOfArt) =>
  10 + 5 * a.quality + [0, 2, 4, 12, 3, 3, 4, 11][a.kind] + (a.material === 5 ? 22 : 0);
const caption = (a: WorkOfArt) =>
  artSymbol[a.kind] + ' ' + a.artist + ' · ' + a.place + ' · D' + (a.day + 1) + ' · ★' + a.quality;
function materialize(s: WorldState, home: Household, a: WorkOfArt) {
  const o = makePlacedObject(
    s,
    HANDMADE_POT,
    { x: 0, z: 0, level: 0, rot: 0 },
    { ownerHouseholdId: home.id, purchasePrice: value(a) * 100 },
  );
  o.artwork = a;
  o.dyes = { body: a.colour, detail: a.accent };
  home.inventory.push({ object: o, storedAt: s.clock.minutes });
  return o;
}
// Old saves recorded a label and a count separately. Convert each labelled
// piece once, then use an inventory entry for any unlabelled remainder.
export function recoverCraft(s: WorldState, x: Square) {
  for (const home of Object.values(s.households)) {
    const h = x.books[home.id];
    if (!h) continue;
    const migrate = (i: number, desc = '') => {
      const [, artist, place, when] = desc.split(' · ');
      const day = Number(when?.slice(1)) || Math.floor(s.clock.minutes / 1440) + 1;
      const id = home.memberIds.find((k) => s.people[k]?.firstName === artist);
      materialize(s, home, {
        kind: i,
        maker: id || '',
        artist: (artist || home.name).slice(0, 120),
        place: (place || s.lots[home.homeLotId || '']?.name || home.name).slice(0, 120),
        day: day - 1,
        material: mediums[i][0],
        colour: artColours[i],
        accent: trimColours[i],
        quality: 2,
        uses: 0,
        history: [home.name.slice(0, 120)],
      });
    };
    for (const [k, desc] of Object.entries(h.t)) {
      if (!k.startsWith('piece.')) continue;
      const i = artSymbol.findIndex((z) => desc.startsWith(z));
      if (i < 0) continue;
      migrate(i, desc);
      delete h.t[k];
      const count = 'art32.' + i;
      if (h.n[count] > 0) h.n[count]--;
    }
    for (let i = 0; i < 4; i++) {
      const key = 'art32.' + i;
      for (let n = 0; n < Math.min(100, h.n[key] || 0); n++) migrate(i);
      delete h.n[key];
    }
    if (h.t.exhibit && h.t.display?.startsWith('art32.')) {
      const i = artSymbol.findIndex((z) => h.t.exhibit.startsWith(z));
      if (i >= 0) migrate(i, h.t.exhibit);
      delete h.t.exhibit;
      delete h.t.display;
    }
  }
}
export function busy(s: WorldState, o: PlacedObject) {
  return (
    Object.values(s.people).some((q) =>
      q.queue.some((a) => a.target.kind === 'object' && a.target.objectId === o.id),
    ) || !!s.journal?.chapters.jobs.some((j) => j.key.endsWith('.piece.' + o.id))
  );
}
export function removeJewel(s: WorldState, a: WorkOfArt, id: string) {
  const t = s.journal!.square.books[a.wearer || '']?.t;
  if (t?.necklace === id) delete t.necklace;
  delete a.wearer;
}
function setOut(v: View, c: LifeContext, o: PlacedObject) {
  const { s, home, p, lot, db } = v;
  const index = home.inventory.findIndex((e) => e.object === o);
  if (index < 0 || lot.id !== home.homeLotId || p.location.kind !== 'lot' || p.location.lotId !== lot.id)
    return fail('Go home first.');
  if (busy(s, o)) return fail('Already in use.');
  const l = p.location;
  const occupied = (x: number, z: number) =>
    Object.values(s.people).some((q) => {
      const a = q.location;
      return (
        a.kind === 'lot' &&
        a.lotId === lot.id &&
        a.level === l.level &&
        Math.floor(a.x) === x &&
        Math.floor(a.z) === z
      );
    });
  for (let distance = 1; distance <= 6; distance++) {
    for (let dx = -distance; dx <= distance; dx++)
      for (let dz = -distance; dz <= distance; dz++) {
        if (Math.abs(dx) + Math.abs(dz) !== distance) continue;
        const x = Math.floor(l.x) + dx,
          z = Math.floor(l.z) + dz;
        if (occupied(x, z) || !c.sim.nav.isWalkable(lot.id, l.level, x, z)) continue;
        const cmd = placeFromInventory(lot.id, home.id, index, { x, z, level: l.level, rot: 0 });
        const done = cmd.apply({ state: s, content: db, events: c.events });
        if (!done.ok) continue;
        c.sim.nav.invalidate(lot.id);
        // Preserve an exit and a usable standing place at the piece.
        const exit = c.sim.canExit(p);
        if (!exit) {
          cmd.revert({ state: s, content: db, events: c.events });
          c.sim.nav.invalidate(lot.id);
          continue;
        }
        removeJewel(s, lot.objects[o.id].artwork!, o.id);
        c.sim.onLotChanged(lot.id);
        return;
      }
  }
  return fail('No clear space nearby.');
}
function transfer(v: View, c: LifeContext, o: PlacedObject, buyer: Household, price = 0) {
  const { p, home, s } = v;
  if (!buyer || buyer === home || buyer.funds < price * 100) return fail('Insufficient funds');
  if (busy(s, o)) return fail('Already in use.');
  const parcel = pack(c, [o.id]);
  if (!parcel.ok) return parcel;
  if (price) {
    if (!pay(c, buyer.id, -price, 'Handmade')) {
      parcel.undo();
      return fail('Insufficient funds');
    }
    pay(c, home.id, price, 'Handmade');
  }
  parcel.send(buyer);
  const piece = buyer.inventory.find((e) => e.object.id === o.id)!.object.artwork!;
  removeJewel(s, piece, o.id);
  sign(piece, buyer.name);
  for (const name of [home.id, buyer.id]) log(s, name, p.firstName, caption(piece) + ' → ' + buyer.name);
  const q = s.people[buyer.memberIds[0]];
  if (q) {
    addMemory(s, q, { kind: 'gift', importance: 2, text: caption(piece), withId: p.id });
    bond(s, p, q, price ? 1 : 6);
  }
}
export function handicrafts(v: View) {
  const { day, home, s, p, x, lot, h, act, work, train, local, u, neighbors } = v;
  const pieces = artsOf(s, home);
  const style = h.n.paint || 0;
  act(
    'paintStyle',
    'Färg på nästa alster|Colour for the next piece',
    (_, id) => {
      h.n.paint = Number(id);
    },
    {
      options: artColours.map((c, i) => [String(i), (style === i ? '✓ ' : '') + c]),
    },
  );
  for (const [i, names] of artNames.entries()) {
    const key = 'art32.' + i;
    const title = artSymbol[i] + ' ' + names[0] + '|' + artSymbol[i] + ' ' + names[1];
    const price = [5, 6, 9, 15, 5, 5, 7, 9][i];
    work(
      key,
      title,
      scenes[i],
      (c, id, design) => {
        const selected = id ? +id : mediums[i][0];
        const [dye, mark] = design?.includes(':') ? design.split(':') : [String(style), design ?? h.t.motif];
        const tint = Number(dye);
        const artwork: WorkOfArt = {
          kind: i,
          maker: p.id,
          artist: (p.firstName + ' ' + p.lastName).trim().slice(0, 120),
          place: lot.name.slice(0, 120),
          day,
          material: selected,
          colour: artColours[tint] || artColours[i],
          accent: trimColours[tint] || trimColours[i],
          ...(mark && inkPattern.test(mark) ? { pattern: mark } : {}),
          quality: Math.min(5, 1 + Math.floor((u.n[key] || 0) / 2)),
          uses: 0,
          history: [home.name.slice(0, 120)],
        };
        materialize(s, home, artwork);
        train(key);
        log(s, home.id, p.firstName, caption(artwork));
      },
      {
        cost: price,
        options: mediums[i].map((k, j) => [j ? String(k) : '', materials[k].join('|')] as Option),
      },
    );
  }
  for (const { a, o, displayed } of pieces) {
    const key = 'piece.' + o.id,
      props = { piece: o.id };
    const occupied = busy(s, o);
    const held = a.wearer && s.people[a.wearer]?.householdId === home.id;
    const available = home.homeLotId === lot.id && displayed;
    const label = caption(a);
    const goal = available ? { x: o.x, z: o.z, level: o.level } : undefined;
    if (displayed)
      act(
        'store.' + key,
        'Till förrådet|Put away',
        (c) => {
          if (busy(s, o)) return fail('Already in use.');
          const moved = pack(c, [o.id]);
          if (!moved.ok) return moved;
        },
        props,
      );
    else act('display.' + key, 'Ställ fram här|Display here', (c) => setOut(v, c, o), props);
    act('give.' + key, 'Ge bort|Give away', (c, id) => transfer(v, c, o, s.households[id]), {
      ...props,
      options: neighbors.map((z) => [z.id, z.name]),
      why: occupied ? 'Upptagen|In use' : '',
    });
    const price = value(a);
    act(
      'sell.' + key,
      'Sälj · $' + price + '|Sell · $' + price,
      (c, id) => transfer(v, c, o, s.households[id], price),
      {
        ...props,
        options: neighbors.filter((z) => z.funds >= price * 100).map((z) => [z.id, z.name]),
        why: occupied ? 'Upptagen|In use' : '',
      },
    );
    if (a.kind === 3 && !displayed) {
      if (held) act('unwear.' + key, 'Ta av|Remove', () => removeJewel(s, a, o.id), props);
      else if (!['baby', 'toddler'].includes(p.lifeStage))
        act(
          'wear.' + key,
          'Ta på|Wear',
          () => {
            for (const z of pieces) if (z.a.wearer === p.id) removeJewel(s, z.a, z.o.id);
            a.wearer = p.id;
            u.t.necklace = o.id;
            a.uses++;
          },
          props,
        );
    }
    if (!available) continue;
    const meta = { ...props, goal };
    if ([2, 4].includes(a.kind)) {
      const team = local.filter((q) => q !== p && free(s, q) && q.lifeStage !== 'toddler');
      work(
        'serve.' + key,
        a.kind === 2 ? 'Duka till te|Serve tea' : 'Servera middag|Serve dinner',
        5,
        (_c, _id, _design, ids) => {
          const party = local.filter((q) => ids?.includes(q.id));
          a.uses++;
          for (const q of party) {
            if (a.kind === 4) q.needs.hunger = 100;
            else {
              q.needs.energy = clamp(q.needs.energy + 12);
              q.needs.hunger = clamp(q.needs.hunger + 20);
            }
            q.needs.social = clamp(q.needs.social + (party.length - 1) * 6);
            addMemory(s, q, { kind: 'other', importance: 1, text: label });
          }
        },
        { ...meta, group: team, cost: a.kind === 2 ? 3 : 6 },
      );
    }
    if (a.kind === 5) {
      if (a.planted === undefined)
        work(
          'plant.' + key,
          'Så örter|Plant herbs',
          65,
          (_, id) => {
            a.planted = day;
            a.flowers = id === 'mint' ? 1 : 2;
          },
          {
            ...meta,
            options: [
              ['mint', 'Mynta|Mint'],
              ['basil', 'Basilika|Basil'],
            ],
            cost: 2,
          },
        );
      else
        work(
          'harvest.' + key,
          'Skörda örter|Harvest herbs',
          65,
          () => {
            if (a.planted === undefined || day - a.planted < 3) return fail('Not ready yet.');
            storeCrop(
              s,
              home.id,
              a.flowers === 1 ? 'mint' : 'basil',
              2 + a.quality,
              Math.min(100, 50 + 9 * a.quality),
              label,
            );
            a.uses++;
            a.planted = day;
          },
          { ...meta, why: day - a.planted < 3 ? 'D' + (a.planted + 4) : '' },
        );
    }
    if (a.kind === 1)
      work(
        'flowers.' + key,
        'Sätt i blommor|Arrange flowers',
        35,
        (_, id) => {
          a.flowers = Number(id);
          a.uses++;
        },
        {
          ...meta,
          options: [
            ['1', 'Vallmo|Poppies'],
            ['2', 'Solros|Sunflower'],
            ['3', 'Blåklint|Cornflower'],
          ],
          cost: 2,
        },
      );
    if (a.kind === 6)
      act(
        'lamp.' + key,
        a.lit ? 'Släck|Extinguish' : 'Tänd|Light',
        () => {
          a.lit = !a.lit;
          a.uses++;
        },
        props,
      );
    work(
      'admire.' + key,
      'Beundra|Admire',
      43,
      () => {
        a.uses++;
        p.needs.fun = clamp(p.needs.fun + 5 + 2 * a.quality);
        addMemory(s, p, { kind: 'other', importance: 1, text: label });
      },
      { ...meta, minutes: 8 },
    );
  }
}
