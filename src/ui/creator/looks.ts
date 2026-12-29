import { avatar } from '../../../pixel/figures.js';
import { haircut, readLooks, saveLooks, validLook, type Look } from '../../life/looks';
import { MAX_OUTFITS_PER_CATEGORY, OUTFIT_CATEGORY_NAMES } from '../../characters/outfits';
import type { CreatorContext } from './context';
import { button, confirmDialog, modal, toast } from '../kit/components';
import { h } from '../kit/dom';
import { localize } from '../language';
import { t } from '../book/text';

export function showLooks(ctx: CreatorContext) {
  const cat = ctx.ui.clothingCategory;
  const person = ctx.session.current;
  const current = person.outfits.outfits[cat][ctx.ui.outfitIndex[cat]]!;
  const db = ctx.api.content;
  const saved = readLooks(db);
  const m = modal({ title: t('Favoritlooks', 'Favourite looks') });
  m.body.classList.add('look-book');
  m.body.setAttribute('translate', 'no');
  const error = h('p', { role: 'alert', class: 'look-error' });
  const name = h('input', {
    class: 'text-input',
    value: person.firstName + ' · ' + localize(OUTFIT_CATEGORY_NAMES[cat]),
    attrs: { maxlength: 32 },
    ariaLabel: t('Namn på look', 'Look name'),
  });
  const style = h(
    'select',
    { class: 'text-input', ariaLabel: t('Frisyr', 'Hairstyle') },
    ...Object.values(db.hair)
      .filter((d) => d.status === 'ready')
      .map((d) => h('option', { value: d.id, text: localize(d.name) })),
  );
  style.value = person.appearance.hair.styleId;
  const dye = h('input', {
    type: 'color',
    value: person.appearance.hair.color,
    ariaLabel: t('Hårfärg', 'Hair colour'),
  });
  const preview = h('img', { class: 'look-figure', attrs: { alt: person.firstName } });
  const shelf = h('div', { class: 'look-shelf' });
  function draft(): Look {
    return {
      name: name.value.trim().slice(0, 32),
      hair: { ...haircut(person.appearance.hair), styleId: style.value, color: dye.value },
      category: cat,
      outfit: current,
    };
  }
  const figure = (look: Look) =>
    avatar(
      { ...person.appearance, hair: { ...person.appearance.hair, ...look.hair } },
      look.outfit,0,false,false,false,'',person.lifeStage,
    ).toDataURL();
  const refresh = () => {
    preview.src = figure(draft());
  };
  style.onchange = refresh;
  dye.oninput = refresh;
  refresh();
  function use(entry: Look, replace?: number) {
    const index = replace ?? person.outfits.outfits[entry.category].length;
    const result = ctx.session.applyLook(entry, replace);
    if (!result.ok) {
      error.textContent = localize(result.reason);
      return;
    }
    ctx.ui.clothingCategory = entry.category;
    ctx.ui.outfitIndex[entry.category] = index;
    m.close();
    ctx.refresh();
    ctx.status(
      t('Provar looken. Spara eller ångra ändringen.', 'Trying on this look. Save it or undo the change.'),
      'success',
    );
  }
  function commit(list: Look[]) {
    if (!saveLooks(list)) {
      error.textContent = t(
        'Kunde inte spara. Kontrollera ledigt utrymme eller ta bort en look.',
        'Could not save. Free some space or remove a look.',
      );
      return;
    }
    error.textContent = '';
    saved.splice(0, saved.length, ...list);
    render();
  }
  function render() {
    shelf.replaceChildren();
    if (!saved.length)
      shelf.append(
        h('p', {
          text: t(
            'Dina sparade looks visas här på personen du redigerar.',
            'Your saved looks appear here on the person you are editing.',
          ),
        }),
      );
    for (const entry of saved) {
      const list = person.outfits.outfits[entry.category];
      const full = list.length >= MAX_OUTFITS_PER_CATEGORY;
      const i = ctx.ui.outfitIndex[entry.category] < list.length ? ctx.ui.outfitIndex[entry.category] : 0;
      const apply = button({
        label: full ? t('Ersätt', 'Replace') : t('Prova', 'Try on'),
        variant: 'primary',
        onClick: async () => {
          if (
            full &&
            !(await confirmDialog({
              title: t('Full garderob', 'Full wardrobe'),
              text: t('Ersätta ', 'Replace ') + list[i]!.name + '?',
              confirm: t('Ersätt', 'Replace'),
            }))
          )
            return;
          use(entry, full ? i : undefined);
        },
      });
      apply.classList.add('look-apply');
      const remove = button({
        icon: 'trash',
        iconOnly: true,
        variant: 'ghost',
        label: t('Ta bort', 'Remove') + ' ' + entry.name,
        onClick: async () => {
          if (
            await confirmDialog({
              title: t('Ta bort favorit', 'Remove favourite'),
              text: entry.name,
              confirm: t('Ta bort', 'Remove'),
              danger: true,
            })
          )
            commit(saved.filter((x) => x !== entry));
        },
      });
      shelf.append(
        h(
          'article',
          { class: 'look-card' },
          h('img', { class: 'look-figure', attrs: { src: figure(entry), alt: entry.name } }),
          h(
            'div',
            {},
            h('strong', { text: entry.name }),
            h('small', { text: localize(OUTFIT_CATEGORY_NAMES[entry.category]) }),
          ),
          apply,
          remove,
        ),
      );
    }
  }
  const save = button({
    label: t('Spara favorit', 'Save favourite'),
    variant: 'primary',
    icon: 'heart',
    onClick: () => {
      const l = draft();
      if (!validLook(l, db)) {
        error.textContent = t(
          'Ge looken ett namn och välj en komplett klädsel.',
          'Name this look and choose a complete outfit.',
        );
        return;
      }
      commit([l, ...saved]);
      if (!error.textContent)
        toast(t('Favorit sparad på enheten.', 'Favourite saved on this device.'), 'success');
    },
  });
  save.classList.add('look-save');
  m.body.append(
    h(
      'div',
      { class: 'look-edit' },
      preview,
      h(
        'div',
        {},
        h('label', {}, t('Namn på look', 'Look name'), name),
        h('div', { class: 'look-hair' }, style, dye),
      ),
    ),
    save,
    error,
    h('h3', { text: t('På ', 'On ') + person.firstName }),
    shelf,
  );
  render();
  m.footer.append(button({ label: t('Klar', 'Done'), onClick: m.close }));
}
