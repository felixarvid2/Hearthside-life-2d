import { installDialog } from '../screens/install';
import type { Season } from '../../core/types';
import { dayWithinSeason, seasonsOn, nextSeasonChange } from '../../core/season';
import { agenda } from '../../life/calendar';
import { seasonPage, type SeasonRecord } from '../../life/seasons';
import { exportWorldFile, importWorldFile, openSaveDialog } from '../screens/saves';
import {
  type Page,
  box,
  btn,
  grid,
  h,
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
} from './kit';
import { details } from './calendar';

const names = (s: Season) =>
  ({
    spring: t('Vår', 'Spring'),
    summer: t('Sommar', 'Summer'),
    autumn: t('Höst', 'Autumn'),
    winter: t('Vinter', 'Winter'),
  })[s];
const glyph = (s: Season) => ({ spring: 'leaf', summer: 'sun', autumn: 'rain', winter: 'snow' })[s];
function summary(a: SeasonRecord) {
  return row(
    tag(a.shifts + t(' arbetspass', ' shifts')),
    tag(a.school + t(' skoldagar', ' school days')),
    tag(a.friends + t(' samtal', ' chats')),
    tag(a.explored.length + t(' resmål', ' destinations')),
    tag(a.birthdays + t(' födelsedagar', ' birthdays')),
  );
}

export const overview: Page = {
  id: 'overview',
  icon: 'home',
  group: 'day',
  title: () => t('Vårt år', 'Our year'),
  draw(b) {
    const { s, home, now, day } = b;
    const x = seasonPage(s);
    const next = nextSeasonChange(now, s.settings);
    const today = agenda(s, b.api.content, day)
      .filter((a) => a.kind === 'birthday' || (a.end ?? a.start) >= now)
      .slice(0, 3);
    const upcoming = panel(row(heading(t('I dag', 'Today'), 'clock'), tag(money(home.funds))));
    for (const a of today)
      upcoming.append(
        row(
          tag(a.kind === 'birthday' ? '★' : time(a.start)),
          strong(details(a)[1]),
          muted(
            a.people
              .map((id) => s.people[id]?.firstName)
              .filter(Boolean)
              .join(', '),
          ),
        ),
      );
    if (!today.length) upcoming.append(muted(t('Inget mer planerat i dag.', 'No more plans today.')));
    upcoming.append(
      row(
        btn(t('Livet vid torget','Life on the square'),()=>b.go('square'),'map',true),
        btn(t('Tillsammans','Together'),()=>b.go('together'),'family',true),
        btn(t('Veckokalender', 'Calendar'), () => b.go('calendar'), 'clock', true),
        btn(t('Kvartersliv','Neighbourhood life'),()=>b.go('village'),'social'),
        btn(t('Veckomål', 'Weekly goals'), () => b.go('challenge'), 'star'),
      ),
    );
    const season = seasonsOn(s.settings)
      ? panel(
          row(
            heading(names(x.season) + ' · ' + t('År ', 'Year ') + x.year, glyph(x.season)),
            tag(t('Dag ', 'Day ') + dayWithinSeason(now, s.settings) + ' / ' + x.days),
          ),
          progress(now - x.start * 1440, x.days * 1440),
          summary(x),
          next && muted(t('Nästa årstid · ', 'Next season · ') + names(next.season)),
        )
      : panel(
          heading(t('Årstider av', 'Seasons disabled'), 'sun'),
          btn(
            t('Inställningar', 'Settings'),
            () => {
              b.close();
              b.sh.openSettings();
            },
            'settings',
          ),
        );
    const sections = grid();
    sections.classList.add('hb-shortcuts');
    for (const group of ['day', 'family', 'homes', 'studio'] as const) {
      const choices = b.chapters.filter(
        (p) =>
          p.group === group &&
          p.id !== 'overview' &&
          p.id !== 'generations' &&
          p.id !== 'calendar' &&
          p.id !== 'challenge',
      );
      if (choices.length)
        sections.append(
          panel(heading(b.section(group)), ...choices.map((x) => btn(x.title(), () => b.go(x.id), x.icon))),
        );
    }
    const transfer = panel(
      heading(t('Min värld', 'My world'), 'save'),
      line(
        t(
          'Spara i webbläsaren eller hämta en fil med hela världen. Öppna den igen via Ladda spel.',
          'Save in this browser or download the whole world. Open it again through Load Game.',
        ),
      ),
      row(
        btn(
          t('Spara spel', 'Save game'),
          () => {
            void openSaveDialog(b.sh);
          },
          'save',
        ),
        btn(
          t('Hämta sparfil', 'Download save'),
          () => {
            void exportWorldFile(b.sh);
          },
          'export',
          true,
        ),
        btn(
          t('Öppna sparfil', 'Open save'),
          () => {
            void importWorldFile(b.sh, () => b.close());
          },
          'import',
        ),
        btn(t('Byt enhet', 'Switch devices'), () => b.go('transfer'), 'swap'),
        btn(t('Spela offline', 'Play offline'), installDialog, 'info'),
      ),
    );
    const history = s.journal!.seasons.filter((y) => y !== x && y.householdId === home.id).slice(0, 20);
    return box(
      row(btn(t('Familjeveckan','Family week'),()=>b.go('week'),'family'),btn(t('Snickeriet','Workshop'),()=>b.go('wood'),'build'),btn('Tallskär',()=>b.go('camp'),'map')),
      row(btn(t('Stadskarta','Town map'),()=>b.go('city'),'map',true),btn(t('Familjeåret','Family year'),()=>b.go('year'),'heart'),btn(t('Företag','Business'),()=>b.go('shops'),'briefcase')),
      grid(upcoming, season),
      row(
        btn(t('Familjens kvarter', 'Family neighbourhood'), () => b.go('quarter'), 'map', true),
        btn(t('Generationer', 'Generations'), () => b.go('generations'), 'family', true),
        btn(t('Min sparfil', 'My save file'), () => transfer.scrollIntoView({ block: 'start' }), 'save'),
      ),
      sections,
      transfer,
      history.length > 0 && heading(t('Tidigare årstider', 'Previous seasons'), 'book'),
      ...history.map((a) =>
        h(
          'details',
          { class: 'hb-card' },
          h('summary', {}, strong(names(a.season) + ' · ' + t('År ', 'Year ') + a.year)),
          summary(a),
        ),
      ),
    );
  },
};
