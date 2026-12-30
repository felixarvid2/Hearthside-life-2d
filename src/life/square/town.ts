import { displayArea,roomOrigin } from '../../world/rooms';
import { position } from './street';
import { donate } from './district';
import { client } from './design';
import { lotIsOpen, travelMinutes } from '../../world/neighbourhood';
import { type WorldState } from '../../core/types';
import { type View, type Option, add, book, bond, clamp, log, pay, rentDue } from './model';
import { cafeRooms, roomCode } from '../cafe';
import { cell } from '../../sim/cafeTraffic';
import { newId } from '../../core/ids';
import { homeLocation } from '../../sim/places';
import { fail } from '../shared';
import { isAdult } from '../../core/relations';
import { buyObject } from '../../building/commands';

export function walkStops(s: WorldState, from = s.activeLotId) {
  const skip = s.journal?.coast.lots || [];
  return Object.values(s.lots).filter(
    (l) =>
      l.id !== from &&
      l.id !== s.journal?.square?.books.town?.t.site2 &&
      l.id !== s.journal?.square?.books.town?.t.harbour &&
      !l.buildSiteFor &&
      !skip.includes(l.id) &&
      l.id !== s.journal?.chapters.island &&
      l.id !== s.journal?.chapters.school,
  );
}
export function townPage(v: View) {
  const {
    step,
    s,
    x,
    p,
    home,
    h,
    u,
    lot,
    land,
    town,
    day,
    show,
    act,
    work,
    link,
    people,
    others,
    neighbors,
    local,
    db,
    adult,
    train,
  } = v;
  const rooms = step < 2 ? cafeRooms(lot).filter((a) => !a.outdoor) : [];
  const choices = (available = rooms): Option[] =>
    available.map((a) => [
      roomCode(a),
      '↟ ' + (a.level + 1) + ' · ' + displayArea(a) + ' m² · ' + Math.floor(roomOrigin(a).x) + ', ' + Math.floor(roomOrigin(a).z),
    ]);
  const homes: Option[] = neighbors.map((a) => [a.id, a.name]);
  if (step === 0) {
    const owner = Object.values(s.households).find((a) => a.homeLotId === lot.id);
    if (!owner || owner.id === home.id) {
      show('Välj en kund och besök huset för att få en offert.|Visit a client to get a quote.');
      act('visit', 'Besök kund|Visit client', (c, id) => c.sim.travel([p.id], id), {
        options: neighbors.filter((a) => a.homeLotId).map((a) => [a.homeLotId!, a.name]),
      });
    } else {
      const child = owner.memberIds.some((id) => !isAdult(s.people[id])),
        style = child ? '#f9d692' : '#79c6af',
        brief = client(s, db),
        budget = Math.floor((brief?.budget || 0) / 100);
      if (land.n.revealed === day + 1) {
        show('✓ ' + owner.name);
        return;
      }
      link('commission', 'Inred åt kunden|Furnish for client');
      show(owner.name + ' · $' + budget + ' · ' + (child ? '☀' : '🌿') + ' · ★ ' + (u.n.design || 0));
      for (const [color, name] of [
        ['#f9d692', '☀ Honung|☀ Honey'],
        ['#79c6af', '🌿 Salvia|🌿 Sage'],
      ]) {
        work(
          'design.' + color.slice(1),
          name,
          37,
          (c, id) => {
            const room = rooms.find((a) => roomCode(a) === id)!,
              cost = Math.round(displayArea(room) * 3) + 30;
            const path = c.sim.nav.findPath(
              lot.id,
              0,
              lot.entry,
              room.tiles.map((a) => ({ ...a, level: room.level })),
            );
            if (!path || cost > budget || !room.tiles.some((a) => lot.floors[cell(a, room.level)]))
              return fail('Choose an accessible finished room within budget.');
            if (!pay(c, owner.id, -cost, 'Room renovation')) return fail('Budget');
            for (const a of room.tiles) {
              const finish = lot.floors[cell(a, room.level)];
              if (finish) lot.floors[cell(a, room.level)] = { ...finish, tint: color };
            }
            c.events.emit({ type: 'lot.changed', lotId: lot.id, what: 'floors' });
            land.n.revealed = day + 1;
            add(u, 'design', (color === style ? 3 : 1) + (land.n.day === day + 1 ? land.n.match || 0 : 0));
            pay(c, home.id, 30, 'Design fee');
            if (land.n.brief === day + 1 && color === style && land.n.match && land.n.day === day + 1) {
              add(h, 'prestige');
              for (const id of owner.memberIds) bond(s, p, s.people[id], 7);
            }
            log(s, home.id, owner.name, color === style ? '★★★' : '★');
          },
          { options: choices(rooms.filter((r) => !brief?.room || roomCode(r) === brief.room)) },
        );
      }
      show('$3 / m² + $30');
    }
  }
  if (step >= 1 && step <= 3) {
    const owned = adult && lot.ownerHouseholdId === home.id;
    if (step === 1 && !owned) show('Du måste äga bostaden.|You must own this home.');
    if (step === 1 && owned) {
      show(
        'Rum utan avtal är gemensamma. Lägg till fler rum innan du hyr ut.|Unassigned rooms are shared. Add rooms before signing.',
      );
      const vacant = choices(
        rooms.filter(
          (r) =>
            !x.leases.some(
              (a) => a.lot === lot.id && r.tiles.some((t) => a.tiles.includes(cell(t, r.level))),
            ),
        ),
      );
      for (const lease of x.leases.filter((z) => z.lot === lot.id && !z.tenant && z.owner === home.id)) {
        if (vacant.length)
          act(
            'extend.' + lease.id,
            '＋ ' + lease.room + ' · ' + lease.tiles.length + ' m²',
            (_, room) => {
              const r = rooms.find((z) => roomCode(z) === room)!;
              lease.tiles.push(...r.tiles.map((a) => cell(a, r.level)));
            },
            { options: vacant },
          );
      }
      act(
        'unit',
        'Skapa lägenhet|Create flat',
        (_, id) => {
          const r = rooms.find((a) => roomCode(a) === id)!;
          x.leases.push({
            id: newId(s, 'plan'),
            owner: home.id,
            lot: lot.id,
            room: id,
            tiles: r.tiles.map((a) => cell(a, r.level)),
            tenant: '',
            key: '',
            rent: 60,
            condition: 100,
            debt: 0,
            issue: 0,
            since: day,
            rule: '22:00',
          });
        },
        { options: vacant },
      );
    }
    const list = x.leases.filter((a) => [a.owner, a.tenant].includes(home.id));
    if (!list.length && step !== 1)
      show('Skapa en lägenhet i föregående kapitel.|Create a flat in the housing chapter first.');
    for (const a of list) {
      const mine = a.owner === home.id,
        tenant = s.households[a.tenant],
        label =
          s.lots[a.lot].name + ' · ' + a.room + ' · ' + a.tiles.length + ' m² · ' + (tenant?.name || '–');
      show(
        label +
          ' · ' +
          a.condition +
          '% · $' +
          rentDue(a) +
          '/d · ' +
          a.rule +
          (a.issue ? ' ⚠ ' + (day + 1 - a.issue) + ' d' : '') +
          (a.debt ? ' −$' + a.debt : ''),
      );
      if (!adult) continue;
      if (step === 1) {
        if (!tenant && mine)
          act('free.' + a.id, label + ' → ⛲', () => {
            x.leases.splice(x.leases.indexOf(a), 1);
          });
        if (tenant)
          act(
            'key.' + a.id,
            '🔑 ' + label + ' · ' + (s.people[a.key]?.firstName || '–'),
            (_, id) => {
              a.key = id;
            },
            { options: [['', '–'], ...people(others)] },
          );
      }
      if (step === 2 && mine && !tenant) {
        act(
          'price.' + a.id,
          '$ ' + label,
          (_, v) => {
            a.rent = +v;
            a.rule = +v === 90 ? '20:00' : '22:00';
          },
          {
            options: [
              ['40', '$40 · 22:00'],
              ['60', '$60 · 22:00'],
              ['90', '$90 · 20:00'],
            ],
          },
        );
        act(
          'rent.' + a.id,
          '✎ ' + label,
          (c, id) => {
            const hh = s.households[id],
              destination = s.lots[a.lot];
            const goals = a.tiles.map((k) => {
              const [level, x, z] = k.split(':').map(Number);
              return { x, z, level };
            });
            const assigned = cafeRooms(destination).filter((r) =>
              r.tiles.some((t) => a.tiles.includes(cell(t, r.level))),
            );
            if (
              !hh.homeLotId ||
              hh.homeLotId === a.lot ||
              !assigned.length ||
              assigned.some(
                (r) =>
                  !c.sim.nav.findPath(
                    destination.id,
                    0,
                    destination.entry,
                    goals.filter(
                      (t) => r.level === t.level && r.tiles.some((v) => t.x === v.x && t.z === v.z),
                    ),
                  ),
              )
            )
              return fail('Choose an accessible flat.');
            a.previous = hh.homeLotId;
            hh.homeLotId = a.lot;
            a.tenant = id;
            a.since = day;
            a.debt = 0;
            a.issue = 0;
            for (const who of hh.memberIds) {
              const q = s.people[who];
              if (q.location.kind === 'offlot' && q.location.place === 'home')
                q.location = homeLocation(s, q, s.clock.minutes);
            }
            log(s, id, s.households[a.owner].name, label);
          },
          {
            options: homes.filter(
              ([id]) => !x.leases.some((z) => z.tenant === id || (z.owner === id && z.tenant)),
            ),
          },
        );
      }
      if (step === 3 && tenant) {
        if (!mine && a.rule === '20:00' && !a.issue) show('Tyst efter 20:00|Quiet after 20:00');
        if (!a.issue)
          act('issue.' + a.id, '⚠ ' + label, () => {
            a.issue = day + 1;
            a.condition = Math.max(0, a.condition - 15);
          });
        else {
          act('fix.' + a.id, '🔧 ' + label, (c) => {
            if (!pay(c, a.owner, -35, 'Maintenance')) return fail('Insufficient funds');
            a.issue = 0;
            a.condition = 100;
          });
          if (day + 1 - a.issue >= 2)
            act('protest.' + a.id, '📣 ' + label, () => {
              a.rent = Math.max(20, a.rent - 10);
              a.issue = day + 1;
            });
        }
        if (
          a.previous &&
          (!mine ||
            (a.debt >= a.rent * 3 &&
              !!x.books[a.tenant]?.n.notice &&
              day + 1 - x.books[a.tenant].n.notice >= 2))
        )
          act('end.' + a.id, '✕ ' + label, () => {
            tenant.homeLotId = a.previous!;
            for (const id of tenant.memberIds) {
              const q = s.people[id];
              if (q.location.kind === 'offlot' && q.location.place === 'home')
                q.location = homeLocation(s, q, s.clock.minutes);
            }
            const b = book(x, tenant.id);
            for (const k of Object.keys(b.n)) if (k.startsWith('key.') || k === 'notice') delete b.n[k];
            delete b.t.noise;
            delete b.t.receipt;
            delete a.previous;
            a.tenant = '';
            a.key = '';
            a.debt = 0;
          });
      }
    }
  }
  if (step === 4) {
    const present = Object.values(s.people).filter(
      (q) => q.location.kind === 'lot' && q.location.lotId === lot.id && q.id !== p.id,
    );
    show('På plats|Present', present.map((q) => q.firstName).join(' · ') || '—');
    work(
      'party',
      'Knytkalas|Potluck',
      8,
      () => {
        for (const q of [...present, p]) {
          q.needs.hunger = 100;
          bond(s, p, q, 6);
          book(x, q.id).t.secret = p.id;
        }
      },
      { cost: 12, group: local.filter((q) => q !== p) },
    );
    if (u.t.secret)
      work('listen', 'Lyssna vid dörren|Listen at the door', 43, () => {
        h.t.secret = u.t.secret;
      });
    if (p.lifeStage === 'child')
      for (const [i, title] of ['Hoppa hage|Hopscotch', 'Sandslott|Sandcastle', 'Gatukritor|Chalk'].entries())
        work('play' + i, title, [55, 67, 35][i], () => {
          train('play' + i);
        });
  }
  if (step === 5) {
    for (const a of neighbors) {
      const b = book(x, a.id);
      show(a.name + ' · ' + a.memberIds.map((id) => s.people[id].firstName).join(', '));
      for (const [k, title] of Object.entries({
        birth: 'Barn|Birth',
        adopt: 'Adoption',
        pet: 'Husdjur|Pets',
        retire: 'Pension|Retire',
        risk: 'Olyckor|Accidents',
      })) {
        act(
          k + '.' + a.id,
          title
            .split('|')
            .map((z) => (b.n[k] ? '✓ ' : '○ ') + a.name + ' · ' + z)
            .join('|'),
          () => {
            b.n[k] = +!b.n[k];
          },
        );
      }
    }
  }
  if (step === 6) {
    show('Välj nästa stopp på promenaden.|Choose the next stop on the walk.', h.t.route || lot.name);
    const trip = s.schedule.find(
      (a) => a.kind === 'travelArrive' && a.data?.personIds === p.id && a.data.walk === true,
    );
    if (trip?.data) {
      const data = trip.data;
      act(
        'turn',
        'Ändra mål|Change destination',
        (_, id) => {
          const l = s.lots[id],
            origin = s.lots[String(data.fromLotId)],
            previous = String(data.lotId);
          const pos = position(s, trip);
          const target = pos.road.findIndex((q) => q.id === id);
          if (target < 0) return fail('Choose a street address.');
          const left = Math.max(2, Math.min(55, Math.ceil(Math.abs(target - pos.x) * 6)));
          const at = v.now + left;
          if (!lotIsOpen(l, at % 1440)) return fail('Closed');
          const loc = p.location;
          if (loc.kind === 'offlot' && loc.transit && loc.lotId === previous) {
            loc.lotId = id;
            loc.until = at;
          } else {
            const a = p.queue.find((a) => a.data?.trip === trip.occurrence);
            if (!a) return fail('Trip finished.');
            a.data.lotId = id;
            a.data.arriveAt = at;
          }
          data.street = pos.x;
          data.start = v.now;
          data.lotId = id;
          trip.at = at;
          s.schedule.sort((a, b) => a.at - b.at);
        },
        { options: walkStops(s, String(data.lotId)).map((l) => [l.id, l.name]) },
      );
    } else
      act(
        'walk',
        'Gå vidare|Walk on',
        (c, id) => {
          const res = c.sim.travel([p.id], id);
          if (!res.ok) return res;
          const event = s.schedule.find((e) => e.occurrence === res.occurrence)!;
          event.data!.walk = true;
          event.data!.mode = 0;
        },
        { options: walkStops(s).map((l) => [l.id, l.name]) },
      );
  }
  if (step === 7) {
    const record = Object.values(s.people)
      .flatMap((q) => Object.entries(q.skills).map(([skill, a]) => ({ q, skill, n: a.level })))
      .sort((a, b) => b.n - a.n)
      .slice(0, 5);
    show(
      'D' + (day + 1) + ' · ' + ['🌽', '🎭', '🐟'][day % 3],
      ...record.map((a) => a.q.firstName + ' · ' + (db.skills[a.skill]?.name || a.skill) + ' ★ ' + a.n),
    );
    work(
      'fair',
      'Festival · D' + (day + 1),
      [94, 49, 67][day % 3],
      () => {
        add(h, 'find' + (day % 3));
        u.n.fair = day + 1;
      },
      { why: u.n.fair === day + 1 ? 'I morgon|Tomorrow' : '' },
    );
    act(
      'radio',
      'Radio',
      (_, id) => {
        land.t.radio = id;
      },
      { options: ['Folk', 'Jazz', 'Pop'].map((a) => [a, (a === land.t.radio ? '✓ ' : '') + a]) },
    );
  }
  if (step === 8) {
    show('Museum · ' + ['🌽', '🎭', '🐟'].filter((_, i) => town.n['find' + i]).length + '/3');
    for (const [i, name] of ['🌽', '🎭', '🐟'].entries()) {
      const key = 'find' + i;
      show(name + ' × ' + (town.n[key] || 0) + ' · 🎒 ' + (h.n[key] || 0));
      if (h.n[key])
        act('give' + i, name + ' → 🏛', (c) => {
          add(h, key, -1);
          donate(v, i);
          if (!town.n.award && [0, 1, 2].every((j) => town.n['find' + j])) {
            town.n.award = 1;
            for (const a of Object.values(s.households))
              if (x.books[a.id]?.n.donor) pay(c, a.id, 100, 'Museum');
          }
        });
    }
  }
  if (step === 9) {
    show(lot.name + ' · 🌿 ' + (land.n.green ?? 50) + '% · ♻ ' + (h.n.material || 0), land.t.policy || '–');
    act(
      'vote',
      'Rösta|Vote',
      (_, id) => {
        h.t['vote.' + lot.id] = id;
      },
      {
        options: [
          ['🌳', '🌳'],
          ['♻', '♻'],
        ],
      },
    );
    const stock = home.inventory;
    work(
      'recycle',
      'Återvinn från förrådet|Recycle from storage',
      36,
      (_, id) => {
        stock.splice(
          stock.findIndex((a) => a.object.id === id),
          1,
        );
        add(h, 'material', land.t.policy === '♻' ? 3 : 2);
        land.n.green = clamp((land.n.green ?? 50) + 6);
      },
      { options: stock.map((a) => [a.object.id, db.objects[a.object.defId].name]) },
    );
    if (h.n.material >= 2)
      work('make', 'Tillverka stol vid entrén|Fabricate chair near entrance', 92, (c) => {
        const def = Object.values(db.objects).find(
          (o) => o.id.startsWith('chair') && o.slots.some((a) => a.kind === 'sit'),
        );
        if (!def || home.homeLotId !== lot.id) return fail('Go home first.');
        for (let z = 1; z < 5; z++)
          for (let dx = -2; dx <= 2; dx++) {
            const result = buyObject(lot.id, home.id, {
              defId: def.id,
              x: lot.entry.x + dx,
              z: lot.entry.z - z,
              level: 0,
              rot: 0,
            }).apply({ state: s, content: db, events: c.events });
            if (result.ok) {
              add(h, 'material', -2);
              pay(c, home.id, Math.floor(def.price / 200), 'Recycling');
              return;
            }
          }
        return fail('Clear space near the entrance.');
      });
  }
}
