import { careersForStage, nextShift } from '../../sim/careers';
import { nextSchoolDay } from '../../sim/school';
import { confirmDialog } from '../kit/components';
import {
  type Page,
  box,
  btn,
  dateTime,
  dayName,
  field,
  grid,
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
  textInput,
  time,
  tr,
} from './kit';

export const teens: Page = {
  id: 'teens',
  group: 'family',
  icon: 'money',
  title: () => t('Tonårsliv', 'Teen life'),
  draw(b) {
    const { p, api, s, now } = b;
    const x = s.journal!.accounts.find((x) => x.personId === p.id);
    const teen = p.lifeStage === 'teen';
    if (!teen && !x)
      return panel(
        heading(t('Extrajobb och sparande', 'Jobs and savings'), 'money'),
        line(
          t(
            'Välj en tonåring för att jobba efter skolan eller på helgen.',
            'Select a teenager to work after school or on weekends.',
          ),
        ),
        ...b.people
          .filter((x) => x.lifeStage === 'teen')
          .map((x) => btn(x.firstName, () => b.go('teens', x.id), 'person', true)),
        btn(t('Familj', 'Family'), () => b.go('nursery'), 'family'),
      );
    const root = box();
    const next = nextSchoolDay(s, api.content, p, now);
    const shift = nextShift(s, api.content, p, now);
    if (teen)
      root.append(
        panel(
          heading(p.firstName, 'book'),
          next && line(tr(next.school.name) + ' · ' + dateTime(next.start) + '–' + time(next.end)),
          shift && line(tr(shift.career.name) + ' · ' + dateTime(shift.start) + '–' + time(shift.end)),
          row(
            btn(t('Veckokalender', 'Calendar'), () => b.go('calendar'), 'clock'),
            btn(t('Fritidsgrupp', 'Club'), () => b.go('afterSchool'), 'people'),
          ),
          shift && btn(t('Jobbmål', 'Work goals'), () => b.go('work'), 'star'),
        ),
      );
    const account = panel(heading(x?.goal ?? t('Eget sparmål', 'Personal savings goal'), 'money'));
    if (x) {
      const amount = numberInput(x.saved / 100, 0, x.saved / 100);
      amount.step = '0.01';
      amount.inputMode = 'decimal';
      account.append(
        box(
          strong(money(x.saved) + ' / ' + money(x.target)),
          progress(x.saved, x.target),
          line(t('Senaste insättning · ', 'Last deposit · ') + money(x.lastDeposit)),
          x.saved >= x.target && strong(t('Målet är nått!', 'Goal reached!')),
          x.saved > 0 &&
            row(
              field(t('Belopp i dollar', 'Dollars'), amount),
              btn(
                t('Till hushållet', 'Transfer to household'),
                () =>
                  b.run(
                    { kind: 'withdraw', personId: p.id, amount: Math.round(amount.valueAsNumber * 100) },
                    t('Pengarna är överförda.', 'Money transferred.'),
                  ),
                'swap',
              ),
            ),
        ),
      );
    }
    if (teen) {
      const goal = textInput(x?.goal ?? t('Min första bostad', 'My first home'), 36),
        target = numberInput((x?.target ?? 10000) / 100, 1, 1000000),
        percent = numberInput(x?.percent ?? 25, 0, 100);
      account.append(
        field(t('Jag sparar till', 'Saving for'), goal),
        row(
          field(t('Mål i dollar', 'Target in dollars'), target),
          field(t('Av lönen (%)', 'From wages (%)'), percent),
        ),
        muted(
          t(
            'Resten av lönen går till hushållet. När du nått målet går hela lönen dit.',
            'The household gets the rest of each pay cheque, and all of it after you reach the goal.',
          ),
        ),
        btn(
          t('Spara budget', 'Save budget'),
          () =>
            b.run(
              {
                kind: 'budget',
                personId: p.id,
                goal: goal.value,
                target: Math.round(target.valueAsNumber * 100),
                percent: percent.valueAsNumber,
              },
              t('Budgeten är sparad.', 'Budget saved.'),
            ),
          'save',
          true,
        ),
      );
    }
    root.append(account);
    if (!teen) return root;
    if (!p.career) {
      const jobs = grid();
      for (const job of careersForStage(api.content, 'teen')) {
        const lv = job.levels[0]!;
        jobs.append(
          panel(
            heading(tr(job.name), job.icon),
            line(money(lv.hourlyWage) + '/h · ' + time(lv.start) + '–' + time(lv.end)),
            muted(lv.days.map((d) => dayName(d).slice(0, 3)).join(' · ')),
            btn(
              t('Ta jobbet', 'Take job'),
              () => b.result(api.joinCareer!(p.id, job.id), t('Anställd', 'Hired')),
              'briefcase',
              true,
            ),
          ),
        );
      }
      root.append(heading(t('Lediga extrajobb', 'Part-time openings'), 'briefcase'), jobs);
    } else
      root.append(
        btn(
          t('Säg upp dig', 'Quit job'),
          async () => {
            if (
              await confirmDialog({
                title: t('Sluta på jobbet?', 'Leave this job?'),
                text: tr(api.content.careers[p.career!.careerId]!.name),
                confirm: t('Sluta', 'Quit'),
              })
            )
              b.result(api.quitCareer!(p.id));
          },
          'minus',
        ),
      );
    return root;
  },
};
