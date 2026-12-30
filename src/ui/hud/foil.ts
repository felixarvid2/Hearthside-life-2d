import type { WorldState } from '../../core/types';
import { facingJob } from '../../life/square/fencing';
import { interval, expected, canUse, moves, moveText, score, phrases } from '../../world/fencing';
import { h, setText } from '../kit/dom';
import { t } from '../book/text';
import type { Shell } from './shell';
import './foil.css';
export function foilControls(sh: Shell) {
  const { api } = sh;
  let id = '',
    stamp = '',
    ack = '';
  const move = (i: number) => {
    const [sv, en] = moveText[i].split('|');
    return t(sv, en);
  };
  function set(value: string) {
    if (id !== api.selected()) return;
    const r = api.manage({ kind: 'square', step: 50, key: 'foil', value, personId: id });
    sh.sound(r.ok ? 'click' : 'error');
    stamp = '';
    update(api.state());
  }
  const controls = moves.map((key) =>
    h('button', { type: 'button', dataset: { foil: key }, onClick: () => set(key) }),
  );
  const on = h('button', { type: 'button', class: 'rider-follow', onClick: () => api.view.focusPerson(id) });
  const auto = h('button', { type: 'button', text: 'Auto', onClick: () => set('auto') });
  const quit = h('button', {
    type: 'button',
    text: '×',
    onClick: () => {
      ack = id + '.' + api.state()?.journal?.square.books[id]?.n.scoreTime;
      stamp = '';
      update(api.state());
    },
  });
  const bar = h('div', { class: 'foil-scores' });
  const tip = h('span', { class: 'foil-tip', attrs: { 'aria-live': 'polite' } });
  const actions = h('div', { class: 'rider-actions' }, controls);
  const el = h(
    'div',
    { class: 'rider-kit foil-kit', attrs: { translate: 'no' }, role: 'group' },
    h('div', { class: 'rider-legend' }, on, auto, quit),
    bar,
    tip,
    actions,
  );
  el.hidden = true;
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  function update(s?: WorldState | null) {
    id = api.selected() || '';
    const j = s && facingJob(s, id),
      b = j?.bout,
      u = s?.journal?.square.books[id];
    const latest =
      !!s && !!u?.t.scorecard && s.clock.minutes - u.n.scoreTime < 12 && ack !== id + '.' + u.n.scoreTime;
    el.hidden = !s || (!b && !latest);
    if (!s || el.hidden) {
      stamp = '';
      return;
    }
    const current = [
      s.clock.minutes,
      id,
      j?.started,
      b?.rounds.length,
      b?.choose,
      u?.t.scorecard,
      t('sv', 'en'),
    ].join('/');
    if (stamp === current) return;
    stamp = current;
    auto.hidden = bar.hidden = tip.hidden = actions.hidden = !b || !j;
    quit.hidden = !!b;
    quit.setAttribute('aria-label', t('Stäng', 'Close'));
    if (!j || !b) {
      setText(on, '⚔ ' + (u?.t.scorecard || ''));
      return;
    }
    const i = j.who.indexOf(id),
      foe = s.people[j.who[1 - i]],
      you = s.people[id];
    setText(
      on,
      '⚔ ' +
        you.firstName +
        ' ' +
        score(b, i) +
        '–' +
        score(b, 1 - i) +
        ' ' +
        foe.firstName +
        '   ⚡' +
        b.stamina[i],
    );
    const remaining =
      j.started === undefined
        ? 0
        : Math.ceil((b.rounds.length + 1) * interval - (s.clock.minutes - j.started));
    const finished = b.rounds.length >= phrases;
    const phase = finished
      ? t('Salut', 'Salute')
      : j.started === undefined
        ? t('Till pisten', 'To the piste')
        : t('Motdrag mot ', 'Counter ') + move(expected(b, 1 - i)).toLowerCase() + ' · ' + remaining + ' min';
    setText(tip, phase);
    bar.replaceChildren(
      ...Array.from({ length: phrases }, (_, k) => {
        const n = b.rounds[k] ? Number(b.rounds[k][2]) : -1;
        return h('span', {
          class: n === -1 ? '' : n === 2 ? 'draw' : n === i ? 'won' : 'lost',
          text: n === -1 ? String(k + 1) : n === 2 ? '–' : n === i ? '✓' : '×',
        });
      }),
    );
    auto.disabled = finished;
    auto.setAttribute('aria-pressed', String(b.choose[i] < 0));
    for (const [k, btn] of controls.entries()) {
      btn.disabled = finished || !canUse(b, i, k);
      btn.setAttribute('aria-pressed', String(b.choose[i] === k));
      btn.classList.toggle('aim', !finished && expected(b, i) === k);
      setText(btn, move(k));
    }
  }
  return { el, update };
}
