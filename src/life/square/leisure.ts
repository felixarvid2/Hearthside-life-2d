import { prepareSite } from './district'
import {voyage} from '../../world/city/shore'
import { roll } from './outings';
import { type View, type Option, add, book, clamp, bond, pay, log } from './model';
import { addMemory } from '../../sim/relationships';
import { climate } from './farm';
import { fail } from '../shared';
import { currentWeather } from '../../sim/weather';

import { signals } from './signals';
export function leisurePage(v: View) {
  const {
    step,
    s,
    x,
    p,
    home,
    h,
    u,
    day,
    show,
    act,
    work,
    link,
    people,
    others,
    local,
    db,
    adult,
    train,
    lot,
    family,
    now,
  } = v;
  const { n, t } = u,
    group = local.filter((q) => q !== p);
  const visitors = others.filter(
    (q) =>
      q.location.kind === 'lot' && q.location.lotId === lot.id && !q.cafeVisit && q.householdId !== home.id,
  );
  const band = s.people[t.band];
  const partner =
    band?.location.kind === 'lot' && band.location.lotId === lot.id && band !== p ? band : undefined;
  const activity = (id: string, label: string, scene: number, team = false) => {
    work(
      id,
      label
        .split('|')
        .map((z) => z + ' · ★ ' + (n[id] || 0))
        .join('|'),
      scene,
      () => {
        train(id);
        if (team)
          for (const q of group) {
            q.needs.fun = clamp(q.needs.fun + 12);
            bond(s, p, q, 3);
          }
      },
      { group: team ? group : [] },
    );
  };
  if (step === 30) {
    const cards = ['🦊', '🐸', '🦋', '🐻', '🐬'];
    const owned = cards
      .map((a, i) => [String(i), a + ' × ' + n['card' + i]] as Option)
      .filter(([i]) => n['card' + i]);
    act(
      'pack',
      'Fem samlarkort|Five collectible cards',
      () => {
        add(u, 'card' + ((add(u, 'draw') + day) % 5));
      },
      { cost: 2 },
    );
    if (owned.length) {
      act(
        'trade',
        'Byt kort|Swap cards',
        (_, i) => {
          add(u, 'card' + i, -1);
          add(u, 'card' + ((+i + 1) % 5));
        },
        { options: owned },
      );
      work(
        'match',
        'Kortmatch|Card match',
        10,
        (c, i) => {
          train('matches');
          if ((+i + day + n.matches) % 5 >= 3) {
            add(u, 'wins');
            add(u, 'card' + (day % 5));
          }
        },
        { options: owned },
      );
      show('🏆 ' + (n.wins || 0));
    }
    if (['child', 'teen'].includes(p.lifeStage)) activity('puppets', 'Dockteater|Puppet theatre', 44, true);
    activity('paper', 'Origami', 35);
    activity('bugs', 'Insekter|Insects', 43);
    activity('dive', 'Dykning|Diving', 58);
  }
  if (step === 31) {
    const left = n.pins ?? 10,
      target = (day + (n.turn || 0) * 2) % 3;
    show(
      '🎳 ' + (n.turn || 0) + '/10 · ' + (n.points || 0) + ' · ★ ' + (n.bowl || 0),
      '● '.repeat(left),
      ['↖', '↑', '↗'][target],
    );
    work('bowl', 'Kasta|Roll', 55, (_, id) => roll(v, id), {
      options: [
        ['0', '↖'],
        ['1', '↑'],
        ['2', '↗'],
      ],
      minutes: 6,
    });
    show('🏆 ' + (n.best || 0));
    activity('games', 'E-sport|Gaming', 17);
    if (n.games >= 2)
      work(
        'tournament',
        'Turnering|Tournament',
        19,
        (c) => {
          if (n.games > day % 5) pay(c, home.id, 40, 'Tournament');
          train('games');
        },
        { cost: 8 },
      );
    activity('mischief', 'Bus|Mischief', 42);
    if (n.mischief >= 2) activity('prank', 'Överraskning|Surprise', 44, true);
  }
  if (step === 32 || step === 35) {
    const list =
      step === 32
        ? ['Korsstygn|Cross stitch', 'Vas|Vase', 'Teservis|Tea set', 'Halsband|Necklace']
        : ['Pumpa|Pumpkin'];
    for (const [i, title] of list.entries()) {
      const k = 'art' + step + '.' + i;
      work(
        k,
        title,
        [35, 36, 37, 41][i],
        () => {
          add(h, k);
          train(k);
        },
        { cost: 5 },
      );
      if (h.n[k]) {
        act('display' + i, (i === 3 ? '📿 ' : '⌂ ') + title.split('|')[0] + ' × ' + h.n[k], () => {
          add(h, k, -1);
          if (i === 3) t.jewel = '◆';
          else h.t.display = k;
        });
        act('sell' + i, '$' + (12 + n[k] || 12) + ' · ' + title.split('|')[0], (c) => {
          add(h, k, -1);
          pay(c, home.id, 12 + (n[k] || 0), 'Handmade');
        });
      }
    }
    if (step === 35) {
      activity('slide', 'Vattenrutschbana|Water slide', 58);
      activity('shoes', 'Hästskor|Horseshoes', 55, true);
      activity('tub', 'Bubbelbad|Hot tub', 8, true);
    }
  }
  if (step === 33 || step === 34) {
    if (band) show('♫ ' + p.firstName + ' + ' + band.firstName);
    if (partner)
      work(
        'rehearse',
        'Repetera tillsammans|Rehearse together',
        35,
        () => {
          train('band');
          bond(s, p, partner, 4);
        },
        { group: [partner] },
      );
    const list =
      step === 33
        ? ['Gitarr|Guitar', 'Piano', 'Fiol|Violin']
        : ['Sång|Singing', 'Stand-up', 'DJ', 'Dans|Dance'];
    for (const [i, title] of list.entries()) {
      const k = 'music' + step + '.' + i;
      activity(k, title, [35, 17, 28, 55][i]);
      if (n[k] >= 2)
        work(
          'write' + i,
          '✎ ' + title.split('|')[0],
          35,
          (_, name) => {
            t[k] = name;
            train(k);
          },
          { input: 'Titel|Title' },
        );
      if (t[k]) {
        work(
          'show' + i,
          '★ ' + t[k],
          49,
          (c) => {
            train(k);
            pay(c, home.id, 5 * (group.length + 1) + n[k], 'Show');
            for (const q of group) bond(s, p, q, 5);
          },
          { group },
        );
        if (partner && n.band)
          work(
            'duet' + i,
            '♫ ' + t[k],
            49,
            (c) => {
              const listeners = visitors.filter((q) => q !== partner);
              const fee = (listeners.length + 1) * 15;
              const memory = {
                kind: 'party' as const,
                importance: 3 as const,
                text: t[k] + ' · ' + p.firstName + ' + ' + partner.firstName + ' · ' + lot.name,
              };
              for (const q of [p, partner]) {
                addMemory(s, q, memory);
                pay(c, q.householdId, fee, 'Duet');
              }
              for (const q of listeners) bond(s, p, q, 4);
              train('band');
            },
            { group: [partner] },
          );
        if (step === 33 && n[k] >= 4 && !n['licensed' + i])
          act('license' + i, '© ' + t[k], () => {
            n['licensed' + i] = day + 7;
          });
      }
    }
  }
  if (step === 36) {
    signals(v);
    show('🚀 ' + (h.n.rocket || 0) + '/3 · ✦ ' + (n.star || 0));
    activity('astro', 'Teleskop|Telescope', 69);
    if (!h.n.rocket || h.n.rocket < 3)
      work(
        'build',
        'Montera raket|Assemble rocket',
        36,
        () => {
          add(h, 'rocket');
        },
        { cost: 45 },
      );
    else {
      work(
        'boost',
        'Uppgradera|Upgrade',
        38,
        () => {
          add(h, 'boost');
        },
        { cost: 18 },
      );
      work(
        'space',
        'Utforska|Explore',
        83,
        () => {
          train('star');
          if ((n.astro || 0) + (h.n.boost || 0) >= 3) add(h, 'gem');
        },
        { why: !n.astro ? '🔭' : '' },
      );
    }
  }
  if (step === 37) {
    act(
      'band',
      'Bilda musikgrupp|Start band',
      (_, id) => {
        t.band = id;
        book(x, id).t.band = p.id;
        bond(s, p, s.people[id], 4);
      },
      { options: people([...group, ...visitors]) },
    );
    link('camp', 'Tallskär · Läger|Tallskär · Camp');
    link('calendar', 'Kalender|Calendar');
    act(
      'site',
      'Välj lägerplats|Pick camp',
      (_, id) => {
        h.t.site = id;
      },
      { options: Object.values(s.lots).map((a) => [a.id, a.name]) },
    );
    if (s.lots[h.t.site]) {
      show(
        s.lots[h.t.site].name,
        'D' + ((h.n.nextCamp || day) + 1) + ' · 10:00 → 16:00 · ' + (h.n.duration || 2) + ' d',
        'Om skola eller jobb krockar flyttas avresan en dag.|Conflicts with school or work move departure forward one day.',
      );
      act(
        'schedule',
        'Boka varje vecka|Book weekly',
        (_, id) => {
          h.n.nextCamp = day + 1 + ((+id - day - 1 + 7) % 7);
          h.n.trip = 1;
        },
        {
          options: [
            ['4', '5'],
            ['5', '6'],
            ['6', '7'],
          ],
        },
      );
      if (h.n.trip)
        act('stop', 'Avboka|Cancel', () => {
          h.n.trip = 0;
        });
      act(
        'leader',
        'Lägerledare|Camp leader',
        (_, id) => {
          h.t.guide = id;
        },
        { options: people(family.filter((a) => ['youngAdult', 'adult', 'elder'].includes(a.lifeStage))) },
      );
      for (const hour of [12, 18]) {
        const key = 'program' + hour;
        const start = h.n['slot' + hour] || hour;
        show(start + ':00 · ' + (h.t[key] || '–'));
        act(
          key,
          start + ':00',
          (_, id) => {
            h.t[key] = id;
          },
          {
            options: [
              ['bow', 'Bågskytte|Archery'],
              ['fire', 'Lägereld|Campfire'],
              ['songs', 'Sång|Singing'],
              ['toast', 'Marshmallows'],
              ['story', 'Spökhistoria|Ghost story'],
            ],
          },
        );
      }
      if (h.t.site !== lot.id)
        act('leave', 'Res med familjen|Family trip', (c) =>
          c.sim.travel(
            local.map((q) => q.id),
            h.t.site,
          ),
        );
      else {
        activity('fire', 'Lägereld|Campfire', 69, true);
        activity('story', 'Spökhistoria|Ghost story', 42, true);
        activity('toast', 'Grilla marshmallows|Roast marshmallows', 5, true);
      }
    }
  }
  if (step === 38) {
    activity('bow', 'Bågskytte|Archery', 55);
    work('plants', 'Identifiera örter|Identify herbs', 66, () => {
      train('herbs');
      add(h, 'herb');
    });
    if (h.n.herb >= 2)
      work('brew', 'Örtmedel|Herbal remedy', 5, () => {
        add(h, 'herb', -2);
        add(h, 'med');
      });
    if (group.length)
      work(
        'contest',
        'Utslagstävling|Elimination round',
        55,
        () => {
          const finalists = local.filter((q) => !book(x, q.id).n.out);
          const score = (q: typeof p) => (book(x, q.id).n.bow || 0) + q.needs.energy / 25;
          const rank = finalists.sort((a, b) => score(b) - score(a));
          if (rank.length > 1) book(x, rank.pop()!.id).n.out = 1;
          if (rank.length === 1) {
            h.t.winner = rank[0].firstName;
            for (const q of local) book(x, q.id).n.out = 0;
          }
        },
        { group },
      );
    show(
      '🏆 ' + (h.t.winner || '–'),
      local
        .filter((q) => !book(x, q.id).n.out)
        .map((q) => q.firstName)
        .join(' · '),
    );
  }
  if (step === 39) {
    for (const [i, title] of ['Skidor|Skiing', 'Snowboard', 'Pulka|Sledding'].entries()) {
      work(
        'snow' + i,
        title,
        63,
        (_, id) => {
          train('snow' + i, +id);
          p.needs.energy = clamp(p.needs.energy - 5 * +id);
        },
        {
          options: [
            ['1', '★'],
            ['2', '★★'],
            ['3', '★★★'],
          ].slice(0, 1 + Math.floor((n['snow' + i] || 0) / 2)) as Option[],
        },
      );
    }
    work(
      'peak',
      'Topptur|Summit',
      68,
      () => {
        if ((n.climb || 0) + (h.n.med || 0) + group.length < 3) return fail('★ 3 · climbing / herbs / team');
        if (h.n.med) add(h, 'med', -1);
        train('peak');
        add(h, 'prestige');
      },
      { group, why: climate(s)[0] < -10 ? '❄❄' : '' },
    );
    for (const [i, title] of ['Varm källa|Hot spring', 'Bastu|Sauna', 'Massage', 'Nagelvård|Nails'].entries())
      work(
        'spa' + i,
        title,
        [58, 8, 18, 28][i],
        () => {
          for (const a of i === 0 ? local : [p]) {
            a.needs.energy = clamp(a.needs.energy + 25);
            a.needs.hygiene = 100;
          }
          train('spa');
        },
        { group: i ? [] : group, cost: i * 6 },
      );
  }
  if (step === 40 || step === 41) {
    link('coast', 'Skärgård|Archipelago');
    show(
      '🌿 ' +
        (h.n.island || 0) +
        '% · 🐢 ' +
        Math.floor((h.n.island || 0) / 20) +
        ' · ⛵ ' +
        (h.n.boatX || 0) +
        ',' +
        (h.n.boatY || 0),
    );
    if (step === 40) {
      work('reef', 'Rensa revet|Clean reef', 67, () => {
        h.n.island = clamp((h.n.island || 0) + 12);
        train('dive');
      });
      const blocked=fail('Wait for a safe opening on the water.')
      const trip=voyage(s)
      const here=lot.id===v.town.t.site2
      if(here&&!trip)act('board','Sätt segel|Set sail',c=>{if(!c.sim.steer(p,'board'))return blocked})
      if(trip&&!trip.helm?.returning)
        act('dock','Till bryggan|Return to the pier',c=>{if(!c.sim.steer(p,'dock'))return blocked})
      for(const [i,heading] of (['west','north','south','east'] as const).entries()){
        act('move'+i,['←','↑','↓','→'][i],c=>{
          prepareSite(c,2)
          if(!c.sim.steer(p,heading))return blocked
        })
      }
      show(trip?.helm?.crewed?'⛵ '+s.people[trip.people[0]]?.firstName:
       here?'Tryck på vattnet för att styra.|Tap the water to steer.':'Radiostyrning|Radio control')
      if(h.n.sightings)show('⌖ '+h.n.sightings)
    } else if (!h.n.temple) show('Sök vid 5,2|Search at 5,2');
    else {
      if (!h.n.gate)
        act(
          'gate',
          'Sol → måne → …|Sun → moon → …',
          (_, id) => {
            if (id !== 'sun') return fail('Try again');
            h.n.gate = 1;
          },
          {
            options: [
              ['moon', '☽'],
              ['sun', '☀'],
            ],
          },
        );
      else {
        work('dig', 'Gräv ut|Excavate', 94, () => {
          add(h, 'relic');
        });
        if (h.n.relic)
          work('verify', 'Datera fynd|Date relic', 43, (c) => {
            add(h, 'relic', -1);
            train('research');
            if (n.research % 2 === 0) {
              pay(c, home.id, 75, 'Artifact');
              add(h, 'gem');
            }
          });
      }
      show('◆ ' + (h.n.gem || 0));
    }
  }
}
