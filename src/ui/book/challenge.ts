import { feelingGood, SOCIAL_TARGET, WEEK_PRIZE, WELL_TARGET } from '../../life/challenge';
import { WEEK } from '../../life/careers';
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
  tr,
} from './kit';
import { duration } from './work';

export const challenge: Page = {
  id: 'challenge',
  group: 'day',
  icon: 'star',
  title: () => t('En vecka i huset', 'A week at home'),
  draw(b) {
    const { s, p, home, api, people } = b;
    const history = s.journal!.challenges.filter((x) => x.householdId === home.id);
    const x = history[0];
    const running = x?.outcome === 'running';
    const outro = box();
    const total = history.filter((w) => w.outcome === 'won').length;
    const intro = panel(
      row(
        heading(t('Sju dagar tillsammans', 'Seven days together'), 'star'),
        tag(t('Vunna veckor · ', 'Wins · ') + total),
      ),
      line(
        t(
          'Nå alla tre målen innan veckan är slut. Då får hushållet ',
          'Reach all three goals before the week ends to earn ',
        ) +
          money(WEEK_PRIZE) +
          '.',
      ),
    );
    if (running)
      intro.append(
        strong(t('Tid kvar · ', 'Time left · ') + duration(x.start + WEEK - b.now)),
        progress(b.now - x.start, WEEK),
      );
    else {
      if (x)
        intro.append(
          strong(
            x.outcome === 'won'
              ? t('Ni vann! Priset har betalats ut.', 'You won! Your prize has been paid.')
              : t('Veckan är slut. Försök igen!', 'Week over. Try again!'),
          ),
        );
      intro.append(
        btn(
          t('Starta utmaningen', 'Start challenge'),
          () => b.run({ kind: 'challenge' }, t('Veckan är i gång!', 'Your week has started!')),
          'play',
          true,
        ),
      );
    }
    const bills = s.bills?.filter((a) => a.householdId === home.id && a.status !== 'paid') ?? [];
    const card = panel(
      heading(t('Räkningar', 'Bills'), 'money'),
      line(
        t(
          'Betala minst en räkning under veckan. Ha inga förfallna räkningar vid målgång.',
          'Pay at least one bill this week. Finish with no overdue bills.',
        ),
      ),
    );
    if (x)
      card.append(
        strong(
          x.paid ||
            s.bills?.some(
              (bill) =>
                bill.householdId === home.id &&
                (bill.paidAt ?? -1) >= x.start &&
                bill.paidAt! <= x.start + WEEK,
            )
            ? t('Betald', 'Paid')
            : t('Återstår', 'Outstanding'),
        ),
      );
    for (const a of bills) {
      const who = people.find((p) => ['youngAdult', 'adult', 'elder'].includes(p.lifeStage));
      card.append(muted(t('Senast ', 'Due ') + dateTime(a.dueAt)));
      if (who && api.payBill)
        card.append(
          btn(
            t('Betala ', 'Pay ') + money(a.amount),
            () => b.result(api.payBill!(who.id, a.id), t('Räkningen är betald.', 'Bill paid.')),
            'money',
          ),
        );
    }
    if (!bills.length) card.append(muted(t('Inga obetalda räkningar.', 'No outstanding bills.')));
    const social = panel(
      heading(t('Relationer', 'Relationships'), 'heart'),
      line(
        t(
          'Ha fem trevliga samtal med familj eller vänner.',
          'Have five positive conversations with family or friends.',
        ),
      ),
    );
    if (x) social.append(strong(x.social + ' / ' + SOCIAL_TARGET), progress(x.social, SOCIAL_TARGET));
    const options = box();
    for (const friend of Object.values(s.people)) {
      if (friend === p || friend.location.kind !== 'lot' || friend.location.lotId !== s.activeLotId) continue;
      const o = api
        .options(p.id, { kind: 'person', personId: friend.id })
        .find((o) => o.enabled && o.group === 'social' && o.section === 'friendly');
      if (o)
        options.append(
          btn(
            friend.firstName + ' · ' + tr(o.label),
            () => b.result(api.queue(p.id, o), t('Samtal i kön', 'Conversation queued')),
            'social',
          ),
        );
      if (options.childElementCount === 3) break;
    }
    if (options.childElementCount) social.append(options);
    else
      social.append(
        muted(
          t(
            'Bjud hem en vän eller gör en utflykt för att träffa fler.',
            'Invite a friend or go out to meet more people.',
          ),
        ),
      );
    const wellness = panel(
      heading(t('Välmående', 'Wellbeing'), 'pulse'),
      line(
        t(
          'Samla 18 timmar då alla har minst 50 i snitt och inget behov under 20.',
          'Accumulate 18 hours with everyone averaging 50 or more and no need under 20.',
        ),
      ),
    );
    if (x) wellness.append(strong(duration(x.well) + ' / 18 h'), progress(x.well, WELL_TARGET));
    for (const who of people)
      wellness.append(
        row(
          strong(who.firstName),
          tag(feelingGood(who) ? t('Mår bra', 'Well') : t('Behöver hjälp', 'Needs care')),
        ),
      );
    outro.append(
      row(
        btn(t('Laga middag', 'Make dinner'), () => b.go('homeLife'), 'hunger'),
        btn(t('Gör en utflykt', 'Plan an outing'), () => b.go('outings'), 'map'),
      ),
    );
    return box(intro, grid(card, social, wellness), outro);
  },
};
