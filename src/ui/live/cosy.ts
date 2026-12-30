import type { Shell } from '../hud/shell';
import type { Person, WorldState } from '../../core/types';
import { isAdult } from '../../core/relations';
import {
  boundariesOf,
  partnerFor,
  planningProblem,
  autoName,
  expectingTest,
  familyNames,
} from '../../life/couple';
import { t, btn, h, icon, portrait, textInput, field, row, box, tag, muted, select, tr } from '../book/kit';
import { sheet } from './sheet';

export function doubleBeds(sh: Shell, s: WorldState) {
  return Object.values(s.lots[s.activeLotId].objects).filter(
    (o) => sh.api.content.objects[o.defId]?.slots.filter((t) => t.kind === 'sleep').length >= 2,
  );
}
export function cosies(sh: Shell, p: Person, bed?: string) {
  const { api } = sh,
    s = api.state();
  if (!s || !isAdult(p) || !s.journal) return;
  const d = sheet(sh, t('Myspys', 'Cuddle'), 'cosy-sheet');
  const q = partnerFor(s, p),
    problem = boundariesOf(s, p, q);
  const partner = q && isAdult(q) ? q : undefined;
  const duo = h(
    'div',
    { class: 'cosy-pair' },
    box(portrait(p, s), tag(p.firstName)),
    icon('heart', 26),
    partner ? box(portrait(partner, s), tag(partner.firstName)) : icon('person', 48),
  );
  d.content.append(duo);
  const date = Object.values(s.journal.years).find(
    (y) => y.couple && (p.id === y.couple.who || p.id === y.couple.partner),
  )?.couple;
  if (date) {
    d.content.append(
      muted(date.phase === 'approach' ? t('På väg', 'On the way') : t('Tid tillsammans', 'Time together')),
      btn(
        t('Avbryt myspys', 'Cancel cuddle'),
        () => d.accept(api.manage({ kind: 'cosy', action: 'cancel', personId: p.id })),
        'close',
      ),
    );
    return;
  }
  if (!partner || problem) {
    d.content.append(muted(problem ? tr(problem) : t('Bli ett par först.', 'Become partners first.')));
    return;
  }
  const choices = doubleBeds(sh, s);
  if (!choices.length) {
    d.content.append(muted(t('Placera en dubbelsäng först.', 'Place a double bed first.')));
    return;
  }
  const beds = select(
    choices.map((o) => [
      o.id,
      tr(api.content.objects[o.defId].name) + ' · ↟ ' + (1 + o.level) + ' · ' + o.x + ', ' + o.z,
    ]),
    bed,
  );
  if (choices.length > 1) d.content.append(field(t('Dubbelsäng', 'Double bed'), beds));
  const start = (baby: boolean, names = '') => {
    if (
      d.accept(
        api.manage({
          kind: 'cosy',
          action: baby ? 'tryBaby' : 'cuddle',
          personId: p.id,
          bed: beds.value,
          names,
        }),
      )
    )
      api.view.focusPerson(p.id);
  };
  const leave = partner.location.kind !== 'lot' || partner.location.lotId !== s.activeLotId;
  if (leave)
    d.content.append(
      muted(
        t('Bjud hem ', 'Invite ') +
          partner.firstName +
          t(' från ', ' from ') +
          (s.lots[partner.location.lotId || '']?.name || '…'),
      ),
    );
  d.content.append(btn(t('Bara myspys', 'Just cuddle') + ' · 22 min', () => start(false), 'heart'));
  const expected = s.journal.years[p.householdId]?.expected;
  if (expected) {
    d.content.append(
      tag(expected.name + ' · ' + Math.max(0, Math.ceil((expected.due - s.clock.minutes) / 60)) + ' h'),
    );
    return;
  }
  const issue = planningProblem(s, p, [autoName(s, p)]);
  if (issue) {
    const later = expectingTest(s, p);
    d.content.append(
      muted(later ? t('Nytt försök om ', 'Try again in ') + Math.ceil(later / 60) + ' h' : tr(issue)),
    );
    return;
  }
  const name = textInput('', 50);
  name.placeholder = autoName(s, p);
  const preview = h('p', { class: 'cosy-caption' });
  const tryBaby = btn(
    t('Försök få barn', 'Try for a baby') + ' · 32 min',
    () => start(true, name.value),
    'family',
    true,
  );
  const update = () => {
    const names = familyNames(name.value.trim() || name.placeholder);
    const issue = planningProblem(s, p, names);
    preview.textContent = issue
      ? tr(issue)
      : [t('Barn', 'Baby'), t('Tvillingar', 'Twins'), t('Trillingar', 'Triplets')][names.length - 1] +
        ' · ' +
        t('Test efteråt', 'Test afterwards');
    tryBaby.disabled = !!issue;
  };
  name.oninput = update;
  update();
  d.content.append(
    h(
      'div',
      { class: 'cosy-plan' },
      field(t('Barnnamn · skilj flera åt med kommatecken', 'Baby names · separate with commas'), name),
      row(preview),
      tryBaby,
    ),
  );
}
