import type { Person } from '../../core/types';
import type { Shell } from '../hud/shell';
import { members } from '../../life/shared';
import { isAdult } from '../../core/relations';
import { cityOf, sameBuilding } from '../../world/city/blocks';
import { cabFare } from '../../sim/city/cabs';
import { travelFor } from '../../sim/city/connections';
import { cabinQuote } from '../../life/taxi';
import { sheet } from './sheet';
import {
  h,
  t,
  tr,
  tag,
  field,
  row,
  check,
  btn,
  icon,
  portrait,
  dateTime,
  muted,
  select,
  money,
  strong,
} from '../book/kit';
import './dispatch.css';

function car() {
  const canvas = h('canvas', { attrs: { width: 43, height: 26, 'aria-hidden': 'true' } });
  const g = canvas.getContext('2d')!;
  const block = (x: number, y: number, w: number, h: number, c: string) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  const dark = '#452735',
    yellow = '#faba3f',
    sun = '#fff18a';
  const paint = (x: number, y: number, w: number, h: number, c: string) => {
    block(x, y + 1, w, h - 2, dark);
    block(x + 1, y, w - 2, h, dark);
    block(x + 1, y + 1, w - 2, h - 2, c);
  };
  paint(16, 1, 9, 5, sun);
  for (let r = 0; r < 4; r++) paint(11 - r, 5 + 2 * r, 17 + r * 2, 5, '#77c3bc');
  block(18, 6, 2, 8, dark);
  block(22, 7, 2, 2, '#e1fff6');
  block(24, 9, 2, 2, '#e1fff6');
  paint(3, 12, 36, 9, yellow);
  block(6, 13, 31, 1, sun);
  block(2, 17, 5, 3, dark);
  block(37, 17, 4, 3, dark);
  block(35, 14, 4, 2, '#fffae6');
  for (let i = 0; i < 6; i++) block(15 + 2 * i, 14 + (i % 2), 2, 2, dark);
  for (const x of [7, 27]) {
    paint(x, 16, 8, 7, '#6d4b52');
    block(x + 3, 18, 2, 3, '#ffdfaa');
  }
  return canvas;
}
export function dialCab(sh: Shell, actor: Person, destination?: string) {
  const { api } = sh,
    s = api.state();
  if (!s?.journal) return;
  const d = sheet(sh, t('Ring taxi', 'Call taxi'), 'cab-call');
  const home = s.households[actor.householdId],
    here = actor.location.lotId || s.activeLotId;
  const city = cityOf(s),
    from = city.plots.get(here);
  const booking = s.journal.taxis[home.id],
    coast = s.journal.coast,
    trip = coast.trips[home.id];
  const onBoard = travelFor(s, actor.id)?.data;
  const title = h(
    'div',
    { class: 'cab-bar' },
    car(),
    h(
      'div',
      {},
      strong(booking?.code || (onBoard?.taxi ? String(onBoard.taxi) : 'Hearthside Taxi')),
      muted(booking ? s.lots[booking.from]?.name : s.lots[here]?.name || actor.firstName),
    ),
  );
  const watch = (id: string) => {
    d.close();
    api.select(id);
    api.view.focusPerson(id);
  };
  d.content.append(title);
  if (booking) {
    d.content.append(
      strong('→ ' + s.lots[booking.to].name),
      row(...booking.people.map((k) => tag(s.people[k].firstName))),
      muted(
        booking.stage === 'call'
          ? t('Ringer …', 'Calling …')
          : booking.stage === 'boarding'
            ? t('Går till taxin', 'Walking to the taxi')
            : t('Hämtning ', 'Pickup ') + dateTime(Math.ceil(booking.ready)),
      ),
      btn(
        t('Följ ', 'Follow ') + s.people[booking.caller].firstName,
        () => watch(booking.caller),
        'center',
        true,
      ),
      btn(
        t('Avboka taxin', 'Cancel taxi'),
        () => d.accept(api.manage({ kind: 'taxi', action: 'cancel', personId: actor.id })),
        'close',
      ),
    );
    if (booking.lodging === 'new')
      d.content.append(
        muted(
          t('Avbokar också stugan och återbetalar ', 'Also cancels the cottage and refunds ') +
            money((trip?.paid || 0) * 100),
        ),
      );
    return;
  }
  if (onBoard?.taxi) {
    d.content.append(
      strong('→ ' + s.lots[String(onBoard.lotId)]?.name),
      btn(t('Följ resan', 'Follow trip'), () => watch(actor.id), 'center', true),
    );
    return;
  }
  if (!from || actor.location.kind !== 'lot') {
    d.content.append(
      muted(t('Ring från en tomt när du är ledig.', 'Call from a property when you are free.')),
    );
    return;
  }
  if (!isAdult(actor) && actor.lifeStage !== 'teen') {
    d.content.append(muted(t('En tonåring eller vuxen kan ringa.', 'A teen or adult can call.')));
    for (const p of members(s))
      if ((isAdult(p) || p.lifeStage === 'teen') && p.location.kind === 'lot' && p.location.lotId === here)
        d.content.append(
          btn(
            p.firstName,
            () => {
              d.close();
              dialCab(sh, p, destination);
            },
            'phone',
          ),
        );
    return;
  }
  const homeKey = home.homeLotId || '';
  const returning = trip?.aboard && trip.lot === here;
  const existing = trip && !trip.aboard;
  const locals = members(s).filter((u) => u.location.kind === 'lot' && u.location.lotId === here);
  const group = locals.map((u) => {
    const button = h(
      'button',
      { type: 'button', dataset: { passenger: u.id } },
      portrait(u, s),
      h('span', { text: u.firstName }),
    );
    let chosen = u === actor;
    const paint = () => button.setAttribute('aria-pressed', String(chosen));
    const set = (on: boolean, fixed: boolean) => {
      chosen = on;
      button.disabled = fixed;
      paint();
    };
    button.onclick = () => {
      chosen = !chosen;
      paint();
      update();
    };
    paint();
    return { button, set, id: u.id, ticked: () => chosen };
  });
  const list: [string, string][] = [];
  const cottage = (i: number) => 'lindo:' + i;
  if (!trip) {
    for (const i of [0, 1])
      if (here !== coast.lots[i])
        list.push([cottage(i), t('Stugan · ', 'Cottage · ') + (i ? 'Solviken' : 'Talltorpet')]);
  } else if (existing)
    list.push([trip.lot, t('Min bokning · ', 'My reservation · ') + s.lots[trip.lot].name]);
  if (homeKey && homeKey !== here) list.push([homeKey, t('Hem · ', 'Home · ') + s.lots[homeKey].name]);
  const names = [...city.plots.values()].filter(
    (o) =>
      o.id !== here &&
      o.id !== homeKey &&
      o.id !== s.journal?.chapters.island &&
      !coast.lots.includes(o.id) &&
      !o.lot.buildSiteFor &&
      !sameBuilding(o, from),
  );
  names.sort(
    (a, b) => Number(!!b.lot.venueType) - Number(!!a.lot.venueType) || a.lot.name.localeCompare(b.lot.name),
  );
  for (const o of names) list.push([o.id, tr(o.lot.name)]);
  const islandIndex = coast.lots.indexOf(destination || '');
  const dest = select(list, !trip && islandIndex !== -1 ? cottage(islandIndex) : destination || list[0]?.[0]);
  dest.classList.add('cab-destination');
  const passengers = () => group.filter((u) => u.ticked()).map((u) => u.id);
  const nights = select([
    ['0', t('Dagsbesök · 6 h', 'Day trip · 6 h')],
    ['1', t('1 natt', '1 night')],
    ['2', t('2 nätter', '2 nights')],
    ['3', t('3 nätter', '3 nights')],
  ]);
  nights.classList.add('cab-nights');
  const sitter = check(t('Djurvakt', 'Pet sitter'));
  const panel = h('div', { class: 'cab-stay' }, field(t('Vistelse', 'Stay'), nights), sitter.view);
  const route = h('div', { class: 'cab-route' });
  const fareLine = h('div', { class: 'cab-fare' });
  const action = btn(
    t('Ring', 'Call'),
    () => {
      const choice = dest.value;
      const result = api.manage({
        kind: 'taxi',
        action: 'call',
        personId: actor.id,
        people: passengers(),
        ...(choice.startsWith('lindo:')
          ? { cottage: +choice.slice(6), nights: +nights.value, sitter: sitter.el.checked }
          : { lot: choice }),
      });
      if (d.accept(result)) {
        api.select(actor.id);
        api.view.focusPerson(actor.id);
      }
    },
    'phone',
    true,
  );
  action.classList.add('cab-order');
  const hint = muted('');
  const selectDest = () => {
    const fixed = !!trip && ((existing && dest.value === trip.lot) || (returning && dest.value === homeKey));
    for (const u of group)
      u.set(fixed ? trip!.people.includes(u.id) : u.id === actor.id, fixed || u.id === actor.id);
    update();
  };
  const update = () => {
    const isNew = dest.value.startsWith('lindo:'),
      count = passengers().length,
      idx = +dest.value.slice(6);
    const holiday = isNew || !!(existing && dest.value === trip?.lot);
    const cross = holiday || from.island !== city.plots.get(dest.value)?.island;
    const fare = cabFare(s, here, dest.value, count, holiday || !!(returning && dest.value === homeKey));
    const stay = isNew
      ? cabinQuote(coast, home.id, s.clock.minutes, count, idx, +nights.value, sitter.el.checked)
      : undefined;
    const sum = fare + (stay?.paid || 0);
    panel.hidden = !isNew;
    d.message.textContent = '';
    const car = t('Taxi', 'Taxi');
    route.replaceChildren(
      icon('car', 21),
      strong(car),
      ...(cross
        ? [
            icon('next', 16),
            icon('ferry', 21),
            strong(t('Bilfärja', 'Car ferry')),
            icon('next', 16),
            icon('car', 21),
          ]
        : []),
    );
    fareLine.replaceChildren(
      row(
        tag('Taxi ' + money(fare * 100)),
        ...(stay ? [tag(t('Stuga och färja ', 'Cottage and ferry ') + money(stay.paid * 100))] : []),
      ),
      strong(t('Totalt ', 'Total ') + money(sum * 100)),
    );
    if (stay) fareLine.append(muted(t('Hemresa ingår · ', 'Return included · ') + dateTime(stay.back)));
    else if (existing && holiday && trip)
      fareLine.append(muted(dateTime(trip.start) + ' → ' + dateTime(trip.back)));
    const fixed = !!trip && !isNew && (holiday || (returning && dest.value === homeKey));
    const invalid = fixed && (count !== trip!.people.length || !passengers().includes(actor.id));
    const full = stay?.stays && count > (idx ? 4 : 2);
    hint.textContent = invalid
      ? t('Samla hela resesällskapet här.', 'Gather the whole party here.')
      : full
        ? t('För få sängar.', 'Not enough beds.')
        : sum * 100 > home.funds
          ? t('Pengarna räcker inte.', 'Not enough funds.')
          : '';
    hint.hidden = !hint.textContent;
    action.disabled = !!hint.textContent || !count;
    action.querySelector('.btn-label')!.textContent = isNew
      ? t('Boka och ring taxi', 'Book and call taxi')
      : t('Ring taxi', 'Call taxi');
  };
  d.content.append(
    field(t('Resmål', 'Destination'), dest),
    panel,
    h('div', { class: 'cab-people' }, ...group.map((a) => a.button)),
    route,
    fareLine,
    hint,
    action,
  );
  dest.onchange = selectDest;
  nights.onchange = update;
  sitter.el.onchange = update;
  selectDest();
}
