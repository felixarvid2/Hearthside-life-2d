import type { WorldState } from '../../core/types';
import { expedition } from '../../life/square/summit';
import { skiJob } from '../../life/square/piste';
import { forecast, winterGear } from '../../world/downhill';
import { h, setText } from '../kit/dom';
import { t } from '../book/text';
import type { Shell } from './shell';
import { activities } from '../live/phone';
import './slalom.css';

export function skiControls(sh: Shell) {
  const { api } = sh;
  let id = '',
    stamp = '',
    ack = '';
  const signal = (key: string) => {
    const s = api.state();
    if (!s || api.selected() !== id) return;
    const cmd = api.manage({ kind: 'square', step: 39, personId: id, key: 'skiCue', value: key });
    sh.sound(cmd.ok ? 'click' : 'error');
    if (cmd.ok) {
      stamp = '';
      update(s);
    }
  };
  const follow = h('button', {
    class: 'rider-follow',
    type: 'button',
    onClick: () => api.view.focusPerson(id),
  });
  const report = h('button', { class: 'rider-follow', type: 'button', onClick: () => activities(sh, '39') });
  const close = h('button', {
    type: 'button',
    text: '×',
    onClick: () => {
      const s = api.state();
      ack = id + ':' + s?.journal?.square.books[id]?.n.snowResultAt;
      update(s);
    },
  });
  const button = (n: string) =>
    h('button', { type: 'button', dataset: { ski: n }, onClick: () => signal(n) });
  const keys = [button('-1'), button('0'), button('1')];
  const jump = button('jump'),
    boost = button('boost'),
    auto = button('assist');
  const tips = h('span', { class: 'ski-note', attrs: { 'aria-live': 'polite' } });
  const progress = h('div', { class: 'ski-track' });
  const header = h('div', { class: 'rider-legend' }, follow, report, auto, boost, close);
  const body = h('div', { class: 'rider-actions' }, keys, jump);
  const el = h(
    'div',
    { class: 'rider-kit ski-kit', attrs: { translate: 'no' }, role: 'group' },
    header,
    progress,
    tips,
    body,
  );
  el.hidden = true;
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  function update(s?: WorldState | null) {
    id = api.selected() || '';
    const j = s && skiJob(s, id),
      r = j?.descent,
      rec = s?.journal?.square.books[id];
    const latest =
      !!s &&
      !!rec?.n.snowResultAt &&
      s.clock.minutes - rec.n.snowResultAt < 18 &&
      ack !== id + ':' + rec.n.snowResultAt;
    el.hidden = (!r && !latest)||!!s&&!!expedition(s,id);
    if (!s || el.hidden) {
      stamp = '';
      return;
    }
    const ix = t('sv', 'en') === 'sv' ? 0 : 1;
    const key = [id, s.clock.minutes, j?.started, r?.direction, r?.crouch, r?.auto, r?.jump, ix].join('-');
    if (stamp === key) return;
    stamp = key;
    follow.hidden = auto.hidden = boost.hidden = progress.hidden = tips.hidden = !r;
    report.hidden = close.hidden = !!r;
    body.hidden = !r;
    if (!r && rec) {
      setText(
        report,
        t('I mål ', 'Finish ') + (rec.n.goodGates || 0) + '/' + rec.n.gates + ' · ★ ' + rec.n.lastSlalom,
      );
      close.setAttribute('aria-label', t('Stäng', 'Close'));
      return;
    }
    if (!r || !j) return;
    const { gate, eta, near } = forecast(r);
    const ready = j.started !== undefined;
    const name = winterGear[r.sport][ix];
    const phase = !ready
      ? t('Till liften', 'To the lift')
      : r.phase === 'lift'
        ? t('Lift', 'Lift')
        : r.phase === 'ready'
          ? t('Redo', 'Ready')
          : name;
    setText(follow, phase + ' ' + r.clears + '/' + r.gates.length + '   ★ ' + r.score);
    setText(boost, t('Fart', 'Tuck'));
    setText(auto, t('Hjälp', 'Guide'));
    boost.setAttribute('aria-pressed', String(r.crouch));
    auto.setAttribute('aria-pressed', String(r.auto));
    auto.disabled = boost.disabled = !ready;
    body.hidden = !ready || r.phase === 'lift';
    progress.replaceChildren(
      ...r.gates.map((m, i) =>
        h('span', {
          class: m.result || '',
          text: m.result === 'clean' ? '✓' : m.result ? '×' : m.jump ? '◆' : '⚑',
          dataset: { now: String(r.next === i) },
        }),
      ),
    );
    const names = [t('Vänster', 'Left'), t('Mitten', 'Middle'), t('Höger', 'Right')];
    for (const [i, b] of keys.entries()) {
      setText(b, ['←', '●', '→'][i]);
      b.setAttribute('aria-label', names[i]);
      b.setAttribute('aria-pressed', String(r.direction === i - 1));
      b.classList.toggle('aim', gate?.side === i - 1);
    }
    const sign = gate
      ? names[gate.side + 1] + (gate.jump ? t(' · hopp', ' · jump') : '')
      : t('Mål', 'Finish');
    setText(
      tips,
      !ready
        ? name + ' · ' + '★'.repeat(r.grade)
        : r.phase === 'lift'
          ? t('Nästa ', 'Next ') + sign
          : r.slip
            ? t('Återfå balansen', 'Recover')
            : sign + (gate ? ' · ' + Math.ceil(eta) + ' min' : ''),
    );
    setText(jump, r.jump ? '✦' : t('Hoppa', 'Jump'));
    jump.dataset.status = near && gate?.jump ? 'near' : gate?.jump ? 'soon' : 'far';
    jump.disabled = !near;
  }
  return { el, update };
}
