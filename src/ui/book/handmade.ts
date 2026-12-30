import { type Book, h, panel, field, box, btn, strong, muted, row, tag, t } from './kit';
import { type View } from '../../life/square/model';
import { artistLabel, artsOf, artColours, materials } from '../../world/handmade';
import { sculpt } from '../../../pixel/miniatures';
import { toast } from '../kit/components';
import { localize } from '../language';
import { motif } from './ink';
import './handmade.css';

export function craftView(b: Book, v: View) {
  const { s, home, h: rec } = v;
  const settings = h(
    'details',
    { class: 'craft-settings' },
    h('summary', {}, strong(t('Färg och broderi', 'Colours and embroidery'))),
  );
  const palette = h('div', { class: 'craft-palette' });
  const colours = t(
    'Grön|Röd|Orange|Lila|Lime|Blå|Guld|Silver',
    'Teal|Red|Orange|Purple|Lime|Blue|Gold|Silver',
  ).split('|');
  artColours.forEach((c, i) => {
    const choose = h('button', {
      type: 'button',
      ariaLabel: colours[i],
      title: colours[i],
      attrs: { 'aria-pressed': String((rec.n.paint || 0) === i) },
      onClick: () =>
        b.run({ kind: 'square', step: 32, key: 'paintStyle', personId: b.p.id, value: String(i) }),
    });
    choose.style.backgroundColor = c;
    palette.append(choose);
  });
  settings.append(palette, motif(b, v));
  const before = box(),
    after = box(settings);
  const entries = new Map<string, HTMLElement>();
  const all = artsOf(s, home);
  for (const { a, o, displayed } of all) {
    const ops = box();
    entries.set(o.id, ops);
    const en = t('sv', 'en') === 'en';
    const title = artistLabel(o, en);
    const fig = sculpt(
      b.api.content.objects[o.defId],
      undefined,
      0,
      0,
      o.dyes,
      undefined,
      { handmade: a },
      o.finishes,
    );
    const art = fig?.c as HTMLCanvasElement;
    const holder = !displayed && a.wearer && s.people[a.wearer];
    const state = displayed
      ? t('Framme', 'On display')
      : holder
        ? holder.firstName
        : t('Förvarad', 'In storage');
    const card = h(
      'details',
      { class: 'craft-piece', dataset: { object: o.id } },
      h('summary', {}, art, h('span', {}, strong(title), muted(state + ' · ' + materials[a.material][+en]))),
      row(tag(t('Dag ', 'Day ') + (a.day + 1)), tag(a.place), tag(t('Använt ', 'Used ') + a.uses + ' ×')),
      muted(a.history.join(' → ')),
    );
    if (!displayed && home.homeLotId === s.activeLotId) {
      const place = btn(
        t('Välj plats själv', 'Choose a spot'),
        () => {
          const i = home.inventory.findIndex((e) => e.object.id === o.id);
          if (i < 0) return;
          b.close();
          b.api.setMode('buy');
          const result = b.api.startPlaceFromInventory(i);
          if (!result.ok) toast(localize(result.reason), 'error');
        },
        'move',
        true,
      );
      place.dataset.place = o.id;
      card.append(place);
    }
    card.append(ops);
    if (b.target === o.id) {
      card.open = true;
      before.prepend(card);
    } else before.append(card);
  }
  if (all.length) after.prepend(h('h3', { text: t('Hantverk', 'Make a piece') }));
  before.classList.add('craft-works');
  return { before, after, entries };
}
