import type { Household } from '../../core/types';
import { relatedHomes, updateRecap } from '../../life/homes';
import {
  type Book,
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
  portrait,
  row,
  strong,
  t,
  tag,
  tr,
} from './kit';
import { visit } from './move';
import { duration } from './work';

export function report(b: Book, hh: Household) {
  const x = b.s.journal!.recaps.find((x) => x.householdId === hh.id);
  if (!x) return muted(t('Inget att rapportera ännu.', 'Nothing to report yet.'));
  const r = updateRecap(b.s, x);
  const rest=r.change-r.wages+r.bills+(r.groceries??0);
  return box(
    row(
      heading(t('Medan du var borta', 'While you were away'), 'clock'),
      tag(duration((r.end ?? b.now) - r.start)),
    ),
    row(
      strong(t('Förändring · ', 'Change · ') + (r.change > 0 ? '+' : '') + money(r.change)),
      tag(t('Lön ', 'Pay ') + money(r.wages)),
      tag(t('Räkningar ', 'Bills ') + money(r.bills)),
      !!r.groceries&&tag(t('Mat ', 'Groceries ') + money(r.groceries)),
      !!rest&&tag(t('Övrigt ', 'Other ') + money(rest)),
    ),
    ...r.people.map((p) =>
      row(
        strong(p.name),
        muted(
          [
            p.shifts && p.shifts + t(' arbetspass', ' shifts'),
            p.classes && p.classes + t(' skoldagar', ' school days'),
            p.birthdays && p.birthdays + t(' födelsedagar', ' birthdays'),
          ]
            .filter(Boolean)
            .join(' · ') || t('Inga nya händelser', 'No new events'),
        ),
      ),
    ),
  );
}
export const homes: Page = {
  id: 'homes',
  group: 'homes',
  icon: 'swap',
  title: () => t('Flera hem', 'Several homes'),
  draw(b) {
    const { s, home, api } = b;
    const family = relatedHomes(s);
    function card(hh: Household) {
      const place = s.lots[hh.homeLotId!]!;
      const people = hh.memberIds.map((id) => s.people[id]!).filter(Boolean);
      const preview = api.switchPreview!(hh.id);
      const play = btn(
        t('Spela här', 'Play here'),
        () => {
          const result = api.switchHousehold!(hh.id);
          if (!b.result(result, undefined, false)) return;
          b.go('homes', api.selected() ?? people[0]!.id);
          b.message(t('Du spelar nu i ', 'Now playing at ') + place.name);
        },
        'swap',
        true,
      );
      play.disabled = !preview?.ok;
      return panel(
        heading(place.name, 'home'),
        row(tag(hh.name), strong(money(hh.funds))),
        row(...people.map((p) => row(portrait(p), strong(p.firstName)))),
        hh === home
          ? box(report(b, hh), btn(t('Fortsätt spela', 'Resume play'), b.close, 'play', true))
          : box(
              s.journal!.recaps.some((x) => x.householdId === hh.id) && report(b, hh),
              row(
                play,
                btn(t('Besök', 'Visit'), () => visit(b, place.id), 'car'),
              ),
              preview?.reason && muted(tr(preview.reason)),
            ),
      );
    }
    const others = Object.values(s.households).filter(
      (x) => x.homeLotId && s.lots[x.homeLotId] && x.id !== home.id && x.memberIds.length,
    );
    const relatives = others.filter((x) => family.has(x.id));
    const neighbours = others.filter((x) => !family.has(x.id));
    return box(
      card(home),
      heading(t('Släktens hem', 'Family homes'), 'family'),
      relatives.length
        ? grid(...relatives.map(card))
        : muted(
            t(
              'När en släkting flyttar syns det nya hemmet här.',
              'When a relative moves out their new home appears here.',
            ),
          ),
      row(btn(t('Flytta hemifrån', 'Moving out'), () => b.go('move'), 'box')),
      h(
        'details',
        {},
        h('summary', {}, strong(t('Fler grannar', 'Other neighbours') + ' · ' + neighbours.length)),
        grid(...neighbours.map(card)),
      ),
      line(
        t(
          'Ditt förra hushåll sköter jobb och räkningar medan du är borta.',
          'Your previous household handles work and bills while you are away.',
        ),
      ),
    );
  },
};
