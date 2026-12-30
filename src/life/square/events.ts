import {atVenue} from '../venueContext'
import {localOrGuest} from '../../sim/city/residents';
import { scheduleVisit, isVisitPending } from '../../sim/visitors';
import { heatCost, farmDay, householdTick, accident } from './homeLife';
import { cafeRooms, roomCode } from '../cafe';
import { syncUnits, noise, civicDay } from './district';
import { stations } from '../../content/square';
import { task, type Job } from '../chapter';
import { addMemory } from '../../sim/relationships';
import type { GameEvent } from '../../core/events';
import type { Person, Household } from '../../core/types';
import { type LifeContext, note } from '../shared';
import { book, add, clamp, log, pay, bond, rentDue, type Entry } from './model';
import { isAdult } from '../../core/relations';
import { year, coats } from '../year';
import { partnerOf } from '../../sim/family';
import { agenda } from '../calendar';
import { slots, wage, shiftStart } from './work';
import { climate } from './farm';
import { cell } from '../../sim/cafeTraffic';
import { enabled, packs } from './studio';
import { forms } from './legacy';

function neighbours(c: LifeContext, a: Household, h: Entry, day: number) {
  const { s } = c;
  if (!a.homeLotId || s.activeHouseholdId === a.id || h.n.safe || a.funds < 10000) return;
  const adults = a.memberIds.map((id) => s.people[id]).filter((p) => p && isAdult(p));
  const parent = adults[0];
  if (!parent) return;
  const { n } = h;
  const partner = partnerOf(s, parent.id)?.person;
  if (
    n.birth &&
    partner &&
    adults.includes(partner) &&
    parent.lifeStage !== 'elder' &&
    partner.lifeStage !== 'elder' &&
    !n.born &&
    a.memberIds.length < 7
  ) {
    if (!n.due) n.due = day + 3;
    else if (n.due <= day && c.sim.neighbourChild(parent, true)) {
      n.born = 1;
      log(s, a.id, a.name, 'Mio ♥');
    }
  }
  if (n.adopt && !n.adopted && day % 4 === 0 && c.sim.neighbourChild(parent, false)) {
    n.adopted = 1;
    log(s, a.id, a.name, 'Isa ♥');
  }
  if (n.pet && !n.rescued && year(s, a.id).pets.length < 4 && pay(c, a.id, -85, 'Pet adoption')) {
    year(s, a.id).pets.push({
      name: 'Kim',
      species: day % 2 ? 'dog' : 'cat',
      owner: parent.id,
      coat: coats[day % coats.length],
      trait: 'calm',
      health: 100,
      bond: 20,
      skill: 0,
      day,
      last: 0,
    });
    n.rescued = 1;
    log(s, a.id, a.name, 'Kim 🐾');
  }
  if (n.retire)
    for (const p of adults)
      if (p.lifeStage === 'elder' && p.career && c.sim.retireNeighbour(p)) {
        book(s.journal!.square, p.id).n.retired = 1;
        log(s, a.id, p.firstName, 'Pension');
      }
}
function daily(c: LifeContext, day: number) {
  const { s } = c,
    x = s.journal!.square;
  civicDay(s, day);
  for (const a of x.leases) {
    if (!a.tenant || !s.households[a.tenant] || !s.households[a.owner] || a.since >= day) continue;
    const due = rentDue(a);
    if (pay(c, a.tenant, -due, 'Rent · ' + a.room)) {
      pay(c, a.owner, due, 'Rent · ' + a.room);
    } else a.debt += due;
    a.condition = clamp(a.condition - (a.issue ? 8 : 1));
    if (a.condition < 65 && !a.issue) a.issue = day + 1;
    if (a.issue)
      for (const id of s.households[a.tenant].memberIds) {
        const p = s.people[id];
        if (p) p.needs.energy = clamp(p.needs.energy - 5);
      }
  }
  for (const a of Object.values(s.households)) {
    const h = x.books[a.id];
    if (!h) continue;
    const { n, t } = h,
      lot = s.lots[a.homeLotId || ''];
    neighbours(c, a, h, day);
    farmDay(h, day);
    if (n.hatch && day >= n.hatch) {
      n.hatch = 0;
      add(h, 'hen');
      log(s, a.id, a.name, '🐣');
    }
    if (t.hamster) {
      n.food = clamp(n.food - 15);
      n.clean = clamp(n.clean - 12);
    }
    if (!lot) continue;
    const climateCost = heatCost(h, s);
    const cost = climateCost + Math.ceil((n.water || 0) / 100);
    if (cost && pay(c, a.id, -cost, 'Water & heat')) n.water = 0;
    const butler = n.butler && pay(c, a.id, -25, 'Butler');
    const remoteRobot = n.robot && (a.id !== s.activeHouseholdId || lot.id !== s.activeLotId);
    if (butler && s.people[t.helper] && s.people[t.helper].householdId !== a.id)
      pay(c, s.people[t.helper].householdId, 25, 'Housekeeping');
    for (let l = 0; l < lot.levels; l++) {
      const k = 'dust' + l;
      n[k] = (butler && !n.skip2) || remoteRobot ? 0 : clamp((n[k] || 0) + 12);
    }
    if (n.robot) {
      n.service = clamp(n.service - 12);
      if (!n.service) n.robot = 0;
    }
    if (butler && !n.skip0) {
      if (n.laundry) add(h, 'water', 45);
      n.laundry = n.wet = 0;
    }
    for (const o of Object.values(lot.objects)) {
      if ((n.rabbit >= 3 || (butler && !n.skip1)) && o.garden) {
        o.garden.water = Math.max(0.7, o.garden.water);
        o.garden.weeds = 0;
      }
      if (n['upgrade.' + o.id]) o.condition.wear = Math.max(0, (o.condition.wear || 0) - 0.12);
      if ((butler && !n.skip2) || remoteRobot) o.condition.dirt = 0;
    }
  }
  for (const lot of Object.values(s.lots)) {
    const district = x.books[lot.id];
    if (!district) continue;
    const votes = Object.values(s.households)
      .map((a) => x.books[a.id]?.t['vote.' + lot.id])
      .filter(Boolean);
    if (votes.length) {
      district.t.policy = votes.filter((a) => a === '♻').length > votes.length / 2 ? '♻' : '🌳';
      district.n.green = clamp((district.n.green ?? 50) + (district.t.policy === '🌳' ? 5 : 1));
    }
  }
  for (const p of Object.values(s.people)) {
    const u = x.books[p.id];
    if (!u) continue;
    if (u.n.retired) pay(c, p.householdId, 28, 'Pension');
    for (let i = 0; i < 3; i++)
      if (u.n['licensed' + i] >= day) pay(c, p.householdId, 10, '© ' + u.t['music33.' + i]);
    if (u.n.grief) {
      p.needs.fun = clamp(p.needs.fun - 6);
      u.n.grief--;
    }
  }
}
export function campResult(c: LifeContext, job: Job) {
  const s = c.s,
    x = s.journal!.square;
  for (const id of job.who) {
    const a = s.people[id];
    if (!a) continue;
    for (const other of job.who) if (other !== id && s.people[other]) bond(s, a, s.people[other], 3);
    if (job.id === 'toast') a.needs.hunger = 100;
    if (job.id === 'story') book(x, id).n.nightmare = 1;
    add(book(x, id), job.id === 'songs' ? 'music34.0' : job.id);
    a.needs.fun = clamp(a.needs.fun + 18);
    addMemory(s, a, { kind: 'party', text: '⛺ ' + s.lots[job.lot].name + ' · ' + job.id, importance: 2 });
  }
}
function hour(c: LifeContext, day: number, hour: number) {
  const { s } = c,
    x = s.journal!.square,
    now = s.clock.minutes;
  for (const a of Object.values(s.households)) {
    const h = x.books[a.id];
    if (!h) continue;
    const { n, t } = h;
    if (n.fire && now - n.fire >= 60) {
      const o = s.lots[t.kitchen]?.objects[t.fire];
      if (o) {
        o.condition.broken = true;
        o.condition.dirt = 1;
        c.events.emit({ type: 'object.changed', objectId: o.id, lotId: t.kitchen, what: 'condition' });
      }
      n.fire = 0;
      log(s, a.id, a.name, '🔥');
    }
    const camp=t.site&&s.lots[t.site]
    const home=a.homeLotId&&s.lots[a.homeLotId]
    const base=home&&atVenue(c,a.id,home.id)
    const venue=camp&&atVenue(c,a.id,camp.id)
    const days = [2, 3, 4, 5].includes(n.duration) ? n.duration : 2;
    if (
      n.trip &&
      !n.campBack &&
      hour === 10 &&
      day >= n.nextCamp &&
      base && venue
    ) {
      const conflict = Array.from({ length: days }, (_, i) => day + i)
        .flatMap((d) => agenda(base.s, c.db, d))
        .some(
          (e) =>
            ['school', 'shift'].includes(e.kind) &&
            e.start < (day + days - 1) * 1440 + 960 &&
            (e.end || e.start) > now,
        );
      const ids = a.memberIds.filter((id) => {
        const p = s.people[id];
        return (
          p.location.kind === 'lot' &&
          p.location.lotId === a.homeLotId &&
          !p.queue.some((q) => q.source !== 'autonomy')
        );
      });
      if (!conflict && ids.length === a.memberIds.length && t.site !== a.homeLotId) {
        const beds = Object.values(s.lots[t.site].objects).filter((o) => o.defId.startsWith('bed')).length;
        const short = Math.max(0, ids.length - beds - (n.tents || 0) * 2);
        if (short * 500 > a.funds || Math.ceil(short / 2) * 1000 > a.funds || !c.sim.excursion(base.s,ids,t.site).ok) {
          n.nextCamp = day + 1;
          log(s, a.id, a.name, '⏳ ⛺ · $' + Math.ceil(short / 2) * 10);
          continue;
        }
        n.hired = Math.ceil(short / 2);
        if (short) pay(c, a.id, -n.hired * 10, 'Tent hire');
        n.campBack = day + days - 1;
        n.nextCamp = day + 7;
      } else {
        n.nextCamp = day + 1;
        log(s, a.id, a.name, '⏳ 10:00');
      }
    }
    if (n.campBack && hour === 11 && venue && a.memberIds.some(id=>s.people[id]?.location.lotId===t.site)) {
      const guest = s.people[t.campGuest];
      if (
        guest &&
        localOrGuest(s,guest) && guest.location.lotId!==t.site && !isVisitPending(s, guest.id)
      )
        scheduleVisit(venue.s, guest.id, now + 2, 'camp:' + day + ':' + guest.id, {
          lotId: t.site,
          invitedBy: a.memberIds[0],
          curfew: now + 600,
        });
    }
    if (
      n.campBack &&
      venue &&
      (hour === (n.slot12 || 12) || hour === (n.slot18 || 18))
    ) {
      const key = t['program' + (hour < 16 ? 12 : 18)];
      const guide = t['camp' + (key === 'bow' ? 127993 : key === 'fire' ? 128293 : 127858)] || t.guide;
      const team = [...new Set([...a.memberIds, t.campGuest])]
        .map((id) => s.people[id])
        .filter(
          (p) =>
            p &&
            p.lifeStage !== 'baby' &&
            p.location.kind === 'lot' &&
            p.location.lotId === t.site &&
            !p.queue.some(q=>q.source!=='autonomy'),
        );
      team.sort((p, q) => Number(q.id === guide) - Number(p.id === guide));
      if (team.length && ['bow', 'fire', 'songs', 'toast', 'story'].includes(key)) {
        const r = task(
          venue,
          team,
          'outing.square',
          key === 'fire' ? 69 : key === 'bow' ? 55 : key === 'story' ? 42 : key === 'toast' ? 5 : 35,
          40,
          undefined,
          key,
        );
        if (!r.ok) log(s, a.id, a.name, r.reason);
      }
    }
    if (
      n.campBack &&
      (day > n.campBack || (day === n.campBack && hour >= 16)) &&
      venue && a.homeLotId
    ) {
      if (a.memberIds.every(id=>s.people[id]?.location.lotId===a.homeLotId&&s.people[id].location.kind==='lot') ||
        c.sim.excursion(venue.s,a.memberIds, a.homeLotId).ok) {
        n.campBack = 0;
        n.hired = 0;
      }
    }
    if (hour === 12 && !n.pause)
      for (const { k, a: pack } of packs(h))
        if (pack.type === 'rule' && enabled(h, pack.name))
          for (const id of a.memberIds) {
            const p = s.people[id];
            p.needs.energy = clamp(p.needs.energy + 1 + pack.level);
          }
  }
  for (const p of Object.values(s.people)) {
    const h = x.books[p.householdId],
      u = x.books[p.id];
    if (!u || !h) continue;
    if (u.n.fame >= 2 && !u.n.privacy && hour === 18) {
      p.needs.social = clamp(p.needs.social + 10);
      p.needs.fun = clamp(p.needs.fun - 4);
      log(s, p.householdId, p.firstName, '📢 ★ ' + u.n.fame);
    }
    if (u.n.nightmare > 0 && hour === 3) {
      p.needs.energy = clamp(p.needs.energy - 8);
      u.n.nightmare--;
    }
    if (hour === 2 && h.n.haunt && h.n.magic && u.t.form !== 'ghost')
      p.needs.energy = clamp(p.needs.energy - 10);
    for (const [j, slot] of slots.entries())
      if (u.t['job' + j]) {
        if (slot[0] === hour) shiftStart(c, p, u, j, day);
        if (slot[0] + 3 === hour) wage(c, p, u, j, day);
      }
    if (h.n.magic && forms.includes(u.t.form)) {
      const drain =
        u.t.form === 'vampire' && hour > 6 && hour < 19
          ? u.n.shade
            ? 2
            : 7
          : u.t.form === 'mermaid' && p.outfits.current.category === 'swim'
            ? -10
            : 2;
      u.n.power = clamp((u.n.power ?? 100) - drain);
      if (hour === 7 && u.t.familiar) {
        add(u, 'leaves');
        const house = s.lots[s.households[p.householdId].homeLotId || ''];
        const bed = Object.values(house?.objects || {}).find((o) => o.garden?.crop && o.garden.water < 0.6);
        if (bed?.garden) bed.garden.water = 1;
      }
      if (isAdult(p) && ['wolf', 'vampire'].includes(u.t.form) && (hour >= 20 || hour < 5) && u.n.power > 0)
        p.needs.energy = clamp(p.needs.energy + 3);
      if (u.t.form === 'fairy' && hour === 8) u.n.power = clamp(u.n.power + 30);
      if (!u.n.power) p.needs.fun = clamp(p.needs.fun - 5);
    }
    if (u.n.recovery > now && hour === 12) p.needs.energy = clamp(p.needs.energy - 5);
    if (u.n.grief && hour === 12) p.needs.social = clamp(p.needs.social - 4);
    const l = p.location;
    if (l.kind === 'lot' && h.n.chapter23) {
      const outside = !s.lots[l.lotId]?.floors[cell(l)],
        room =
          !outside && Object.keys(h.n).some((k) => k.startsWith('zone.'))
            ? cafeRooms(s.lots[l.lotId]).find(
                (r) => r.level === l.level && r.tiles.some((t) => cell(t, l.level) === cell(l)),
              )
            : undefined,
        temp = outside ? climate(s)[0] : (room && h.n['zone.' + roomCode(room)]) || h.n.heat || 19;
      const cold = temp < 4 && !u.n.warm,
        hot = temp > 30 && p.outfits.current.category !== 'swim';
      u.n.exposure = clamp((u.n.exposure || 0) + (hot || cold ? 18 : -20));
      if (u.n.exposure > 50) p.needs.energy = clamp(p.needs.energy - 8);
    }
    const risk = s.activeHouseholdId === p.householdId ? h.n.stress : !h.n.safe && h.n.risk;
    if (risk && isAdult(p) && p.needs.fun < 3 && p.needs.energy < 3 && hour === 22) accident(c, p);
  }
}
export function squareEvent(c: LifeContext, e: GameEvent) {
  const { s } = c,
    x = s.journal?.square;
  if (!x) return;
  const now = s.clock.minutes,
    day = Math.floor(now / 1440);
  if (e.type === 'tick') {
    // Defer removal until the interaction and its queue have finished updating.
    if (x.books.town?.n.accident) {
      delete x.books.town.n.accident;
      for (const p of Object.values(s.people)) {
        const entry = x.books[p.id];
        if (!entry?.n.accident) continue;
        delete entry.n.accident;
        if (isAdult(p)) accident(c, p);
      }
    }
    if (e.minutes % 5 === 0) householdTick(c, now);
    if (e.minutes % 60 !== 0) return;
    const state = book(x, 'town');
    if (state.n.tick === now) return;
    state.n.tick = now;
    if (now % 1440 === 0) daily(c, day);
    hour(c, day, Math.floor(now / 60) % 24);
    return;
  }
  if (e.type === 'lot.changed' && s.lots[e.lotId]) {
    if (['walls', 'floors', 'all'].includes(e.what)) syncUnits(s, s.lots[e.lotId]);
    const a = book(x, e.lotId);
    const rev = add(a, 'revision');
    const author = s.people[c.builder || ''];
    if (c.builder || s.households[s.activeHouseholdId].homeLotId === e.lotId) {
      a.t['change.' + rev] = [
        '#' + rev,
        'D' + (day + 1),
        author?.firstName || s.households[s.activeHouseholdId].name,
        e.what,
      ].join(' · ');
      delete a.t['change.' + (rev - 24)];
    }
    const h = x.books[s.activeHouseholdId];
    if ((h?.t.promise || h?.t.last) && e.lotId === h.t.house) {
      const builder = s.people[c.builder || ''];
      log(
        s,
        s.activeHouseholdId,
        builder?.firstName || s.households[s.activeHouseholdId].name,
        s.lots[e.lotId].name + ' · ' + e.what,
      );
    }
  }
  if (e.type === 'travel' && e.what === 'arrived') {
    const h = x.books[s.activeHouseholdId];
    if (h?.n.chapter6)
      h.t.route = [...(h.t.route || '').split(' → ').filter(Boolean).slice(-4), s.lots[e.lotId].name]
        .join(' → ')
        .slice(-300);
  }
  if (e.type === 'family' && e.what === 'passedAway' && e.householdId && s.households[e.householdId]) {
    const hh = s.households[e.householdId],
      h = book(x, hh.id);
    for (const id of e.personIds) {
      const b = x.books[id];
      if (b) {
        const target = s.people[b.t.beneficiary],
          amount = Math.floor(
            (hh.funds * ([10, 25, 50, 75, 100].includes(b.n.share) ? b.n.share : 25)) / 10000,
          );
        const gift = hh.inventory.findIndex((z) => z.object.id === b.t.bequest);
        if (target && target.householdId !== hh.id && gift >= 0) {
          const [asset] = hh.inventory.splice(gift, 1);
          asset.object.ownerHouseholdId = target.householdId;
          s.households[target.householdId].inventory.push(asset);
        }
        if (target && amount && target.householdId !== hh.id && pay(c, hh.id, -amount, 'Will'))
          pay(c, target.householdId, amount, 'Inheritance');
        for (let i = 0; i < 5; i++) if (b.n['goal' + i]) delete b.t['goal' + i];
        x.books['late.' + id] = b;
        delete x.books[id];
      }
      if (h.t.leader === id)
        h.t.leader =
          hh.memberIds.includes(h.t.heir) && isAdult(s.people[h.t.heir])
            ? h.t.heir
            : hh.memberIds.find((k) => isAdult(s.people[k])) || '';
      for (const shop of s.journal!.arc.cafes[hh.id] || [])
        if (shop.manager === id) shop.manager = h.t.leader || undefined;
    }
    for (const [i, id] of hh.memberIds.entries()) book(x, id).n.grief = 2 + (i % 4);
    const guardian =
      hh.memberIds.includes(h.t.guard) && isAdult(s.people[h.t.guard])
        ? s.people[h.t.guard]
        : hh.memberIds.map((id) => s.people[id]).find(isAdult);
    if (guardian && guardian.householdId === hh.id && isAdult(guardian))
      for (const pet of year(s, hh.id).pets) pet.owner = guardian.id;
  }
  if (!('personId' in e) || !s.people[e.personId]) return;
  const p = s.people[e.personId];
  if (e.type === 'action.finished' && e.result === 'done' && e.interactionId.startsWith('practice.')) {
    const station = stations.find((a) => e.interactionId === 'practice.' + a.id);
    if (station) {
      const hh = book(x, p.householdId);
      add(book(x, p.id), station.skill);
      if (station.id === 'laundry' && hh.n.laundry && !hh.n.wet) {
        hh.n.wet = hh.n.laundry;
        hh.n.laundry = 0;
        add(hh, 'water', 45);
      }
      if (station.id === 'studio') add(hh, station.skill);
      log(s, p.householdId, p.firstName, station.action);
    }
  }
  if (
    e.type === 'action.finished' &&
    e.result === 'done' &&
    /music|stereo|dance|party|piano|guitar|practice.dj|TV|radio/i.test(e.interactionId)
  )
    noise(s, p);
  const h = x.books[p.householdId];
  if (!h) return;
  if (e.type === 'person.added' && h.n.magic && p.lifeStage === 'baby') {
    const ancestor = p.parentIds?.find((id) => x.books[id]?.t.form);
    if (ancestor) {
      const b = book(x, p.id);
      b.t.form = x.books[ancestor].t.form;
      b.t.ancestor = s.people[ancestor].firstName;
      b.n.power = 100;
    }
  }
  if (e.type === 'person.changed' && e.what === 'outfit') {
    const b = book(x, p.id),
      key = p.outfits.current.category + '.' + p.outfits.current.index;
    if (b.t.worn !== key) add(h, 'laundry');
    b.t.worn = key;
  }
  if (e.type === 'career' && e.what === 'paid') add(book(x, p.id), 'experience');
  if (e.type === 'action.finished' && e.result === 'done') {
    const k = e.interactionId;
    if (/shower|bath|wash|flush/i.test(k)) add(h, 'water', /bath/i.test(k) ? 75 : 12);
    if (h.n.hazard && !h.n.fire && /cook|bake/i.test(k)) {
      const target = Object.values(s.lots[s.activeLotId].objects).find((o) => /stove|oven/.test(o.defId));
      if (
        target &&
        add(h, 'cooks') >=
          Math.max(
            2,
            9 -
              Math.floor(4 * target.condition.dirt + 4 * (target.condition.wear || 0)) +
              (h.n['upgrade.' + target.id] ? 4 : 0),
          )
      ) {
        h.n.cooks = 0;
        h.n.burn = 0;
        for (const k of Object.keys(h.n)) if (k.startsWith('char.')) delete h.n[k];
        h.t.kitchen = s.activeLotId;
        h.t.fire = target.id;
        h.n.fire = now;
        note(c, '🔥 ' + s.lots[s.activeLotId].name, p.id);
      }
    }
    if (
      isAdult(p) &&
      p.needs.energy < 5 &&
      ((h.n.swim && /swim/i.test(k)) || (h.n.shock && /repair/i.test(k)))
    ) {
      book(x, p.id).t.cause = /swim/i.test(k) ? '🌊' : '⚡';
      book(x, p.id).n.accident = 1;
      book(x, 'town').n.accident = 1;
    }
  }
}
