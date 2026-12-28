import { isCaregiverStage, isDependentStage, isGrownStage } from '../../core/lifeStages';
import { firstNames, tasks } from '../../life/nursery';
import { openAdoptDialog } from '../hud/familyDialogs';
import {
  type Page,
  box,
  btn,
  clock,
  field,
  grid,
  heading,
  line,
  muted,
  panel,
  personOptions,
  portrait,
  row,
  select,
  small,
  strong,
  t,
  tag,
  toMinutes,
  tr,
} from './kit';

export const nursery: Page = {
  id: 'nursery',
  group: 'family',
  title: () => t('De första åren', 'Early years'),
  icon: 'heart',
  draw(b) {
    const { s, p, people } = b,
      j = s.journal!;
    const children = people.filter((x) => isDependentStage(x.lifeStage));
    const child = children.includes(p) ? p : children[0];
    const adults = people.filter((x) => isCaregiverStage(x.lifeStage));
    const adopter =
      people.find((x) => isGrownStage(x.lifeStage) && x === p) ??
      people.find((x) => isGrownStage(x.lifeStage));
    const root = box();
    const records = j.firsts.filter((f) => f.childId === (child?.id ?? p.id));
    if (child) {
      const selectChild = select(personOptions(children), child.id);
      selectChild.onchange = () => b.go('nursery', selectChild.value);
      root.append(
        panel(
          row(portrait(child), field(t('Barn', 'Child'), selectChild)),
          muted(
            t(
              'Dela upp dagen. Om barnet redan är nöjt hoppar personen över uppgiften.',
              'Share the day. If a need is already met the caregiver will skip that task.',
            ),
          ),
        ),
      );
      const cards = grid();
      const names = [
        t('Mata', 'Feed'),
        t('Byta blöja', 'Change'),
        t('Gosa', 'Cuddle'),
        t('Leka', 'Play'),
        t('Natta', 'Bedtime'),
      ];
      const needs = ['hunger', 'hygiene', 'social', 'fun', 'energy'] as const;
      for (const [i, task] of tasks.entries()) {
        const a = j.care.find((x) => x.childId === child.id && x.task === task);
        const caregiver = select(
          personOptions(adults),
          a?.personId ?? (adults.includes(p) ? p.id : adults[i % adults.length]?.id),
        );
        const at = clock(a?.at ?? [435, 480, 745, 960, 1185][i]!);
        const save = () =>
          b.run(
            { kind: 'carePlan', childId: child.id, task, at: toMinutes(at), personId: caregiver.value },
            t('Dagens omsorg är planerad.', 'Care scheduled.'),
          );
        cards.append(
          panel(
            row(heading(names[i]!, needs[i]), tag(Math.round(child.needs[needs[i]!]) + ' / 100')),
            row(field(t('Vem', 'Who'), caregiver), field(t('Varje dag', 'Every day'), at)),
            a &&
              strong(
                {
                  planned: t('Planerat', 'Planned'),
                  queued: t('I kö', 'Queued'),
                  done: t('Klart', 'Done'),
                  missed: t('Överhoppat', 'Skipped'),
                }[a.status],
              ),
            row(
              btn(t('Spara', 'Save'), save, 'save', true),
              btn(
                t('Gör nu', 'Do now'),
                () => {
                  if (save())
                    b.run({ kind: 'giveCare', task, childId: child.id }, t('Omsorg i kön', 'Care queued'));
                },
                'play',
              ),
              a &&
                small(t('Ta bort', 'Remove'), 'trash', () =>
                  b.run({ kind: 'removeCare', task, childId: child.id }),
                ),
            ),
          ),
        );
      }
      root.append(cards);
    } else
      root.append(
        panel(
          heading(t('Välkommen till familjen', 'Welcome to the family'), 'family'),
          line(
            t(
              'När det finns en bebis eller ett småbarn här kan du planera mat, lek och läggning.',
              'When a baby or toddler lives here you can plan meals, playtime and bedtime.',
            ),
          ),
        ),
      );
    const milestones = box(heading(t('Milstolpar', 'Milestones'), 'star'));
    for (const f of records) {
      milestones.append(
        panel(
          row(
            heading(tr(firstNames[f.task]), 'star'),
            tag(t('Dag ', 'Day ') + (Math.floor(f.at / 1440) + 1)),
          ),
          muted(
            [s.people[f.childId]?.firstName, s.people[f.personId]?.firstName].filter(Boolean).join(' · '),
          ),
          row(
            f.celebrated
              ? strong(t('Firat', 'Celebrated'))
              : btn(
                  t('Fira tillsammans', 'Celebrate together'),
                  () =>
                    b.run(
                      { kind: 'celebrateFirst', memory: f.memory },
                      t('Hela familjen firar!', 'The family is celebrating!'),
                    ),
                  'heart',
                  true,
                ),
            btn(t('Till albumet', 'Add to album'), () => b.go('album', f.childId, f.memory), 'camera'),
          ),
        ),
      );
    }
    if (!records.length)
      milestones.append(
        muted(
          t(
            'Den första leken, kramen eller läggningen blir ett minne här.',
            'The first game, cuddle or bedtime will appear here.',
          ),
        ),
      );
    if (child || records.length) root.prepend(milestones);
    if (adopter)
      root.append(
        btn(
          t('Adoptera', 'Adopt') + ' · ' + adopter.firstName,
          () => {
            b.close();
            openAdoptDialog(b.sh, adopter.id);
          },
          'family',
        ),
      );
    return root;
  },
};
