import type { View, Option } from './model';
import { pay, clamp, log } from './model';
import { newId } from '../../core/ids';
import { harvestList, weigh } from '../produce';
import { bottleTitle, cropTitle, oakDays, valueOf, type Bottle } from './exhibits';
import { fail } from '../shared';

export function cellar(v: View) {
  const { s, x, p, u, home, h, day, act, work, train, show, lot } = v;
  const rack = x.cellars?.[home.id] ?? [];
  const fresh = harvestList(s, home.id);
  const key = u.t.blend;
  const selected = fresh.find((a) => a.id === key);
  const rows: Option[] = fresh.map((a) => [
    a.id,
    cropTitle(a) + ' × ' + a.amount + '|' + cropTitle(a, true) + ' × ' + a.amount,
  ]);
  const id = u.t.vintage;
  const bottle = rack.find((a) => a.id === id) ?? rack[0];
  if (fresh.length) {
    act(
      'primary',
      'Välj första råvaran|Choose first ingredient',
      (_, id) => {
        u.t.blend = id;
      },
      { options: rows },
    );
    if (selected) {
      show('🧺 ' + cropTitle(selected) + '|🧺 ' + cropTitle(selected, true));
      const options: Option[] = [
        ['one', 'Ren smak|Single flavour'],
        ...rows.filter(([k]) => k !== key || selected.amount >= 2),
      ];
      act(
        'aroma',
        'Välj blandning|Choose blend',
        (_, k) => {
          u.t.second = k;
        },
        { options },
      );
      const second = options.some(([k]) => k === u.t.second) ? u.t.second : 'one';
      const extra = fresh.find((a) => a.id === second);
      if (extra) show('+ ' + cropTitle(extra) + '|+ ' + cropTitle(extra, true));
      work(
        'crush',
        'Pressa skörden|Press harvest',
        5,
        () => {
          const batch = weigh(s, home.id, extra ? [key, extra.id] : [key]);
          if (!batch) return fail('Choose an available option.');
          const quality = clamp(
            Math.round(
              batch.reduce(
                (sum, a) => sum + 15 + 22 * a.quality - Math.min(16, Math.max(0, day - a.day) * 2),
                0,
              ) /
                batch.length +
                (u.n.press || 0) +
                (extra && extra.crop !== selected.crop ? 10 : 0),
            ),
          );
          const source = [p.firstName, ...new Set(batch.map((a) => a.source + ' · D' + (a.day + 1)))].join(
            ' · ',
          );
          put({ name: '', fruit: batch.map((a) => a.crop), source: source.slice(0, 300), quality });
        },
        { cost: 2, minutes: 20, binding: key + '.' + second },
      );
    }
  }
  function put(entry: Omit<Bottle, 'day' | 'id'>) {
    const b = { ...entry, id: newId(s, 'itm'), day };
    ((x.cellars ??= {})[home.id] ??= []).push(b);
    train('press');
    u.t.vintage = b.id;
    delete u.t.blend;
    delete u.t.second;
  }
  work(
    'press',
    'Pressa köpta äpplen|Press shop apples',
    5,
    () => {
      put({
        name: '',
        fruit: ['apple'],
        source: p.firstName + ' · ' + lot.name + ' · D' + (day + 1),
        quality: clamp(42 + (u.n.press || 0)),
      });
    },
    { cost: 12 },
  );
  if (!bottle) return;
  const b = bottle;
  show('🍾 × ' + rack.length + ' · ' + b.source + ' · ★ ' + b.quality);
  show(bottleTitle(b, day) + '|' + bottleTitle(b, day, true));
  if (rack.length > 1)
    act(
      'vintage',
      'Välj flaska|Select bottle',
      (_, id) => {
        u.t.vintage = id;
      },
      { options: rack.map((a) => [a.id, bottleTitle(a, day) + '|' + bottleTitle(a, day, true)]) },
    );
  act(
    'label',
    'Skriv etikett|Write label',
    (_, label) => {
      b.name = label.trim();
    },
    { input: 'Etikett|Label' },
  );
  if (b.stored === undefined) {
    act(
      'oak',
      'Lagra på ek|Age in oak',
      () => {
        b.stored = day;
      },
      { cost: 8 },
    );
  } else {
    act('seal', 'Buteljera · ' + oakDays(b, day) + ' d|Bottle · ' + oakDays(b, day) + ' d', () => {
      b.oak = oakDays(b, day);
      delete b.stored;
    });
  }
  const remove = () => {
    rack.splice(rack.indexOf(b), 1);
    delete u.t.vintage;
  };
  act('bottle', bottleTitle(b, day) + ' →|' + bottleTitle(b, day, true) + ' →', (c) => {
    remove();
    pay(c, home.id, valueOf(b, day), 'Nectar · ' + (b.name || b.fruit.join(' + ')) + ' · ' + b.source);
    log(s, home.id, p.firstName, bottleTitle(b, day) + ' · ' + b.source);
  });
  const family = v.local.filter((q) => q.id !== p.id);
  work(
    'juice',
    'Dela nektar · ' + (family.length + 1) + '|Share nectar · ' + (family.length + 1),
    5,
    () => {
      remove();
      for (const t of [p, ...family]) {
        t.needs.hunger = clamp(t.needs.hunger + 12);
        t.needs.fun = clamp(t.needs.fun + Math.ceil(b.quality / 10));
        t.needs.social = clamp(t.needs.social + family.length * 4);
      }
    },
    { minutes: 12, group: family, binding: b.id },
  );
}
