import type { Blueprint, XY } from '../../../life/studio/model';
import { phases, project, stageDue } from '../../../life/studio/renovation';
import { confirmDialog } from '../../kit/components';
import {
  type Book,
  type Page,
  btn,
  grid,
  h,
  field,
  box,
  heading,
  line,
  money,
  muted,
  numberInput,
  panel,
  progress,
  row,
  strong,
  t,
  tag,
} from '../kit';
import { historyButtons, miniature } from './board';

const labels = () => ({
  structure: t('Stomme och golv', 'Structure and floors'),
  furnish: t('Inredning', 'Furniture'),
  roof: t('Tak', 'Roof'),
  garden: t('Trädgård och pool', 'Garden and pool'),
});
const inputRate = (n: number) => numberInput(n, 0, 100);
const amount = (n: number) => Math.round(n * 100);
export function schedule(b: Book, a: Blueprint, position: () => XY) {
  const parts = phases(b.api.content, a);
  if (parts.length < 2) return;
  const rate = inputRate(0);
  const start = btn(
    t('Börja spara', 'Start saving'),
    () => {
      if (
        b.run(
          { kind: 'scheduleBuild', plan: a, at: position(), percent: Number(rate.value) },
          undefined,
          false,
        )
      )
        b.go('renovate');
    },
    'save',
    true,
  );
  const existing = project(b.s);
  const ongoing = existing && existing.completed < phases(b.api.content, existing.plan).length;
  return h(
    'details',
    { class: 'hb-schedule' },
    h('summary', {}, strong(t('Dela upp bygget', 'Build in stages'))),
    box(
      ...parts.map((p, i) =>
        row(tag(String(i + 1)), strong(labels()[p.id]), tag(money(b.s.settings.unlimitedFunds ? 0 : p.cost))),
      ),
      ongoing
        ? btn(t('Till pågående bygge', 'Current project'), () => b.go('renovate'), 'build')
        : box(
            muted(
              t(
                'Spara en del av vuxnas löner till nästa etapp. Inga pengar dras nu.',
                'Set aside part of adult wages for the next stage. Nothing is charged now.',
              ),
            ),
            field(t('Andel av lön (%)', 'Share of wages (%)'), rate),
            start,
          ),
    ),
  );
}
export const renovate: Page = {
  id: 'renovate',
  group: 'studio',
  icon: 'build',
  title: () => t('Renovera i etapper', 'Renovate in stages'),
  draw(b) {
    const { s, home, api } = b,
      x = project(s);
    const links = row(
      btn(t('Planritningar', 'Floor plans'), () => b.go('plans'), 'build', true),
      btn(t('Rumsbibliotek', 'Room library'), () => b.go('library'), 'book'),
    );
    if (!x)
      return box(
        panel(
          heading(t('Planera ett bygge', 'Plan a project'), 'build'),
          line(
            t(
              'Öppna ett sparat hus eller ett möblerat rum. Välj plats på tomtkartan och tryck på Dela upp bygget.',
              'Open a saved house or furnished room. Pick a spot on the lot map, then select Build in stages.',
            ),
          ),
          links,
        ),
      );
    const phasesOfWork = phases(api.content, x.plan),
      next = phasesOfWork[x.completed];
    const list = panel(
      heading(x.plan.name, 'home'),
      miniature(b, x.plan),
      muted(
        (s.lots[x.lotId]?.name ?? '') +
          ' · ' +
          t('kolumn ', 'column ') +
          (1 + x.at.x) +
          t(', rad ', ', row ') +
          (1 + x.at.z),
      ),
    );
    for (const [i, p] of phasesOfWork.entries()) {
      list.append(
        row(
          tag(i < x.completed ? '✓' : String(i + 1)),
          strong(labels()[p.id]),
          tag(money(s.settings.unlimitedFunds ? 0 : p.cost)),
        ),
      );
    }
    list.append(progress(x.completed, phasesOfWork.length), line(t('Betalt ', 'Paid ') + money(x.spent)));
    const main = box();
    if (api.canUndo() || api.canRedo()) main.append(historyButtons(b));
    if (!next)
      return box(
        main,
        grid(
          list,
          panel(
            heading(t('Bygget är klart!', 'Project complete!'), 'check'),
            line(
              t(
                'Alla etapper är färdiga. Familjen kan börja på ett nytt bygge.',
                'All stages complete. Your household can start another project.',
              ),
            ),
            links,
          ),
        ),
      );
    const stage = panel(
      heading(labels()[next.id], 'build'),
      row(
        tag(t('Hushåll ', 'Household ') + money(home.funds)),
        tag(t('Byggkassa ', 'Project fund ') + money(x.saved)),
      ),
    );
    const due = stageDue(s, api.content, x);
    const pay = btn(
      t('Bygg nu · ', 'Build now · ') + money(due),
      () => b.run({ kind: 'nextStage' }, t('Etapp klar!', 'Stage complete!')),
      'build',
      true,
    );
    pay.disabled = due > Math.max(0, home.funds) || s.activeLotId !== x.lotId;
    stage.append(
      progress(x.saved, due + x.saved || 1),
      muted(
        due > home.funds && due
          ? t('Det saknas ', 'You need another ') + money(due - home.funds)
          : t('Kvar att betala från hushållet ', 'Still due from household ') + money(due),
      ),
      pay,
    );
    if (s.activeLotId !== x.lotId)
      stage.append(muted(t('Återvänd till byggplatsen först.', 'Return to the site first.')));
    if (!s.settings.unlimitedFunds) {
      const rate = inputRate(x.percent);
      const max = Math.min(Math.max(0, home.funds), due),
        value = numberInput(Math.min(100, max / 100), 0, Math.max(max, x.saved) / 100);
      value.step = '0.01';
      value.inputMode = 'decimal';
      const give = btn(
        t('Sätt in', 'Deposit'),
        () =>
          b.run(
            { kind: 'saveForBuild', amount: amount(value.valueAsNumber) },
            t('Insatt i byggkassan', 'Deposited'),
          ),
        'plus',
      );
      const take = btn(
        t('Ta ut allt', 'Withdraw all'),
        () =>
          b.run(
            { kind: 'saveForBuild', amount: x.saved, withdraw: true },
            t('Tillbaka i hushållet', 'Returned to household'),
          ),
        'back',
      );
      give.disabled = !max;
      take.disabled = !x.saved;
      stage.append(
        field(t('Belopp ($)', 'Amount ($)'), value),
        row(give, take),
        field(t('Andel av vuxnas löner (%)', 'Share of adult wages (%)'), rate),
        btn(
          t('Spara löneandel', 'Save wage share'),
          () => b.run({ kind: 'buildRate', percent: rate.valueAsNumber }),
          'save',
        ),
        muted(
          t(
            'Sparandet stannar när nästa etapp är finansierad. Räkna med hushållets räkningar innan du sätter in pengar.',
            'Deposits stop when the next stage is funded. Leave enough in the household for bills.',
          ),
        ),
      );
    }
    const cancel = btn(
      t('Avsluta projekt', 'End project'),
      async () => {
        if (
          await confirmDialog({
            title: t('Avsluta projektet?', 'End this project?'),
            text:
              t(
                'Byggda delar står kvar. Pengar tillbaka till hushållet · ',
                'Completed work stays. Money returned to household · ',
              ) + money(x.saved),
            confirm: t('Avsluta', 'End project'),
          })
        )
          b.run({ kind: 'cancelBuild' });
      },
      'close',
    );
    main.append(grid(list, box(stage, cancel)));
    return main;
  },
};
