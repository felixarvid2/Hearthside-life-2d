import {finds} from '../../world/ruins'
import type { PlacedObject } from '../../core/types';
import { type Book, h, box, strong, muted, row, tag, t, icon } from './kit';
import type { View } from '../../life/square/model';
import { caseNo, collections } from '../../life/square/museum';
import { artOf, artistLabel, artsOf, materials } from '../../world/handmade';
import { sculpt } from '../../../pixel/miniatures';
import './handmade.css';

export function collection(b: Book, v: View) {
  const { s, x, home, h: stock, lot, town } = v;
  const site = s.lots[town.t.site0],
    here = site?.id === lot.id;
  const intro = box();
  const en = t('sv', 'en') === 'en';
  const entries = new Map<string, HTMLElement>();
  const gifts = x.gifts || [];
  const counts = collections.map((_, i) => town.n['find' + i] || 0);
  const left = counts.slice(0, 5).filter(Boolean).length,
    right = counts.slice(5).filter(Boolean).length;
  const ledger = h(
    'details',
    { class: 'town-archive' },
    h('summary', {}, icon('list', 18), strong(t('Gåvor och utlån', 'Donations and loans'))),
  );
  ledger.append(row(tag(left + '/5 · $125'), tag(right + '/8 · $250'), tag(left + right + '/13 · $400')));
  for (const [i, names] of collections.entries()) {
    const records = gifts.filter((g) => g.item === i);
    const v = box(strong(names[+en] + ' · ' + counts[i]));
    if (i < 5) {
      const n = stock.n[i < 3 ? 'find' + i : i === 3 ? 'gem' : 'relic'] || 0;
      v.append(muted(t('I familjen ', 'In the household ') + n));
    }
    const seen = new Set(records.map((g) => g.home));
    for (const [id, rec] of Object.entries(x.books)) {
      if (seen.has(id) || !rec.n['museum' + i] || !s.households[id]) continue;
      v.append(
        muted(s.households[id].name + ' × ' + rec.n['museum' + i] + ' · ' + (rec.t['museum' + i] || '')),
      );
    }
    for (const g of records.slice(-10).reverse())
      v.append(
        muted((g.artifact!==undefined?finds[g.artifact][+en]+' · ':'')+g.name + ' · ' + t('Dag ', 'Day ') + (g.day + 1) + (g.until ? ' → ' + (g.until + 1) : '')),
      );
    ledger.append(v);
  }
  const card = (o: PlacedObject, owned: boolean) => {
    const a = artOf(o);
    const i = caseNo(o);
    if (i < 0 && !a) return;
    const name = a ? artistLabel(o, en) : collections[i][+en];
    const g = gifts.find((e) => e.object === o.id || e.item === i);
    if (!a && !counts[i]) return;
    const thumb = a
      ? sculpt(
          b.api.content.objects[o.defId],
          undefined,
          0,
          0,
          o.dyes,
          undefined,
          { handmade: a },
          o.finishes,
        )?.c
      : icon('star', 32);
    const status = owned
      ? t('Kan ställas ut', 'Available to exhibit')
      : g?.until
        ? t('Utlånad till dag ', 'On loan until day ') + (g.until + 1)
        : t('Museets samling', 'Permanent collection');
    const body = box();
    entries.set(o.id, body);
    const info = h(
      'details',
      { class: 'craft-piece', dataset: { object: o.id } },
      h('summary', {}, thumb, h('span', {}, strong(name), muted(status))),
    );
    if (a)
      info.append(row(tag(materials[a.material][+en]), tag(a.place), tag(t('Dag ', 'Day ') + (a.day + 1))));
    if (g) info.append(muted(g.name + ' · ' + g.seen + t(' besök', ' visits')));
    info.append(body);
    if (b.target === o.id) {
      info.open = true;
      intro.prepend(info);
    } else intro.append(info);
  };
  if (site) for (const o of Object.values(site.objects)) card(o, false);
  const family = artsOf(s, home);
  if (here && v.adult && family.length) {
    intro.append(strong(t('Familjens hantverk', 'Your family’s work')));
    for (const { o } of family) card(o, true);
  } else if (!here)
    intro.append(
      muted(
        t(
          'Besök museet för att låna ut eller skänka era alster.',
          'Visit the museum to lend or donate your work.',
        ),
      ),
    );
  intro.append(ledger);
  return {
    intro,
    entries,
    summary: row(
      tag(t('Fynd ', 'Finds ') + left + '/5'),
      tag(t('Konst ', 'Art ') + right + '/8'),
      tag(t('Lån ', 'Loans ') + gifts.filter((g) => g.until).length),
    ),
  };
}
