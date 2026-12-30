import type { Shell } from './shell';
import type { Person } from '../../core/types';
import { cityOf } from '../../world/city/blocks';
import { lineMap } from '../../world/city/lines';
import { FERRY } from '../../world/city/itinerary';
import { departures } from '../../sim/city/services';
import { formatClock } from '../../core/clock';
import { rowButton } from '../kit/controls';
import { modal, toast, button } from '../kit/components';
import { h } from '../kit/dom';
import { t } from '../book/text';
import './timetable.css';

export function timetable(sh: Shell, p: Person, lotId: string, onlyLine?: string) {
  const { api } = sh,
    s = api.state()!,
    site = s.lots[lotId];
  if (!site) return;
  const lines = lineMap(cityOf(s))
    .connections.get(lotId)
    ?.filter((l) => !onlyLine || l.code === onlyLine);
  if (!lines?.length) {
    toast(t('Hållplatsen har flyttats.', 'The stop has moved.'), 'info');
    return;
  }
  const m = modal({ title: site.name });
  m.el.classList.add('departures');
  const picked = new Set<string>();
  const group = s.households[p.householdId]?.memberIds
    .map((id) => s.people[id])
    .filter(
      (o) =>
        o &&
        o !== p &&
        o.location.kind === 'lot' &&
        p.location.kind === 'lot' &&
        o.location.lotId === p.location.lotId,
    );
  const present = h('div', { class: 'departure-people' });
  present.append(h('strong', { text: p.firstName }));
  for (const other of group) {
    const select = h('button', {
      class: 'btn btn-secondary',
      type: 'button',
      attrs: { 'aria-pressed': false },
      text: '+ ' + other.firstName,
      onClick: () => {
        if (picked.has(other.id)) picked.delete(other.id);
        else picked.add(other.id);
        select.setAttribute('aria-pressed', String(picked.has(other.id)));
        select.textContent = (picked.has(other.id) ? '✓ ' : '+ ') + other.firstName;
      },
    });
    present.append(select);
  }
  m.body.append(present);
  let any = false;
  for (const line of lines) {
    const times = departures(s, line, lotId, s.clock.minutes, 5);
    const name = line.mode === FERRY ? t('Färja', 'Ferry') : t('Buss', 'Bus');
    const lane = h('section', { class: 'departure-line', dataset: { route: line.code } });
    lane.append(
      h(
        'div',
        { class: 'departure-times' },
        h('b', { text: line.code }),
        h('strong', { text: name }),
        ...times.slice(0, 3).map((q) => h('span', { text: formatClock(q.p.close) })),
      ),
    );
    const targets = new Set<string>();
    for (const { p: origin, exits } of times)
      for (const e of exits) {
        if (targets.has(e.id)) continue;
        targets.add(e.id);
        const id = e.id,
          destination = s.lots[id];
        if (!destination) continue;
        any = true;
        const row = rowButton({
          title: destination.name,
          trailing: formatClock(origin.close) + ' → ' + formatClock(e.open),
          onClick: () => {
            const result = api.manage({
              kind: 'streetMove',
              personId: p.id,
              lotId: id,
              transit: { board: lotId, line: line.code },
              together: [...picked],
            });
            if (!result.ok) {
              toast(result.reason, 'warning', 2600);
              sh.sound('error');
              return;
            }
            m.close();
            sh.sound('tap');
          },
        });
        row.dataset.exit = id;
        lane.append(row);
      }
    m.body.append(lane);
  }
  m.body.append(
    h('p', {
      class: 'muted-note',
      text: any
        ? t(
            'Gå till hållplatsen och ta första möjliga avgång.',
            'Walk to the stop and catch the first available departure.',
          )
        : t('Inga kommande avgångar.', 'No upcoming departures.'),
    }),
  );
  m.footer.append(button({ label: t('Stäng', 'Close'), variant: 'ghost', onClick: () => m.close() }));
}
export function lineChoice(sh: Shell, p: Person, id: string, close: () => void) {
  const s = sh.api.state()!;
  const lines = lineMap(cityOf(s)).connections.get(id);
  if (!lines?.length) return null;
  return rowButton({
    title: t('Avgångar', 'Departures'),
    icon: 'clock',
    trailing: lines.map((l) => l.code).join(' · '),
    onClick: () => {
      close();
      timetable(sh, p, id);
    },
  });
}
