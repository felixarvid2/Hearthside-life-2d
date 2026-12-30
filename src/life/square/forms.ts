import type { WorldState, Person } from '../../core/types';
import { isAdult } from '../../core/relations';
import { formatClock } from '../../core/clock';
import { isSheltered, currentWeather } from '../../sim/weather';
import { daylightRest, nightHours } from '../../sim/nocturne';
import { scheduleVisit, isVisitPending } from '../../sim/visitors';
import { localOrGuest } from '../../sim/city/residents';
import { passageFor } from '../../sim/city/connections';
import { changeForm, forms, formNames, pigments, otherNeeds } from '../../sim/heritage';
import { poolCenter } from '../../world/pools';
import { free } from '../chapter';
import { type LifeContext, fail } from '../shared';
import { type View, type Option, type Entry, add, clamp, log, book, bond } from './model';
import { harvestList, weigh, ingredients } from '../produce';
import { blooms, flowerName } from '../../world/woodland';

const night = (t: number) => t % 1440 >= 1200 || t % 1440 < 360;
const growing = (p: Person) => ['baby', 'toddler', 'child'].includes(p.lifeStage);

function assist(s: WorldState, p: Person, b: Entry) {
  const house = s.lots[s.households[p.householdId]?.homeLotId || ''];
  if (!house || !b.t.familiar) return;
  const o = Object.values(house.objects)
    .filter((o) => o.garden?.crop)
    .sort((a, d) => a.garden!.water - d.garden!.water)[0];
  if (b.n.care === 1) {
    const who = s.households[p.householdId].memberIds
      .map((id) => s.people[id])
      .filter(Boolean)
      .sort((a, z) => a.needs.social - z.needs.social)[0];
    if (who) {
      who.needs.social = clamp(who.needs.social + 16);
      const u = book(s.journal!.square, who.id);
      u.n.nightmare = 0;
      b.t.helped = who.firstName;
    }
  } else if (b.n.care === 2 && o?.garden) {
    o.garden.weeds = 0;
    o.garden.water = 1;
    o.garden.growth = Math.min(o.garden.need, o.garden.growth + 0.15);
    b.t.helped = o.garden.crop || '☘';
  } else {
    add(b, 'leaves');
    if (o?.garden && o.garden.water < 0.6) o.garden.water = 1;
    b.t.helped = '☘ +1';
  }
}
export function formHour(c: LifeContext, p: Person, b: Entry, day: number, hour: number) {
  const { s, db } = c,
    { t, n } = b,
    f = t.form;
  if (!forms.includes(f) || (s.journal?.city?.freeze && p.householdId === s.activeHouseholdId)) return;
  if (hour === 7) assist(s, p, b);
  if (growing(p)) return;
  const a = p.queue[0],
    sleeping = p.location.kind === 'lot' && p.location.posture === 'lying';
  const weather = currentWeather(s),
    outside = p.location.kind === 'lot' ? !isSheltered({ state: s, content: db }, p) : !!passageFor(s, p.id);
  const sky = outside && weather === 'clear' && hour >= 7 && hour < 19;
  const isWet =
    a?.phase === 'perform' &&
    (/^(takeBath|takeShower|swimInPool|relaxInPool)$/.test(a.interactionId) ||
      ['campwade', 'campswim', 'square.spa0', 'square.tub', 'square.dive', 'square.slide'].includes(
        String(a.data.chapter),
      ));
  const dark = night(hour * 60);
  let drain = 2;
  switch (f) {
    case 'wolf': {
      const full = (day - (hour < 6 ? 1 : 0) + 8) % 8 === 5;
      if (!n.controlled && hour === 20 && full && !n.changed) {
        n.autoHowl = n.changed = 1;
        log(s, p.householdId, p.firstName, '☾ → 🐺');
      }
      if (n.autoHowl && !dark) {
        delete n.autoHowl;
        n.changed = 0;
      }
      n.instinct = clamp((n.instinct ?? 100) + (sleeping ? 3 : full && dark ? -8 : n.changed ? -4 : -1));
      if (n.changed && dark && n.instinct > 10) drain = -4;
      if (n.instinct < 20 && !sleeping) p.needs.social = clamp(p.needs.social - 3);
      break;
    }
    case 'vampire':
      n.thirst = clamp(
        (n.thirst ?? 100) - (sleeping ? 1 : sky && !n.shade && !(n.sunUntil > s.clock.minutes) ? 9 : 3),
      );
      if (sky && !n.shade && !(n.sunUntil > s.clock.minutes)) drain = 10;
      else if (dark && n.thirst > 20) drain = -2;
      if (!n.thirst) drain += 5;
      break;
    case 'mermaid':
      n.tide = clamp(
        (n.tide ?? 100) + (isWet ? 100 : outside && weather === 'rain' ? 30 : sleeping ? -1 : sky ? -8 : -3),
      );
      if (isWet) drain = -16;
      if (!n.tide) drain += 4;
      break;
    case 'fairy':
      n.dew = clamp((n.dew ?? 100) + (hour === 8 && outside ? 45 : sleeping ? -1 : -3));
      if (hour === 8) drain = -30;
      if (!n.dew) drain += 3;
      break;
    case 'plant':
      n.nourish = clamp((n.nourish ?? 100) + (sky ? 20 : outside && hour >= 7 && hour < 19 ? 5 : -3));
      if (sky) drain = -6;
      if (!n.nourish) drain += 4;
      break;
  }
  n.power = clamp((n.power ?? 100) - drain);
  if (isAdult(p) && ['wolf', 'vampire'].includes(f) && dark && n.power > 0 && !sleeping)
    p.needs.energy = clamp(p.needs.energy + (nightHours(s, p) !== undefined ? 2 : 1));
  if (!n.power) p.needs.fun = clamp(p.needs.fun - 5);
}

const numbers = (names: readonly string[]): Option[] => names.map((q, i) => [String(i), q]);
export function showForms(v: View) {
  const {
    u: { n, t },
    show,
    act,
    step,
    p,
    work,
  } = v;
  const which = otherNeeds(v.u);
  if (which) show(which[0] + ' ' + which[2] + '%|' + which[1] + ' ' + which[2] + '%');
  if (t.ancestor) {
    const lines: [[string, string, number], [string, string, number]] = [
      [t.ancestor, t.inherited || t.form, n.birthHue ?? 0],
      [t.otherAncestor, t.hiddenForm, n.hiddenHue ?? 0],
    ];
    for (const [name, form, hue] of lines)
      if (name && forms.includes(form)) {
        const a = formNames[forms.indexOf(form)].split('|'),
          b = (pigments[hue] || pigments[0]).split('|');
        show([0, 1].map((i) => '↳ ' + name + ' · ' + a[i] + ' · ' + b[i]).join('|'));
      }
    if (!growing(p))
      for (const [i, [name, form, hue]] of lines.entries())
        if (name && forms.includes(form) && (t.form !== form || n.hue !== hue))
          work('inherit' + i, 'Återta arvet från ' + name + '|Embrace the gift of ' + name, 44, () => {
            changeForm(v.u, form);
            n.hue = hue;
          });
  }
  if (t.form && [53, 54, 55, 57].includes(step)) {
    act(
      'hue',
      'Välj skimmer|Choose glimmer',
      (_, id) => {
        n.hue = +id;
      },
      { options: numbers(pigments) },
    );
    if (t.form === 'alien')
      act(
        'mark',
        'Stjärntecken|Star markings',
        (_, id) => {
          n.mark = +id;
        },
        { options: numbers(['Fregnar|Freckles', 'Halvmåne|Crescent', 'Konstellation|Constellation']) },
      );
  }
}
export function nightCircle(v: View, end = false, startedAt?: number) {
  const {
    s,
    db,
    day,
    now,
    lot,
    train,
    act,
    show,
    work,
    people,
    p,
    u: { n, t },
    x,
    adult,
  } = v;
  if (!['vampire', 'wolf'].includes(t.form)) return;
  if (t.form === 'wolf') {
    show(
      ['🌑', '🌒', '🌓', '🌔', '🌔', '🌕', '🌖', '🌗'][(day - (now % 1440 < 360 ? 1 : 0) + 8) % 8] +
        ' · ' +
        (n.changed ? '🐺' : '☀'),
    );
    act(
      'control',
      n.controlled ? 'Följ fullmånen|Follow the full moon' : 'Välj själv vid fullmåne|Ignore the full moon',
      () => {
        n.controlled = +!n.controlled;
        delete n.autoHowl;
      },
    );
  } else {
    act(
      'mask',
      n.mask ? 'Visa vampyrdrag|Show vampire traits' : 'Dölj vampyrdrag|Hide vampire traits',
      () => {
        n.mask = +!n.mask;
      },
    );
    if (!n.ownsShade && !n.shade)
      act(
        'shade',
        'Köp solskydd|Buy sun protection',
        () => {
          n.ownsShade = n.shade = 1;
        },
        { cost: 15 },
      );
    else
      act(
        'shade',
        n.shade ? 'Ta av solskydd|Remove sun protection' : 'Ta på solskydd|Wear sun protection',
        () => {
          n.ownsShade = 1;
          n.shade = +!n.shade;
        },
      );
  }
  if (!adult) return;
  const rest = nightHours(s, p);
  if (rest) {
    const r = daylightRest(s, db, p, day + (now % 1440 >= 1110 ? 1 : 0), rest);
    show(
      r
        ? '☾ ' + formatClock(r.bed) + ' – ' + formatClock(r.wake)
        : 'Vanlig nattsömn inför dagens tider|Regular sleep to fit today’s commitments',
    );
  }
  const interval = (t: number) => formatClock(t * 60) + ' – ' + formatClock(t * 60 + 450);
  act(
    'rhythm',
    'Sovtid|Sleep schedule',
    (_, id) => {
      n.restHour = +id;
    },
    {
      options: [
        ['0', 'Vanlig nattsömn|Regular sleep'],
        ...[5, 6, 7, 8, 9, 10].map((i) => [String(i), interval(i)] as Option),
      ],
    },
  );
  const pack = Object.values(s.people).filter(
    (q) => q !== p && x.books[q.householdId]?.n.magic && x.books[q.id]?.t.form === t.form && isAdult(q),
  );
  const members = pack.filter((q) => t.clan && x.books[q.id].t.clan === t.clan);
  show('☾ ' + (t.clan || '–') + ' · ' + members.map((q) => q.firstName).join(', '));
  act(
    'clan',
    'Bilda en krets|Form a circle',
    (_, val) => {
      t.clan = val;
    },
    { input: 'Namn|Name' },
  );
  if (!t.clan) return;
  const join = pack.filter((q) => !members.includes(q));
  if (join.length)
    act(
      'join',
      'Bjud in en likasinnad|Invite a kindred spirit',
      (_, id) => {
        book(x, id).t.clan = t.clan;
        bond(s, p, s.people[id], 8);
      },
      { options: people(join) },
    );
  const distant = members.filter(
    (q) => localOrGuest(s, q) && q.location.lotId !== lot.id && !isVisitPending(s, q.id),
  );
  if (distant.length)
    act(
      'summonPack',
      'Kalla hit en medlem|Call a member over',
      (_, id) =>
        scheduleVisit(s, id, now + 4, 'moon:' + id + ':' + now, {
          lotId: lot.id,
          invitedBy: p.id,
          curfew: now + 300,
        }),
      { options: people(distant) },
    );
  const gathering = end || s.journal!.chapters.jobs.some((j) => j.key === 'square.moon' && j.who[0] === p.id);
  const gathered = members.filter((q) => q.location.kind === 'lot' && q.location.lotId === lot.id);
  if (gathered.length)
    work(
      'moon',
      'Månmöte|Moon gathering',
      69,
      (_, __, ___, attended) => {
        for (const q of [...gathered, p]) {
          if (attended && !attended.includes(q.id)) continue;
          const u = book(x, q.id);
          u.n.power = 100;
          if (t.form === 'wolf') u.n.instinct = 100;
          else u.n.thirst = 100;
          q.needs.social = 100;
          bond(s, p, q, 6);
          add(u, 'gatherings');
        }
        train('lore');
      },
      {
        group: gathered,
        why: !night(startedAt ?? now)
          ? '20:00–06:00'
          : !gathering && [p, ...gathered].some((q) => !free(s, q))
            ? 'Vänta tills alla är lediga|Wait for everyone to be free'
            : '',
      },
    );
}
export function waterLife(v: View) {
  const {
    p,
    u: { t, n },
    show,
    act,
    lot,
    now,
  } = v;
  if (t.form === 'fairy') {
    act('fly', n.landed ? 'Flyg lågt|Hover' : 'Vik ihop vingarna|Fold wings', () => {
      n.landed = +!n.landed;
    });
    return;
  }
  if (t.form !== 'mermaid') return;
  const pools = Object.values(lot.pools || {}).filter((o) => o.ladders.length);
  const choices: Option[] = pools.map((a, i) => [
    a.id,
    'Pool ' + (i + 1) + ' · ' + (a.x1 - a.x0 + 1) + '×' + (a.z1 - a.z0 + 1),
  ]);
  const go = (moon: boolean) => (c: LifeContext, id: string) => {
    const pool = pools.find((a) => a.id === id) || pools[0];
    if (!pool) return fail('There is no pool there.');
    return c.sim.queue(p.id, {
      interactionId: 'swimInPool',
      source: 'player',
      target: { kind: 'tile', level: 0, ...poolCenter(pool) },
      data: { poolId: pool.id, moonBath: moon },
    });
  };
  if (n.moonBaths) show('☾ × ' + n.moonBaths);
  const why = choices.length ? '' : 'Besök en pool med stege|Visit a pool with a ladder';
  const options = choices.length > 1 ? choices : undefined;
  act('charge', 'Simma med fenor|Swim with fins', go(false), { why, options });
  act('reef', 'Simma i månsken|Moonlight swim', go(true), {
    options,
    why: why || (!night(now) ? '20:00–06:00' : ''),
  });
}

const recipes = [
  ['Solslöja|Sun veil', 'Dagsljus|Daylight'],
  ['Daggspegel|Dew mirror', 'Torrhet|Dehydration'],
  ['Drömro|Restful dreams', 'Mardrömmar|Nightmares'],
  ['Löplust|Free stride', 'Återhämtning|Recovery'],
  ['Stjärnskott|Star sprout', 'Växtfolk|Plant form'],
  ['Härdglöd|Hearth glow', 'Nedkylning|Chills'],
  ['Flockhjärta|Pack heart', 'Oro|Agitation'],
  ['Minnesros|Memory rose', 'Sorg|Grief'],
];
const named = (title: string, suffix: string) =>
  title
    .split('|')
    .map((t) => t + suffix)
    .join('|');
function takeHerb(h: Entry, i?: number) {
  if (!(h.n.herb > 0)) return false;
  if (i !== undefined && !(h.n['flower.' + i] > 0)) return false;
  const j = i ?? blooms.findIndex((_, j) => h.n['flower.' + j] > 0);
  h.n.herb--;
  if (j >= 0) h.n['flower.' + j]--;
  return true;
}
function draught(v: View, i: number, q: Person) {
  const a = book(v.x, q.id),
    { n } = a;
  if (i === 0) {
    n.sunUntil = v.now + 1440;
  }
  if (i === 1) {
    n.dew = n.tide = n.thirst = q.needs.hygiene = 100;
  }
  if (i === 2) {
    n.nightmare = 0;
    n.dreamUntil = v.now + 1440;
  }
  if (i === 3) {
    n.recovery = Math.max(0, (n.recovery || 0) - 720);
    n.sickPenalty = Math.max(0, (n.sickPenalty || 0) - 1);
  }
  if (i === 4) changeForm(a, 'plant');
  if (i === 5) {
    n.exposure = 0;
    n.hearthUntil = v.now + 720;
  }
  if (i === 6) {
    n.instinct = 100;
    q.needs.social = 100;
  }
  if (i === 7) {
    n.grief = 0;
    q.needs.fun = clamp(q.needs.fun + 20);
  }
  if (i !== 0) n.power = clamp((n.power ?? 100) + 16);
}
export function greenhouse(v: View) {
  const { show, work, act, lot, home, s, u, h, p, x, train, people, local } = v,
    { n, t } = u;
  const plants = Object.values(lot.objects).filter((o) => o.garden?.crop && o.garden.growth >= 1);
  if (plants.length)
    work(
      'harvest',
      'Plocka blad|Gather leaves',
      66,
      (_, id) => {
        const g = lot.objects[id].garden!;
        g.growth -= 1;
        const best = g.water > 0.5 && g.weeds < 0.25;
        add(u, 'leaves', best ? 3 : 1);
        if (best) add(u, 'rareSeed');
      },
      { options: plants.map((o) => [o.id, o.garden!.crop + ' · ' + o.x + ',' + o.z]) },
    );
  const lots = harvestList(s, home.id);
  const stock = s.journal!.trades[home.id]?.produce || 0;
  const fruit: Option[] = lots.map((b) => [
    b.id,
    b.crop + ' · ' + '★'.repeat(b.quality) + ' · ' + b.source + ' ×' + b.amount,
  ]);
  if (stock > 0) fruit.push(['basket', 'Kökets råvaror|Kitchen supplies']);
  const herbs: Option[] = blooms.flatMap((_, i) =>
    h.n.herb > 0 && h.n['flower.' + i] > 0
      ? [[String(i), named(flowerName(i), ' ×' + h.n['flower.' + i])] as Option]
      : [],
  );
  show('🍃 ' + (n.leaves || 0) + ' · ⚗ ' + (n.elixirs || 0) + ' · ✦ ' + (n.brew || 0));
  if (n.elixirs)
    act(
      'potion',
      'Ge elixir|Give elixir',
      (_, id) => {
        const b = book(x, id);
        b.n.power = 100;
        b.n.exposure = 0;
        b.n.grief = 0;
        n.elixirs--;
        s.people[id].needs.energy = clamp(s.people[id].needs.energy + 20);
      },
      { options: people(local) },
    );
  work(
    'brew',
    'Brygg elixir|Brew elixir',
    5,
    () => {
      train('brew');
      if (n.leaves) n.leaves--;
      add(u, 'elixirs', n.brew >= 4 ? 2 : 1);
      n.exposure = 0;
      add(h, 'med');
    },
    { cost: n.leaves ? 0 : 8 },
  );
  if (n.brew) {
    if (!n.rareSeed)
      act(
        'seed',
        'Sällsynt frö|Rare seed',
        () => {
          add(u, 'rareSeed');
        },
        { cost: 28 },
      );
    else show('🌱 ' + n.rareSeed);
    const herbal = herbs.length ? herbs : numbers(blooms.map((_, i) => flowerName(i)));
    act(
      'infusion',
      'Välj ört|Choose herb',
      (_, id) => {
        n.recipe = +id;
      },
      { options: herbal },
    );
    if (herbs.length)
      act(
        'source',
        'Handla en annan ört|Shop for another herb',
        (_, id) => {
          n.recipe = +id;
          add(h, 'herb');
          add(h, 'flower.' + id);
        },
        { options: numbers(blooms.map((_, i) => flowerName(i))), cost: 9 },
      );
    const i = recipes[n.recipe] ? n.recipe : herbs.length ? Number(herbs[0][0]) : 0;
    const stocked = h.n.herb > 0 && h.n['flower.' + i] > 0;
    const [label, benefit] = recipes[i];
    show(
      [0, 1]
        .map((j) => flowerName(i).split('|')[j] + ' → ' + label.split('|')[j] + ' · ' + benefit.split('|')[j])
        .join('|'),
    );
    work(
      'distill.' + i,
      'Destillera med frukt|Distil with produce',
      5,
      (_, id) => {
        const grade =
          id === 'basket' ? ingredients(s, home.id, 1)?.quality : weigh(s, home.id, [id])?.[0].quality;
        if (grade === undefined) return fail('Choose an available option.');
        if (stocked) takeHerb(h, i);
        const count = 1 + Number(grade >= 2) + Number(n.brew >= 5 && grade >= 3);
        add(u, 'vial.' + i, count);
        train('brew');
        if (i === 4 || grade >= 3) add(u, 'rareSeed');
      },
      {
        options: fruit,
        cost: stocked ? 0 : 9,
        why: fruit.length ? '' : 'Skörda en råvara eller köp till köket|Harvest produce or buy groceries',
      },
    );
    for (const [j, [title]] of recipes.entries())
      if (n['vial.' + j] > 0) {
        const targets = local.filter((q) => j !== 4 || q === p);
        act(
          'serve.' + j,
          named(title, ' ×' + n['vial.' + j]),
          (_, id) => {
            draught(v, j, s.people[id]);
            n['vial.' + j]--;
          },
          { options: people(targets) },
        );
      }
  }
  if (n.brew >= 2)
    act(
      'familiar',
      'Följeslagare|Familiar',
      (_, id) => {
        t.familiar = id;
      },
      { input: 'Namn|Name' },
    );
  if (t.familiar) {
    show('✧ ' + t.familiar + ' · 07:00 ' + (t.helped || ''));
    act(
      'care',
      'Daglig uppgift|Daily task',
      (_, id) => {
        n.care = +id;
      },
      {
        options: numbers([
          'Hämta blad|Fetch leaves',
          'Trösta familjen|Comfort family',
          'Sköt odlingen|Tend crops',
        ]),
      },
    );
  }
  if (t.form !== 'witch') return;
  show('✧ ' + (n.lore || 0));
  const spells = [
    'Lugna drömmar|Soothe dreams',
    'Få regn att falla|Summon garden rain',
    'Tänd morgonsol|Call the morning sun',
    'Hela vän|Restore a friend',
  ];
  for (const [j, label] of spells.entries()) {
    const cost = 10 + j * 5;
    work(
      'spell.' + j,
      label,
      j === 1 ? 66 : 44,
      (_, id) => {
        const oldPower = n.power ?? 100;
        if (j === 1) {
          for (const o of Object.values(lot.objects))
            if (o.garden) {
              o.garden.water = 1;
              o.garden.weeds = 0;
            }
        } else {
          draught(v, [2, 0, 0, 3][j], s.people[id]);
          if (j === 3) bond(s, p, s.people[id], 4);
        }
        n.power = clamp(oldPower - cost);
        train('lore');
      },
      {
        why: (n.lore || 0) < j ? '✧ ' + j : (n.power ?? 100) < cost ? '✦ ' + cost : '',
        options: j === 1 ? undefined : people(local),
      },
    );
  }
}
