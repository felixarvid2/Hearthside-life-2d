import type { WorldState } from '../../core/types';
import { hashString } from '../../sim/context';
import { book, add, clamp, log, pay, bond, type View, type Entry } from './model';
import { addMemory } from '../../sim/relationships';
import { point } from '../chapter';
import { guild } from './guilds';

export const sections = ['☀', '☽', '⚓', '♦'];
export const halfLight = [
  'Fyren har slocknat. Ett grönt sken rör sig längs stranden.|The beacon went out. A green light moves along the shore.',
  'Glasbiten passar i en lins. Spåren går till blomsterrabatten.|This glass fits a lens. Tracks lead to the flower bed.',
  'I rabatten ligger fiskarens rep. Vem lånade det sist?|The fisher’s rope is in the flower bed. Who borrowed it last?',
  'De två gillena släckte fyren när de grälade. Hjälp dem att dela ljuset.|The rival guilds put out the beacon. Help them share its light.',
  'Ljuset leder båda gillena hem.|The light guides both guilds home.',
];
export function beaconPattern(s: WorldState, h: Entry) {
  const seed = hashString(
    [s.seed, h.t.solution || '⚓', h.n['witness.2'] || 0, h.t.lensOwner || ''].join('.'),
  );
  return [0, 1, 2].map((i) => ((seed >>> (i * 5)) % 3) + 1);
}
export function lenses(h: Entry) {
  return [0, 1, 2].map((i) => h.n['ring.' + i] || 0);
}
export function mystery(v: View) {
  const { s, h, home, town, lot, act, work, show, p, day, x } = v;
  const phase = Math.min(4, Math.max(0, h.n.mystery || 0)),
    here = lot.id === town.t.harbour;
  show('⌖ ' + phase + '/4', halfLight[phase]);
  if (phase >= 4) {
    show('☀ ' + (h.t.solution || 'Solsund'));
    if (h.t.lensOwner) show('✦ ' + h.t.lensOwner);
    return;
  }
  const advance = (path: string, precision = false) => {
    add(h, 'mystery');
    if (path) h.t.solution = path;
    if (h.n.mystery === 4) {
      add(h, 'prestige', precision ? 9 : 5);
      const which = h.t.solution || '🎣';
      const text = 'Solsund · ' + which + ' · ' + p.firstName;
      h.t.lensOwner = p.firstName;
      town.n.beacon = day + 1;
      town.t.keeper = p.id;
      if (precision) {
        add(h, 'sun');
        add(h, 'moon');
        add(h, 'seaCharts');
      }
      addMemory(s, p, { kind: 'other', text, importance: 3 });
      log(s, home.id, p.firstName, text);
      for (let i = 0; i < 3; i++) {
        const q = guild(s, i);
        if (!q || q === p) continue;
        const u = book(x, q.id);
        add(u, 'relief');
        q.needs.fun = clamp(q.needs.fun + 20);
        bond(s, p, q, precision ? 12 : 6);
        addMemory(s, q, { kind: 'other', text, importance: 2, withId: p.id });
      }
    }
  };
  const fisher = guild(s, 2);
  const testimony =
    phase === 2 &&
    fisher &&
    fisher !== p &&
    fisher.location.kind === 'lot' &&
    fisher.location.lotId === lot.id;
  const stops = [point(16, 28), point(8, 18), point(23, 19), point(16, 9)];
  if (here)
    work(
      'clue',
      [
        'Sök på stranden|Search the beach',
        'Följ spåren|Follow tracks',
        testimony ? 'Tala med fiskaren|Question fisher' : 'Läs fiskarens loggbok|Read the fisher’s log',
        'Tänd fyren tillsammans|Relight the beacon together',
      ][phase],
      [67, 43, 88, 44][phase],
      (_, __, ___, attended) => {
        if (phase === 2) {
          const named = fisher && attended?.includes(fisher.id);
          if (named) bond(s, p, fisher, 9);
          advance(named ? '🎣' : '📓');
        } else advance('');
      },
      { goal: stops[phase], group: testimony ? [fisher] : [] },
    );
  if (phase === 1 && h.n.donor)
    work('museum', 'Jämför med museets fynd|Compare museum specimens', 43, () => {
      advance('🏛');
      add(h, 'mystery');
    });
  if (phase === 2 && h.t.secret)
    work('rumour', 'Följ gårdsfestens rykte|Follow the party rumour', 88, () => advance('⛲'));
  if (phase === 2 && (h.n['witness.0'] || h.n['witness.1']) && h.n['witness.2'])
    work('statements', 'Jämför vittnesmål|Compare testimonies', 17, () => advance('☀☽'));
  if (phase === 3 && here) {
    const target = beaconPattern(s, h);
    const mine = lenses(h);
    const solution = mine.every((z, i) => target[i] === z);
    const peers = [guild(s, 0), guild(s, 1)].flatMap((q) =>
      q && q !== p && q.location.kind === 'lot' && q.location.lotId === lot.id ? [q] : [],
    );
    for (let i = 0; i < 3; i++)
      act('ring.' + i, sections[mine[i]], () => {
        h.n['ring.' + i] = (mine[i] + 1) % 4;
        if (i < 2) h.n['ring.' + (i + 1)] = (mine[i + 1] + 1) % 4;
      });
    act('clearDial', 'Börja om|Restart', () => {
      for (const i of [0, 1, 2]) h.n['ring.' + i] = 0;
    });
    work('prism', 'Slipa linsen med gillena|Polish the lens with the guilds', 43, () => advance('', true), {
      goal: point(16, 9),
      group: peers,
      why: solution ? '' : 'Ställ in ljusens ordning|Match the lights',
    });
  }
}
const wishes = [
  ['Önska välstånd|Wish for wealth', 'En påse med mynt|A purse of coins', 'Snålt med mynt|Only a few coins'],
  [
    'Önska vänskap|Wish for friendship',
    'En gemensam fest|Celebrate together',
    'Ett pinsamt eko|An awkward echo',
  ],
  ['Önska växtkraft|Wish for growth', 'En rik skörd|A rich harvest', 'Ogräset frodas|The weeds flourish'],
  [
    'Önska en ledtråd|Wish for a clue',
    'Ett svar ur djupet|An answer from the depths',
    'En sömnlös natt|A sleepless night',
  ],
];
export function wishing(v: View) {
  const { s, u, h, p, lot, home, act, work, show, day, town } = v;
  if (lot.id !== town.t.harbour) return;
  const i = wishes[u.n.wishType] ? u.n.wishType : 0;
  const count = u.n.wish || 0;
  if (count && Number.isInteger(u.n.wishResult)) {
    const r = u.n.wishResult,
      line = wishes[Math.floor(r / 2)]?.[r % 2 ? 1 : 2];
    if (line)
      show(
        line
          .split('|')
          .map((z) => '⛲ ' + count + (r % 2 ? ' ✦ ' : ' ☂ ') + z)
          .join('|'),
      );
  }
  act(
    'wishType',
    'Önskebrunn|Wishing well',
    (_, id) => {
      u.n.wishType = +id;
    },
    { options: wishes.map((row, i) => [String(i), row[0]]) },
  );
  const selected = wishes[i][0];
  work(
    'well',
    selected,
    47,
    (c) => {
      const roll = hashString(s.seed + '.' + p.id + '.' + day + '.' + count + '.' + i) % 10;
      const hit = roll < (h.n.mystery >= 4 ? 8 : 6);
      add(u, 'wish');
      u.t.lastWish = (hit ? '✦ ' : '☂ ') + wishes[i][hit ? 1 : 2].split('|')[0];
      u.n.wishResult = 2 * i + (hit ? 1 : 0);
      u.n.wishTime = Math.ceil(s.clock.minutes);
      if (i === 0) pay(c, home.id, hit ? 45 : 3, 'Solsund');
      if (i === 1) {
        for (const j of [0, 1, 2]) {
          const q = guild(s, j);
          if (q && q.location.kind === 'lot' && q.location.lotId === lot.id) bond(s, p, q, hit ? 9 : -2);
        }
        p.needs.social = clamp(p.needs.social + (hit ? 35 : -6));
      }
      if (i === 2) {
        const garden = Object.values(s.lots[home.homeLotId || '']?.objects || {}).filter(
          (o) => o.garden?.crop,
        );
        for (const o of garden) {
          const a = o.garden!;
          if (hit) {
            a.water = 1;
            a.weeds = 0;
            a.growth = Math.min(a.need, a.growth + 1);
          } else a.weeds = 1;
        }
        if (hit) add(u, 'rareSeed');
        else p.needs.hygiene = clamp(p.needs.hygiene - 8);
      }
      if (i === 3) {
        if (hit) {
          add(h, 'witness.0');
          add(h, 'witness.2');
          add(u, 'astro');
        } else add(u, 'nightmare');
      }
      addMemory(s, p, { kind: 'other', importance: 1, text: 'Solsund · ' + u.t.lastWish });
    },
    { goal: point(16, 9), cost: 12, binding: String(i) },
  );
}
