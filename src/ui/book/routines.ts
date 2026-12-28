import { ROUTINE_STEPS, departure, routineNext, type Step } from '../../life/routines';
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
} from './kit';

export const routines: Page = {
  id: 'routines',
  group: 'day',
  icon: 'sun',
  title: () => t('Morgonrutiner', 'Morning routines'),
  draw(b) {
    const { s, p, api } = b;
    const r = s.journal!.routines.find((a) => a.personId === p.id);
    const steps: Step[] = r ? [...r.steps] : ['useToilet', 'washHands', 'grabSnack'];
    const start = clock(r?.at ?? 390);
    const repeat = check(t('Varje vardag', 'Every weekday'), r?.enabled ?? true);
    const taskName = (id: Step) => tr(api.content.interactions[id]?.name || id);
    const choice = select(
      ROUTINE_STEPS.map((id) => [id, taskName(id)]),
      'takeShower',
    );
    const list = h('ol', { class: 'hb-sequence' });
    const next = muted('');
    const warning = muted('');
    const add = btn(
      t('Lägg till', 'Add'),
      () => {
        if (steps.length < 6) steps.push(choice.value as Step);
        update();
      },
      'plus',
    );
    function update() {
      list.replaceChildren();
      steps.forEach((id, i) => {
        const up = small(t('Flytta upp', 'Move up'), 'up', () => {
          steps.splice(i, 1);
          steps.splice(i - 1, 0, id);
          update();
        });
        const down = small(t('Flytta ner', 'Move down'), 'down', () => {
          steps.splice(i, 1);
          steps.splice(i + 1, 0, id);
          update();
        });
        up.disabled = i === 0;
        down.disabled = i === steps.length - 1;
        list.append(
          h(
            'li',
            {},
            tag(String(i + 1)),
            strong(taskName(id)),
            up,
            down,
            small(t('Ta bort', 'Remove'), 'trash', () => {
              steps.splice(i, 1);
              update();
            }),
          ),
        );
      });
      add.disabled = steps.length >= 6;
      const at = toMinutes(start);
      if (!Number.isFinite(at)) return;
      const m = routineNext(s, { at, steps, personId: p.id, enabled: true, last: -1, queued: 0 });
      const dep = departure(api.content, p, Math.floor(m / 1440));
      next.textContent = repeat.el.checked
        ? t('Nästa start · ', 'Next start · ') + dateTime(m)
        : t('Starta själv när du vill.', 'Start by hand at any time.');
      warning.textContent =
        dep === null
          ? ''
          : t('Arbete eller skola börjar ', 'Work or school starts ') +
            time(dep) +
            (m > dep - 90 ? t('. Välj gärna en tidigare start.', '. Consider starting earlier.') : '');
    }
    start.onchange = repeat.el.onchange = update;
    update();
    function save(now: boolean) {
      if (
        !b.run(
          { kind: 'routine', personId: p.id, steps, at: toMinutes(start), enabled: repeat.el.checked },
          t('Rutinen är sparad.', 'Routine saved.'),
          !now,
        )
      )
        return;
      if (now && b.run({ kind: 'routineNow', personId: p.id }, '', false)) {
        const n = s.journal!.routines.find((x) => x.personId === p.id)!.queued;
        b.refresh();
        b.message(n + ' / ' + steps.length + t(' aktiviteter i kön.', ' activities queued.'));
      }
    }
    return box(
      grid(
        panel(
          heading(p.firstName, 'clock'),
          row(field(t('Starttid', 'Start time'), start), repeat.view),
          next,
          warning,
        ),
        panel(
          heading(t('Välj aktivitet', 'Choose an activity'), 'list'),
          row(field(t('Upp till sex steg', 'Up to six steps'), choice), add),
          muted(
            t(
              'Saknas en möbel hoppar personen över steget.',
              'Steps without matching furniture are skipped.',
            ),
          ),
        ),
      ),
      list,
      row(
        btn(t('Spara rutin', 'Save routine'), () => save(false), 'save', true),
        btn(t('Spara och starta', 'Save and start'), () => save(true), 'play'),
        r &&
          small(t('Radera rutin', 'Delete routine'), 'trash', () =>
            b.run({ kind: 'removeRoutine', personId: p.id }),
          ),
      ),
      r &&
        r.last >= 0 &&
        line(t('Senast', 'Last run') + ' · ' + dateTime(r.last) + ' · ' + r.queued + '/' + r.steps.length),
    );
  },
};
