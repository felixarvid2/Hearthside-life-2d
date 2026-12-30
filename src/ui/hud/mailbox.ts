import {activities} from '../live/phone'
import {doorId} from '../../world/city/blocks';
import type { Shell } from './shell';
import type { Person } from '../../core/types';
import { button, modal, toast } from '../kit/components';
import { h } from '../kit/dom';
import { t } from '../book/text';
import { formatClock } from '../../core/clock';
import { select } from '../book/kit';
import { type PostAction, postCards, eta, postService, inbox, nearBox } from '../../sim/city/post';
import './mailbox.css';

export function mailbox(sh: Shell, p: Person, id: string, route?: string) {
  const { api } = sh,
    s = api.state()!,
    owner = p.householdId,
    home = s.households[owner]?.homeLotId;
  if (!home || !s.journal) return;
  const m = modal({ title: t('Brevlåda', 'Mailbox') });
  m.el.classList.add('mailbox');
  const own = id === home || doorId(s,home)===id;
  const people = Object.values(s.people).filter(
    (o) => o.householdId !== owner && !!s.households[o.householdId]?.homeLotId,
  );
  const selected = people.find((o) => s.households[o.householdId].homeLotId === id);
  const now = s.clock.minutes;
  const stamp = (n: number | undefined) =>
    n === undefined
      ? '–'
      : (Math.floor(n / 1440) === Math.floor(now / 1440)
          ? ''
          : t('Dag ', 'Day ') + (Math.floor(n / 1440) + 1) + ' · ') + formatClock(n);
  const name = (id: string) => s.people[id]?.firstName ?? '';
  const label = (title: string) => h('b', { text: title });
  const summary = (target: string, code?: string) => {
    const v = postService(s, target);
    const visit = eta(s, target);
    return h(
      'div',
      { class: 'mail-turn' },
      h('b', { text: code || v?.code || '✉' }),
      h(
        'div',
        null,
        label(s.lots[target]?.name ?? ''),
        h('p', { text: t('Nästa tur', 'Next round') + ' · ' + stamp(visit) }),
      ),
    );
  };
  function send(a: PostAction) {
    const r = api.manage(a);
    if (!r.ok) {
      toast(r.reason, 'warning', 2600);
      return;
    }
    sh.sound('tap');
    m.close();
    if (a.action === 'collect') {
      if (!api.speed() && !nearBox(s, p)) api.setSpeed(1);
      if (!nearBox(s, p)) toast(t('Hämtar posten', 'Collecting mail'), 'info');
      else mailbox(sh, p, home!);
    } else {
      toast(
        a.action === 'send'
          ? t('Brevet väntar på hämtning', 'Letter ready for pickup')
          : t('Matvarorna är beställda', 'Groceries ordered'),
        'info',
      );
      mailbox(sh, p, home!);
    }
  }
  function render(form = false) {
    m.body.replaceChildren(summary(id, route));
    if (form) {
      const recipients = select(
        people.map((q) => [q.id, q.firstName + ' ' + q.lastName]),
        selected?.id,
      );
      recipients.setAttribute('aria-label', t('Mottagare', 'Recipient'));
      const input = h('textarea', {
        placeholder: t('Skriv en hälsning', 'Write a note'),
        attrs: { maxlength: 200, rows: 3, 'aria-label': t('Hälsning', 'Message') },
      });
      const held = s.journal?.square.books[p.id]?.n;
      const cards = postCards
        .map((q, i) => [String(i), q + ' × ' + held?.['card' + i]] as const)
        .filter(([id]) => (held?.['card' + id]??0) > 0);
      const gift = select([['', t('Utan samlarkort', 'No collectible card')], ...cards]);
      gift.setAttribute('aria-label', t('Samlarkort', 'Card'));
      m.body.append(
        h(
          'section',
          { class: 'mail-paper' },
          label(p.firstName + ' →'),
          recipients,
          input,
          ...(cards.length ? [gift] : []),
        ),
        h(
          'div',
          { class: 'mail-actions' },
          button({ label: t('Tillbaka', 'Back'), onClick: () => render() }),
          button({
            icon: 'letter',
            label: t('Skicka · $1', 'Send · $1'),
            variant: 'primary',
            onClick: () =>
              send({
                kind: 'post',
                personId: p.id,
                action: 'send',
                to: recipients.value,
                text: input.value,
                ...(gift.value !== '' ? { card: +gift.value } : {}),
              }),
          }),
        ),
      );
      return;
    }
    const due = inbox(s, owner),
      controls = h('div', { class: 'mail-actions' });
    if (own && due.length) {
      m.body.append(
        button({
          icon: 'letter',
          label: t('Hämta post', 'Collect mail') + ' · ' + due.length,
          variant: 'primary',
          onClick: () => send({ kind: 'post', personId: p.id, action: 'collect' }),
        }),
      );
    }
    if (people.length)
      controls.append(
        button({ icon: 'edit', label: t('Skriv brev', 'Write letter'), onClick: () => render(true) }),
      );
    if (!own)
      controls.append(
        button({
          icon: 'home',
          label: t('Min brevlåda', 'My mailbox'),
          onClick: () => {
            m.close();
            mailbox(sh, p, home!);
          },
        }),
      );
    if(own)controls.append(button({icon:'money',label:t('Räkningar','Bills'),onClick:()=>{m.close();sh.openPanel('bills')}}));
    if(own)controls.append(button({icon:'book',label:t('Lokaltidning','Local paper'),onClick:()=>{m.close();activities(sh,'7',undefined,{target:'press'})}}));
    m.body.append(controls);
    if (!own) return;
    const history = (s.post ?? []).filter(
      (a) => s.people[a.to]?.householdId === owner || s.people[a.sender]?.householdId === owner,
    );
    if (!['baby', 'toddler', 'child'].includes(p.lifeStage))
      m.body.append(
        button({
          icon: 'hunger',
          label: t('Beställ 10 råvaror · $26', 'Order 10 ingredients · $26'),
          onClick: () => send({ kind: 'post', personId: p.id, action: 'produce' }),
        }),
      );
    if (!history.length)
      m.body.append(h('p', { class: 'muted-note', text: t('Brevlådan är tom.', 'The mailbox is empty.') }));
    for (const a of history
      .slice()
      .reverse()
      .sort((x, y) => Number(!!x.opened) - Number(!!y.opened))
      .slice(0, 30)) {
      const out = s.people[a.sender]?.householdId === owner,
        fresh = a.kind === 'produce';
      const status = a.opened
        ? t('Hämtad', 'Collected')
        : a.at
          ? t('Levererad', 'Delivered')
          : a.picked !== undefined
            ? t('På väg', 'In transit')
            : t('Väntar på postbilen', 'Awaiting pickup');
      const slip = h(
        'div',
        { class: 'mail-slip' + (a.opened ? ' read' : '') },
        label(fresh ? t('10 råvaror', '10 ingredients') : name(a.sender) + ' → ' + name(a.to)),
        h('p', {
          class: 'muted-note',
          text: status + ' · ' + stamp(a.opened ?? a.at ?? a.picked ?? a.created),
        }),
      );
      if (!fresh && (out || a.opened))
        slip.append(h('p', { text: (a.card === undefined ? '' : postCards[a.card] + ' ') + a.text }));
      m.body.append(slip);
    }
  }
  render();
}
