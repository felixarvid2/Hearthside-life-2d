import type { Person } from '../../core/types';
import { type LifeContext, fail } from '../shared';
import { type View, book, add, clamp, log, pay, type Option, type Entry } from './model';
import {
  ruins,
  specimen,
  finds,
  gateClue,
  glyphs,
  weights,
  mass,
  targetMass,
  rotateStone,
  solved,
} from '../../world/ruins';
import { addMemory } from '../../sim/relationships';
import { point } from '../chapter';
import { reserved, outingPanel } from './resort';
import { donate } from './district';
import { museumPrize } from './museum';

export const seedOf = (v: View) => Math.abs(v.s.seed) % 961;
export const tracked = (h: Entry) => finds.map((_, i) => i).filter((i) => h.n['antique.' + i]);
export const countAt = (h: Entry, i: number) => tracked(h).filter((k) => Math.floor(k / 4) === i).length;
export const waiting = (h: Entry) => tracked(h).filter((i) => h.n['antique.' + i] < 3);
export function fitted(h: Entry) {
  return tracked(h).filter((k) => [1, 2, 3].includes(h.n['antique.' + k])).length;
}
export const onSite = (p: Person, site: string | undefined, [x, z]: number[]) => {
  const l = p.location;
  return (
    l.kind === 'lot' && l.lotId === site && !l.level && Math.hypot(l.x - (x + 0.5), l.z - (z + 0.5)) < 1.6
  );
};
function gain(v: View, c: LifeContext) {
  const { p, train } = v;
  train('research');
  c.sim.practice(p, p.lifeStage === 'child' ? 'creativity' : 'research', 16);
}
function item(v: View, id: number) {
  const a = specimen(id, seedOf(v));
  v.h.n['antique.' + id] = 1;
  v.h.n['dugOn.' + id] = v.day + 1;
  v.h.n.lastUnearthed = id + 1;
  add(v.h, 'relic');
  add(v.u, 'dig');
  log(v.s, v.home.id, v.p.firstName, '🏺 ' + a.name[0] + ' · ' + ruins[Math.floor(id / 4)].name[0]);
}
function gallery(v: View) {
  const { h, p, s, act, work, town, lot, train, home, u } = v;
  const atMuseum = lot.id === town.t.site0;
  const pending = waiting(h);
  const uncatalogued = (h.n.relic || 0) - fitted(h);
  for (const i of tracked(h)) {
    const k = 'antique.' + i,
      a = specimen(i, seedOf(v)),
      stage = h.n[k];
    if (stage === 1) {
      work(
        'scrub.' + i,
        'Rengör|Clean',
        65,
        (c) => {
          h.n[k] = 2;
          c.sim.practice(p, p.lifeStage === 'child' ? 'creativity' : 'research', 5);
        },
        { minutes: h.n.tools ? 5 : 12, binding: String(i) },
      );
    }
    if (stage === 2) {
      act(
        'date.' + i,
        'Datera fyndet|Date find',
        (c, val) => {
          const correct = a.replica ? 3 : a.period;
          if (+val !== correct) {
            h.n['inspect.' + i] = 1;
            p.needs.energy = clamp(p.needs.energy - 1);
            return;
          }
          h.n[k] = a.replica ? 4 : 3;
          delete h.n['inspect.' + i];
          gain(v, c);
          if (a.replica) add(h, 'relic', -1);
          else add(h, 'gem');
          log(s, home.id, p.firstName, (a.replica ? '◎ ' : '✦ ') + a.name[0]);
        },
        { options: ['0', '1', '2', '3'].map((n) => [n, n]) },
      );
    }
    if (stage === 3) {
      work(
        'offer.' + i,
        'Skänk till museet|Donate to museum',
        94,
        (c) => {
          if (!atMuseum) return fail('Visit the museum.');
          if (!h.n.relic) return fail('Activity cancelled.');
          add(h, 'relic', -1);
          h.n[k] = 5;
          donate(v, 4, i);
          museumPrize(c);
          add(u, 'endowed');
        },
        { minutes: 7, goal: point(12, 11), binding: String(i) },
      );
      act('value.' + i, 'Sälj|Sell', (c) => {
        h.n[k] = 6;
        add(h, 'relic', -1);
        pay(c, home.id, a.worth, a.name[0]);
      });
    }
  }
  if (uncatalogued > 0) {
    // Finds from older saves have no material sample to test.
    work('verify', 'Datera tidigare fynd|Date an older find', 43, (c) => {
      add(h, 'relic', -1);
      train('research');
      if (!(u.n.research % 2)) {
        pay(c, home.id, 75, 'Artifact');
        add(h, 'gem');
      }
    });
  }
  if (pending.length && atMuseum) {
    work(
      'expert',
      'Jämför med museets samling|Compare with the museum collection',
      43,
      (c) => {
        for (const i of pending) {
          h.n['antique.' + i] = 2;
          h.n['inspect.' + i] = 1;
        }
        gain(v, c);
      },
      { minutes: 15, goal: point(12, 11) },
    );
  }
}
export function archive(v: View, end = false) {
  const { s, p, h, u, town, home, lot, show, work, act } = v;
  outingPanel(v);
  if (!h.n.tools)
    act(
      'tools',
      'Köp utgrävningsverktyg|Buy excavation kit',
      () => {
        h.n.tools = 1;
      },
      { cost: 25 },
    );
  if (!h.n.temple) {
    show('Sök vid 5,2|Search at 5,2');
    return;
  }
  const site = town.t.site2;
  const here = site === lot.id;
  const seed = seedOf(v);
  if (here && !h.n.shrine && !(h.n.seals >= 3)) {
    // The three seals are also on the rubbing found at the coast.
    // Solving it there still leaves the party to find and open the door.
    act(
      'seal',
      'Pröva sigill|Try seal',
      (_, val) => {
        if (+val === gateClue(h.n)) add(h, 'seals');
        else {
          h.n.seals = 0;
          p.needs.energy = clamp(p.needs.energy - 2);
        }
      },
      { options: glyphs.map((g, i) => [String(i), g]) },
    );
  }
  if (!h.n.gate) {
    act(
      'gate',
      'Sol → måne → …|Sun → moon → …',
      (_, id) => {
        if (id !== 'sun') return fail('Try again');
        h.n.gate = 1;
        if (!h.n.seals) h.n.sigilKey = (town.n.find3 || 0) % 2;
      },
      {
        options: [
          ['moon', '☽'],
          ['sun', '☀'],
        ],
      },
    );
    return;
  }
  gallery(v);
  const research = u.n.research || 0;
  for (const [i, r] of ruins.entries()) {
    const at = onSite(p, site, r.door),
      open = !!h.n[r.open];
    const key = i ? 'dig' + i : 'dig';
    const depth = countAt(h, i);
    if (open && depth === 4) continue;
    const blocked = reserved(u)
      ? '…'
      : i >= 1 && !h.n.tools
        ? '⛏'
        : i === 2 && !h.n.shrine
          ? '☽'
          : i === 3 && (!h.n.tide || !town.n.find3)
            ? '≋ · 🏛 ◆'
            : research < Math.max(0, i - 1)
              ? '★ ' + (i - 1)
              : '';
    if (open) {
      const id = i * 4 + depth;
      const call = () => item(v, id);
      work(
        key,
        'Gräv ut|Excavate',
        94,
        () => {
          if (!here || !onSite(p, site, r.dig)) return fail('Visit the dig site.');
          call();
        },
        {
          minutes: h.n.tools ? 9 : 15,
          goal: point(r.dig[0], r.dig[1]),
          why: blocked,
          binding: i || depth ? String(id) : '',
        },
      );
      continue;
    }
    if (!at || end)
      work(
        'study' + i,
        'Undersök ingång|Inspect entrance',
        43,
        (c) => {
          if (onSite(p, site, r.door)) {
            h.n['survey' + i] = 1;
            c.sim.practice(p, p.lifeStage === 'child' ? 'creativity' : 'research', 6);
          }
        },
        { minutes: 4, goal: point(r.door[0], r.door[1]), why: blocked },
      );
    if (!at) continue;
    const props = { why: blocked };
    const unlock = (c: LifeContext) => {
      h.n[r.open] = 1;
      gain(v, c);
      if (i === 3) add(h, 'gem', 2);
      addMemory(s, p, { kind: 'other', importance: 3, text: lot.name + ' · ' + r.glyph + ' ' + r.name[0] });
      log(s, home.id, p.firstName, r.name[0] + ' ✓');
    };
    let ready = false;
    if (i === 1) {
      ready = h.n.seals >= 3;
    } else if (i === 2) {
      const bits = h.n.counterweight || 0;
      ready = mass(bits) === targetMass(seed);
      act(
        'weigh',
        'Ändra vikt|Change weights',
        (_, val) => {
          h.n.counterweight = (bits ^ (1 << +val)) & 15;
        },
        { ...props, options: weights.map((w, i) => [String(i), String(w)]) },
      );
    } else if (i === 3) {
      const rings = h.n.astrolabe || 0;
      ready = rings === solved(seed);
      act(
        'stars',
        'Vrid en ring|Turn a ring',
        (_, val) => {
          h.n.astrolabe = rotateStone(rings, +val);
        },
        { ...props, options: ['0', '1', '2'].map((n) => [n, n]) },
      );
    }
    if (ready)
      work(r.open, 'Öppna|Open', 94, unlock, { ...props, minutes: 6, goal: point(r.door[0], r.door[1]) });
  }
}
