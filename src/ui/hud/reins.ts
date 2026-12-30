import type { WorldState } from '../../core/types';
import { t } from '../book/text';
import { h, setText } from '../kit/dom';
import type { Shell } from './shell';
import { riding, remaining, ideal, type Cue } from '../../sim/animals/track';
import './reins.css';
function action(cue: Cue) {
  return cue === 'jump'
    ? t('Hoppa', 'Jump')
    : cue === 'collect'
      ? t('Samla', 'Collect')
      : cue === 'sprint'
        ? t('Spurta', 'Sprint')
        : t('Hälsa', 'Salute');
}
function pace(i: number) {
  return [t('Skritt', 'Walk'), t('Trav', 'Trot'), t('Galopp', 'Canter')][i];
}
export function reins(sh: Shell) {
  const { api } = sh;
  let id = '',
    seq = 0;
  const send = (key: string, value = '') => {
    const s = api.state();
    if (!s || api.selected() !== id) return;
    const cmd = api.manage({ kind: 'square', step: 22, personId: id, key, value });
    sh.sound(cmd.ok ? 'click' : 'error');
    if (cmd.ok) update(s);
  };
  const watch = h('button', {
    type: 'button',
    onClick: () => api.view.focusPerson(id),
    class: 'rider-follow',
  });
  const stop = h('button', {
    type: 'button',
    text: '↩',
    class: 'rider-stop',
    onClick: () => send('dismount'),
  });
  const help = h('button', { type: 'button', onClick: () => send('assist') });
  const buttons = [0, 1, 2].map((n) =>
    h('button', { type: 'button', onClick: () => send('stride', String(n)) }),
  );
  const instruction = h('button', {
    class: 'rider-act',
    type: 'button',
    onClick: () => {
      const s = api.state(),
        r = s && riding(s, s.people[id])?.ride,
        b = r?.bars[r.i];
      if (b && seq === r.i) send('cue', b.cue);
    },
  });
  const actions = h('div', { class: 'rider-actions' }, buttons, instruction);
  const meter = h('span', { class: 'rider-distance' });
  const el = h(
    'div',
    { class: 'rider-kit reins-kit', attrs: { translate: 'no' }, role: 'group' },
    h('div', { class: 'rider-legend' }, watch, help, stop),
    actions,
    meter,
  );
  el.hidden = true;
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  function update(s?: WorldState | null) {
    id = api.selected() || '';
    const a = s && riding(s, s.people[id]),
      r = a?.ride;
    el.hidden = !r || r.cancelled === true;
    if (!s || !a || !r || el.hidden) return;
    const local = r.state === 'course' && !!r.bars[r.i];
    const finish = r.i === r.bars.length;
    actions.hidden = meter.hidden = !local;
    help.hidden = !local;
    stop.hidden = finish;
    const back = finish ? t('Hemåt', 'Heading home') : t('Till banan', 'To the course');
    const dx = local ? remaining(a, r) : 0;
    const info = local ? r.i + 1 + '/' + r.bars.length + ' · ' + Math.ceil(dx) + ' m · ★ ' + r.perfect : back;
    el.setAttribute('aria-label', t('Ridning', 'Horse riding'));
    setText(watch, '⌖ ' + (local ? '' : a.name + ' · ') + info);
    watch.title = watch.ariaLabel = t('Följ ', 'Follow ') + a.name + ' · ' + info;
    stop.title = stop.ariaLabel = t('Avbryt och återvänd', 'Withdraw and ride back');
    if (!local) return;
    seq = r.i;
    setText(help, r.help ? t('Hjälp', 'Assist') : t('Manuell', 'Manual'));
    help.setAttribute('aria-pressed', String(!!r.help));
    const bar = r.bars[r.i];
    buttons.forEach((b, i) => {
      setText(b, pace(i));
      b.setAttribute('aria-pressed', String(i === r.gait));
      b.classList.toggle('aim', i === ideal(bar.cue));
    });
    const ready = dx <= 6 && s.clock.minutes >= r.pause,
      done = r.cue === bar.cue && r.good;
    instruction.disabled = !ready || done === true;
    instruction.dataset.status = done
      ? 'done'
      : !ready
        ? 'far'
        : dx <= 3.35 + Math.min(0.8, r.skill * 0.08)
          ? 'near'
          : 'soon';
    setText(instruction, (done ? '✓ ' : '') + action(bar.cue));
    instruction.title = t(
      'Välj markerat tempo och tryck när knappen blir grön.',
      'Match the marked pace and tap when the button turns green.',
    );
    meter.style.setProperty('--at', Math.round(Math.max(0, 100 - (100 * dx) / 13)) + '%');
  }
  return { el, update };
}
