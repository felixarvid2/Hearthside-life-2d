import {localOrGuest} from '../../sim/city/residents';
import { displayArea } from '../../world/rooms';
import type { WorldState, Person, Lot } from '../../core/types';
import { type LifeContext, fail, note } from '../shared';
import { type View, book, add, clamp, log, pay, bond, type Entry } from './model';
import { cell } from '../../sim/cafeTraffic';
import { cafeRooms, roomCode } from '../cafe';
import { scheduleVisit, isVisitPending } from '../../sim/visitors';
import { addMemory } from '../../sim/relationships';
import { isAdult } from '../../core/relations';
import { climate } from './farm';
import { siteLink } from './district';
import { currentWeather } from '../../sim/weather';
import { year } from '../year';
import { wear } from '../week';
import { point } from '../chapter';
export const stock = ['hen', 'cow', 'llama', 'goat', 'sheep', 'horse'];
export function farmDay(h: Entry, day: number) {
  for (const k of stock)
    if (h.t[k]) {
      const food = h.n.feed || 0;
      const care = h.n[k + 'care'] === day;
      h.n[k + 'health'] = clamp((h.n[k + 'health'] ?? 90) + (care ? 5 : food ? 1 : -12));
      if (food) add(h, 'feed', -1);
    }
}
export function heatCost(h: Entry, s: WorldState) {
  const outside = climate(s)[0];
  const shared = h.n.heat ? Math.ceil(Math.abs(h.n.heat - outside) / 3) : 0;
  return (
    shared +
    Object.entries(h.n).reduce(
      (sum, [k, v]) => sum + (k.startsWith('zone.') && v ? Math.ceil(Math.abs(v - outside) / 8) : 0),
      0,
    )
  );
}
export function homeLife(v: View) {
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
    db,
    local,
    train,
  } = v;
  const { n, t } = h,
    atHome = lot.id === home.homeLotId;
  if (step <= 22 && atHome) {
    show('🌾 × ' + (n.feed || 0));
    act(
      'fodder',
      'Köp foder|Buy feed',
      () => {
        add(h, 'feed', 10);
      },
      { cost: 8 },
    );
    for (const [i, k] of stock.entries())
      if (t[k] && step === (i === 0 ? 20 : i === 5 ? 22 : 21)) {
        show(t[k] + ' ♥ ' + (n[k + 'health'] ?? 90) + ' · ' + (t['origin' + k] || '–'));
        if (!t['pen' + k])
          work(
            'pen' + i,
            'Bygg fålla · ' + t[k] + '|Build pen · ' + t[k],
            36,
            () => {
              t['pen' + k] = lot.id;
              add(h, 'pens');
            },
            { cost: 35 },
          );
        if (n[k + 'health'] < 70)
          work(
            'tend' + i,
            '✚ ' + t[k],
            93,
            () => {
              n[k + 'health'] = clamp(n[k + 'health'] + 25);
            },
            { cost: 6 },
          );
      }
    for (const [i, product] of ['🥚', '🥛', '🧶'].entries())
      if (n[product]) {
        const price = Math.max(2, Math.ceil((n['quality' + i] || 60) / 10));
        act('produce' + i, product + ' → $' + price, (c) => {
          add(h, product, -1);
          pay(c, home.id, price, 'Farm · ' + t['source' + i]);
        });
        if (n.showDay !== day + 1)
          work('fair' + i, '🏆 ' + product, 55, (c) => {
            n.showDay = day + 1;
            add(h, product, -1);
            const score = (n['quality' + i] || 60) + (u.n.ranch || 0);
            log(s, home.id, p.firstName, '🏆 ' + t['source' + i] + ' · ' + score);
            if (score >= 90) {
              pay(c, home.id, 55, 'County fair');
              add(h, 'prestige');
            }
          });
      }
    if (step === 20 && n['🥚'])
      work(
        'pancakes',
        'Äggpannkakor|Egg pancakes',
        5,
        () => {
          add(h, '🥚', -1);
          for (const q of local) q.needs.hunger = 100;
        },
        { group: local.filter((q) => q !== p) },
      );
    if (step === 22 && n.nectar) show('🍾 ' + t.vineyard + ' · D' + n.nectar);
  }
  if (step === 23) {
    siteLink(v, 1);
    show('⚡ $' + heatCost(h, s) + ' / d');
    if (atHome)
      for (const r of cafeRooms(lot).filter((a) => !a.outdoor)) {
        const k = 'zone.' + roomCode(r);
        act(
          k,
          '↟ ' + (1 + r.level) + ' · ' + displayArea(r) + ' m² · ' + (n[k] || n.heat || '–') + '°C',
          (_, val) => {
            n[k] = +val;
          },
          { options: [0, 12, 16, 19, 22, 25].map((a) => [String(a), a ? a + '°C' : '–']) },
        );
      }
  }
  if (step === 24) {
    if (!atHome) {
      for (const a of v.actions) if (a.key === 'wash' || a.key.startsWith('dry')) a.why = '⌂';
    }
    if (atHome && n.wet && !n.indoor)
      act('bringIn', 'Ta in och hängtorka|Bring laundry inside', () => {
        n.indoor = now + 120;
        n.wet = 0;
      });
    if (n.indoor > now) show('☂ ' + (n.indoor - now) + ' min');
    if (n.butler && adult) {
      const helpers = others.filter((q) => q.householdId !== home.id);
      act(
        'service',
        'Välj hemhjälp|Choose housekeeper',
        (_, id) => {
          t.helper = id;
        },
        { options: people(helpers) },
      );
      if (s.people[t.helper]) {
        const beds = Object.values(lot.objects).filter((o) => atHome && o.defId.startsWith('bed'));
        show(
          '🧹 ' +
            s.people[t.helper].firstName +
            ' · 10:00' +
            (lot.objects[t.staffBed] ? ' → 07:00' : ' → 14:00'),
        );
        act(
          'quarters',
          'Rum för hemhjälp|Live-in quarters',
          (_, id) => {
            t.staffBed = id;
          },
          {
            options: [
              ['day', '10:00–14:00'],
              ...beds.map(
                (o) => [o.id, db.objects[o.defId].name + ' · ' + o.x + ',' + o.z] as [string, string],
              ),
            ],
          },
        );
        for (const [i, name] of ['Tvätt|Laundry', 'Trädgård|Garden', 'Städning|Cleaning'].entries())
          act('duty' + i, (n['skip' + i] ? '○ ' : '✓ ') + name, () => {
            n['skip' + i] = +!n['skip' + i];
          });
      }
    }
  }
  if (step === 25) {
    const appliances = Object.values(lot.objects).filter(
      (o) => atHome && /sink|fridge|dish|stove|tv|shower|oven|computer/i.test(o.defId),
    );
    const eligible = appliances.filter((o) => !n['upgrade.' + o.id]);
    if (eligible.length)
      act(
        'pledgeItem',
        'Livsmål · Rusta upp|Goal · Upgrade',
        (_, id) => {
          u.t.asset = id;
          u.n.doneItem = 0;
          u.t.assetName = db.objects[lot.objects[id].defId].name;
        },
        { options: eligible.map((o) => [o.id, db.objects[o.defId].name + ' ' + o.x + ',' + o.z]) },
      );
    if (u.t.asset) show((u.n.doneItem ? '✓ ' : '□ ') + u.t.assetName);
    for (const q of home.inventory.filter((q) => n['upgrade.' + q.object.id])) {
      const o = q.object;
      act(
        'give.' + o.id,
        '🎁 ' + db.objects[o.defId].name,
        (c, id) => {
          const receiver = s.households[id],
            to = book(x, id);
          home.inventory.splice(home.inventory.indexOf(q), 1);
          o.ownerHouseholdId = id;
          receiver.inventory.push(q);
          to.n['upgrade.' + o.id] = 1;
          delete n['upgrade.' + o.id];
          to.t['maker.' + o.id] = t['maker.' + o.id] || p.firstName;
          log(s, id, to.t['maker.' + o.id], '🎁 ' + db.objects[o.defId].name);
        },
        { options: neighbors.map((a) => [a.id, a.name]) },
      );
    }
  }
  if (step === 26 && adult) {
    const target = s.people[u.t.beneficiary];
    show(
      '✎ ' +
        (target?.firstName || '–') +
        ' · ' +
        (u.n.share || 25) +
        '% · $' +
        Math.floor((home.funds * (u.n.share || 25)) / 10000),
    );
    act(
      'shareWill',
      'Andel av kassan|Share of funds',
      (_, id) => {
        u.n.share = +id;
      },
      { options: [10, 25, 50, 75, 100].map((a) => [String(a), a + '%']) },
    );
    if (target) {
      const pool = home.inventory.filter((z) => !z.object.supportId);
      if (pool.length)
        act(
          'bequest',
          'Testamentera från förrådet|Bequeath stored furniture',
          (_, id) => {
            u.t.bequest = id;
          },
          { options: pool.map((z) => [z.object.id, db.objects[z.object.defId].name]) },
        );
      if (u.t.bequest) show('🎁 ' + u.t.bequest);
    }
  }
  if (step === 27) {
    if (n.fire) show('🔥 ' + (n.burn || 1) + ' · 🚪 ' + (n.safeCount || 0) + ' / ' + home.memberIds.length);
    if (!n.fire && adult)
      act('drill', 'Öva utrymning|Fire drill', (c) => {
        evacuate(c, h, lot, true);
        log(s, home.id, p.firstName, '🚪 ' + n.safeCount + ' / ' + home.memberIds.length);
      });
  }
  if (step === 28) {
    const available = others.filter(
      (q) =>
        q.householdId !== home.id &&
        localOrGuest(s,q) && q.location.lotId!==lot.id && !isVisitPending(s, q.id),
    );
    if (available.length)
      act(
        'mourn',
        'Bjud in till avsked|Invite mourners',
        (_, id) =>
          scheduleVisit(s, id, now + 2, 'rite:' + id + ':' + now, {
            lotId: lot.id,
            invitedBy: p.id,
            curfew: now + 300,
          }),
        { options: people(available) },
      );
    if (u.n.mourning)
      work(
        'support',
        'Sorgestöd|Bereavement support',
        88,
        (_, id) => {
          const rec = book(x, id);
          rec.n.grief = Math.max(0, rec.n.grief - 2);
          train('mourning');
          bond(s, p, s.people[id], 7);
        },
        {
          options: people(Object.values(s.people).filter((q) => q.id !== p.id && x.books[q.id]?.n.grief > 0)),
        },
      );
    if (t.memorial) show('🕯 ' + (s.journal!.kin.find((k) => k.id === t.memorial)?.name || '–'));
  }
  if (step === 29 && adult) {
    if (p.career && p.lifeStage === 'elder')
      act('retire', 'Gå i pension|Retire', (c) => {
        if (!c.sim.retireNeighbour(p)) return fail('Finish your shift first.');
        u.n.retired = 1;
      });
    act(
      'rescueCourse',
      'Första hjälpen|First aid',
      () => {
        u.n.firstAid = 1;
      },
      { cost: 35, why: u.n.firstAid ? '✓' : '' },
    );
  }
}
function evacuate(c: LifeContext, h: Entry, lot: Lot, test = false) {
  const { s } = c;
  const family = s.households[s.activeHouseholdId].memberIds.map((id) => s.people[id]);
  const adults = family.filter(isAdult);
  h.n.safeCount = 0;
  for (const q of family) {
    const l = q.location;
    if (l.kind !== 'lot' || l.lotId !== lot.id) {
      add(h, 'safeCount');
      continue;
    }
    const path = c.sim.nav.findPath(lot.id, l.level, { x: Math.floor(l.x), z: Math.floor(l.z) }, [lot.entry]);
    if (!path) continue;
    if (q.lifeStage === 'baby' || q.lifeStage === 'toddler') {
      if (adults.length) add(h, 'safeCount');
      continue;
    }
    add(h, 'safeCount');
    if (test) continue;
    for (const a of q.queue.slice()) if (a.interactionId !== 'travelTo') c.sim.cancel(q.id, a.id);
    c.sim.queue(q.id, { source: 'player', interactionId: 'goHere', target: { kind: 'tile', ...lot.entry } });
  }
}
function robotStep(c: LifeContext, lot: Lot, h: Entry) {
  const { n, t } = h,
    entry = lot.entry;
  if (
    t.robotLot !== lot.id ||
    n.botLevel >= lot.levels ||
    !c.sim.nav.findPath(lot.id, n.botLevel || 0, { x: n.botX ?? entry.x, z: n.botZ ?? entry.z }, [entry])
  ) {
    t.robotLot = lot.id;
    n.botX = entry.x;
    n.botZ = entry.z;
    n.botLevel = 0;
    delete t.robotGoal;
  }
  const targets = Object.values(lot.objects).filter((o) => o.condition.dirt > 0);
  const goal = targets.find((o) => o.id === t.robotGoal) || targets[(n.attempt || 0) % targets.length];
  const from = point(n.botX, n.botZ, n.botLevel);
  const route = c.sim.nav.findPath(
    lot.id,
    n.botLevel,
    from,
    goal
      ? [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
        ].map(([dx, dz]) => point(goal.x + dx, goal.z + dz, goal.level))
      : [entry],
  );
  if (goal) t.robotGoal = goal.id;
  if (!route) {
    add(h, 'attempt');
    delete t.robotGoal;
    return;
  }
  const next = route.find((z) => z.x !== from.x || z.z !== from.z || (z.level ?? from.level) !== from.level);
  if (next) {
    if (
      Object.values(c.s.people).some((q) => {
        const a = q.location;
        return (
          a.kind === 'lot' &&
          a.lotId === lot.id &&
          Math.floor(a.x) === next.x &&
          Math.floor(a.z) === next.z &&
          a.level === (next.level ?? from.level)
        );
      })
    )
      return;
    n.botX = next.x;
    n.botZ = next.z;
    n.botLevel = next.level ?? from.level;
    const dust = 'dust' + n.botLevel;
    n[dust] = Math.max(0, (n[dust] || 0) - 2);
  } else if (goal) {
    goal.condition.dirt = 0;
    delete t.robotGoal;
    c.events.emit({ type: 'object.changed', objectId: goal.id, lotId: lot.id, what: 'condition' });
  }
}
export function householdTick(c: LifeContext, now: number) {
  const { s } = c,
    x = s.journal!.square;
  for (const household of Object.values(s.households)) {
    const h = x.books[household.id];
    if (!h) continue;
    const { n, t } = h;
    if (n.indoor && n.indoor <= now) {
      n.fabric = clamp((n.fabric ?? 100) + 1);
      delete n.indoor;
    }
    const address = s.lots[household.homeLotId || ''];
    if (address && address.id === s.activeLotId && household.id === s.activeHouseholdId) {
      if (n.robot && n.service > 0 && now % 1440 >= 480 && now % 1440 <= 1200) robotStep(c, address, h);
      const helper = s.people[t.helper];
      if (
        n.butler &&
        helper?.location.kind === 'lot' &&
        helper.location.lotId === address.id &&
        helper.householdId !== household.id &&
        !helper.queue.length
      ) {
        const duty = now % 1440,
          bed = address.objects[t.staffBed];
        const target =
          duty === 1320 && bed
            ? bed
            : duty === 630 && !n.skip0
              ? Object.values(address.objects).find((o) => o.defId === 'square-laundry')
              : duty === 675 && !n.skip1
                ? Object.values(address.objects).find((o) => o.garden)
                : duty === 720 && !n.skip2
                  ? Object.values(address.objects).find((o) => o.condition.dirt > 0)
                  : undefined;
        if (target) {
          const action = duty === 1320 ? 'sleep' : duty === 720 ? 'cleanObject' : undefined;
          const r =
            action &&
            c.sim.queue(helper.id, {
              source: 'autonomy',
              interactionId: action,
              target: { kind: 'object', objectId: target.id, slotId: null },
            });
          if (!r?.ok)
            c.sim.queue(helper.id, {
              source: 'autonomy',
              interactionId: 'goHere',
              target: { kind: 'tile', ...point(target.x, target.z + 1, target.level) },
            });
        }
      }
    }
    if (
      now % 1440 === 600 &&
      n.butler &&
      t.helper &&
      household.id === s.activeHouseholdId &&
      s.activeLotId === household.homeLotId
    ) {
      const q = s.people[t.helper];
      if (q && localOrGuest(s,q) && q.location.lotId!==household.homeLotId && !isVisitPending(s, q.id))
        scheduleVisit(s, q.id, now + 2, 'clean:' + now + ':' + q.id, {
          lotId: s.activeLotId,
          invitedBy: household.memberIds[0],
          curfew: now + (address?.objects[t.staffBed] ? 1260 : 240),
        });
    }
    if (!n.fire) continue;
    const lot = s.lots[t.kitchen],
      source = lot?.objects[t.fire];
    if (!source) {
      n.fire = 0;
      continue;
    }
    if (!n.burn) {
      n.burn = 1;
      if (household.id === s.activeHouseholdId) evacuate(c, h, lot);
    }
    const elapsed = now - n.fire;
    if (elapsed >= 15 && n.safeCount < household.memberIds.length) {
      n.fire = 0;
      source.condition.broken = true;
      log(s, household.id, household.name, '🔥 🚒');
      continue;
    }
    if (elapsed >= 20 * n.burn && n.burn <= 3) {
      const burning = Object.values(lot.objects).filter((o) => o.id === source.id || n['char.' + o.id]);
      const item = Object.values(lot.objects).find(
        (o) =>
          !burning.includes(o) &&
          burning.some(
            (z) =>
              z.level === o.level &&
              Math.abs(z.x - o.x) + Math.abs(z.z - o.z) <= 2 &&
              c.sim.nav.findPath(lot.id, z.level, { x: z.x, z: z.z + 1 }, [point(o.x, o.z + 1, o.level)]),
          ),
      );
      if (item) {
        item.condition.dirt = 1;
        item.condition.broken = true;
        n['char.' + item.id] = 1;
        c.events.emit({ type: 'object.changed', objectId: item.id, lotId: lot.id, what: 'condition' });
      }
      add(h, 'burn');
    }
  }
}
export function accident(c: LifeContext, p: Person) {
  const { s } = c,
    x = s.journal!.square;
  const q = s.households[p.householdId].memberIds
    .map((id) => s.people[id])
    .find(
      (q) =>
        q !== p &&
        isAdult(q) &&
        x.books[q.id]?.n.firstAid &&
        q.location.kind === 'lot' &&
        p.location.kind === 'lot' &&
        q.location.lotId === p.location.lotId,
    );
  if (q) {
    p.needs.energy = 35;
    p.needs.fun = 25;
    bond(s, p, q, 15);
    log(s, p.householdId, q.firstName, '✚ ' + p.firstName);
    return;
  }
  c.sim.accident(p);
}
