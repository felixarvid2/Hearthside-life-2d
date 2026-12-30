import type { Shell } from '../hud/shell';
import type { Person } from '../../core/types';
import { invitationProblem } from '../../life/village';
import { peekRel } from '../../sim/relationships';
import { h, t, tr, portrait, muted, icon } from '../book/kit';
import { plain } from './apps';

export function contacts(sh: Shell, p: Person, call: (person: Person) => void) {
  const { api } = sh,
    s = api.state()!;
  const list = h('div', { class: 'call-list' });
  if (
    ['baby', 'toddler'].includes(p.lifeStage) ||
    p.location.kind !== 'lot' ||
    p.location.lotId !== s.activeLotId
  ) {
    list.append(
      muted(t('Välj en person på tomten som kan ringa.', 'Choose a person here who can make a call.')),
    );
    return list;
  }
  const title = t('Bjud hit', 'Invite here') + ' · ' + s.lots[p.location.lotId].name;
  const input = h('input', {
    class: 'text-input',
    type: 'search',
    placeholder: t('Sök namn', 'Find a name'),
    ariaLabel: t('Sök namn', 'Find a name'),
  });
  const entries = Object.values(s.people)
    .filter((q) => q.householdId !== p.householdId && !['baby', 'toddler'].includes(q.lifeStage))
    .map((q) => {
      const why = invitationProblem(s, api.content, p, q);
      const rel = peekRel(s, p.id, q.id);
      const name = q.firstName + ' ' + q.lastName;
      const where = s.lots[q.location.lotId || '']?.name;
      const detail = why ? tr(why) : (where ? tr(where) + ' · ' : '') + t('Ring', 'Call');
      const button = h(
        'button',
        {
          class: 'call-card',
          dataset: { guest: q.id },
          type: 'button',
          disabled: !!why,
          onClick: () => call(q),
        },
        portrait(q, s),
        h('span', {}, h('b', { text: name }), h('small', { text: detail })),
        icon(why ? 'clock' : 'phone', 20),
      );
      return { name, why, score: rel.friendship + rel.trust + rel.romance, button };
    });
  entries.sort(
    (a, b) => Number(!!a.why) - Number(!!b.why) || b.score - a.score || a.name.localeCompare(b.name),
  );
  const none = muted(t('Ingen träff', 'No match'));
  const filter = () => {
    const str = plain(input.value);
    for (const entry of entries) entry.button.hidden = !plain(entry.name).includes(str);
    none.hidden = entries.some((e) => !e.button.hidden);
  };
  list.append(
    h('strong', { text: title }),
    h('label', { class: 'phone-search' }, icon('search', 20), input),
    ...entries.map((e) => e.button),
    none,
  );
  input.oninput = filter;
  filter();
  return list;
}
