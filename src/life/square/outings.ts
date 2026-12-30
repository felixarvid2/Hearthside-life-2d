import type { WorldState, Person } from '../../core/types';
import { type LifeContext, fail } from '../shared';
import { type View, book, add, clamp, log, pay, bond, type Entry } from './model';
import { point, type Job } from '../chapter';
import { addMemory, peekRel } from '../../sim/relationships';
import { wear } from '../week';
import { siteLink } from './district';
import { climate } from './farm';
import { currentWeather } from '../../sim/weather';
import { isAdult } from '../../core/relations';
import { newId } from '../../core/ids';
const swimKeys = ['square.slide', 'square.tub', 'square.spa0', 'square.dive', 'square.reef'];
export function suit(c: LifeContext, job: Job, start: boolean) {
  if (!swimKeys.includes(job.key)) return;
  for (const id of job.who) {
    const q = c.s.people[id];
    if (!q) continue;
    const a = book(c.s.journal!.square, id);
    if (start) {
      a.t.suit = q.outfits.current.category;
      a.n.suit = q.outfits.current.index;
      wear(c, q, 'swim');
    } else if (a.t.suit) {
      if (q.outfits.current.category === 'swim')
        wear(c, q, a.t.suit as typeof q.outfits.current.category, a.n.suit);
      delete a.t.suit;
      delete a.n.suit;
    }
  }
}
// Keep the actual rolls, including bonus balls. A strike is scored once its next two rolls are known.
export function scoreGame(rolls: number[]) {
  let frame = 0,
    i = 0,
    total = 0;
  for (; frame < 9 && i < rolls.length; frame++) {
    const first = rolls[i];
    if (first === 10) {
      if (i + 2 < rolls.length) total += 10 + rolls[i + 1] + rolls[i + 2];
      i++;
      continue;
    }
    if (i + 1 === rolls.length) return { frame, total, left: 10 - first, over: false };
    const pair = first + rolls[i + 1];
    if (pair < 10) total += pair;
    else if (i + 2 < rolls.length) total += 10 + rolls[i + 2];
    i += 2;
  }
  if (frame < 9) return { frame, total, left: 10, over: false };
  const [a, b, d] = rolls.slice(i);
  if (a === undefined) return { frame, total, left: 10, over: false };
  if (b === undefined) return { frame, total, left: a === 10 ? 10 : 10 - a, over: false };
  if (a + b >= 10 && d === undefined)
    return { frame, total, left: a === 10 && b !== 10 ? 10 - b : 10, over: false };
  return { frame: 10, total: total + a + b + (d || 0), left: 10, over: true };
}
export function roll(v: View, aim: string) {
  const { s, p, h, u, x, local, train, day, home } = v;
  const rolls = (u.t.rolls || '').split(',').filter(Boolean).map(Number);
  const before = scoreGame(rolls),
    target = (day + before.frame * 2) % 3;
  rolls.push(
    Math.min(
      before.left,
      Math.max(0, 8 + Math.min(2, Math.floor((u.n.bowl || 0) / 5)) - 4 * Math.abs(target - Number(aim))),
    ),
  );
  train('bowl');
  const result = scoreGame(rolls);
  u.t.rolls = result.over ? '' : rolls.join(',');
  u.n.points = result.over ? 0 : result.total;
  u.n.turn = result.over ? 0 : result.frame;
  u.n.pins = result.left;
  if (result.over) {
    u.n.best = Math.max(u.n.best || 0, result.total);
    u.n.series = result.total;
    log(s, home.id, p.firstName, '🎳 ' + result.total);
  }
  if (h.t.lane && (result.over || before.frame !== result.frame)) {
    const order = h.t.lane.split(',').filter((id) => local.some((q) => q.id === id));
    h.t.lane = [...order.filter((id) => id !== p.id), ...(result.over ? [] : [p.id])].join(',');
  }
}
export function outing(v: View) {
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
    actions,
  } = v;
  const { n, t } = u,
    team = local.filter((q) => q !== p);
  const a = (key: string) => actions.find((z) => z.key === key);
  const sky = climate(s)[1],
    storm = sky === '⛈' || sky === '❄❄';
  if (step === 30) {
    const choices = ['🦊', '🐸', '🦋', '🐻', '🐬'];
    for (const [i, symbol] of choices.entries())
      if (n['card' + i]) {
        act(
          'card.' + i,
          symbol + ' →',
          (_, id) => {
            const q = s.people[id],
              r = book(x, id);
            add(u, 'card' + i, -1);
            add(r, 'card' + i);
            r.t.previous = p.id;
            bond(s, p, q, 4);
          },
          { options: people(team) },
        );
      }
    const owner = s.people[t.previous];
    if (owner) show('🎴 ' + owner.firstName);
    if (p.lifeStage === 'child' && !t.imaginary)
      act(
        'friend',
        'Fantasivän|Imaginary friend',
        (_, val) => {
          t.imaginary = val;
        },
        { input: 'Namn|Name' },
      );
    if (a('puppets')) {
      const extra = (t.imaginary ? 1 : 0) + (n.bugs || 0) + choices.filter((_, i) => n['card' + i]).length;
      const play = a('puppets')!,
        f = play.run;
      play.title = '🎭 ' + (t.imaginary || p.firstName) + ' · ★ ' + extra;
      play.run = (c, id) => {
        f(c, id);
        for (const q of local) q.needs.fun = clamp(q.needs.fun + extra * 3);
        log(s, home.id, p.firstName, play.title);
      };
    }
    const pool = Object.values(s.lots).find((l) => l.venueType === 'pool');
    if (pool && lot !== pool) act('visit', '→ ' + pool.name, (c) => c.sim.travel([p.id], pool.id));
    const dive = a('dive')!;
    dive.title = ['Öva från kanten|Practise at pool edge', 'Simhopp|Dive', 'Volt|Somersault'][
      Math.min(2, n.dive || 0)
    ];
    if (lot.venueType !== 'pool' && !Object.keys(lot.pools || {}).length) dive.why = '🏊';
  }
  if ([31, 32, 34].includes(step)) siteLink(v, 3, true);
  if (step === 31) {
    const order = (h.t.lane || '').split(',').filter((id) => local.some((q) => q.id === id));
    const lane = Object.values(lot.objects).some((o) => o.defId === 'square-bowling');
    if (!order.length && team.length && lane)
      act('series', 'Boka för gruppen|Book group game', () => {
        h.t.lane = [p, ...team].map((z) => z.id).join(',');
        for (const q of local) {
          const z = book(x, q.id);
          z.t.rolls = '';
          z.n.pins = 10;
          z.n.series = z.n.points = z.n.turn = 0;
        }
      });
    if (order.length) {
      show('🎳 ' + order.map((id) => s.people[id].firstName).join(' → '));
      if (order[0] !== p.id) a('bowl')!.why = s.people[order[0]].firstName;
      if (order.includes(p.id))
        act('withdraw', 'Lämna serien|Withdraw', () => {
          h.t.lane = order.filter((id) => id !== p.id).join(',');
        });
    }
    for (const q of local)
      if (x.books[q.id]?.n.series) show('🏆 ' + q.firstName + ' ' + x.books[q.id].n.series);
    if (a('prank'))
      a('prank')!.run = () => {
        for (const q of team) {
          const k = peekRel(s, p.id, q.id).friendship >= 35 ? 6 : -5;
          bond(s, p, q, k);
          q.needs.fun = clamp(q.needs.fun + k * 2);
        }
        train('prank');
      };
  }
  if (step === 32) {
    const craft = ['🧵', '🏺', '🍵', '📿'];
    for (const [i, label] of craft.entries()) {
      const key = 'art32.' + i,
        make = a(key)!;
      make.run = () => {
        const id = 'piece.' + newId(s, 'obj');
        h.t[id] = [
          label,
          p.firstName,
          lot.name,
          'D' + (day + 1),
          ['Linne', 'Lera', 'Porslin', 'Silver'][i],
        ].join(' · ');
        add(h, key);
        train(key);
      };
      for (const kind of ['sell', 'display']) {
        const use = a(kind + i);
        if (!use) continue;
        const original = use.run;
        use.run = (c, id) => {
          const piece = Object.keys(h.t).find((k) => k.startsWith('piece.') && h.t[k].startsWith(label));
          if (piece) {
            log(s, home.id, p.firstName, h.t[piece]);
            if (kind === 'display') h.t.exhibit = h.t[piece];
            delete h.t[piece];
          }
          return original(c, id);
        };
      }
    }
    if (h.t.exhibit) show(h.t.exhibit);
    for (const [key, desc] of Object.entries(h.t).filter(([k]) => k.startsWith('piece.'))) {
      const i = craft.findIndex((label) => desc.startsWith(label));
      if (i < 0) continue;
      act(
        'give.' + key,
        '🎁 ' + desc,
        (_, id) => {
          const recipient = book(x, id);
          recipient.t[key] = desc;
          delete h.t[key];
          add(h, 'art32.' + i, -1);
          add(recipient, 'art32.' + i);
          log(s, id, p.firstName, desc);
        },
        { options: neighbors.map((z) => [z.id, z.name]) },
      );
      if (i === 2)
        work(
          'serve.' + key,
          '🍵 ' + desc,
          5,
          () => {
            for (const q of local) {
              q.needs.hunger = 100;
              addMemory(s, q, { kind: 'other', importance: 1, text: desc });
            }
          },
          { group: team, cost: 5 },
        );
    }
  }
  if (step === 34) {
    const order = (h.t.lineup || '').split(',').filter((id) => local.some((q) => q.id === id));
    if (order.length) {
      show('♫ ' + order.map((id) => s.people[id].firstName).join(' → '));
      act('skip', 'Byt ordning|Change order', () => {
        h.t.lineup = [...order.slice(1), order[0]].join(',');
      });
      work(
        'concert',
        '♫ ' + s.people[order[0]].firstName,
        49,
        (c) => {
          const artist = s.people[order[0]],
            fans = Object.values(s.people).filter(
              (q) => q.location.kind === 'lot' && q.location.lotId === lot.id && q !== artist,
            );
          const r = book(x, artist.id),
            appeal = (r.n.concert || 0) + Math.max(...[0, 1, 2, 3].map((i) => r.n['music34.' + i] || 0));
          let tips = 0;
          for (const q of fans) {
            const score =
              appeal + (peekRel(s, q.id, artist.id).friendship > 25 ? 4 : 1) + (q.skills.music?.level || 0);
            tips += Math.min(9, score);
            q.needs.fun = clamp(q.needs.fun + score * 2);
            bond(s, artist, q, 3);
          }
          add(r, 'concert');
          pay(c, home.id, 15 + tips, 'Show');
          h.t.lineup = order.slice(1).join(',');
          log(s, home.id, artist.firstName, '📢 ' + fans.length + ' · $' + (15 + tips));
        },
        { group: order[0] === p.id ? [] : [s.people[order[0]]] },
      );
    } else
      act('lineup', 'Boka öppen scen|Book open stage', () => {
        h.t.lineup = local.map((q) => q.id).join(',');
      });
  }
  if (step === 35) {
    for (const k of ['slide', 'tub', 'shoes']) {
      const z = a(k)!;
      if (storm || (k === 'slide' && climate(s)[0] < 12)) z.why = sky;
      if (k === 'tub' && !adult) z.why = '18+';
    }
  }
  if (step === 36) {
    const here = siteLink(v, 4);
    if (here)
      for (const [k, goal] of [
        ['build', point(12, 9)],
        ['space', point(12, 9)],
        ['boost', point(16, 7)],
      ] as const)
        if (a(k)) a(k)!.goal = goal;
    if (a('boost') && !(n.astro || n.findings)) a('boost')!.why = '🔭';
    if (a('space')) {
      const f = a('space')!.run;
      a('space')!.run = (c, id) => {
        f(c, id);
        h.t.flight = p.firstName + ' · D' + (day + 1);
        add(h, 'flight');
      };
    }
    if (h.t.flight) show('🚀 ' + h.t.flight);
  }
  if (step === 37 && h.t.site) {
    const l = s.lots[h.t.site];
    if (h.n.campBack) {
      for (const z of actions) if (['site', 'duration', 'schedule'].includes(z.key)) z.why = '⛺';
      if (home.homeLotId && lot.id !== home.homeLotId)
        act('early', 'Avsluta resan och åk hem|End trip and go home', (c) => {
          const r = c.sim.travel(home.memberIds, home.homeLotId!);
          if (r.ok) {
            delete h.n.campBack;
            delete h.n.hired;
          }
          return r;
        });
    } else {
      act(
        'duration',
        'Antal dagar|Days',
        (_, id) => {
          h.n.duration = +id;
        },
        { options: [2, 3, 4, 5].map((i) => [String(i), i + ' d']) },
      );
    }
    const guests = others.filter((q) => q.householdId !== home.id);
    act(
      'campGuest',
      'Bjud en vän till lägret|Invite a friend to camp',
      (_, id) => {
        h.t.campGuest = id;
      },
      { options: people(guests) },
    );
    if (s.people[h.t.campGuest])
      act('uninvite', '✕ ' + s.people[h.t.campGuest].firstName, () => {
        delete h.t.campGuest;
      });
    for (const slot of [12, 18]) {
      const key = 'slot' + slot;
      act(
        key,
        slot === 12 ? 'Dagpass|Day session' : 'Kvällspass|Evening session',
        (_, id) => {
          h.n[key] = +id;
        },
        { options: (slot === 12 ? [11, 12, 13, 14] : [17, 18, 19, 20]).map((i) => [String(i), i + ':00']) },
      );
    }
    if (l) {
      const beds = Object.values(l.objects).filter((o) => o.defId.startsWith('bed')).length;
      show('⛺ ' + (h.n.tents || 0) + ' · 🛏 ' + beds + ' · ' + home.memberIds.length);
      act(
        'tent',
        'Res tvåmannatält|Pitch two-person tent',
        () => {
          add(h, 'tents');
        },
        { cost: 25 },
      );
      for (const role of ['🍲', '🔥', '🏹'])
        act(
          'role' + ['🍲', '🔥', '🏹'].indexOf(role),
          role + ' ' + (s.people[h.t['camp' + role.codePointAt(0)]]?.firstName || '–'),
          (_, id) => {
            h.t['camp' + role.codePointAt(0)] = id;
          },
          { options: people(local) },
        );
    }
  }
  if (step === 38) {
    const names = (h.t.regatta || '').split(',').filter((id) => local.some((q) => q.id === id));
    if (!names.length && team.length)
      act('challenge', 'Starta lagkamp|Start team challenge', () => {
        h.t.regatta = local.map((q) => q.id).join(',');
        h.n.round = 0;
        for (const q of local) book(x, q.id).n.roundScore = 0;
      });
    if (names.length) {
      show(
        sky + ' · ' + h.n.round + '/3',
        ...names.map((id) => s.people[id].firstName + ' · ' + x.books[id].n.roundScore),
      );
      if (names.includes(p.id))
        act('sideline', 'Bli publik|Spectate', () => {
          h.t.regatta = names.filter((id) => id !== p.id).join(',');
        });
      work(
        'round',
        'Nästa omgång|Next round',
        55,
        () => {
          const round = add(h, 'round');
          const table = names.map((id) => ({ id, b: book(x, id) }));
          for (const z of table) {
            add(
              z.b,
              'roundScore',
              (z.b.n.bow || 0) + (z.b.n.herbs || 0) + ((day + z.id.charCodeAt(z.id.length - 1) * round) % 7),
            );
            add(z.b, 'bow');
          }
          table.sort((a, b) => b.b.n.roundScore - a.b.n.roundScore);
          if (round >= 3) {
            h.t.regatta = '';
            log(s, home.id, s.people[table[0].id].firstName, '🏆 ' + table[0].b.n.roundScore);
            add(table[0].b, 'wins');
          }
        },
        { group: team.filter((z) => names.includes(z.id)), why: storm ? sky : '' },
      );
    }
  }
  if (step === 39) {
    const here = siteLink(v, 1, true);
    show(sky + ' · ' + local.map((q) => q.firstName + ' ⚡' + Math.round(q.needs.energy)).join(' · '));
    if (!h.n.gear)
      act(
        'kit',
        'Köp rep och hjälmar|Buy ropes and helmets',
        () => {
          h.n.gear = 1;
        },
        { cost: 45 },
      );
    const peak = a('peak')!;
    if (local.some((q) => q.needs.energy < 30) || storm || !h.n.gear)
      peak.why = storm ? sky : !h.n.gear ? '⛑' : '⚡ 30';
    if (here) {
      for (const [k, goal] of [
        ['peak', point(12, 4)],
        ['snow0', point(7, 6)],
        ['snow1', point(10, 6)],
        ['snow2', point(14, 6)],
        ['spa0', point(16, 13)],
        ['spa1', point(17, 15)],
        ['spa2', point(15, 15)],
        ['spa3', point(14, 16)],
      ] as const)
        if (a(k)) a(k)!.goal = goal;
    }
  }
  if (step === 40 || step === 41) {
    if ((h.n.temple || step === 40)&&!s.passages?.['sail:'+home.id]?.people.length) siteLink(v, 2, true);
    if (lot.id === town.t.site2) {
      if (storm) for (const z of actions) if (z.key.startsWith('move')||z.key==='board') z.why = sky;
      if (a('reef')) a('reef')!.goal = point(12, 21);
      if (a('dig')) a('dig')!.goal = point(11, 8);
    }
    if (step === 41) {
      if (!h.n.tools)
        act(
          'tools',
          'Köp utgrävningsverktyg|Buy excavation kit',
          () => {
            h.n.tools = 1;
          },
          { cost: 25 },
        );
      if (h.n.temple && h.n.tools && town.n.find3 && !h.n.vault)
        work(
          'vault',
          'Öppna stjärnvalvet|Open the star vault',
          43,
          () => {
            h.n.vault = 1;
            add(h, 'gem', 2);
            train('research');
          },
          { why: n.research >= 1 ? '' : '★ 1' },
        );
      if (h.n.temple && lot.id === town.t.site2) {
        const glyphs = ['☼', '☽', '✦'];
        const index = Math.min(3, h.n.seals || 0);
        if (index < 3) {
          const expected = (index + 1 + ((town.n.find3 || 0) % 2)) % 3;
          show('⌖ ' + glyphs[(expected + 2) % 3] + ' → ? → ' + glyphs[(expected + 1) % 3]);
          act(
            'seal',
            'Pröva sigill|Try seal',
            (_, val) => {
              if (+val !== expected) {
                h.n.seals = 0;
                p.needs.energy = clamp(p.needs.energy - 3);
              } else add(h, 'seals');
            },
            { options: glyphs.map((g, i) => [String(i), g]) },
          );
        } else if (!h.n.shrine)
          work(
            'shrine',
            'Öppna sidokammaren|Open side chamber',
            94,
            () => {
              h.n.shrine = 1;
              add(h, 'relic', 2);
              train('research');
              addMemory(s, p, { kind: 'other', importance: 3, text: lot.name + ' · ☼ ☽ ✦' });
            },
            { goal: point(10, 8) },
          );
        if (h.n.shrine) show('✓ ☼ ☽ ✦');
      }
      if (h.n.tools && a('dig')) a('dig')!.minutes = 12;
    }
  }
}
