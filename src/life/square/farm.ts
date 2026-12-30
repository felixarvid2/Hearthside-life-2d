import { fail } from '../shared';
import { animalId } from '../../sim/animals/body';
import { attend, consume, saddlePlace } from './farmyard';
import { type View, type Entry, add, book, clamp, bond, pay, log } from './model';
import { isAdult } from '../../core/relations';
import { currentWeather } from '../../sim/weather';
import { seasonFor } from '../../core/season';
import type { WorldState } from '../../core/types';
export function climate(s: WorldState) {
  const w = currentWeather(s),
    hot = seasonFor(s.clock.minutes, s.settings) === 'summer',
    storm = Math.floor(s.clock.minutes / 1440) % 3 === 1;
  if (w === 'snow') return storm ? ([-16, '❄❄'] as const) : ([-4, '❄'] as const);
  if (w === 'rain') return storm ? ([9, '⛈'] as const) : ([12, '☂'] as const);
  return hot && storm ? ([37, '☀☀'] as const) : ([hot ? 25 : 18, '☀'] as const);
}
export function farmPage(v: View) {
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
  const { n, t } = h,
    atHome = home.homeLotId === lot.id;
  const animals = [
    ['hen', 'Höna|Hen', '🥚'],
    ['cow', 'Ko|Cow', '🥛'],
    ['llama', 'Lama|Llama', '🧶'],
    ['goat', 'Miniget|Mini goat', '🥛'],
    ['sheep', 'Minifår|Mini sheep', '🧶'],
    ['horse', 'Föl|Foal', '🐴'],
  ];
  if (step <= 22) {
    if (!atHome) {
      show('Gå hem till gården|Go home to the farm');
      return;
    }
    for (const [i, [k, name, product]] of animals.entries()) {
      if (step !== (i === 0 ? 20 : i === 5 ? 22 : 21)) continue;
      if (!t[k])
        act(
          'new' + k,
          name,
          (c, id) => {
            t[k] = id;
            n[k] = 1;
            n[k + 'born'] = day;
            c.sim.syncAnimals();
          },
          { input: 'Namn|Name', cost: [12, 90, 75, 30, 30, 120][i] },
        );
      else {
        show(
          product + ' ' + t[k] + ' × ' + n[k] + ' · ' + (day - n[k + 'born']) + ' d · ' + (n[product] || 0),
        );
        attend(v, i, product);
      }
    }
    show('🥚 ' + (n['🥚'] || 0) + ' · 🥛 ' + (n['🥛'] || 0) + ' · 🧶 ' + (n['🧶'] || 0));
    if (n['🥚'] || n['🥛'])
      work('breakfast', 'Gårdsfrukost|Farm breakfast', 5, () => {
        consume(h, n['🥚'] ? '🥚' : '🥛');
        p.needs.hunger = 100;
      });
  }
  if (step === 20) {
    if (n['🥚'] && !n.hatch && n.hen < 8)
      act('hatch', 'Ruva ett ägg|Incubate egg', () => {
        consume(h, '🥚');
        n.hatch = day + 2;
      });
    if (n.hatch) show('🐣 D' + (n.hatch + 1));
    work(
      'wild',
      'Mata vildkanin|Feed rabbit',
      65,
      () => {
        add(h, 'rabbit');
      },
      { cost: 2 },
    );
    show('🐇 ' + (n.rabbit || 0) + '/3');
  }
  if (step === 21) {
    if (n['🧶'])
      work('knit', 'Sticka halsduk|Knit scarf', 36, () => {
        consume(h, '🧶');
        add(h, 'scarves');
        train('knit');
      });
    if (n.scarves) {
      act(
        'scarf',
        'Ge halsduk|Give scarf',
        (_, id) => {
          add(h, 'scarves', -1);
          book(x, id).n.warm = 1;
          bond(s, p, s.people[id], 4);
        },
        { options: people(family) },
      );
      act('sell', '🧣 → $32', (c) => {
        add(h, 'scarves', -1);
        pay(c, home.id, 32, 'Knitwear');
      });
    }
  }
  if (step === 22) {
    if (t.horse && day - n.horseborn >= 3) {
      const horse = s.animals?.[animalId(home.id, 'horse', 0)];
      show('🐴 ' + t.horse + ' · ' + (n.riding || 0) + ' · ★ ' + p.firstName + ' · ' + (u.n.rider || 0));
      if (t.trailResult) show(t.trailResult);
      if (t.raceResult) show(t.raceResult + ' · ' + t.table);
      if (horse?.ride)
        show('⌖ ' + s.lots[horse.ride.address].name + ' · ' + horse.ride.i + '/' + horse.ride.bars.length);
      else if (horse) {
        const why =
          ['toddler', 'baby'].includes(p.lifeStage) || horse.bound || horse.lotId !== lot.id
            ? '…'
            : n.horsecare !== day + 1
              ? 'Sköt om hästen|Care for the horse'
              : horse.energy < 38 || horse.health < 35 || horse.hunger < 28
                ? 'Hästen behöver vila och foder|Let the horse rest and feed'
                : '';
        const goal = saddlePlace(v);
        work(
          'ride',
          'Rid ut · träning|Trail ride · practice',
          80,
          (c) => (c.sim.mount(p, false) ? undefined : fail('No clear path.')),
          { why, goal, minutes: 6 },
        );
        work(
          'race',
          'Lantmässa · tidritt|County fair · time trial',
          80,
          (c) => (c.sim.mount(p, true) ? undefined : fail('No clear path.')),
          {
            why: why || (n.race === day + 1 ? '✓' : !u.n.rider ? 'Träna först|Practice first' : ''),
            goal,
            minutes: 7,
          },
        );
        act(
          'reins',
          u.n.reins ? 'Tempo · manuellt|Pace · manual' : 'Tempo · hjälpläge|Pace · assisted',
          () => {
            u.n.reins = +!u.n.reins;
          },
        );
        act(
          'reverse',
          n.reverse ? 'Bana · medsols|Course · clockwise' : 'Bana · motsols|Course · counterclockwise',
          () => {
            n.reverse = +!n.reverse;
          },
        );
      }
    }
    if (!n.nectar)
      work(
        'press',
        'Pressa nektar|Press nectar',
        5,
        () => {
          n.nectar = day + 1;
          t.vineyard = p.firstName + ' · ' + lot.name;
        },
        { cost: 12 },
      );
    else {
      const price = 10 + Math.min(100, 5 * (day + 1 - n.nectar));
      act('bottle', '🍾 → $' + price, (c) => {
        n.nectar = 0;
        pay(c, home.id, price, 'Nectar');
      });
    }
  }
  if (step === 23) {
    const [temp, sky] = climate(s);
    show(sky + ' ' + temp + '°C · ⌂ ' + (n.heat || '–') + '°C · ♥ ' + (u.n.exposure || 0));
    act(
      'temp',
      'Termostat|Thermostat',
      (_, value) => {
        n.heat = +value;
      },
      { options: [0, 16, 19, 22, 25].map((a) => [String(a), a ? a + '°C' : '–']) },
    );
    work(
      'skate',
      'Skridskor|Ice skating',
      55,
      () => {
        train('ice');
      },
      { why: temp > 0 || temp < -10 ? '−10…0°C' : '' },
    );
  }
  if (step === 24) {
    show(
      '🧺 ' +
        (n.laundry || 0) +
        ' · 💧 ' +
        (n.water || 0) +
        ' L · ' +
        (n.wet || 0) +
        ' 👕 · ♥ ' +
        (n.fabric ?? 100) +
        '%',
    );
    if (n.laundry && !n.wet)
      work(
        'wash',
        'Tvätta|Wash',
        32,
        () => {
          n.wet = n.laundry;
          n.laundry = 0;
          add(h, 'water', 45);
        },
        { minutes: 45 },
      );
    if (n.wet)
      for (const mode of [0, 1])
        work(
          'dry' + mode,
          mode ? 'Tumlare|Tumble dry' : 'Tvättlina|Clothesline',
          33,
          () => {
            n.wet = 0;
            n.fabric = clamp((n.fabric ?? 100) + (mode ? -4 : 1));
          },
          { cost: mode * 3, minutes: mode ? 20 : 70, why: !mode && currentWeather(s) === 'rain' ? '☂' : '' },
        );
    if (atHome)
      for (let l = 0; l < lot.levels; l++) {
        const k = 'dust' + l;
        work(
          k,
          '↟ ' + (l + 1) + ' · ' + (n[k] || 0) + '% ' + (n[k] >= 60 ? '🐰' : ''),
          34,
          () => {
            n[k] = 0;
          },
          { why: !n[k] ? '✓' : '' },
        );
      }
    act(
      'butler',
      n.butler ? 'Avsluta tjänsten|End service' : 'Anställ butler · $25/d|Hire butler · $25/d',
      () => {
        n.butler = +!n.butler;
      },
    );
  }
  if (step === 25) {
    const objects = Object.values(lot.objects).filter(
      (o) => /sink|fridge|dish|stove|tv|shower|oven|computer/i.test(o.defId) && atHome,
    );
    for (const [i, name] of ['Rusta upp|Restore', 'Uppgradera|Upgrade'].entries()) {
      work(
        'restore' + i,
        name,
        36,
        (c, id) => {
          lot.objects[id].condition = { dirt: 0, broken: false, wear: 0 };
          if (i) {
            n['upgrade.' + id] = 1;
            t['maker.' + id] = p.firstName + ' · D' + (day + 1);
            if (u.t.asset === id) {
              u.n.doneItem = 1;
              add(h, 'prestige');
              log(s, home.id, p.firstName, '✓ ' + u.t.assetName);
            }
          }
          c.events.emit({ type: 'object.changed', objectId: id, lotId: lot.id, what: 'condition' });
        },
        {
          cost: i ? 55 : 15,
          options: objects
            .filter((o) => (i ? !n['upgrade.' + o.id] : o.condition.broken || o.condition.wear))
            .map((o) => [o.id, db.objects[o.defId].name + ' · ' + o.x + ',' + o.z]),
        },
      );
    }
    for (let i = 0; i < 5; i++) {
      const k = 'goal' + i;
      if (!u.t[k]) {
        act(
          k,
          'Livsmål|Life goal',
          (_, a) => {
            u.t[k] = a;
          },
          { input: 'Jag vill…|I want to…' },
        );
        break;
      }
      if (!u.n[k])
        act(k, '□ ' + u.t[k], () => {
          u.n[k] = 1;
          add(h, 'prestige');
        });
      else show('✓ ' + u.t[k]);
    }
  }
  if (step === 26) {
    const heirs = family.filter((a) => isAdult(a) && a !== p);
    show(
      t.dynasty || home.name,
      '★ ' + (n.prestige || 0) + ' · ♥ ' + (n.unity || 0),
      s.people[t.heir]?.firstName || '–',
    );
    if (adult) {
      if (!t.leader || !s.people[t.leader] || t.leader === p.id) {
        act(
          'dynasty',
          'Grundvärdering|Family value',
          (_, a) => {
            t.dynasty = a;
            t.leader = p.id;
          },
          { input: 'Värdering|Value' },
        );
        act(
          'heir',
          'Utse arvtagare|Name successor',
          (_, id) => {
            t.heir = id;
            t.leader = p.id;
          },
          { options: people(heirs) },
        );
      }
      act(
        'will',
        'Testamente|Will',
        (_, id) => {
          u.t.beneficiary = id;
          u.t.signer = p.firstName;
        },
        { options: people(others.filter((a) => a.householdId !== home.id)) },
      );
      act(
        'guard',
        'Omsorg om barn och djur|Care for children and pets',
        (_, id) => {
          t.guard = id;
        },
        { options: people(heirs) },
      );
      show(
        '✎ ' +
          (s.people[u.t.beneficiary]?.firstName || '–') +
          ' · ♥ ' +
          (s.people[t.guard]?.firstName || '–'),
      );
    }
    link('history', 'Släktträd|Family tree');
  }
  if (step === 27) {
    show(n.fire ? '🔥 ' + t.fire : '✓');
    if (n.fire) {
      work(
        'extinguish',
        'Släck|Extinguish',
        32,
        () => {
          n.fire = 0;
        },
        { minutes: 10 },
      );
      act(
        'rescue',
        'Ring räddningstjänst|Call fire brigade',
        () => {
          n.fire = 0;
        },
        { cost: 25 },
      );
    } else
      act(
        'hazard',
        n.hazard ? 'Stäng av köksbrand|Disable kitchen fires' : 'Tillåt köksbrand|Enable kitchen fires',
        () => {
          n.hazard = +!n.hazard;
        },
      );
    if (!n.fire && lot.objects[t.fire]?.condition.broken)
      act(
        'replace',
        'Ersätt skadad utrustning|Replace damaged equipment',
        () => {
          lot.objects[t.fire].condition = { broken: false, dirt: 0 };
          delete t.fire;
        },
        { cost: 80 },
      );
  }
  if (step === 28) {
    const kin = s.journal!.kin.filter((a) => a.died !== undefined);
    for (const a of kin) show('† ' + a.name + ' · D' + (Math.floor(a.died! / 1440) + 1));
    for (const [i, r] of ['Tänd ljus|Light candles', 'Minnestal|Eulogy'].entries())
      work(
        'rite' + i,
        r,
        i ? 88 : 69,
        (_, id) => {
          train('mourning');
          for (const q of Object.values(s.people).filter(
            (z) => z.location.kind === 'lot' && z.location.lotId === lot.id,
          )) {
            const z = book(x, q.id);
            z.n.grief = Math.max(0, (z.n.grief || 0) - 1);
            bond(s, p, q, 4);
          }
          h.t.memorial = id;
        },
        { options: kin.map((a) => [a.id, a.name]), group: local.filter((q) => q !== p) },
      );
    show('♥ ' + (u.n.grief || 0) + ' d · ★ ' + (u.n.mourning || 0));
    if (u.n.mourning)
      work('service', 'Begravningsuppdrag|Funeral work', 41, (c) => {
        pay(c, home.id, 35, 'Service');
        train('mourning');
      });
  }
  if (step === 29) {
    show(
      'Frivilliga risker för vuxna. Olyckor kan vara dödliga.|Optional adult risks. Accidents may be fatal.',
    );
    for (const [k, name] of Object.entries({
      swim: 'Drunkning|Drowning',
      shock: 'Elolycka|Electric shock',
      stress: 'Extrem stress|Severe stress',
    }))
      act(
        k,
        name
          .split('|')
          .map((a) => (n[k] ? '✓ ' : '○ ') + a)
          .join('|'),
        () => {
          n[k] = +!n[k];
        },
      );
  }
}
