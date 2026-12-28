import { clubSkills, clubs, type ClubId } from '../../life/clubs';
import { isSchoolStage } from '../../core/lifeStages';
import { peekRel } from '../../sim/relationships';
import { isVisitPending } from '../../sim/visitors';
import {
  type Page,
  box,
  btn,
  grid,
  heading,
  line,
  muted,
  panel,
  portrait,
  row,
  strong,
  t,
  tag,
  tr,
} from './kit';

export const clubLabel = (id: ClubId) =>
  ({ art: t('Bildverkstad', 'Art studio'), sport: t('Idrott', 'Sports'), chess: t('Schack', 'Chess') })[id];
export const afterSchool: Page = {
  id: 'afterSchool',
  icon: 'book',
  group: 'family',
  title: () => t('Efter skolan', 'After school'),
  draw(b) {
    const { s, p, api } = b;
    if (!isSchoolStage(p.lifeStage)) {
      const pupils = b.people.filter((x) => isSchoolStage(x.lifeStage));
      return panel(
        heading(t('Fritidsgrupper', 'After-school clubs'), 'people'),
        line(t('Välj ett barn eller en tonåring för att börja.', 'Choose a child or teen to get started.')),
        ...pupils.map((x) => btn(x.firstName, () => b.go('afterSchool', x.id), 'person', true)),
        !pupils.length && btn(t('Familj', 'Family'), () => b.go('nursery'), 'family'),
      );
    }
    const x = s.journal!.clubs.find((x) => x.personId === p.id);
    const peer = x?.peer && s.people[x.peer];
    const root = box(
      panel(
        heading(p.firstName, 'book'),
        line(
          t(
            'Måndag, onsdag och fredag direkt efter skolan i 45 minuter. Skollov och tidiga arbetspass går före.',
            'Meets for 45 minutes on Mondays, Wednesdays and Fridays after school. Holidays and early shifts take priority.',
          ),
        ),
        row(
          btn(t('Veckokalender', 'Calendar'), () => b.go('calendar'), 'clock'),
          x?.enabled && tag(clubLabel(x.club) + ' · ' + x.attended),
        ),
      ),
    );
    if (peer) {
      const rel = peekRel(s, p.id, peer.id);
      const visiting = peer.location.kind === 'lot' && peer.location.lotId === b.home.homeLotId;
      const o =
        visiting &&
        api
          .options(p.id, { kind: 'person', personId: peer.id })
          .find((x) => x.section === 'friendly' && x.enabled);
      root.append(
        panel(
          heading(t('Skolkamrat', 'Classmate'), 'people'),
          row(
            portrait(peer),
            strong(peer.firstName + ' ' + peer.lastName),
            tag(t('Vänskap ', 'Friendship ') + Math.round(rel.friendship)),
          ),
          visiting
            ? o
              ? btn(tr(o.label), () => b.result(api.queue(p.id, o), t('I kön', 'Queued')), 'social', true)
              : muted(t('På besök', 'Visiting'))
            : isVisitPending(s, peer.id)
              ? muted(t('På väg · se kalendern', 'On the way · check calendar'))
              : btn(
                  t('Bjud hem', 'Invite over'),
                  () =>
                    b.run(
                      { kind: 'invitePeer', personId: p.id },
                      t('Besök om en halvtimme.', 'Visit in 30 minutes.'),
                    ),
                  'home',
                  true,
                ),
        ),
      );
    } else if (x?.enabled)
      root.append(
        muted(
          t(
            'Efter första träffen kan du bjuda hem en kompis.',
            'After your first meeting you can invite a classmate over.',
          ),
        ),
      );
    const choices = grid();
    for (const id of clubs) {
      const chosen = x?.enabled && x.club === id;
      const skill = clubSkills[id];
      choices.append(
        panel(
          heading(clubLabel(id), id === 'art' ? 'roller' : id === 'sport' ? 'gym' : 'star'),
          line(
            tr(api.content.skills[skill]!.name) +
              ' · ' +
              t('nivå ', 'level ') +
              (p.skills[skill]?.level ?? 1),
          ),
          chosen
            ? btn(t('Sluta', 'Leave club'), () => b.run({ kind: 'leaveClub', personId: p.id }), 'minus')
            : btn(
                t('Välj ', 'Join ') + clubLabel(id),
                () => b.run({ kind: 'joinClub', personId: p.id, club: id }, t('Anmäld', 'Joined')),
                'plus',
                true,
              ),
        ),
      );
    }
    root.append(choices);
    return root;
  },
};
