import { agenda } from '../../life/calendar';
import { underway } from '../../life/outings';
import { lotIsOpen, travelMinutes, venueInfo } from '../../world/neighbourhood';
import {
  type Page,
  box,
  btn,
  check,
  clock,
  dateTime,
  dayName,
  field,
  heading,
  line,
  muted,
  panel,
  row,
  select,
  strong,
  t,
  tag,
  time,
  toMinutes,
  tr,
} from './kit';

export const outings: Page = {
  id: 'outings',
  group: 'day',
  icon: 'map',
  title: () => t('Utflykter', 'Outings'),
  draw(b) {
    const { s, home, people } = b;
    const old = s.journal!.outings.find((x) => x.householdId === home.id);
    const out = box();
    if (old) {
      const status = {
        planned: t('Planerad', 'Planned'),
        outbound: t('På väg', 'Travelling'),
        visiting: t('På plats', 'Visiting'),
        returning: t('På väg hem', 'Heading home'),
        done: t('Hemma igen', 'Home again'),
        missed: t('Avbruten', 'Interrupted'),
      }[old.phase];
      out.append(
        panel(
          row(heading(s.lots[old.lotId]?.name ?? '', 'pin'), tag(status)),
          line(
            old.group
              .map((id) => s.people[id]?.firstName)
              .filter(Boolean)
              .join(', '),
          ),
          strong(dateTime(old.depart) + ' – ' + dateTime(old.back)),
          old.reason && muted(tr(old.reason)),
          old.phase === 'planned' &&
            btn(
              t('Avboka', 'Cancel outing'),
              () => b.run({ kind: 'cancelOuting' }, t('Avbokat', 'Cancelled')),
              'trash',
            ),
          old.phase === 'visiting' &&
            btn(
              t('Åk hem nu', 'Head home now'),
              () => b.run({ kind: 'returnOuting' }, t('På väg hem', 'Heading home')),
              'home',
              true,
            ),
        ),
      );
      if (underway(old)) return out;
    }
    const places = Object.values(s.lots).filter(
      (x) =>
        x.id !== home.homeLotId &&
        (x.kind === 'venue' || Object.values(s.households).some((h) => h.homeLotId === x.id)),
    );
    const where = select(
      places.map((x) => [x.id, x.name]),
      places.find((x) => x.venueType === 'park')?.id,
    );
    const who = people.map((p) => ({ p, ...check(p.firstName, true) }));
    const suggested = b.now % 1440 < 17 * 60 ? b.day : b.day + 1;
    const when = select(
      Array.from({ length: 14 }, (_, i) => [
        String(b.day + i),
        dayName(b.day + i) + ' · ' + t('Dag ', 'Day ') + (b.day + i + 1),
      ]),
      String(suggested),
    );
    const go = clock(17 * 60 + 15),
      back = clock(20 * 60);
    const info = muted('');
    const warning = muted('');
    const ids = () => who.filter((w) => w.el.checked).map((w) => w.p.id);
    function times() {
      const depart = Number(when.value) * 1440 + toMinutes(go);
      const end = Number(when.value) * 1440 + toMinutes(back);
      return { depart, back: end <= depart ? end + 1440 : end };
    }
    const save = btn(
      t('Planera utflykt', 'Plan outing'),
      () =>
        b.run(
          { kind: 'outing', lotId: where.value, group: ids(), ...times() },
          t('Utflykten finns i kalendern.', 'Outing added to calendar.'),
        ),
      'clock',
      true,
    );
    function update() {
      const x = s.lots[where.value],
        origin = s.lots[home.homeLotId!];
      if (!x || !origin) return;
      const min = travelMinutes(origin, x),
        v = venueInfo(x);
      const { depart, back: ret } = times();
      const available = Number.isFinite(depart + ret);
      const arrival = depart + min;
      info.textContent =
        (v ? tr(v.label) + ' · ' + time(v.open) + '–' + time(v.close) : t('Hembesök', 'Home visit')) +
        ' · ' +
        min +
        ' min' +
        (available ? t(' · hemma ', ' · home ') + dateTime(ret + min) : '');
      const clashes = new Set<string>();
      for (let d = Math.floor(depart / 1440); d <= Math.floor((ret + min) / 1440); d++) {
        for (const a of agenda(s, b.api.content, d))
          if (
            ['shift', 'school'].includes(a.kind) &&
            a.start < ret + min &&
            a.end! > depart &&
            ids().includes(a.people[0]!)
          )
            clashes.add(s.people[a.people[0]!]!.firstName);
      }
      const error = !ids().length
        ? t('Välj resesällskap.', 'Select travellers.')
        : !available || depart <= b.now
          ? t('Välj en senare avresa.', 'Choose a later departure.')
          : arrival >= ret
            ? t('Välj en senare hemresa.', 'Choose a later return.')
            : !lotIsOpen(x, arrival % 1440)
              ? t('Stängt när ni kommer fram.', 'Closed on arrival.')
              : '';
      save.disabled = !!error;
      warning.textContent =
        error ||
        (clashes.size
          ? t('Krock med skola eller jobb för ', 'School or work overlaps for ') + [...clashes].join(', ')
          : '');
    }
    for (const el of [when, go, back, where, ...who.map((x) => x.el)]) el.oninput = update;
    update();
    out.append(
      panel(
        field(t('Resmål', 'Destination'), where),
        info,
        heading(t('Resesällskap', 'Travellers'), 'people'),
        row(...who.map((x) => x.view)),
        field(t('Dag', 'Day'), when),
        row(field(t('Åk dit', 'Set out'), go), field(t('Åk hem', 'Leave for home'), back)),
        warning,
        row(
          save,
          btn(
            t('Visa på kartan', 'View map'),
            () => {
              b.close();
              b.sh.openNeighbourhood({ lotId: where.value });
            },
            'map',
          ),
        ),
      ),
    );
    return out;
  },
};
