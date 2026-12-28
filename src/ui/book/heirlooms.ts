import { heirs } from '../../life/heirlooms';
import { belongings } from '../../life/moving';
import { confirmDialog } from '../kit/components';
import {
  type Page,
  box,
  btn,
  field,
  grid,
  h,
  heading,
  line,
  muted,
  panel,
  personOptions,
  row,
  select,
  strong,
  t,
  tag,
  textInput,
  tr,
} from './kit';
import { thing } from './move';

export const heirlooms: Page = {
  id: 'heirlooms',
  icon: 'star',
  group: 'homes',
  title: () => t('Släktklenoder', 'Heirlooms'),
  draw(b) {
    const { s, p, api } = b;
    const items = belongings(s, api.content);
    const own = (id: string) => items.find((x) => x.object.id === id);
    const pieces = s.journal!.heirlooms.filter(
      (x) =>
        own(x.objectId) ||
        x.history.some((k) => k.householdId === b.home.id || b.home.memberIds.includes(k.personId)),
    );
    const edit = pieces.find((x) => x.objectId === b.focus);
    const choices = items.filter(
      (x) => x.object.id === edit?.objectId || !pieces.some((f) => f.objectId === x.object.id),
    );
    const root = box();
    if (choices.length) {
      const selectObject = select(
        choices.map(({ object: o, stored }) => [
          o.id,
          tr(api.content.objects[o.defId]?.name ?? o.defId) +
            (stored ? t(' · förråd', ' · storage') : ' · ' + (o.x + 1) + ',' + (o.z + 1)),
        ]),
        edit?.objectId,
      );
      selectObject.disabled = !!edit;
      const preview = row();
      const update = () => {
        const x = own(selectObject.value);
        if (x)
          preview.replaceChildren(thing(b, x.object), strong(tr(api.content.objects[x.object.defId]!.name)));
      };
      selectObject.onchange = update;
      update();
      const name = textInput(edit?.name ?? '', 40);
      const story = h('textarea', {
        class: 'text-input',
        value: edit?.story ?? '',
        attrs: { rows: 3, maxlength: 180 },
      });
      const submit = () => {
        if (
          b.run(
            {
              kind: 'heirloom',
              personId: p.id,
              objectId: selectObject.value,
              name: name.value,
              story: story.value,
            },
            undefined,
            false,
          )
        ) {
          b.go('heirlooms');
          b.message(t('Klenoden har sparats.', 'Heirloom saved.'));
        }
      };
      const editor = panel(
        heading(
          edit ? t('Ändra klenod', 'Edit heirloom') : p.firstName + ' · ' + t('Ny klenod', 'New heirloom'),
          'star',
        ),
        preview,
        field(t('Föremål', 'Object'), selectObject),
        field(t('Eget namn', 'Name'), name),
        field(t('Berättelse', 'Story'), story),
        row(
          btn(t('Spara klenod', 'Save heirloom'), submit, 'save', true),
          edit && btn(t('Avbryt', 'Cancel'), () => b.go('heirlooms'), 'close'),
        ),
      );
      if (!pieces.length || edit) root.append(editor);
      else root.append(h('details', {}, h('summary', {}, strong(t('Ny klenod', 'New heirloom'))), editor));
    } else root.append(muted(t('Inga fler tillgängliga föremål.', 'No more available objects.')));
    if (edit) return root;
    for (const x of pieces) {
      const obj = own(x.objectId);
      const last = x.history.at(-1)!;
      const card = panel(
        row(obj && thing(b, obj.object), heading(x.name, 'star')),
        x.story && line(x.story),
        muted(tr(api.content.objects[x.defId]!.name)),
      );
      for (const k of x.history)
        card.append(
          row(tag(t('Dag ', 'Day ') + (Math.floor(k.at / 1440) + 1)), strong(k.name), muted(k.home)),
        );
      if (obj) {
        const options = b.home.memberIds.includes(last.personId) ? heirs(s, last.personId) : b.people;
        card.append(btn(t('Ändra', 'Edit'), () => b.go('heirlooms', p.id, x.objectId), 'tag'));
        if (options.length) {
          const recipient = select(personOptions(options));
          card.append(
            field(t('Nästa ägare', 'Next keeper'), recipient),
            btn(
              t('Ge vidare', 'Pass on'),
              async () => {
                const next = s.people[recipient.value]!;
                const text =
                  x.name +
                  ' → ' +
                  next.firstName +
                  ' ' +
                  next.lastName +
                  (next.householdId !== b.home.id
                    ? t(
                        ' · Föremålet flyttas till det andra hemmets förråd.',
                        ' · The item moves to their household inventory.',
                      )
                    : '');
                if (
                  await confirmDialog({
                    title: t('Ge vidare?', 'Pass it on?'),
                    text,
                    confirm: t('Ge bort', 'Give'),
                  })
                )
                  b.run(
                    { kind: 'bequeath', objectId: x.objectId, recipient: next.id },
                    t('Klenoden har fått en ny ägare.', 'The heirloom has a new keeper.'),
                  );
              },
              'heart',
              true,
            ),
          );
        } else
          card.append(
            muted(
              t(
                'När ägaren får barn eller barnbarn kan klenoden ges vidare.',
                'The keeper can pass this on to children or grandchildren.',
              ),
            ),
          );
      } else
        card.append(
          muted(
            t('Föremålet är inte tillgängligt i det här hemmet.', 'This item is unavailable in this home.'),
          ),
        );
      root.append(card);
    }
    return root;
  },
};
