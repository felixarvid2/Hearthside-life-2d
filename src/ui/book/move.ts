import type { PlacedObject } from '../../core/types';
import { isGrownStage } from '../../core/lifeStages';
import { belongings } from '../../life/moving';
import { isVacant } from '../../sim/households';
import { confirmDialog } from '../kit/components';
import {
  type Book,
  type Page,
  box,
  btn,
  check,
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
  tr,
} from './kit';

export function thing(b: Book, o: PlacedObject) {
  return h('img', {
    class: 'hb-thing',
    attrs: { src: b.api.thumbnails.furniture(o.defId), alt: '', loading: 'lazy' },
  });
}
export function visit(b: Book, lotId: string, personId = b.p.id) {
  const r = b.api.travel!([personId], lotId);
  if (b.result(r, undefined, false)) b.close();
}
export function changeHome(b: Book, id: string, after?: () => void) {
  const r = b.api.switchHousehold!(id);
  if (b.result(r, undefined, false)) {
    b.close();
    after?.();
  }
}
export const move: Page = {
  id: 'move',
  group: 'homes',
  icon: 'box',
  title: () => t('Flytta hemifrån', 'Moving out'),
  draw(b) {
    const { s, p, people, api } = b;
    const old = s.journal!.addresses.filter((x) => x.personId === p.id && x.until !== undefined);
    const out = box();
    const moved = b.focus && s.households[b.focus];
    if (moved && moved.homeLotId && moved.id !== b.home.id)
      out.append(
        panel(
          heading(s.lots[moved.homeLotId]!.name, 'home'),
          line(moved.memberIds.map((id) => s.people[id]?.firstName).join(', ') + ' · ' + money(moved.funds)),
          btn(t('Spela i nya hemmet', 'Play new home'), () => changeHome(b, moved.id), 'home', true),
        ),
      );
    for (const a of old.slice(0, 3)) {
      if (a.lotId === b.home.homeLotId || !s.lots[a.lotId]) continue;
      out.append(
        panel(
          heading(a.home, 'home'),
          line(t('Tidigare hem för ', 'Former home of ') + p.firstName),
          s.activeLotId === a.lotId
            ? btn(
                t('Åk hem', 'Go home'),
                () => {
                  if (b.result(api.goHome!(), undefined, false)) b.close();
                },
                'home',
              )
            : btn(t('Besök familjehemmet', 'Visit family home'), () => visit(b, a.lotId), 'car', true),
        ),
      );
    }
    const grown = people.filter((x) => isGrownStage(x.lifeStage));
    if (grown.length < 2) {
      out.append(
        panel(
          heading(t('En ny adress', 'A new address'), 'home'),
          line(
            t(
              'En vuxen behöver stanna kvar och en vuxen behöver flytta. Barn kan följa med eller växa upp och flytta själva.',
              'One adult must stay and one must move. Children can move with an adult or grow up and move later.',
            ),
          ),
          btn(
            t('Åldrande och inställningar', 'Ageing and settings'),
            () => {
              b.close();
              b.sh.openSettings();
            },
            'settings',
          ),
        ),
      );
      return out;
    }
    const places = Object.values(s.lots)
      .filter((x) => isVacant(s, x) && (x.price !== undefined || x.rent !== undefined))
      .sort((a, b) => (a.rent ?? a.price!) - (b.rent ?? b.price!));
    if (!places.length)
      return box(out, muted(t('Det finns inga lediga bostäder.', 'There are no vacant homes.')));
    const lead = grown.includes(p) ? p : grown.at(-1)!;
    const movers = people.map((x) => ({ id: x.id, ...check(x.firstName, x === lead) }));
    const destination = select(
      places.map((x) => [
        x.id,
        x.name + ' · ' + (x.rent !== undefined ? money(x.rent) + t('/vecka', '/week') : money(x.price!)),
      ]),
      b.focus,
    );
    const quote = panel();
    const items = belongings(s, api.content).map(({ object: o, stored }) => {
      const d = api.content.objects[o.defId];
      const label = check(
        tr(d?.name ?? o.defId) +
          (stored ? t(' · i förråd', ' · stored') : ' · ' + (o.x + 1) + ',' + (o.z + 1)),
      );
      label.view.insertBefore(thing(b, o), label.el.nextSibling);
      return { id: o.id, ...label };
    });
    const selected = () => movers.filter((x) => x.el.checked).map((x) => x.id);
    const packed = () => items.filter((x) => x.el.checked).map((x) => x.id);
    const count = strong('');
    const accept = btn(
      t('Granska flytt', 'Review move'),
      async () => {
        const ids = selected(),
          objects = packed(),
          dest = s.lots[destination.value]!;
        const q = api.splitPreview!(ids, { kind: 'lot', lotId: dest.id });
        if (!q?.ok) return;
        const yes = await confirmDialog({
          title: t('Flytta till ', 'Move to ') + dest.name + '?',
          text:
            q.movers.join(', ') +
            ' · ' +
            objects.length +
            t(' föremål · kvar efter flytten ', ' items · remaining after move ') +
            money(q.share - q.cost),
          confirm: t('Flytta nu', 'Move now'),
        });
        if (!yes) return;
        if (!b.run({ kind: 'moveOut', people: ids, objects, destination: dest.id }, undefined, false)) return;
        b.go('move', b.home.memberIds[0], s.people[ids[0]!]!.householdId);
        b.message(
          t(
            'Flyttlasset är framme. Packa upp via Köp och förrådet.',
            'Moved in. Unpack through Buy and the inventory.',
          ),
        );
      },
      'car',
      true,
    );
    function update() {
      const q = api.splitPreview!(selected(), { kind: 'lot', lotId: destination.value });
      accept.disabled = !q?.ok;
      count.textContent = t('Packat · ', 'Packed · ') + packed().length;
      if (!q) return;
      quote.replaceChildren(
        row(heading(q.destination, 'home'), tag(money(q.cost))),
        line(t('Flyttar · ', 'Moving · ') + q.movers.join(', ')),
        line(t('Stannar · ', 'Staying · ') + q.staying.join(', ')),
        strong(t('Andel av kassan · ', 'Share · ') + money(q.share)),
        line(t('Efter boendekostnad · ', 'After housing · ') + money(q.share - q.cost)),
        muted(
          q.ok
            ? t(
                'Packade möbler hamnar i det nya hemmets förråd.',
                'Packed furniture will be in the new inventory.',
              )
            : tr(q.reason ?? ''),
        ),
      );
    }
    for (const x of [...movers, ...items]) x.el.onchange = update;
    destination.onchange = update;
    update();
    out.append(
      panel(
        heading(t('Vilka flyttar?', 'Who is moving?'), 'people'),
        row(...movers.map((x) => x.view)),
        field(t('Ny bostad', 'New home'), destination),
      ),
      quote,
      h(
        'details',
        { class: 'hb-card' },
        h('summary', {}, strong(t('Välj ägodelar', 'Choose belongings'))),
        grid(...items.map((x) => x.view)),
      ),
      row(count, accept),
    );
    return out;
  },
};
