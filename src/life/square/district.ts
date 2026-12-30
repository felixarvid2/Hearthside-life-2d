import {localOrGuest} from '../../sim/city/residents';
import type { WorldState, Person, Lot } from '../../core/types';
import { type LifeContext, fail } from '../shared';
import { type View, book, add, clamp, log, pay, bond, rentDue, type Entry } from './model';
import { cell } from '../../sim/cafeTraffic';
import { cafeRooms, roomCode } from '../cafe';
import { scheduleVisit, isVisitPending } from '../../sim/visitors';
import { addMemory } from '../../sim/relationships';
import { profile } from '../arc';
import { point } from '../chapter';
import { createLot } from '../../world/lots';
import { placeChecked, finishFor, buildHouse } from '../../world/housekit';
import { STARTER_PLAN } from '../../world/starter';
import { tileKey } from '../../core/ids';
import { currentWeather } from '../../sim/weather';

export const sites = [
  ['Torgets museum', 'arts'],
  ['Lindvallen', 'park'],
  ['Solvik', 'park'],
  ['Tegelbruket', 'arts'],
  ['Stjärnberget', 'park'],
];
export function prepareSite(c: LifeContext, i: number) {
  const { s, db } = c,
    town = book(s.journal!.square, 'town'),
    key = 'site' + i;
  if (!s.lots[town.t[key]]) {
    const [name, venueType] = sites[i];
    const l = createLot(s, {
      name,
      address: 'Hearthside · ' + (21 + i),
      width: 24,
      depth: 24,
      landValue: 0,
      entry: point(12, 23),
      kind: 'venue',
      venueType,
    });
    l.map = { x: [27, 5, 90, 58, 8][i], y: [42, 6, 85, 70, 41][i] };
    function put(defId: string, x: number, z: number) {
      placeChecked(s, db, l, { defId, x, z, rot: 0 }, name);
    }
    if (i === 0 || i === 3) {
      buildHouse(
        s,
        db,
        l,
        {
          ...STARTER_PLAN,
          featureWalls: [],
          furniture: STARTER_PLAN.furniture.filter((f) => f.x >= 10 && f.x < 13 && f.z < 10),
        },
        name,
      );
      for (const x of [6, 14, 17]) {
        put(
          i === 0 ? 'table-coffee' : x === 6 ? 'square-bowling' : x === 14 ? 'square-dj' : 'square-stage',
          x,
          5,
        );
        put('lamp-floor-round', x, 4);
      }
      put('sofa-tweed', 6, 11);
      put('plant-potted', 5, 16);
      put('table-dining-oak', 14, 14);
      put('fridge-standard', 17, 14);
      put('bookcase-open', 16, 10);
      if (i === 0) {
        put('table-coffee', 6, 14);
        put('table-coffee', 12, 10);
      } else {
        put('square-studio', 12, 10);
        put('square-wall', 17, 10);
      }
    } else {
      const stone = { design: 'stone-pavers', palette: 0 };
      const path = finishFor(db, 'floor', stone);
      // A staffed venue can host a long stay. Give each park its own washroom and picnic counter.
      const building = [point(3, 13), point(7, 13), point(7, 17), point(3, 17)];
      buildHouse(
        s,
        db,
        l,
        {
          walls: building.map((p, i) => [p, building[(i + 1) % 4]]),
          rooms: [{ name: 'WC', probe: point(4, 14), wall: STARTER_PLAN.rooms[0].wall, floor: stone }],
          exterior: STARTER_PLAN.exterior,
          openings: [
            { dir: 'h', x: 5, z: 17, defId: 'door-panel' },
            { dir: 'v', x: 3, z: 15, defId: 'window-sash' },
          ],
          path: { to: point(5, 18), finish: stone },
          furniture: [
            { defId: 'toilet-basic', x: 3, z: 13, rot: 0 },
            { defId: 'bathroom-sink', x: 5, z: 13, rot: 0 },
            { defId: 'lamp-floor-round', x: 6, z: 16, rot: 0 },
          ],
        },
        name,
      );
      put('fridge-standard', 8, 14);
      put('counter-sink', 9, 14);
      for (let z = 4; z < 24; z++)
        for (let x = 3; x <= 20; x++)
          if (x === 12 || (z === 16 && x >= 7)) l.floors[tileKey(0, x, z)] = { ...path };
      for (const x of [2, 20]) for (const z of [3, 9, 18]) put('tree-park', x, z);
      put('bench-garden', 8, 17);
      put('bench-garden', 14, 17);
      if (i === 1) {
        put('square-wall', 12, 3);
        put('chair-adirondack', 17, 15);
        put('chair-adirondack', 15, 15);
      }
      if (i === 2) {
        for (const x of [6, 15]) for (const z of [4, 10]) put('plant-potted', x, z);
        for (let z = 6; z < 11; z++) for (let x = 8; x <= 14; x++) l.floors[tileKey(0, x, z)] = { ...path };

        put('fountain-park', 10, 5);
      }
      if (i === 4) {
        put('square-stars', 9, 6);
        put('square-lab', 16, 6);
        put('square-wall', 6, 9);
      }
    }
    l.built = true;
    town.t[key] = l.id;
  }
  return town.t[key];
}
export function visitSite(c: LifeContext, i: number, who: string[]) {
  return c.sim.travel(who, prepareSite(c,i));
}
export function siteLink(v: View, i: number, team = false) {
  const { act, p, home, local, town, lot, show } = v;
  const here = lot.id === town.t['site' + i];
  if (here) {
    show('⌖ ' + lot.name);
    if (home.homeLotId)
      act('return', 'Res hem|Go home', (c) =>
        c.sim.travel(team ? local.map((q) => q.id) : [p.id], home.homeLotId!),
      );
  } else act('visit', '→ ' + sites[i][0], (c) => visitSite(c, i, team ? local.map((q) => q.id) : [p.id]));
  return here;
}

export function syncUnits(s: WorldState, lot: Lot) {
  const units = s.journal!.square.leases.filter((a) => a.lot === lot.id);
  if (!units.length) return;
  const rooms = cafeRooms(lot).filter((a) => !a.outdoor);
  const disagreement=new Set<number>()
  const old = units.map((u) => new Set(u.tiles));
  const keep = units.map(() => new Set<string>());
  for (const room of rooms) {
    const tiles = room.tiles.map((a) => cell(a, room.level));
    const votes = old.map((set) => tiles.filter((t) => set.has(t)).length);
    const i = votes.findIndex((n) => n > 0);
    if (i < 0) continue;
    if (votes.filter((n) => n > 0).length === 1 && votes[i] * 2 >= tiles.length) {
      for (const k of tiles) keep[i].add(k);
    } else for (const [j, set] of old.entries()) {
      if(votes[j])disagreement.add(j)
      for (const k of tiles) if (set.has(k)) keep[j].add(k);
    }
  }
  for (const [i, u] of units.entries()) {
    if (!keep[i].size||disagreement.has(i)) {
      u.waived=true
      if (u.tenant) u.issue ||= 1 + Math.floor(s.clock.minutes / 1440);
      continue;
    }
    delete u.waived
    u.rooms=rooms.filter(r=>r.tiles.some(t=>keep[i].has(cell(t,r.level)))||(!r.tiles.length&&u.rooms?.includes(roomCode(r)))).map(roomCode)
    u.tiles = [...keep[i]];
    const r = rooms.find((r) => r.tiles.some((t) => keep[i].has(cell(t, r.level))));
    if (r) u.room = roomCode(r);
  }
}
export function noise(s: WorldState, p: Person) {
  const loc = p.location;
  if (loc.kind !== 'lot') return;
  const hour = Math.floor(s.clock.minutes / 60) % 24,
    x = s.journal!.square;
  for (const a of x.leases) {
    if (
      a.lot !== loc.lotId ||
      !a.tenant ||
      a.tenant === p.householdId ||
      (hour >= 7 && hour < Number(a.rule.slice(0, 2)))
    )
      continue;
    if (
      !a.tiles.some((k) => {
        const [l, x, z] = k.split(':').map(Number);
        return (
          Math.abs(l - loc.level) * 2 + Math.abs(x - Math.floor(loc.x)) + Math.abs(z - Math.floor(loc.z)) <= 3
        );
      })
    )
      continue;
    const target = book(x, a.tenant);
    if (s.clock.minutes < (target.n.quietUntil || 0)) continue;
    target.n.quietUntil = s.clock.minutes + 60;
    target.t.noise = p.id;
    for (const id of s.households[a.tenant].memberIds) {
      const q = s.people[id];
      if (!q) continue;
      q.needs.energy = clamp(q.needs.energy - (/sleep/i.test(q.queue[0]?.interactionId || '') ? 12 : 3));
      bond(s, q, p, -2);
    }
    log(s, a.tenant, p.firstName, '🔊 ' + a.room);
  }
}
export function civicDay(s: WorldState, day: number) {
  const x = s.journal!.square,
    town = book(x, 'town');
  const scores = Object.values(s.people)
    .map((q) => ({ q, score: x.books[q.id]?.n.best || 0 }))
    .sort((a, b) => b.score - a.score);
  const champ = scores[0];
  if (champ?.score > (town.n.champ || 0)) {
    town.n.champ = champ.score;
    town.t.champ = champ.q.firstName + ' ' + champ.q.lastName;
  }
  const headlines = x.history.filter((z) => z.day === day - 1 && /^(🎳|🏛|🔥|📢|🏆|♻|⚽)/u.test(z.text));
  town.t['edition' + (day % 7)] = [
    'D' + (day + 1),
    town.n.champ ? '🎳 ' + town.t.champ + ' · ' + town.n.champ : '',
    ...headlines.slice(-4).map((z) => z.name + ' ' + z.text),
  ]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 316);
  for (const a of x.leases)
    if (a.tenant) {
      const b = book(x, a.tenant);
      b.t.receipt =
        '✉ ' +
        s.lots[a.lot].name +
        ' · ' +
        a.room +
        ' · D' +
        (day + 1) +
        ' · $' +
        rentDue(a) +
        ' · −$' +
        a.debt;
    }
}
export function district(v: View) {
  const {
    step,
    s,
    x,
    p,
    h,
    u,
    town,
    home,
    show,
    work,
    act,
    neighbors,
    people,
    others,
    lot,
    day,
    land,
    adult,
    now,
  } = v;
  if (step === 0 && lot.ownerHouseholdId && lot.ownerHouseholdId !== home.id) {
    const proprietor = s.households[lot.ownerHouseholdId];
    if (proprietor && land.n.revealed !== day + 1) {
      const customer = s.people[proprietor.memberIds[0]];
      if (customer) {
        show(customer.firstName + ' · ' + (land.t.wish || '…'));
        work('consult', 'Fråga om stil och funktion|Discuss style and function', 88, () => {
          land.t.wish = proprietor.memberIds.some((id) =>
            ['child', 'teen', 'baby', 'toddler'].includes(s.people[id].lifeStage),
          )
            ? '☀ · 🧸 / 🛏'
            : '🌿 · 📚 / 🪑';
          land.n.brief = day + 1;
          bond(s, p, customer, 3);
        });
      }
    }
  }
  if (step >= 1 && step <= 3) {
    for (const a of x.leases.filter((a) => a.tenant && [a.owner, a.tenant].includes(home.id))) {
      const tenant = s.households[a.tenant],
        b = book(x, a.tenant);
      const keys = Object.keys(b.n)
        .filter((k) => k.startsWith('key.') && b.n[k])
        .map((k) => k.slice(4));
      if (step === 1 && adult) {
        for (const id of keys)
          if (s.people[id])
            act('revoke.' + a.id + '.' + id, '✕ 🔑 ' + s.people[id].firstName, () => {
              delete b.n['key.' + id];
            });
        act(
          'share.' + a.id,
          '🔑 ＋ ' + tenant.name,
          (_, id) => {
            b.n['key.' + id] = 1;
          },
          { options: people(others.filter((q) => q.householdId !== a.tenant && !keys.includes(q.id))) },
        );
        const beds = Object.values(s.lots[a.lot].objects).filter(
          (o) => o.defId.startsWith('bed') && a.tiles.includes(cell(o)),
        );
        if (tenant.id === home.id && beds.length)
          act(
            'bed.' + a.id,
            'Min säng|My bed',
            (_, id) => {
              u.t.bed = id;
              profile(s, p).choice['bed.' + a.lot] = id;
            },
            {
              options: beds.map((o) => [
                o.id,
                (u.t.bed === o.id ? '✓ ' : '') + o.defId + ' · ' + o.x + ',' + o.z,
              ]),
            },
          );
      }
      if (step === 2 && b.t.receipt) show(b.t.receipt);
      if (step === 3 && a.debt && tenant.id === home.id && adult)
        act('debt.' + a.id, 'Betala skuld $' + a.debt + '|Pay arrears $' + a.debt, (c) => {
          if (!pay(c, tenant.id, -a.debt, 'Rent')) return fail('Insufficient funds');
          pay(c, a.owner, a.debt, 'Rent');
          a.debt = 0;
          delete b.n.notice;
        });
      if (step === 3 && b.t.noise && s.people[b.t.noise])
        work('quiet.' + a.id, 'Klaga på buller|Complain about noise', 88, () => {
          bond(s, p, s.people[b.t.noise], 2);
          b.n.quietUntil = now + 480;
          delete b.t.noise;
        });
      if (step === 3 && a.owner === home.id && adult && a.debt >= a.rent * 3 && !b.n.notice)
        act('warn.' + a.id, 'Skicka rättelsebrev|Send notice', () => {
          b.n.notice = day + 1;
          log(s, a.tenant, home.name, '✉ ' + a.room + ' · 48 h');
        });
    }
  }
  if (step === 4) {
    const available = others.filter(
      (q) =>
        q.householdId !== home.id &&
        localOrGuest(s,q) && q.location.lotId!==lot.id && !isVisitPending(s, q.id),
    );
    if (available.length)
      act(
        'invite',
        'Bjud in till gården|Invite to courtyard',
        (_, id) =>
          scheduleVisit(s, id, now + 4, 'gather:' + id + ':' + now, {
            lotId: lot.id,
            invitedBy: p.id,
            curfew: now + 240,
          }),
        { options: people(available) },
      );
  }
  if (step === 5 && adult)
    for (const a of neighbors) {
      const b = book(x, a.id);
      act('protect.' + a.id, (b.n.safe ? '🔐 ' : '🔓 ') + a.name, () => {
        b.n.safe = +!b.n.safe;
      });
    }
  if (step === 7 || step === 8) {
    siteLink(v, 0);
    if (town.n.champ) show('🏆 ' + town.t.champ + ' · ' + town.n.champ);
    if (step === 7) {
      show('📰 ' + (town.t['edition' + (day % 7)] || 'D' + (day + 1)));
      const venue = Object.values(s.lots).find(
        (l) => l.venueType === ['market', 'arts', 'park'][day % 3] && l.id !== town.t.site0,
      );
      if (venue) {
        show('📻 ' + (land.t.radio || 'FM') + ' → ' + venue.name);
        if (venue.id !== lot.id) act('festival', '→ ' + venue.name, (c) => c.sim.travel([p.id], venue.id));
        else if (u.n.stageDay !== day + 1)
          work('stage', 'Delta på plats|Join live event', 49, () => {
            u.n.stageDay = day + 1;
            add(h, 'find' + (day % 3));
            add(h, 'prestige');
            log(s, home.id, p.firstName, '🏆 ' + venue.name);
          });
      }
    } else {
      for (const [id, rec] of Object.entries(x.books))
        if (s.households[id])
          for (let i = 0; i < 5; i++)
            if (rec.n['museum' + i])
              show(
                ['🌽', '🎭', '🐟', '✦', '🏺'][i] +
                  ' × ' +
                  rec.n['museum' + i] +
                  ' · ' +
                  s.households[id].name +
                  ' · ' +
                  rec.t['museum' + i],
              );
      for (const [i, key] of ['gem', 'relic'].entries())
        if (h.n[key])
          act('gift' + i, ['✦', '🏺'][i] + ' → 🏛', () => {
            add(h, key, -1);
            donate(v, i + 3);
          });
      if (lot.id === town.t.site0)
        for (let i = 0; i < 5; i++)
          if (town.n['find' + i])
            work(
              'study' + i,
              '⌕ ' + ['🌽', '🎭', '🐟', '✦', '🏺'][i],
              43,
              () => {
                add(u, 'research');
                p.needs.fun = clamp(p.needs.fun + 12);
              },
              { goal: point([6, 14, 17, 6, 12][i], [6, 6, 6, 15, 11][i]) },
            );
    }
  }
  if (step === 9 && h.n.material >= 1)
    work('trees', 'Plantera på gatan|Plant along street', 65, () => {
      add(h, 'material', -1);
      land.n.green = clamp((land.n.green ?? 50) + 10);
      log(s, home.id, p.firstName, '♻ ' + lot.name);
    });
}
export function donate(v: View, i: number) {
  const { town, h, p, s, day, home } = v;
  add(town, 'find' + i);
  add(h, 'museum' + i);
  h.n.donor = 1;
  h.t['museum' + i] = p.firstName + ' · D' + (day + 1);
  log(s, home.id, p.firstName, '🏛 ' + ['🌽', '🎭', '🐟', '✦', '🏺'][i]);
}
