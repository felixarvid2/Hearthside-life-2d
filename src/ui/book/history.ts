import {importAppearance} from '../../characters/creator'
import { familyCircle, timeline, type Kin, type TimelineKind } from '../../life/history';
import { STAGE_LABELS } from '../../core/lifeStages';
import { partnerOf } from '../../sim/family';
import { displayPhoto } from './album';
import { visit } from './move';
import {
  type Page,
  box,
  btn,
  check,
  field,
  h,
  heading,
  icon,
  line,
  muted,
  panel,
  portrait,
  row,
  select,
  strong,
  t,
  tag,
  time,
  tr,
} from './kit';

export const history: Page = {
  id: 'history',
  icon: 'family',
  group: 'family',
  title: () => t('Familjens historia', 'Family history'),
  draw(b) {
    const { s, p } = b;
    const kin = familyCircle(s, p.id);
    const target = kin.find((k) => k.id === b.focus) ?? kin.find((k) => k.id === p.id)!;
    const children = kin.filter((k) => k.parents.includes(target.id));
    const parents = kin.filter((k) => target.parents.includes(k.id));
    const grand = kin.filter((x) => parents.some((k) => k.parents.includes(x.id)));
    const grandkids = kin.filter((k) => children.some((x) => k.parents.includes(x.id)));
    const pair = s.people[target.id] ? partnerOf(s, target.id)?.person.id : undefined;
    function memorial(k:Kin) {
      const file=s.journal?.square.books['late.'+k.id]?.t.echoLook
      const preset=file&&importAppearance(file,b.api.content)
      if(!preset||!preset.ok||!preset.outfits)return icon('heart',28)
      return portrait({...p,lifeStage:k.stage,appearance:preset.appearance,outfits:preset.outfits})
    }
    function branch(arr: Kin[], key: string) {
      const cards = arr.map((k) => {
        const who = s.people[k.id];
        return h(
          'button',
          {
            class: 'hb-kin',
            type: 'button',
            attrs: { 'aria-pressed': String(k.id === target.id) },
            dataset: { kin: k.id },
            onClick: () => b.go('history', p.id, k.id),
          },
          who ? portrait(who) : memorial(k),
          box(strong(k.name), muted(who ? tr(STAGE_LABELS[who.lifeStage]) : t('Till minne', 'In memory'))),
        );
      });
      return h('div', { class: 'hb-branch' }, tag(key), row(...cards));
    }
    const main = kin.filter((k) => k === target || k.id === pair);
    const tree = h(
      'div',
      { class: 'hb-tree' },
      !!grand.length && branch(grand, t('Mor- och farföräldrar', 'Grandparents')),
      !!parents.length && branch(parents, t('Föräldrar', 'Parents')),
      branch(main, pair ? t('Par', 'Couple') : target.name),
      !!children.length && branch(children, t('Barn', 'Children')),
      !!grandkids.length && branch(grandkids, t('Barnbarn', 'Grandchildren')),
    );
    const people = select(
      kin.map((k) => [k.id, k.name]),
      target.id,
    );
    people.onchange = () => b.go('history', p.id, people.value);
    const chosen = check(t('Bara ', 'Only ') + target.name, !!b.focus);
    const labels: Record<TimelineKind, string> = {
      photo: t('Bilder', 'Photos'),
      address: t('Bostäder', 'Homes'),
      memory: t('Minnen', 'Memories'),
      heirloom: t('Klenoder', 'Heirlooms'),
      life: t('Till minne', 'In memory'),
    };
    const filter = select([
      ['all', t('Alla händelser', 'All events')],
      ...(Object.entries(labels) as [string, string][]),
    ]);
    const list = h('div', { class: 'hb-story' });
    let max = 24;
    function draw() {
      const entries = timeline(s, chosen.el.checked ? [target.id] : kin.map((k) => k.id)).filter(
        (x) => filter.value === 'all' || filter.value === x.kind,
      );
      list.replaceChildren();
      for (const entry of entries.slice(0, max)) {
        const k = kin.find((k) => k.id === entry.personId)!;
        const glyph = { address: 'home', memory: 'heart', heirloom: 'star', photo: 'camera', life: 'leaf' }[
          entry.kind
        ];
        const when =
          t('Dag ', 'Day ') +
          (1 + Math.floor(entry.at / 1440)) +
          (entry.end !== undefined ? ' – ' + (1 + Math.floor(entry.end / 1440)) : ' · ' + time(entry.at));
        const photo = entry.photo;
        const text = entry.kind === 'memory' ? tr(entry.text) : entry.text;
        const item = panel(
          row(tag(when), strong(k.name)),
          row(icon(glyph, 20), line(entry.kind === 'life' ? t('Gick bort', 'Passed away') : text)),
          photo &&
            h(
              'button',
              {
                class: 'hb-print-button',
                type: 'button',
                ariaLabel: t('Öppna bild', 'View photo'),
                onClick: () => displayPhoto(photo),
              },
              h('img', { class: 'hb-print', attrs: { loading: 'lazy', src: photo.image, alt: text } }),
            ),
          entry.lotId &&
            s.lots[entry.lotId] &&
            entry.lotId !== s.activeLotId &&
            btn(t('Besök', 'Visit'), () => visit(b, entry.lotId!), 'car'),
        );
        item.dataset.kind = entry.kind;
        list.append(item);
      }
      if (!entries.length)
        list.append(muted(t('Inga händelser i urvalet.', 'No events for this selection.')));
      if (entries.length > max)
        list.append(
          btn(
            t('Visa äldre', 'Show earlier'),
            () => {
              max += 24;
              draw();
            },
            'down',
          ),
        );
    }
    chosen.el.onchange = filter.onchange = () => {
      max = 24;
      draw();
    };
    draw();
    return box(
      panel(
        heading(t('Släktträd', 'Family tree'), 'family'),
        field(t('Följ en släkting', 'Follow a relative'), people),
        tree,
      ),
      row(
        heading(t('Tidslinje', 'Timeline'), 'clock'),
        btn(t('Album', 'Album'), () => b.go('album'), 'camera'),
        btn(t('Hem', 'Homes'), () => b.go('homes'), 'home'),
      ),
      row(field(t('Visa', 'Show'), filter), chosen.view),
      list,
    );
  },
};
