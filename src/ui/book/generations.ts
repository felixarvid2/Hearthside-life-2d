import { familyGoals, LEGACY_PRIZE, legacyClaimed } from '../../life/generations';
import { familyCircle } from '../../life/history';
import {
  type Page,
  box,
  btn,
  heading,
  icon,
  line,
  money,
  muted,
  panel,
  progress,
  row,
  strong,
  t,
  tag,
} from './kit';

export const generations: Page = {
  id: 'generations',
  icon: 'family',
  group: 'family',
  title: () => t('Generationer', 'Generations'),
  draw(b) {
    const { p, s } = b;
    const goals = familyGoals(s, p.id);
    const total = Object.values(goals).filter(Boolean).length;
    const family = familyCircle(s, p.id);
    const pupil = family.find((k) => b.home.memberIds.includes(k.id) && ['teen', 'child'].includes(k.stage));
    const chapters: [keyof typeof goals, string, string, string?][] = [
      [
        'ancestry',
        t('Samla tre generationer i släktträdet.', 'Connect three generations in the family tree.'),
        'history',
      ],
      ['album', t('Spara ett familjefoto.', 'Save a family photo.'), 'album'],
      [
        'club',
        t('Delta i en fritidsgrupp efter skolan.', 'Attend an after-school club.'),
        'afterSchool',
        pupil?.id,
      ],
      ['heirloom', t('Ge en klenod till nästa generation.', 'Pass on a family heirloom.'), 'heirlooms'],
      ['homes', t('Låt släkten bo i två hem.', 'Move a relative into a second home.'), 'move'],
      ['visit', t('Hälsa på i släktens andra hem.', 'Visit a family home.'), 'homes'],
    ];
    const claimed = legacyClaimed(s);
    const prize = btn(
      t('Hämta ', 'Claim ') + money(LEGACY_PRIZE),
      () =>
        b.run(
          { kind: 'legacyPrize', personId: p.id },
          t('Släktens gåva är utbetald!', 'Family gift received!'),
        ),
      'money',
      true,
    );
    prize.disabled = total !== chapters.length;
    const root = box(
      panel(
        heading(p.lastName, 'family'),
        line(
          t(
            'Sex mål i samma värld. Välj en rad för att spela vidare.',
            'Six goals in one world. Choose a row to continue.',
          ),
        ),
        row(
          tag(total + ' / ' + chapters.length),
          strong(t('Familjefond · ', 'Family fund · ') + money(LEGACY_PRIZE)),
        ),
        progress(total, chapters.length),
        claimed ? strong(t('Utbetald till familjen', 'Paid to the family')) : prize,
      ),
    );
    for (const [key, text, page, id] of chapters) {
      const button = btn(text, () => b.go(page, id), goals[key] ? 'check' : 'next', goals[key]);
      button.classList.add('hb-goal');
      root.append(button);
    }
    root.append(
      panel(
        heading(t('Åldrande', 'Ageing'), 'clock'),
        muted(
          s.settings.aging === 'off'
            ? t(
                'Avstängt. Fira med tårta eller slå på åldrande i inställningarna.',
                'Off. Celebrate with a cake or enable ageing in settings.',
              )
            : t(
                'På. Barn kan växa upp och starta egna familjer.',
                'On. Children can grow up and start families.',
              ),
        ),
        row(
          btn(
            t('Inställningar', 'Settings'),
            () => {
              b.close();
              b.sh.openSettings();
            },
            'settings',
          ),
          btn(t('Adoption', 'Adoption'), () => b.go('nursery'), 'heart'),
        ),
      ),
    );
    return root;
  },
};
