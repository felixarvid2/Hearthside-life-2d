import { clubLabel } from './clubs';
import { choreName } from './home';
import { dayWithinSeason, seasonFor, SEASON_NAMES, seasonsOn } from '../../core/season';
import { agenda, type Appointment } from '../../life/calendar';
import {
  type Page,
  box,
  btn,
  check,
  grid,
  h,
  heading,
  icon,
  money,
  muted,
  panel,
  row,
  small,
  strong,
  t,
  tag,
  time,
  tr,
  dayName,
} from './kit';

export function seasonLabel(b: { s: import('../../core/types').WorldState }, day: number) {
  const settings = b.s.settings;
  const season = seasonFor(day * 1440, settings);
  const title = { spring: 'Vår', summer: 'Sommar', autumn: 'Höst', winter: 'Vinter' }[season];
  return seasonsOn(settings)
    ? t(title, SEASON_NAMES[season]) + ' ' + dayWithinSeason(day * 1440, settings)
    : t('Dag ', 'Day ') + (day + 1);
}
export function details(a: Appointment): [string, string] {
  switch (a.kind) {
    case 'outing':
      return ['map', a.label!];
    case 'return':
      return ['home', t('Hemresa', 'Head home')];
    case 'birthday':
      return ['star', t('Födelsedag', 'Birthday')];
    case 'school':
      return ['book', t('Skola', 'School')];
    case 'shift':
      return ['briefcase', t('Jobb', 'Work') + ' · ' + tr(a.label!)];
    case 'invite':
      return ['bell', a.label!];
    case 'visit':
      return ['people', t('Besök', 'Visit')];
    case 'bill':
      return ['money', t('Betala ', 'Pay ') + money(a.amount!)];
    case 'tradition':
      return ['star', a.label!];
    case 'club':
      return ['star', clubLabel(a.label as import('../../life/clubs').ClubId)];
    case 'chore':
      return ['sparkle', choreName(a.label as import('../../life/home').ChoreId)];
    case 'routine':
      return ['sun', t('Morgonrutin', 'Morning routine')];
  }
}
export const calendar: Page = {
  id: 'calendar',
  group: 'day',
  icon: 'clock',
  title: () => t('Veckokalender', 'Weekly calendar'),
  draw(b) {
    const first = b.day - (b.day % 7);
    let start = first;
    const title = strong('');
    const week = grid();
    week.classList.add('hb-week');
    const filter = check(t('Bara ', 'Only ') + b.p.firstName);
    const prev = small(t('Föregående vecka', 'Previous week'), 'back', () => {
      start -= 7;
      draw();
    });
    const next = small(t('Nästa vecka', 'Next week'), 'next', () => {
      start += 7;
      draw();
    });
    function draw() {
      title.textContent = t('Vecka ', 'Week ') + (1 + start / 7);
      prev.disabled = start === first;
      next.disabled = start >= first + 7 * 8;
      week.replaceChildren();
      for (let d = start; d < start + 7; d++) {
        const entries = agenda(b.s, b.api.content, d).filter(
          (a) => !filter.el.checked || !a.people.length || a.people.includes(b.p.id),
        );
        const today = d === b.day;
        const card = panel(
          row(heading(dayName(d)), tag(seasonLabel(b, d)), today && strong(t('I dag', 'Today'))),
        );
        card.classList.toggle('hb-today', today);
        if (!entries.length) card.append(muted(t('Inget planerat', 'Free day')));
        for (const a of entries) {
          const [glyph, label] = details(a);
          const names = a.people
            .map((id) => b.s.people[id]?.firstName)
            .filter(Boolean)
            .join(', ');
          const when =
            a.kind === 'birthday'
              ? t('Hela dagen', 'All day')
              : time(a.start) + (a.end ? '–' + time(a.end) + (a.end >= 1440 * (d + 1) ? ' +1' : '') : '');
          const el = h(
            'div',
            { class: 'hb-agenda', dataset: { kind: a.kind } },
            icon(glyph, 19),
            box(strong(label), muted([when, names].filter(Boolean).join(' · '))),
          );
          el.classList.toggle(
            'hb-past',
            (a.end ?? (a.kind === 'birthday' ? 1440 * (d + 1) : a.start)) < b.now,
          );
          card.append(el);
        }
        week.append(card);
      }
    }
    filter.el.onchange = draw;
    draw();
    return box(
      row(
        prev,
        title,
        next,
        btn(t('I dag', 'Today'), () => {
          start = first;
          draw();
        }),
        filter.view,
      ),
      row(
        btn(
          t('Planera fest', 'Plan party'),
          () => {
            b.close();
            b.sh.openEventPlanner(b.p.id);
          },
          'bell',
          true,
        ),
        btn(t('Morgonrutiner', 'Morning routines'), () => b.go('routines'), 'sun'),
      ),
      b.s.settings.aging === 'off' &&
        muted(
          t(
            'Slå på åldrande i inställningarna för att se kommande födelsedagar.',
            'Enable ageing in settings to see upcoming birthdays.',
          ),
        ),
      week,
      muted(
        t(
          'Schemat utgår från nuvarande ålder och sysselsättning.',
          'The forecast uses current ages and jobs.',
        ),
      ),
    );
  },
};
