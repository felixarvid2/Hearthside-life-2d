import { WEEK, WEEK_BONUS, achieved, type CareerGoal } from '../../life/careers';
import { nextShift } from '../../sim/careers';
import {
  type Page,
  box,
  btn,
  dateTime,
  grid,
  heading,
  line,
  money,
  muted,
  panel,
  progress,
  row,
  strong,
  t,
  tag,
  time,
  tr,
} from './kit';

export function duration(minutes: number) {
  return Math.floor(minutes / 60) + ' h ' + Math.floor(minutes % 60) + ' min';
}
export const work: Page = {
  id: 'work',
  icon: 'briefcase',
  group: 'day',
  title: () => t('Jobb och fritid', 'Work and leisure'),
  draw(b) {
    const { s, p, api } = b;
    const w = s.journal!.work.find((x) => x.personId === p.id);
    const next = nextShift(s, api.content, p, b.now);
    const career = p.career && api.content.careers[p.career.careerId];
    const out = box(
      panel(
        row(heading(p.firstName, 'briefcase'), tag(career ? tr(career.name) : t('Inget jobb', 'No job'))),
        next &&
          line(
            t('Nästa pass · ', 'Next shift · ') +
              dateTime(next.start) +
              '–' +
              time(next.end) +
              ' · ' +
              money(next.level.hourlyWage) +
              '/h',
          ),
        row(
          btn(
            t('Karriär', 'Career'),
            () => {
              b.close();
              b.sh.openPanel('person', { personId: p.id, tab: 'career' });
            },
            'chart',
          ),
          career &&
            (career.active || career.freelance) &&
            btn(
              career.active ? t('Följ med', 'Join shift') : t('Uppdrag', 'Projects'),
              () => b.go('shifts'),
              'briefcase',
              true,
            ),
          btn(t('Kalender', 'Calendar'), () => b.go('calendar'), 'clock'),
        ),
      ),
    );
    const free = career?.freelance;
    const names: Record<CareerGoal, string> = {
      shifts: t('Flitiga dagar', 'Steady work'),
      earn: t('Lönemål', 'Pay target'),
      balance: t('Balans', 'Balance'),
    };
    if (w) {
      const value = w.goal === 'shifts' ? w.shifts : w.goal === 'earn' ? w.pay : w.leisure;
      const fmt = (n: number) =>
        w.goal === 'earn'
          ? money(n)
          : w.goal === 'balance'
            ? duration(n)
            : n + ' ' + (free ? t('uppdrag', 'projects') : t('pass', 'shifts'));
      const met = achieved(w);
      const end = w.start + WEEK;
      out.append(
        panel(
          row(
            heading(names[w.goal], met ? 'star' : 'clock'),
            tag(
              met
                ? t('Avklarat', 'Complete')
                : end <= b.now
                  ? t('Avslutat', 'Ended')
                  : t('Slut ', 'Ends ') + dateTime(end),
            ),
          ),
          strong(fmt(value) + ' / ' + fmt(w.target)),
          progress(value, w.target),
          w.goal === 'balance' &&
            muted(
              free
                ? t('Ett uppdrag och tre timmar fritid.', 'One delivery and three hours off.')
                : t(
                    'Kräver ett betalt pass och tre timmar fritid.',
                    'Requires one paid shift and three hours off.',
                  ),
            ),
          grid(
            box(strong(t('Jobb', 'Work')), line(w.shifts + ' · ' + duration(w.minutes)), line(money(w.pay))),
            box(
              strong(t('Fritid', 'Leisure')),
              line(duration(w.leisure)),
              line(t('Tillsammans · ', 'Together · ') + duration(w.together)),
            ),
          ),
          met &&
            !w.claimed &&
            btn(
              t('Hämta ', 'Claim ') + money(WEEK_BONUS),
              () => b.run({ kind: 'workReward', personId: p.id }, t('Bonus utbetald', 'Bonus paid')),
              'money',
              true,
            ),
          w.claimed && strong(t('Bonus utbetald', 'Bonus paid')),
        ),
      );
    }
    if (career && (!w || (w.start + WEEK <= b.now && (w.claimed || !achieved(w))))) {
      const choices = grid();
      const descriptions = {
        shifts: free
          ? t('Leverera tre uppdrag.', 'Deliver three projects.')
          : t(
              'Gör upp till tre betalda pass beroende på schemat.',
              'Complete up to three paid shifts, depending on your schedule.',
            ),
        earn: free
          ? t('Tjäna motsvarande två små uppdrag.', 'Earn the value of two small commissions.')
          : t(
              'Tjäna motsvarande ett och ett halvt vanligt pass.',
              'Earn the equivalent of one and a half regular shifts.',
            ),
        balance: free
          ? t(
              'Leverera ett uppdrag och ha tre timmar fritid.',
              'Deliver one project and enjoy three hours off.',
            )
          : t(
              'Jobba ett pass och ägna tre timmar åt fritid.',
              'Work a shift and spend three hours at leisure.',
            ),
      };
      for (const goal of Object.keys(names) as CareerGoal[])
        choices.append(
          panel(
            heading(names[goal], goal === 'balance' ? 'sun' : goal === 'shifts' ? 'clock' : 'money'),
            line(descriptions[goal]),
            btn(
              t('Välj ', 'Pick ') + names[goal],
              () =>
                b.run({ kind: 'workGoal', personId: p.id, goal }, t('Veckan har börjat.', 'Week started.')),
              'check',
              true,
            ),
          ),
        );
      out.append(
        heading(t('Välj ett mål för sju dagar', 'Choose a goal for seven days'), 'star'),
        line(t('Bonus · ', 'Bonus · ') + money(WEEK_BONUS)),
        choices,
      );
    }
    out.append(
      muted(
        t(
          'Fritid räknas vid hobbyer, utflykter och umgänge. Tid tillsammans mäts när ni är vakna och lediga inom fyra rutor från varandra.',
          'Hobbies, outings and social time count as leisure. Time together counts when you are awake, off duty and within four tiles.',
        ),
      ),
    );
    return out;
  },
};
