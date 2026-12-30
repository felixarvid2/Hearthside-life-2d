import type { WorldState } from '../../core/types';
import { echoOf, travelling } from '../../world/city/spirits';
import { h, setText } from '../kit/dom';
import { t } from '../book/text';
import type { Shell } from './shell';
import { activities } from '../live/phone';
export function spiritControls(sh: Shell) {
  const { api } = sh;
  let id = '',
    stamp = '';
  function doIt(key: string) {
    if (id !== api.selected()) return;
    const cmd = api.manage({ kind: 'square', step: 51, personId: id, key });
    sh.sound(cmd.ok ? 'click' : 'error');
    if (cmd.ok && key === 'release') api.view.focusPerson(id);
    stamp = '';
    update(api.state());
  }
  const open = () => activities(sh, '51');
  const view = h('button', { class: 'rider-follow', type: 'button', onClick: open });
  const release = h('button', {
    type: 'button',
    dataset: { spirit: 'release' },
    onClick: () => doIt('release'),
  });
  const help = h('button', { type: 'button', dataset: { spirit: 'help' }, onClick: () => doIt('help') });
  const recall = h('button', {
    type: 'button',
    dataset: { spirit: 'recall' },
    onClick: () => doIt('recall'),
  });
  const book = h('button', { type: 'button', dataset: { spirit: 'menu' }, onClick: open });
  const el = h(
    'div',
    { class: 'rider-kit shade-kit', role: 'group', attrs: { translate: 'no' } },
    h('div', { class: 'rider-legend' }, view, release),
    h('div', { class: 'rider-actions' }, help, recall, book),
  );
  el.hidden = true;
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  function update(s?: WorldState | null) {
    id = api.selected() || '';
    const a = s && echoOf(s);
    el.hidden = !a || a.pilot !== id;
    if (!s || !a || el.hidden) {
      stamp = '';
      return;
    }
    const state = [id, a.run, a.charge, a.to, Math.floor(s.clock.minutes), t('sv', 'en')].join('/');
    if (stamp === state) return;
    stamp = state;
    const name = s.journal!.kin.find((q) => q.id === a.id)?.name || '✧';
    const eta = travelling(a) ? Math.ceil(a.steps.at(-1)!.at - a.elapsed) : 0;
    setText(view, '✦ ' + name + ' · ' + Math.floor(a.charge) + '%' + (eta ? ' → ' + eta + ' min' : ''));
    setText(release, '↶ ' + s.people[id].firstName);
    release.setAttribute('aria-label', t('Återgå till ', 'Return to ') + s.people[id].firstName);
    setText(help, a.spell > 0 ? '⌛ ' + Math.ceil(a.spell) : t('Skydda', 'Protect'));
    setText(recall, t('Till mig', 'Recall'));
    setText(book, t('Besök', 'Visit'));
    help.disabled = a.spell > 0 || a.charge < 20 || !!eta;
    recall.disabled = !!eta;
  }
  return { el, update };
}
