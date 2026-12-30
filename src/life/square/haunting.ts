import type { WorldState, Person } from '../../core/types';
import { familyCircle, type Kin } from '../history';
import { addMemory } from '../../sim/relationships';
import { exportAppearance } from '../../characters/creator';
import { currentOutfit } from '../../characters/outfits';
import { isAdult } from '../../core/relations';
import { fail, ok, type LifeContext } from '../shared';
import { type Entry, type View, add, book, log, pay, clamp, bond } from './model';
import { cityOf } from '../../world/city/blocks';
import {
  echoOf,
  appear,
  positionOfEcho,
  travelling,
  directEcho,
  type Manifestation,
} from '../../world/city/spirits';

export function keepPortrait(s: WorldState, p: Person) {
  if (!s.journal) return;
  const b = book(s.journal.square, p.id);
  const stage = currentOutfit(p);
  const outfits = {
    ...p.outfits,
    outfits: { ...p.outfits.outfits },
    current: { ...p.outfits.current, index: 0 },
  };
  for (const k of Object.keys(outfits.outfits) as (keyof typeof outfits.outfits)[])
    outfits.outfits[k] = [stage];
  const clothes = JSON.stringify(
    JSON.parse(exportAppearance({ appearance: p.appearance, outfits }, { name: '✧' })),
  );
  if (clothes.length <= 32768) b.t.echoLook = clothes;
  b.t.echoHouse = p.householdId;
  b.t.echoLot = s.households[p.householdId]?.homeLotId || '';
  b.t.echoStage = p.lifeStage;
  const skill = Object.entries(p.skills)
    .filter(([, v]) => v.xp > 0)
    .sort((a, b) => b[1].xp - a[1].xp)[0];
  if (skill) {
    b.t.echoSkill = skill[0];
    b.n.echoLevel = skill[1].level;
  }
  b.t.echoCause = b.t.cause || '☾';
}
export function ghosts(s: WorldState, p: Person) {
  const x = s.journal!.square;
  const family = new Set(familyCircle(s, p.id).map((a) => a.id));
  return s.journal!.kin.filter(
    (a) =>
      a.died !== undefined &&
      !s.people[a.id] &&
      (x.books['late.' + a.id]?.t.echoHouse === p.householdId ||
        family.has(a.id) ||
        p.memories.some((m) => m.withId === a.id && m.kind === 'passedAway')),
  );
}
const returned = (s: WorldState, id: string) =>
  Object.keys(s.households).some((h) => s.journal?.square.books[h]?.n['return.' + id]) ||
  s.journal?.square.books['late.' + id]?.t.reborn;
const actor = (s: WorldState, id: string) => s.journal!.kin.find((q) => q.id === id && q.died !== undefined);
const relics = (s: WorldState, id: string) =>
  s.journal!.heirlooms.filter((q) => q.history.some((a) => a.personId === id));
function tangible(s: WorldState, id: string, lot: string) {
  const where = s.lots[lot],
    key = relics(s, id).find((u) => where?.objects[u.objectId]);
  if (key) return where.objects[key.objectId];
  const late = s.journal!.square.books['late.' + id];
  if (late?.t.anchor && where?.objects[late.t.anchor]) return where.objects[late.t.anchor];
}
const spellName = (cause: string) =>
  cause === '⚡'
    ? 'Laga och tänd|Mend and light'
    : cause === '🌊'
      ? 'Sommarregn|Summer rain'
      : cause === '🔥'
        ? 'Brandskydd|Fire protection'
        : 'Ge sinnesro|Bring peace';
const source = (e: Entry | undefined) => e?.t.echoCause || e?.t.cause || '☾';
function ward(c: LifeContext, lot: string, cause: string, owner: string) {
  const s = c.s,
    x = s.journal!.square,
    site = s.lots[lot];
  if (!site) return;
  const land = book(x, lot);
  if (cause === '⚡') {
    for (const a of Object.values(site.objects))
      if (a.condition.wear || a.condition.broken) {
        a.condition.wear = 0;
        a.condition.broken = false;
        c.events.emit({ type: 'object.changed', objectId: a.id, lotId: lot, what: 'condition' });
      }
  } else if (cause === '🌊') {
    for (const a of Object.values(site.objects))
      if (a.garden) {
        a.garden.water = 1;
        a.garden.weeds = 0;
      }
  } else if (cause === '🔥') {
    land.n.wardUntil = Math.ceil(s.clock.minutes) + 1440;
  }
  const residents = Object.values(s.people).filter(
    (q) => q.location.kind === 'lot' && q.location.lotId === lot,
  );
  for (const q of residents) {
    const b = book(x, q.id);
    if (cause === '☾' || q.householdId === owner) b.n.grief = b.n.nightmare = 0;
    q.needs.fun = clamp(q.needs.fun + 12);
  }
}
function shelter(s: WorldState, hh: string, late: Kin, auto = false, where?: string) {
  const home = s.households[hh];
  const lot = s.lots[where || home?.homeLotId || ''];
  if (
    !lot ||
    returned(s, late.id) ||
    Object.values(s.journal!.square.echoes || {}).some((e) => e.id === late.id && e.owner !== hh)
  )
    return;
  const binding = tangible(s, late.id, lot.id);
  return appear(
    s,
    late.id,
    hh,
    lot.id,
    (binding?.x ?? lot.entry.x) + 0.5,
    (binding?.z ?? lot.entry.z) + 0.5,
    binding?.level ?? 0,
    auto,
  );
}
function depart(s: WorldState, owner: string) {
  const x = s.journal!.square;
  const a = x.echoes?.[owner];
  if (a) {
    book(x, 'late.' + a.id).n.charge = Math.floor(a.charge);
    book(x, 'late.' + a.id).n.departedAt = Math.ceil(s.clock.minutes);
    delete x.echoes![owner];
  }
}
function charge(s: WorldState, a: Manifestation, cost: number) {
  if (a.charge < cost || a.spell > 0 || travelling(a)) return false;
  a.charge -= cost;
  a.spell = 14;
  return true;
}
function nearGhost(s: WorldState, a: Manifestation, p: Person, r = 3.25) {
  const q = positionOfEcho(a),
    t = p.location,
    where = cityOf(s).plots.get(a.lot);
  return (
    !!where &&
    !travelling(a) &&
    t.kind === 'lot' &&
    a.lot === t.lotId &&
    a.level === t.level &&
    Math.hypot(q.x - where.x - t.x, q.z - where.z - t.z) < r
  );
}
export function echoControl(c: LifeContext, p: Person, key: string, value: string) {
  const { s } = c,
    a = echoOf(s, p.householdId);
  if (!a || !actor(s, a.id) || !isAdult(p) || a.pilot !== p.id) return fail('Choose an available option.');
  const kin = actor(s, a.id)!,
    late = book(s.journal!.square, 'late.' + a.id);
  if (key === 'drift') {
    const [where, x, z, level] = value.split(',');
    if (!s.lots[where] || !directEcho(s, a, where, +x, +z, +level))
      return fail('Choose an available destination.');
    return ok;
  }
  if (key === 'release') {
    delete a.pilot;
    return ok;
  }
  if (key === 'recall') {
    if (
      p.location.kind !== 'lot' ||
      !directEcho(s, a, p.location.lotId, p.location.x, p.location.z, p.location.level)
    )
      return fail('Someone is busy or away.');
    return ok;
  }
  if (key === 'help') {
    if (!charge(s, a, 20)) return fail('Wait for a little more energy.');
    const cause = source(late);
    a.kind = cause === '🌊' ? 'garden' : cause === '⚡' ? 'spark' : 'ward';
    ward(c, a.lot, cause, p.householdId);
    add(late, 'blessings');
    log(s, p.householdId, kin.name, cause + ' · ' + s.lots[a.lot].name);
    return ok;
  }
  if (key === 'teach') {
    const q = s.people[value];
    if (!q || !nearGhost(s, a, q) || !['child', 'teen', 'youngAdult', 'adult', 'elder'].includes(q.lifeStage))
      return fail('Come a little closer first.');
    if (!charge(s, a, 15)) return fail('Wait for a little more energy.');
    const skill = c.db.skills[late.t.echoSkill];
    if (skill) c.sim.practice(q, skill.id, 25 + 5 * (late.n.echoLevel || 1));
    else q.needs.social = clamp(q.needs.social + 18);
    a.kind = 'guide';
    const text = kin.name + ' · ' + (skill?.name || kin.memories.at(-1)?.text || '✧');
    addMemory(s, q, { kind: 'other', importance: 2, text: text.slice(0, 320) });
    log(s, p.householdId, q.firstName, text);
    return ok;
  }
  return fail('Choose an available option.');
}
export function echoPulse(c: LifeContext) {
  const { s } = c,
    x = s.journal!.square,
    now = s.clock.minutes;
  if (now % 1440 === 1320 || now % 1440 === 120) {
    for (const home of Object.values(s.households)) {
      const h = x.books[home.id];
      if (
        !h?.n.magic ||
        !h.n.haunt ||
        !home.homeLotId ||
        x.books[home.homeLotId]?.n.cleansed > Math.floor(now / 1440) ||
        x.echoes?.[home.id]
      )
        continue;
      const host = home.memberIds.map((id) => s.people[id]).find((p) => p && isAdult(p));
      const dead = host && ghosts(s, host).filter((q) => !returned(s, q.id));
      if (!dead?.length) continue;
      const kin = dead[Math.floor(now / 1440) % dead.length];
      if (shelter(s, home.id, kin, true)) log(s, home.id, kin.name, '☾ ' + s.lots[home.homeLotId].name);
    }
  }
  for (const a of Object.values(x.echoes || {})) {
    const home = s.households[a.owner],
      h = x.books[a.owner];
    if (
      !home ||
      !home.memberIds.length ||
      !s.lots[a.to] ||
      !s.lots[a.lot] ||
      returned(s, a.id) ||
      !actor(s, a.id)
    ) {
      depart(s, a.owner);
      continue;
    }
    if (!h?.n.magic) continue;
    if (a.pilot && (!home.memberIds.includes(a.pilot) || !s.people[a.pilot])) delete a.pilot;
    if (a.spontaneous && !a.pilot && (!h.n.haunt || (now % 1440 >= 360 && now % 1440 < 1320))) {
      depart(s, a.owner);
      continue;
    }
    if (a.spell > 0) a.spell = Math.max(0, a.spell - 0.25);
    if (travelling(a)) {
      a.elapsed = Math.min(a.steps.at(-1)!.at, a.elapsed + 0.25);
      if (!travelling(a)) {
        a.lot = a.to;
        const town = book(x, 'late.' + a.id);
        if (town.t.lastVisit !== a.lot) {
          add(town, 'visits');
          town.t.lastVisit = a.lot;
        }
      }
      continue;
    }
    if (now % 5 === 0) a.charge = Math.min(100, a.charge + (now % 1440 < 360 || now % 1440 >= 1200 ? 3 : 1));
    if (a.pilot || now % 30 !== 0) continue;
    const family = home.memberIds
      .map((id) => s.people[id])
      .filter((q) => q?.location.kind === 'lot' && q.location.lotId === a.lot);
    const target = family[Math.floor(now / 30) % family.length]?.location;
    const item = tangible(s, a.id, a.lot);
    if (item && now % 60 === 0) directEcho(s, a, a.lot, item.x + 0.5, item.z + 0.5, item.level);
    else if (target?.kind === 'lot') directEcho(s, a, a.lot, target.x, target.z, target.level);
    else {
      const lot = s.lots[a.lot];
      directEcho(s, a, a.lot, lot.width / 2, lot.depth / 2, 0);
    }
    if (now % 60 === 0) {
      a.kind = 'memory';
      a.spell = 9;
    }
  }
}

function memoryTrip(v: View, late: Kin, target: Entry) {
  const { x, s, p, u, act, show, work, home, lot, adult } = v;
  const id = late.id,
    goals = Object.entries(target.t)
      .filter(([k]) => /^goal[0-4]$/.test(k))
      .sort();
  const count = Math.max(1, goals.length);
  const done = Math.min(count, target.n.fulfilled || u.n.soul || 0);
  const goal = goals[done]?.[1];
  const saved = target.t.echoSkill;
  const objects = relics(s, id);
  const item = tangible(s, id, lot.id);
  const finish = (why: string) => {
    const text = late.name + ' · ' + (goal || '✧') + ' · ' + why;
    target.n.fulfilled = u.n.soul = done + 1;
    target.t['answered.' + done] = p.id;
    addMemory(s, p, { kind: 'other', importance: 3, text: text.slice(0, 320) });
    log(s, home.id, p.firstName, '✧ ' + text);
    add(v.h, 'unity');
  };
  show(late.name + ' · ' + done + '/' + count);
  for (const keeper of objects) show('⌂ ' + keeper.name + ' · ' + keeper.story);
  if (done < count) {
    if (goal) show('□ ' + goal);
    const clue = goal || late.memories.at(-1)?.text;
    const ghost = echoOf(s);
    const blessing = ghost?.id === id && !travelling(ghost) && ghost.lot === lot.id;
    const last = target.t.echoLot,
      here = last === lot.id || !last || !s.lots[last];
    const path = here || !!item || blessing || !goal;
    if (!path) show('⌂ ' + s.lots[last].name);
    work(
      'journey',
      goal || 'Minnesvandring|Memory walk',
      69,
      (c) => {
        finish(item ? objects.find((z) => z.objectId === item.id)?.name || lot.name : lot.name);
        if (saved && v.db.skills[saved]) c.sim.practice(p, saved, 35);
      },
      {
        binding: id + '.' + done,
        goal: item ? { x: item.x, z: item.z + 1, level: item.level } : undefined,
        minutes: 25,
        why: !path
          ? 'Besök hemmet, ta med ett arvegods eller kalla fram anden.|Visit the home, bring an heirloom or call the spirit.'
          : '',
      },
    );
    if (blessing)
      work(
        'togetherBeyond',
        'Slutför med anden|Complete with the spirit',
        88,
        () => {
          const a = echoOf(s);
          if (!a || a.id !== id || a.lot !== lot.id || !charge(s, a, 15))
            return fail('Choose an available option.');
          a.kind = 'memory';
          finish(late.name);
        },
        { binding: id + '.' + done, minutes: 18, why: ghost.charge < 15 || ghost.spell > 0 ? '✦ 15' : '' },
      );
    if (clue) show('✧ ' + clue);
    return;
  }
  if (adult) {
    act('chooseBirth', u.n.rebornBoy ? 'Pojke|Boy' : 'Flicka|Girl', () => {
      u.n.rebornBoy = +!u.n.rebornBoy;
    });
    act(
      'reborn',
      'Återfödelse|Rebirth',
      (c, val) => {
        if (returned(s, id) || !val.trim()) return fail('Choose an available option.');
        const a = c.sim.welcomeBaby(p.id, val, u.n.rebornBoy ? 'boy' : 'girl');
        if (!a.ok) return fail(a.reason);
        const born = book(x, a.personId);
        born.t.past = late.name;
        born.t.origin = id;
        const token = goals[0]?.[1] || objects[0]?.name || late.memories.at(-1)?.text;
        addMemory(s, s.people[a.personId], {
          kind: 'other',
          importance: 2,
          text: ('✧ ' + late.name + (token ? ' · ' + token : '')).slice(0, 320),
        });
        v.h.n['return.' + id] = 1;
        target.t.reborn = a.personId;
        for (const echo of Object.values(x.echoes || {})) if (echo.id === id) depart(s, echo.owner);
        delete u.t.soul;
      },
      { input: 'Namn|Name' },
    );
    act('releaseSoul', 'Låt anden gå till ro|Let the spirit rest', () => {
      target.t.reborn = 'rest';
      for (const echo of Object.values(x.echoes || {})) if (echo.id === id) depart(s, echo.owner);
      delete u.t.soul;
      addMemory(s, p, { kind: 'other', importance: 3, text: '☾ ' + late.name });
      for (const q of v.family) book(x, q.id).n.grief = 0;
    });
  }
}
export function otherSide(v: View) {
  const { s, p, x, u, h, lot, home, now, adult, show, act, work, people, train, day } = v;
  const available = ghosts(s, p).filter((k) => !returned(s, k.id));
  const opts = available.map((q) => [q.id, q.name] as [string, string]);
  if (v.step === 52) {
    if (!available.length) {
      show('Inga oavslutade berättelser i släkten.|No unfinished family stories.');
      return;
    }
    act(
      'soul',
      'Själsresa|Soul journey',
      (_, id) => {
        u.t.soul = id;
        u.n.soul = x.books['late.' + id]?.n.fulfilled || 0;
      },
      { options: opts },
    );
    const kin = available.find((k) => k.id === u.t.soul);
    if (kin) memoryTrip(v, kin, book(x, 'late.' + kin.id));
    return;
  }
  if (!adult) return;
  const echo = echoOf(s),
    pilot = echo?.pilot === p.id;
  if (available.length)
    act(
      'spirit',
      'Låna ett släktspökes gestalt|Channel an ancestor',
      (_, id) => {
        u.t.form = 'ghost';
        u.t.spirit = id;
        u.n.power = 100;
      },
      { options: opts },
    );
  if (u.t.form === 'ghost' && u.t.spirit && !returned(s, u.t.spirit)) {
    const late = x.books['late.' + u.t.spirit],
      cause = source(late);
    show('✧ ' + (actor(s, u.t.spirit)?.name || '') + ' ' + cause);
    work(
      'ward',
      spellName(cause),
      44,
      (c) => {
        ward(c, lot.id, cause, home.id);
        u.n.power -= 25;
      },
      { why: u.n.power < 25 ? '✦ 25' : '' },
    );
  }
  if (echo) {
    const shade = actor(s, echo.id),
      last = x.books['late.' + echo.id],
      target = s.lots[echo.to];
    show(
      (shade?.name || '✧') +
        ' · ' +
        source(last) +
        ' · ' +
        echo.charge +
        '% · ' +
        (travelling(echo) ? '→ ' : '⌂ ') +
        (target?.name || '…'),
    );
    if (!pilot)
      act('controlEcho', 'Styr släktspöket|Play as the spirit', () => {
        echo.pilot = p.id;
        echo.spontaneous = false;
        echo.run++;
      });
    else {
      act('release', 'Styr din person|Return to your character', () => {
        delete echo.pilot;
      });
      act(
        'visitBeyond',
        'Besök en plats|Visit a place',
        (_, id) => {
          const place = s.lots[id],
            item = tangible(s, echo.id, id);
          const target = item || place.entry;
          if (!directEcho(s, echo, id, target.x + 0.5, target.z + 0.5, target.level))
            return fail('Choose an available destination.');
        },
        {
          options: Object.values(s.lots)
            .filter((q) => q.built && q.id !== echo.lot)
            .map((q) => [q.id, q.name]),
          why: travelling(echo) ? '⏳' : '',
        },
      );
      const need = travelling(echo) || echo.spell > 0 ? '⏳' : '';
      act('help', spellName(source(last)), (c) => echoControl(c, p, 'help', ''), {
        why: need || (echo.charge < 20 ? '✦ 20' : ''),
      });
      act('teach', 'Dela en livserfarenhet|Share a life skill', (c, id) => echoControl(c, p, 'teach', id), {
        options: people(
          Object.values(s.people).filter(
            (q) => nearGhost(s, echo, q) && !['baby', 'toddler'].includes(q.lifeStage),
          ),
        ),
        why: need || (echo.charge < 15 ? '✦ 15' : ''),
      });
      act('recall', 'Kom till mig|Come to me', (c) => echoControl(c, p, 'recall', ''), {
        why: travelling(echo) ? '⏳' : '',
      });
    }
    act('departEcho', 'Avsluta besöket|End visit', () => depart(s, home.id));
  } else if (available.length) {
    act(
      'summon',
      'Kalla fram och styr|Summon and play',
      (_, id) => {
        const kin = available.find((q) => q.id === id)!;
        const a = shelter(s, home.id, kin);
        if (!a) return fail('Choose an available option.');
        const last = x.books['late.' + id];
        a.charge = Math.min(
          100,
          (last?.n.charge ?? 100) + Math.max(0, Math.floor((now - (last?.n.departedAt ?? now)) / 5)),
        );
        a.pilot = p.id;
      },
      { options: opts },
    );
  }
  act('haunt', h.n.haunt ? 'Stäng av hemsökelsen|End haunting' : 'Hemsökt hus|Haunted house', () => {
    h.n.haunt = +!h.n.haunt;
    if (!h.n.haunt && echo?.spontaneous) depart(s, home.id);
  });
  if (h.n.haunt && lot.id === home.homeLotId) {
    const members = v.local.filter((q) => q !== p && isAdult(q));
    work(
      'seance',
      'Seans|Séance',
      69,
      (c) => {
        h.n.haunt = 0;
        if (echo?.spontaneous) depart(s, home.id);
        for (const q of [p, ...members]) book(x, q.id).n.grief = 0;
        if (h.n.paidSeance !== day + 1) {
          pay(c, home.id, 55, 'Séance');
          h.n.paidSeance = day + 1;
        }
        train('lore');
      },
      { group: members },
    );
  }
  const clients = v.neighbors.filter(
    (a) => a.homeLotId && s.lots[a.homeLotId]?.built && a.homeLotId !== home.homeLotId,
  );
  const ticket = s.lots[u.t.medium];
  if (!ticket) {
    act(
      'medium',
      'Ta uppdrag som medium|Take a medium job',
      (_, val) => {
        const target = s.lots[val];
        u.t.medium = val;
        u.n.traces = 0;
        const choices = Object.values(target.objects)
          .filter((o) => !o.defId.includes('tree'))
          .sort((a, b) => a.id.localeCompare(b.id));
        for (let i = 0; i < 3; i++) u.t['trace.' + i] = choices[(day + i * 7) % choices.length]?.id || '';
      },
      {
        options: clients.map((a) => [a.homeLotId!, a.name + ' · ' + s.lots[a.homeLotId!].name]),
        why: u.n.lastMedium === day + 1 ? '✓' : '',
      },
    );
  } else {
    const phase = u.n.traces || 0;
    show('☾ ' + ticket.name + ' · ' + phase + '/3');
    if (lot.id !== ticket.id)
      act('attendHouse', 'Åk till uppdraget|Visit client', (c) => c.sim.travel([p.id], ticket.id));
    else {
      const o = lot.objects[u.t['trace.' + phase]];
      const title = o ? ' · ' + (v.db.objects[o.defId]?.name || '') : '';
      if (phase < 3)
        work(
          'echoTrace',
          [
            'Läs av rummet|Scan room',
            'Sök efter spår|Find the signs',
            'Identifiera föremålet|Identify the source',
          ][phase]
            .split('|')
            .map((z) => z + title)
            .join('|'),
          [43, 17, 37][phase],
          () => {
            add(u, 'traces');
          },
          {
            binding: phase + '.' + lot.id,
            goal: o ? { x: o.x, z: o.z, level: o.level } : lot.entry,
            minutes: 14,
          },
        );
      else
        work(
          'assistHome',
          'Rena huset|Cleanse house',
          69,
          (c) => {
            const dest = clients.find((a) => a.homeLotId === ticket.id);
            if (!dest) return fail('Choose an available destination.');
            train('lore');
            for (const id of dest.memberIds) {
              const q = s.people[id];
              if (q) {
                book(x, q.id).n.nightmare = 0;
                bondIfPresent(p, q, s);
              }
            }
            pay(c, home.id, 75 + Math.min(50, (u.n.lore || 0) * 5), 'Séance');
            book(x, ticket.id).n.cleansed = Math.floor(now / 1440) + 7;
            delete u.t.medium;
            u.n.lastMedium = day + 1;
          },
          { minutes: 25 },
        );
    }
    act('dropCase', 'Avböj uppdraget|Decline job', () => {
      delete u.t.medium;
    });
  }
}
function bondIfPresent(p: Person, q: Person, s: WorldState) {
  if (q.location.kind === 'lot' && p.location.kind === 'lot' && p.location.lotId === q.location.lotId) {
    q.needs.fun = clamp(q.needs.fun + 15);
    bond(s, p, q, 8);
  }
}
