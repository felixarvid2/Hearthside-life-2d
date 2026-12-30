import type { WorldState, Person } from '../../core/types';
import type { GameAPI, MenuOption } from '../../game/api';
import { readToken } from '../../game/core/menu';
import { recipeCost, mealPortions, knowsRecipe } from '../../sim/cooking';
import { formatMoney } from '../../core/money';
import { menuArt } from '../../../pixel/stories/plates';
import { localize } from '../language';
import { t } from '../book/text';
import { h } from '../kit/dom';
import { icon } from '../kit/icons';
import './recipeList.css';

export function recipeList(
  api: GameAPI,
  s: WorldState,
  p: Person,
  o: MenuOption,
  show: (title: string, list: HTMLElement) => void,
  choose: (o: MenuOption) => void,
) {
  const bake = o.interactionId === 'bakeTreat';
  if (!bake && o.interactionId !== 'cookMeal') return;
  const token = readToken(o.token, o.interactionId);
  if (!token || token.data?.recipeId || token.destination) return;
  const recipes = Object.values(api.content.recipes).filter(
    (r) => r.status === 'ready' && !r.ingredient && (bake ? r.skill === 'baking' : !r.skill),
  );
  const title = bake ? t('Välj bakverk', 'Choose a bake') : t('Välj recept', 'Choose a recipe');
  const portions = mealPortions({ state: s }, p);
  const pantry = !bake && s.journal?.arc.homes[p.householdId]?.score.fresh;
  const card = h(
    'button',
    {
      class: 'ctx-item ctx-recipes',
      role: 'menuitem',
      dataset: { cook: o.interactionId },
      type: 'button',
      onClick: () => {
        const list = h('div', { class: 'recipe-list', attrs: { translate: 'no' } });
        for (const r of recipes) {
          const qty = bake ? r.servings : portions;
          const price = pantry ? 0 : recipeCost(p, r, qty);
          const ready = bake ? r.minCookingLevel <= (p.skills.baking?.level ?? 1) : knowsRecipe(s, p, r);
          const affordable = price <= s.households[p.householdId].funds;
          const best = s.journal?.square.books[p.id]?.t.recipe === r.id;
          const image = h('canvas', { attrs: { width: 26, height: 24, 'aria-hidden': 'true' } });
          menuArt(image.getContext('2d')!, r.id);
          const hint = !ready
            ? (bake ? t('Bakning', 'Baking') : t('Matlagning', 'Cooking')) + ' ' + r.minCookingLevel
            : (pantry ? t('Skafferi', 'Pantry') : formatMoney(price)) +
              ' · ' +
              qty +
              ' ' +
              t('port.', 'serv.');
          list.append(
            h(
              'button',
              {
                type: 'button',
                class: 'ctx-item recipe-option',
                role: 'menuitem',
                disabled: !ready || !affordable,
                dataset: { recipe: r.id },
                onClick: () => choose({ ...o, token: { ...token, data: { ...token.data, recipeId: r.id } } }),
              },
              image,
              h(
                'span',
                {},
                h('strong', { text: (best ? '★ ' : '') + localize(r.name) }),
                h('small', { text: hint }),
              ),
              !ready || !affordable ? icon('lock', 15) : null,
            ),
          );
        }
        show(title, list);
      },
    },
    icon('hunger', 20),
    h('span', { text: title }),
    h('span', { class: 'programme-arrow', text: '›' }),
  );
  return card;
}
