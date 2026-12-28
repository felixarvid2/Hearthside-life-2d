import type { Blueprint, Design } from '../../../life/studio/model';
import { levels } from '../../../life/studio/model';
import { designBytes, readDesign } from '../../../life/studio/share';
import { walkPreview } from '../../../life/studio/storeys';
import {
  type Book,
  type Page,
  box,
  btn,
  field,
  grid,
  h,
  heading,
  line,
  money,
  muted,
  panel,
  row,
  select,
  strong,
  t,
  tag,
  textInput,
  tr,
} from '../kit';
import { miniature } from './board';
import { estimate, stash } from './library';
import { routes } from './routes';
import { exportDesign, readButton } from './files';

const type = (a: Blueprint) => (a.kind === 'house' ? t('Hus', 'House') : t('Rum', 'Room'));
const chapter = (a: Blueprint) => (a.kind === 'room' ? 'library' : 'plans');
function review(b: Book, a: Blueprint) {
  const db = b.api.content;
  const furniture = new Map<string, number>();
  const finishes = new Set<string>();
  for (const o of a.objects) {
    furniture.set(o.defId, (furniture.get(o.defId) ?? 0) + 1);
    if (o.dyes) {
      finishes.add(o.dyes.body);
      finishes.add(o.dyes.detail);
    }
  }
  for (const v of [...a.cells.map((t) => t.finish), ...a.walls.flatMap((w) => [w.sideA, w.sideB])])
    if (v?.tint) finishes.add(v.tint);
  const contents = h(
    'details',
    {},
    h('summary', { text: t('Inköpslista och material', 'Shopping list and materials') }),
    line(
      a.walls.length +
        t(' väggar', ' walls') +
        ' · ' +
        (a.fences?.length ?? 0) +
        t(' staketdelar', ' fence sections') +
        ' · ' +
        (a.roofs?.length ?? 0) +
        t(' tak', ' roofs') +
        ' · ' +
        (a.pools?.length ?? 0) +
        t(' pooler', ' pools'),
    ),
  );
  if (finishes.size)
    contents.append(
      row(
        ...[...finishes]
          .slice(0, 24)
          .map((v) =>
            h('span', {
              title: v,
              attrs: { 'aria-label': v },
              style: {
                backgroundColor: v,
                width: '22px',
                height: '22px',
                border: '2px solid #5b3324',
                borderRadius: '4px',
              },
            }),
          ),
      ),
    );
  for (const [id, n] of furniture) {
    const def = db.objects[id]!;
    contents.append(
      row(
        h('img', {
          class: 'hb-thing',
          attrs: { src: b.api.thumbnails.furniture(id), alt: '', loading: 'lazy' },
        }),
        line(n + ' × ' + tr(def.name)),
        strong(money(def.price * n)),
      ),
    );
  }
  return box(
    heading(a.name, a.kind === 'house' ? 'home' : 'build'),
    row(tag(type(a)), tag(levels(a) + t(' plan', levels(a) === 1 ? ' floor' : ' floors'))),
    miniature(b, a),
    estimate(b, a),
    contents,
    routes(b, a),
  );
}
function selected(b: Book, a: Design) {
  return box(
    review(b, a),
    row(
      exportDesign(b, a),
      btn(t('Öppna i biblioteket', 'View in library'), () => b.go(chapter(a), undefined, a.id), 'book'),
    ),
  );
}
export const share: Page = {
  id: 'share',
  group: 'studio',
  icon: 'export',
  title: () => t('Dela skapelser', 'Share creations'),
  draw(b) {
    const saved = b.s.journal!.designs;
    const choice = select(
      saved.map((a) => [a.id, type(a) + ' · ' + a.name]),
      b.focus,
    );
    const outgoing = box();
    const picked = () => {
      const a = saved.find((r) => r.id === choice.value);
      if (a) outgoing.replaceChildren(selected(b, a));
    };
    choice.onchange = picked;
    picked();
    const incoming = box();
    const read = readButton(b, t('Välj ritningsfil', 'Choose design file'), designBytes, (text) => {
      b.message('');
      incoming.replaceChildren();
      const r = readDesign(b.api.content, text);
      if (!r.ok) {
        b.message(tr(r.reason), true);
        return;
      }
      const a = r.plan,
        check = walkPreview(b.s, b.api.content, a);
      const name = textInput(a.name, 42);
      incoming.append(review(b, a));
      if (!check.ok)
        incoming.append(
          line(
            t('Granska gångvägarna före bygge. ', 'Check the routes before you build. ') + tr(check.reason),
          ),
        );
      incoming.append(
        field(t('Namn på din kopia', 'Name your copy'), name),
        muted(
          t(
            'Inget dras från hushållet förrän du bygger. Originalet ligger kvar.',
            'Building is the only cost. The original stays in your library.',
          ),
        ),
        row(
          btn(
            t('Spara en kopia', 'Save a copy'),
            () => stash(b, { ...a, name: name.value }, chapter(a)),
            'save',
            true,
          ),
          btn(
            t('Avbryt', 'Cancel'),
            () => {
              b.message('');
              incoming.replaceChildren();
            },
            'close',
          ),
        ),
      );
    });
    const receive = panel(heading(t('Öppna en ritning', 'Open a design'), 'import'), read, incoming);
    const send = panel(
      heading(t('Skicka en ritning', 'Send a design'), 'export'),
      muted(
        t(
          'Endast ritningens namn, byggdelar, färger och möbler följer med. Filen innehåller inga hushåll eller foton.',
          'Only the design name, structures, colours and furnishings are shared. Your families and photos stay here.',
        ),
      ),
    );
    if (saved.length) send.append(field(t('Mina skapelser', 'My creations'), choice), outgoing);
    else
      send.append(
        row(
          btn(t('Spara ett rum', 'Save a room'), () => b.go('library'), 'build'),
          btn(t('Spara ett hus', 'Save a house'), () => b.go('district'), 'home'),
        ),
      );
    return grid(receive, send);
  },
};
