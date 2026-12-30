import type { View } from '../../life/square/model';
import { type Book, h, box, row, muted, tag, strong, field, btn, select, t } from './kit';
import {
  starters,
  openingHand,
  currentTable,
  tallyRounds,
  roundHabitat,
  roundStat,
} from '../../life/square/cards';
import { biomes, fieldGuide, traits, tally, owned } from '../../world/wildcards';
import { tradingCard } from '../../../pixel/fieldGuide';
import './cards.css';

export function fieldBook(b: Book, v: View) {
  const { x, p, s, u, actions } = v;
  const en = t('sv', 'en') === 'en' ? 1 : 0;
  const deck = owned(u);
  const prefs = starters(u);
  const hand = openingHand(u);
  const name = (i: number) => fieldGuide[i][en];
  const game = currentTable(s, p.id) || x.cards?.[p.id];
  const board = box();
  const taken = new Set<string>();
  const call = (key: string, value = '') => {
    const a = actions.find((q) => q.key === key);
    if (!a) return;
    if (b.run({ kind: 'square', step: 30, personId: p.id, key, value, station: a.station }) && a.minutes) {
      b.close();
      b.api.view.focusPerson(p.id);
    }
  };
  const nice = (a: string) => a.split('|')[en] || a.split('|')[0];
  const controls = (key: string) => {
    const a = actions.find((q) => q.key === key);
    if (!a) return;
    taken.add(key);
    const list = a.options && select(a.options.map(([k, label]) => [k, nice(label)]));
    const button = btn(
      nice(a.why && key.startsWith('startCard.') ? a.why : a.title) + (a.cost ? ' · $' + a.cost : ''),
      () => call(a.key, list?.value),
      key === 'pack'
        ? 'plus'
        : key === 'beginCards'
          ? 'play'
          : key === 'endCards'
            ? 'close'
            : key.startsWith('startCard.')
              ? 'star'
              : 'swap',
      key === 'pack' || key === 'beginCards',
    );
    button.disabled = !!a.why || (!!list && !list.children.length);
    button.dataset.key = key;
    return list ? box(list, button) : button;
  };
  const pack = controls('pack');
  const versus = controls('beginCards');
  const leave = controls('endCards');
  if (game) {
    const mine = s.people[game.id]?.firstName || '',
      rival = s.people[game.other || '']?.firstName || t('Klubben', 'Club');
    const { won, lost } = tallyRounds(game);
    const stage = box(
      row(
        strong(mine + ' ' + won + ' – ' + lost + ' ' + rival),
        tag(game.done ? t('Klart', 'Final') : t('Omgång ', 'Round ') + (game.turns.length + 1) + '/3'),
      ),
    );
    stage.classList.add('card-match');
    const showResults = () => {
      for (const [i, turn] of game.turns.entries()) {
        const wraps = h(
          'div',
          { class: 'card-turn' },
          tradingCard(turn.mine),
          box(muted(traits[roundStat(game, i)][en]), strong(turn.home + ' – ' + turn.away)),
          tradingCard(turn.theirs),
        );
        stage.append(wraps);
      }
    };
    if (!game.done) {
      const place = roundHabitat(game),
        trait = roundStat(game);
      stage.style.setProperty('--forest', biomes[place][3]);
      stage.append(strong(traits[trait][en] + ' · ' + biomes[place][en] + ' +2'));
      const next = roundStat(game, game.turns.length + 1);
      if (game.turns.length < 2) stage.append(muted(t('Sedan ', 'Next ') + traits[next][en].toLowerCase()));
      const options = actions.find((a) => a.key === 'playCard');
      if (options) {
        taken.add('playCard');
        const grid = h('div', { class: 'pack-grid' });
        for (const [id] of options.options || []) {
          const i = +id,
            score = tally(i, trait, place);
          const title = t('Spela ', 'Play ') + name(i) + ' · ' + score;
          const el = h(
            'button',
            {
              type: 'button',
              title,
              ariaLabel: title,
              dataset: { play: id },
              onClick: () => call('playCard', id),
            },
            tradingCard(i),
            strong(String(score)),
          );
          if (s.journal?.chapters.jobs.some((j) => j.key === 'square.playCard' && j.who.includes(p.id)))
            el.disabled = true;
          grid.append(el);
        }
        stage.append(grid, muted(t('Tryck på ett kort för att spela det.', 'Tap a card to play it.')));
      } else stage.append(muted(t('På tur ', 'Up next ') + mine));
      if (leave) stage.append(leave);
    } else if ((p.id === game.id ? won > lost : lost > won) && gift(v)) stage.append(muted(gift(v)));
    showResults();
    board.append(stage);
  }
  if (!deck.length) {
    if (pack) board.append(pack);
    return { board, taken };
  }
  if (versus) board.append(versus);
  if (pack) board.append(pack);
  board.append(
    row(
      tag(deck.length + '/' + fieldGuide.length),
      tag(t('Segrar ', 'Wins ') + (u.n.wins || 0)),
      tag(t('Matcher ', 'Games ') + (u.n.matches || 0)),
    ),
  );
  if (!game || game.done) {
    const initial = h('div', { class: 'pack-grid opening-five' });
    for (const i of hand)
      initial.append(
        h(
          'button',
          { type: 'button', title: name(i), ariaLabel: name(i), onClick: () => show(i) },
          tradingCard(i),
          strong(prefs.includes(i) ? '★' : '·'),
        ),
      );
    board.append(muted(t('Starthand · ', 'Opening hand · ') + prefs.length + '/5 ★'), initial);
  }
  const album = h('div', { class: 'pack-grid' });
  const detail = h('div', { class: 'pack-card' });
  const show = (i: number) => {
    const a = fieldGuide[i];
    const summary = box(strong(name(i)), muted(biomes[a[2]][en]));
    for (let j = 0; j < 3; j++) summary.append(row(muted(traits[j][en]), tag(String(a[j + 3]))));
    const info = h('div', { class: 'card-hero' }, tradingCard(i), summary);
    detail.replaceChildren(info);
    if (available(i)) {
      const pin = controls('startCard.' + i);
      if (pin) detail.append(pin);
      const trade = controls('swap.' + i);
      const offer = controls('card.' + i);
      if (trade) detail.append(trade);
      if (offer) detail.append(offer);
    }
    for (const el of album.querySelectorAll('button'))
      el.setAttribute('aria-pressed', String(el.dataset.pick === String(i)));
  };
  function available(i: number) {
    return u.n['card' + i] > 0;
  }
  const opened = (u.t.justOpened || '').split(',').filter(Boolean).map(Number);
  const order = [
    ...new Set([
      ...opened.filter((i) => fieldGuide[i] && available(i)),
      ...deck,
      ...fieldGuide.map((a, i) => i),
    ]),
  ];
  for (const i of order) {
    const quantity = u.n['card' + i] || 0;
    const label = name(i) + ' × ' + quantity;
    const item = h(
      'button',
      {
        type: 'button',
        class: 'pack-item',
        ariaLabel: label,
        title: label,
        dataset: { pick: String(i) },
        onClick: () => show(i),
      },
      tradingCard(i, quantity > 0),
      h('span', { text: quantity > 0 ? (prefs.includes(i) ? '★ ' : '') + '×' + quantity : '—' }),
    );
    item.disabled = !quantity;
    album.append(item);
    taken.add('swap.' + i);
    taken.add('card.' + i);
    taken.add('startCard.' + i);
  }
  show(order[0]);
  board.append(detail, album);
  return { board, taken };
}
function gift(v: View) {
  const i = v.u.n.lastCard;
  return fieldGuide[i] && v.u.n['card' + i]
    ? t('Vinstkort · ', 'Prize card · ') + fieldGuide[i][t('sv', 'en') === 'en' ? 1 : 0]
    : '';
}
