import type { WorldState } from '../../core/types';
import { expedition } from '../../life/square/summit';
import { paths } from '../../world/ridge';
import { h, setText } from '../kit/dom';
import { t } from '../book/text';
import type { Shell } from './shell';
import { activities } from '../live/phone';

export function climbControls(sh: Shell) {
  const api = sh.api;
  let id = '',
    stamp = '';
  const signal = (value: string) => {
    const s = api.state();
    if (!s || api.selected() !== id) return;
    const cmd = api.manage({ kind: 'square', step: 39, personId: id, key: 'summitCue', value });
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
  const note = h('button', { type: 'button', onClick: () => activities(sh, '39') });
  const act = (k: string) => h('button', { type: 'button', dataset: { trek: k }, onClick: () => signal(k) });
  const rest = act('rest'),
    tea = act('tea'),
    back = act('back');
  const header = h('div', { class: 'rider-legend' }, follow, note);
  const row = h('div', { class: 'rider-actions' }, rest, tea, back);
  const el = h(
    'div',
    { class: 'rider-kit trek-kit', attrs: { translate: 'no' }, role: 'group' },
    header,
    row,
  );
  el.hidden = true;
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  function update(s?: WorldState | null) {
    id = api.selected() || '';
    const j = s && expedition(s, id),
      r = j?.ascent;
    el.hidden = !r;
    if (!r || !s || !j) {
      stamp = '';
      return;
    }
    const ix = t('sv', 'en') === 'sv' ? 0 : 1;
    const code = [id, ix, s.clock.minutes, j.at, r.at, r.rest, r.turning].join('-');
    if (stamp === code) return;
    stamp = code;
    const route = paths[r.path];
    const w = j.who.map((i) => s.people[i]).sort((a, b) => a.needs.energy - b.needs.energy)[0];
    const med = s.journal!.square.books[j.house]?.n.med || 0;
    const hint = r.shelter
      ? t('Rast', 'Break')
      : r.reason === 'storm'
        ? t('Väderomslag', 'Bad weather')
        : r.reason === 'tired'
          ? t('Trött', 'Tired')
          : r.turning
            ? t('Vänder', 'Turning back')
            : route.name[ix];
    setText(
      follow,
      (r.descending ? '↓ ' : r.shelter ? '☕ ' : '↑ ') +
        hint +
        ' ' +
        r.at +
        '/' +
        (route.stations.length - 1),
    );
    setText(note, w.firstName + ' ⚡ ' + Math.ceil(w.needs.energy));
    setText(tea, t('Örtte', 'Tea') + ' ×' + med);
    setText(back, r.descending ? t('På väg ner', 'Going down') : t('Vänd om', 'Turn back'));
    setText(rest, r.rest ? t('Avstå rast', 'Skip break') : t('Rast här', 'Rest here'));
    rest.setAttribute('aria-pressed', String(r.rest));
    tea.disabled = !med;
    back.disabled = r.descending || r.turning;
    rest.disabled = r.shelter || r.breaks >= 3 || r.turning || (r.descending && r.at === 0);
  }
  return { el, update };
}
