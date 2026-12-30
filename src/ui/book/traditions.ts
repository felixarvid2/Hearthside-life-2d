import { isGrownStage } from '../../core/lifeStages';
import { seasonDays, seasonsOn } from '../../core/season';
import { recipes } from '../../life/home';
import { customs, nextHoliday, type Tradition } from '../../life/traditions';
import { recipeCost } from '../../sim/cooking';
import {
  type Page,
  box,
  btn,
  check,
  clock,
  dateTime,
  field,
  grid,
  h,
  heading,
  line,
  money,
  muted,
  panel,
  personOptions,
  row,
  select,
  strong,
  t,
  tag,
  textInput,
  toMinutes,
  tr,
} from './kit';

export const traditions: Page = {
  id: 'traditions',
  group: 'family',
  icon: 'bell',
  title: () => t('Familjetraditioner', 'Family traditions'),
  draw(b) {
    const { s, home, p, api } = b;
    const n = seasonDays(s.settings),
      seasons = [t('Vår', 'Spring'), t('Sommar', 'Summer'), t('Höst', 'Autumn'), t('Vinter', 'Winter')];
    const saved = s.journal!.traditions.filter((x) => x.householdId === home.id),
      edit = saved.find((x) => x.id === b.focus);
    const old = box();
    for (const x of saved) {
      const status = {
        waiting: t('Planerad', 'Planned'),
        missed: t('Missad middag', 'Missed dinner'),
        cooking: t('Maten lagas', 'Cooking'),
        served: t('Maten serverad', 'Served'),
      }[x.meal];
      const next = nextHoliday(s, x);
      old.append(
        panel(
          row(heading(x.title, 'star'), tag(seasons[x.season] + ' ' + Math.min(x.day + 1, n))),
          strong(
            t('Nästa gång · ', 'Next · ') +
              dateTime(next) +
              ' · ' +
              t('Dag ', 'Day ') +
              (1 + Math.floor(next / 1440)),
          ),
          line(tr(api.content.recipes[x.recipe]!.name) + ' · ' + status),
          muted(
            t('Firanden ', 'Celebrations ') +
              x.count +
              ' · ' +
              t('Gäster ', 'Guests ') +
              x.attended.length +
              '/' +
              x.guests.length +
              ' · ' +
              t('Aktiviteter ', 'Activities ') +
              x.done +
              '/' +
              x.activities.length,
          ),
          row(
            btn(t('Ändra', 'Edit'), () => b.go('traditions', p.id, x.id), 'tag'),
            btn(
              t('Ta bort', 'Remove'),
              () => b.run({ kind: 'removeTradition', id: x.id }, t('Borttagen', 'Removed')),
              'trash',
            ),
          ),
        ),
      );
    }
    const tomorrow = (b.day + 1) % (4 * n);
    const host = select(personOptions(b.people.filter((x) => isGrownStage(x.lifeStage))), edit?.host ?? p.id);
    const title = textInput(edit?.title ?? t('Familjedagen', 'Family day'), 36);
    const at = clock(edit?.at ?? 1080);
    const season = select(
      seasons.map((a, i) => [String(i), a]),
      String(edit?.season ?? Math.floor(tomorrow / n)),
    );
    const day = select(
      Array.from({ length: n }, (_, i) => [String(i), String(i + 1)]),
      String(edit?.day ?? tomorrow % n),
    );
    const dish = select([]);
    const guests = Object.values(s.people)
      .filter((x) => x.isNpc && !['baby', 'toddler'].includes(x.lifeStage))
      .map((x) => ({ id: x.id, ...check(x.firstName + ' ' + x.lastName, edit?.guests.includes(x.id)) }));
    const chosen = () => guests.filter((g) => g.el.checked).map((g) => g.id);
    const activities = customs.map((id) => ({
      id,
      ...check(
        tr(api.content.interactions[id]?.name ?? api.content.socials[id]?.name ?? id),
        edit ? edit.activities.includes(id) : id === 'danceSolo',
      ),
    }));
    function price() {
      const who = s.people[host.value];
      if (!who) return;
      const value = dish.value || edit?.recipe;
      const opts = recipes(api.content, who, s).map((r) =>
        h('option', {
          value: r.id,
          text: tr(r.name) + ' · ' + money(recipeCost(who, r, b.people.length + chosen().length)),
        }),
      );
      dish.replaceChildren(...opts);
      if (value && opts.some((o) => o.value === value)) dish.value = value;
    }
    host.onchange = price;
    for (const g of guests) g.el.onchange = price;
    price();
    const save = () => {
      if (
        b.run(
          {
            kind: 'tradition',
            id: edit?.id,
            title: title.value,
            host: host.value,
            at: toMinutes(at),
            season: +season.value,
            day: +day.value,
            recipe: dish.value,
            guests: chosen(),
            activities: activities.filter((a) => a.el.checked).map((a) => a.id),
          },
          undefined,
          false,
        )
      ) {
        b.go('traditions');
        b.message(t('Högtiden finns i kalendern.', 'Holiday added to the calendar.'));
      }
    };
    const editor = panel(
      heading(edit ? t('Ändra högtid', 'Edit holiday') : t('Ny högtid', 'New holiday'), 'bell'),
      muted(
        t(
          'Varje år hemma hos familjen. Värden måste vara hemma. Kostnaden beror på hur många som kommer.',
          'Repeats yearly at home. The host must be there. Cost depends on attendance.',
        ),
      ),
      !seasonsOn(s.settings) &&
        muted(
          t(
            'Årstider är avstängda men årsrytmen fortsätter.',
            'Seasons are off, but the yearly cycle continues.',
          ),
        ),
      grid(field(t('Namn', 'Name'), title), field(t('Värd', 'Host'), host)),
      row(field(t('Årstid', 'Season'), season), field(t('Dag', 'Day'), day), field(t('Tid', 'Time'), at)),
      field(t('Maträtt', 'Dish'), dish),
      h(
        'details',
        {},
        h('summary', {}, strong(t('Bjud in upp till fem gäster', 'Invite up to five guests'))),
        grid(...guests.map((g) => g.view)),
      ),
      heading(t('Välj 1–3 aktiviteter', 'Choose 1–3 activities'), 'fun'),
      row(...activities.map((a) => a.view)),
      row(
        btn(t('Spara högtid', 'Save holiday'), save, 'save', true),
        edit && btn(t('Avbryt', 'Cancel'), () => b.go('traditions'), 'close'),
      ),
    );
    return edit ? box(editor) : box(old, editor);
  },
};
