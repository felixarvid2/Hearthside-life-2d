import { jobs, recipes, type ChoreId } from '../../life/home';
import { isCaregiverStage } from '../../core/lifeStages';
import { atHome } from '../../life/shared';
import { recipeCost } from '../../sim/cooking';
import {
  type Page,
  box,
  btn,
  clock,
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
  small,
  strong,
  t,
  tag,
  time,
  toMinutes,
  tr,
  personOptions,
} from './kit';

export function choreName(job: ChoreId) {
  return {
    washDishes: t('Diska', 'Wash dishes'),
    mopFloor: t('Torka upp spill', 'Mop spills'),
    cleanObject: t('Städa', 'Clean'),
    repairObject: t('Reparera', 'Repair'),
  }[job];
}
export const homeLife: Page = {
  id: 'homeLife',
  icon: 'hunger',
  group: 'day',
  title: () => t('Hemma tillsammans', 'Together at home'),
  draw(b) {
    const { s, p, people, api } = b;
    const j = s.journal!;
    const dinner = j.dinners.find((x) => x.householdId === b.home.id);
    const chef = select(
      personOptions(people.filter((x) => isCaregiverStage(x.lifeStage) && atHome(s, x))),
      p.id,
    );
    const food = select([]);
    const cook = btn(
      t('Laga och kalla till bords', 'Cook and call to table'),
      () =>
        b.run(
          { kind: 'dinner', personId: chef.value, recipeId: food.value },
          t('Middagen står i kö. Starta tiden för att laga maten.', 'Meal queued. Resume to cook.'),
        ),
      'hunger',
      true,
    );
    function options() {
      const who = s.people[chef.value];
      const opts = who
        ? recipes(api.content, who, s).map(
            (r) =>
              [
                r.id,
                tr(r.name) + ' · ' + money(recipeCost(who, r, people.length)) + ' · ' + r.minutes + ' min',
              ] as const,
          )
        : [];
      food.replaceChildren(...opts.map(([id, text]) => h('option', { value: id, text })));
      cook.disabled = !food.value || (!!dinner && dinner.finished === undefined);
    }
    chef.onchange = options;
    options();
    const diners = people.filter((x) => x.lifeStage !== 'baby' && atHome(s, x));
    const card = panel(
      heading(t('Familjemiddag', 'Family dinner'), 'hunger'),
      chef.value
        ? box(
            muted(t('Till bords · ', 'Dining · ') + diners.map((p) => p.firstName).join(', ')),
            field(t('Kock', 'Cook'), chef),
            field(t('Recept och pris', 'Recipe and price'), food),
            cook,
          )
        : muted(t('En tonåring eller vuxen behöver vara hemma.', 'A teen or adult must be at home.')),
    );
    if (dinner) {
      card.append(row(tag(time(dinner.start)), strong(tr(api.content.recipes[dinner.recipeId]!.name))));
      for (const d of dinner.diners)
        card.append(
          row(
            strong(s.people[d.personId]?.firstName ?? '–'),
            muted(
              {
                eating: t('Hämtar mat eller äter', 'Serving or eating'),
                waiting: t('Väntar', 'Waiting'),
                done: t('Har ätit', 'Finished'),
                missed: t('Missade maten', 'Missed the meal'),
              }[d.status],
            ),
          ),
        );
    }
    const duties = grid();
    for (const [i, job] of jobs.entries()) {
      const a = j.chores.find((x) => x.householdId === b.home.id && x.job === job);
      const who = select(
        personOptions(
          people.filter((x) => isCaregiverStage(x.lifeStage) || (x.lifeStage === 'child' && i < 2)),
        ),
        a?.personId ?? p.id,
      );
      const at = clock(a?.at ?? 19 * 60 + 15 * i);
      const status =
        a &&
        {
          waiting: t('Planerat', 'Scheduled'),
          clear: t('Inget att göra här', 'Nothing to do here'),
          away: t('Inte hemma', 'Away'),
          started: t('I kön', 'Queued'),
          done: t('Klart', 'Done'),
          missed: t('Avbrutet', 'Interrupted'),
        }[a.status];
      duties.append(
        panel(
          row(heading(choreName(job), job === 'repairObject' ? 'build' : 'sparkle'), status && tag(status)),
          field(t('Ansvarig', 'Assigned to'), who),
          field(t('Varje dag', 'Every day'), at),
          row(
            btn(
              t('Spara', 'Save'),
              () => b.run({ kind: 'assignChore', job, personId: who.value, at: toMinutes(at) }),
              'save',
              true,
            ),
            a &&
              btn(
                t('Gör nu', 'Do now'),
                () =>
                  b.run(
                    { kind: 'startChore', job },
                    t('Se status vid sysslan.', 'Check the status by the chore.'),
                  ),
                'play',
              ),
            a && small(t('Ta bort', 'Remove'), 'trash', () => b.run({ kind: 'cancelChore', job })),
          ),
        ),
      );
    }
    return box(
      card,
      heading(t('Veckans sysslor', 'Daily chores'), 'list'),
      line(
        t(
          'Varje person gör en uppgift åt gången. Barn kan diska och torka upp spill.',
          'Each person handles one task at a time. Children can wash dishes and mop spills.',
        ),
      ),
      duties,
    );
  },
};
