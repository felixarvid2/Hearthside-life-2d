import type { View } from '../../life/square/model';
import { type Book, box, btn, field, h, muted, row, select, strong, t, tag } from './kit';
import { allowedDays, campParty, stopFor, slotsAtCamp, dayPlan, tentSites } from '../../world/campRoute';
import './campWeek.css';

export function campWeek(b: Book, v: View) {
  const { s, p, h: house, home, actions } = v;
  const { n, t: data } = house;
  const list = box(),
    taken = new Set<string>();
  const site = s.lots[data.site];
  const ix = t('sv', 'en') === 'sv' ? 0 : 1;
  const local = (label: string) => label.split('|')[ix] || label.split('|')[0];
  const send = (key: string, value = '') => b.run({ kind: 'square', step: 37, key, personId: p.id, value });
  const control = (key: string, value?: string, live = true) => {
    const a = actions.find((q) => q.key === key);
    const el = select(a?.options?.map(([id, label]) => [id, local(label)]) || [], value);
    el.disabled = !a || !!a.why || !el.children.length;
    el.dataset.entry = key;
    el.setAttribute('aria-label', local(a?.title || key));
    if (live) el.onchange = () => send(key, el.value);
    taken.add(key);
    return el;
  };
  const submit = (key: string, text?: string, pick?: HTMLSelectElement) => {
    const a = actions.find((q) => q.key === key);
    const el = btn(text || local(a?.title || key), () => send(key, pick?.value), undefined, true);
    el.disabled = !a || !!a.why;
    el.dataset.key = key;
    taken.add(key);
    return el;
  };
  list.classList.add('camp-itinerary');
  const first = control('site', data.site, !!site);
  if (!site) {
    list.append(
      field(t('Första stoppet', 'First stop'), first),
      submit('site', t('Skapa läger', 'Set up camp'), first),
    );
    return { board: list, taken };
  }
  const days = allowedDays(house);
  const day = Math.max(0, Math.min(days - 1, n.whichDay || 0));
  const destination = s.lots[stopFor(house, day)];
  const count = control('duration', String(days));
  const actionsBox = h(
    'div',
    { class: 'camp-first' },
    field(t('Start', 'Start'), first),
    field(t('Dagar', 'Days'), count),
  );
  list.append(actionsBox);
  const tabs = h('div', { class: 'camp-days' });
  for (let i = 0; i < days; i++) {
    const name = s.lots[stopFor(house, i)]?.name || '–';
    const target = h(
      'button',
      {
        type: 'button',
        dataset: { day: String(i) },
        title: name,
        ariaLabel: t('Dag ', 'Day ') + (i + 1) + ' · ' + name,
        attrs: { 'aria-pressed': String(i === day) },
        onClick: () => send('campDay', String(i)),
      },
      String(i + 1),
    );
    tabs.append(target);
  }
  taken.add('campDay');
  list.append(tabs);
  const entry = box();
  entry.classList.add('camp-date');
  const last = day === days - 1;
  entry.append(row(strong(t('Dag ', 'Day ') + (day + 1)), tag(destination?.name || '–')));
  if (day > 0) entry.append(control('stopover', data['stop.' + day] || 'same'));
  const start =
    day === 0
      ? t('Avresa 10:00', 'Depart 10:00')
      : stopFor(house, day - 1) !== destination?.id
        ? t('Avresa 07:15', 'Depart 07:15')
        : '';
  const end = last ? t('Hemresa 16:00', 'Home 16:00') : '';
  if (start || end) entry.append(muted([start, end].filter(Boolean).join(' · ')));
  for (const [slot] of slotsAtCamp) {
    const lesson = dayPlan(house, day).find((q) => q.slot === slot)!;
    for (const kind of ['slot', 'program']) {
      taken.add(kind + slot);
      taken.add(kind + slot + '.' + day);
    }
    const session = slotsAtCamp.find((z) => z[0] === slot)!;
    const hours = (session[3] as readonly number[]).filter(
      (h) => (day !== 0 || h >= 11) && (!last || h < 16),
    );
    if (!hours.length) continue;
    const hour = control('slot' + slot + '.' + day, String(lesson.hour));
    for (const opt of Array.from(hour.options)) opt.disabled = !hours.includes(+opt.value);
    const which = control('program' + slot + '.' + day, lesson.code);
    which.disabled ||= !lesson.possible;
    entry.append(h('div', { class: 'camp-row' }, hour, which));
  }
  entry.append(submit('allDays'));
  list.append(entry);
  const group = campParty(home, house);
  const family = h('div', { class: 'camp-members' });
  for (const a of actions.filter((a) => a.key.startsWith('camper.'))) {
    const id = a.key.slice(7);
    const button = submit(a.key);
    button.setAttribute('aria-pressed', String(group.includes(id)));
    family.append(button);
  }
  list.append(strong(t('Resenärer', 'Travellers')), family);
  if (!n.campBack) {
    const week = control('once', String(n.nextCamp !== undefined ? n.nextCamp % 7 : 5), false);
    list.append(
      field(t('Tidigaste avresedag', 'Earliest departure'), week),
      muted(
        t(
          'Vid skola eller jobb väljs nästa lediga dag.',
          'When school or work conflicts, the next free day is used.',
        ),
      ),
      h('div', { class: 'camp-order' }, submit('once', undefined, week), submit('schedule', undefined, week)),
      submit('annually', undefined, week),
    );
  } else {
    for (const tent of tentSites(house))
      list.append(muted('⛺ ' + tent.people.map((id) => s.people[id]?.firstName).join(' · ')));
  }
  return { board: list, taken };
}
