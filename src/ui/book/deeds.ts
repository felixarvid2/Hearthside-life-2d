import type { View } from '../../life/square/model';
import { duties, impression } from '../../life/square/deeds';
import { type Book, box, row, btn, h, t, tr, muted, tag, strong } from './kit';
import './deeds.css';

const palette = [
  '#a6bd7f',
  '#ffdda3',
  '#60b6c1',
  '#b66c43',
  '#714440',
  '#98525d',
  '#f3ac55',
  '#d8b073',
  '#4e8e87',
  '#795874',
];
function picture(ink: string, title: string) {
  const c = h('canvas', { attrs: { width: '82', height: '82', 'aria-label': title, role: 'img' } });
  const g = c.getContext('2d')!;
  g.fillStyle = '#774444';
  g.fillRect(0, 0, 82, 82);
  for (let i = 0; i < 256; i++) {
    const a = Number(ink[i]) || 0;
    const x = (i % 16) * 5 + 1,
      y = Math.floor(i / 16) * 5 + 1;
    g.fillStyle = palette[a] || palette[0];
    g.fillRect(x, y, 5, 5);
    g.fillStyle = a === 0 ? '#94af77' : '#fbecc955';
    if (a === 2) g.fillRect(x + 1, y + 2, 3, 1);
    else if (a === 3 || a === 6) g.fillRect(x, y, 4, 2);
    else if (i % 3 === 0) g.fillRect(x + 2, y + 2, 1, 1);
  }
  return box(c, muted(title));
}
function compare(before: string, after: string) {
  return h(
    'div',
    { class: 'house-pair' },
    picture(before, t('Före', 'Before')),
    strong('→'),
    picture(after, t('Efter', 'After')),
  );
}
export function archive(b: Book, v: View) {
  const { s, x, home, h: HH, p } = v,
    site = s.lots[home.homeLotId || ''];
  if (!site) return;
  const seq = Object.values(s.lots)
    .flatMap((place) => {
      const deed = x.books[place.id];
      return Object.keys(deed?.t || {})
        .filter((key) => /^key\.\d+\.start$/.test(key))
        .flatMap((z) => {
          const k = z.slice(0, -5),
            family = deed.t[k + 'family'];
          if (family ? family !== home.id : place.id !== site.id) return [];
          return [
            {
              key: k,
              place,
              deed,
              gen: deed.n[k + 'generation'] || Number(z.split('.')[1]),
              day: deed.n[k + 'submitted'] || 1,
            },
          ];
        });
    })
    .sort((a, b) => b.day - a.day || b.gen - a.gen);
  if (!seq.length && !HH.t.promise) return;
  const board = box(),
    taken = new Set<string>(),
    ix = t('sv', 'en') === 'sv' ? 0 : 1;
  board.classList.add('family-deeds');
  const title = (i: number) => t('Generation ', 'Generation ') + i;
  if (HH.t.promise && HH.t.before) {
    const current = impression(site, v.db);
    const ready = current.version !== HH.n.baseDesign;
    const goal = duties[HH.n.duty] || duties[0];
    const family = box(
      row(strong(HH.t.promise), tag(title(HH.n.generation || 1))),
      compare(HH.t.before, current.ink),
    );
    const ticks = [
      [HH.t.heir && s.people[HH.t.heir]?.firstName, t('Arvinge', 'Heir')],
      [HH.t.business, t('Verksamhet', 'Business')],
      [HH.t.recipe && tr(v.db.recipes[HH.t.recipe]?.name||''), t('Recept', 'Recipe')],
      [ready && site.name, t('Ombyggnad', 'Renovation')],
    ];
    family.append(row(...ticks.map(([name, field]) => tag(name ? '✓ ' + name : '□ ' + field))));
    family.append(muted('→ ' + goal.split('|')[ix]));
    if (HH.t.founder === p.id) {
      const delegation = v.actions.find((a) => a.key === 'pass');
      if (delegation && !delegation.why) {
        const send = btn(
          t('Överlämna nycklarna', 'Hand over the keys'),
          () => {
            if (b.run({ kind: 'square', step: 59, key: 'pass', personId: p.id })) {
              b.close();
              b.api.view.focusPerson(p.id);
            }
          },
          'family',
          true,
        );
        send.dataset.key = 'pass';
        taken.add('pass');
        family.append(send);
      }
    }
    board.append(family);
  }
  for (const record of seq) {
    const { gen, day, key, deed, place } = record,
      entry = deed.t;
    const address = entry[key + 'address'] || place.name;
    const kept = deed.n[key + 'kept'];
    const words = (duties[deed.n[key + 'duty']] || duties[0]).split('|')[ix];
    const open = () =>
      box(
        compare(entry[key + 'start'], entry[key + 'end'] || entry[key + 'start']),
        strong(entry[key + 'phrase'] || address),
        muted(
          [address, entry[key + 'firm'], tr(v.db.recipes[entry[key + 'recipe']]?.name||''), entry[key + 'keepsake']]
            .filter(Boolean)
            .join(' · '),
        ),
        muted((kept ? '✓ ' : '□ ') + words + (kept ? ' · D' + kept : '')),
      );
    const details = h(
      'details',
      {},
      h(
        'summary',
        {},
        strong((kept ? '★ ' : '') + title(gen) + ' · ' + entry[key + 'names']),
        tag('D' + day),
      ),
    );
    const fill = () => {
      if (details.open && details.childElementCount === 1) details.append(open());
    };
    details.ontoggle = fill;
    if (!HH.t.promise && record === seq[0]) {
      details.open = true;
      fill();
    }
    board.append(details);
  }
  return { board, taken };
}
