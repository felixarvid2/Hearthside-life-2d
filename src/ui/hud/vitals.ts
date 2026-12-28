import { NEED_IDS } from '../../core/types';
import { h, setText } from '../kit/dom';
import { icon } from '../kit/icons';
import { layout } from '../kit/layout';
import { NEED_LABELS, interactionName, interactionIcon, actionProgress } from './format';
import type { Shell } from './shell';

export function createVitals(sh: Shell) {
  const { api } = sh;
  const key = 'hearthside-pixel.showNeeds';
  let preferred: boolean | null = null;
  try {
    const saved = localStorage.getItem(key);
    if (saved !== null) preferred = saved === 'true';
  } catch {
    /* session only */
  }
  function show(tab: 'needs' | 'queue') {
    const personId = api.selected();
    if (personId) {
      sh.openPanel('person', { personId, tab });
      sh.sound('open');
    }
  }
  const name = h('span', { attrs: { translate: 'no' } });
  const compactName = h('span', { class: 'vitals-name', attrs: { translate: 'no' } });
  const toggle = h(
    'button',
    {
      type: 'button',
      class: 'vitals-toggle',
      attrs: { 'aria-controls': 'pinned-needs pinned-queue' },
      onClick: () => {
        preferred = toggle.getAttribute('aria-expanded') !== 'true';
        try {
          localStorage.setItem(key, String(preferred));
        } catch {}
        refresh();
        sh.sound('toggle');
        sh.requestLayout();
      },
    },
    icon('pulse', 24),
    name,
  );
  const needs = h('button', {
    type: 'button',
    class: 'vitals-bars',
    attrs: { id: 'pinned-needs' },
    title: 'Needs',
    onClick: () => show('needs'),
  });
  // Keep the grid inside the button. Older Android WebViews insert their own
  // anonymous button content box and otherwise stack all six meters vertically.
  const grid = h('span', { class: 'vitals-grid' });
  needs.append(grid);
  const bars = NEED_IDS.map((id) => {
    const bar = h('i');
    const value = h('span');
    grid.append(
      h(
        'span',
        { class: 'vital', dataset: { need: id } },
        h('span', { text: NEED_LABELS[id] }),
        h('span', { class: 'vital-track' }, bar),
        value,
      ),
    );
    return { id, bar, value };
  });
  const label = h('span', { class: 'vitals-current' });
  const rest = h('span', { class: 'vitals-next' });
  const progress = h('i');
  const actions = h(
    'button',
    { type: 'button', class: 'vitals-actions', attrs: { id: 'pinned-queue' }, title: 'Queue', onClick: () => show('queue') },
    compactName,
    label,
    rest,
    progress,
  );
  const el = h('div', { class: 'vitals hud-box' }, toggle, needs, actions);
  let last = '';
  function refresh() {
    const { width, height, portrait } = layout();
    const expanded = preferred ?? (!portrait && width >= 1100 && height >= 650);
    const id = api.selected();
    const p = id && api.state()?.people[id];
    if (el.hidden !== !p) el.hidden = !p;
    if (!p) return;
    if (toggle.getAttribute('aria-expanded') !== String(expanded)) {
      toggle.setAttribute('aria-expanded', String(expanded));
      const hint = expanded ? 'Unpin needs' : 'Pin needs';
      toggle.title = hint;
      toggle.setAttribute('aria-label', hint);
      el.classList.toggle('folded', !expanded);
      needs.hidden = actions.hidden = !expanded;
    }
    toggle.classList.toggle(
      'urgent',
      bars.some((b) => p.needs[b.id] < 20),
    );
    if (!expanded) return;
    setText(name, p.firstName);
    setText(compactName, p.firstName);
    for (const { id, bar, value } of bars) {
      const n = Math.max(0, Math.min(100, Math.round(p.needs[id])));
      if (value.textContent === String(n)) continue;
      setText(value, String(n));
      bar.style.width = n + '%';
      bar.dataset.tone = n < 20 ? 'critical' : n < 45 ? 'low' : 'good';
    }
    const [current, ...upcoming] = p.queue;
    const sig = p.queue.map((a) => a.interactionId).join('|') + '/' + p.queue.length;
    if (sig !== last) {
      last = sig;
      setText(label, current ? interactionName(api.content, current.interactionId) : 'Idle');
      rest.replaceChildren();
      for (const a of upcoming.slice(0, 2)) {
        rest.append(
          h(
            'span',
            { title: interactionName(api.content, a.interactionId) },
            icon(interactionIcon(api.content, a.interactionId), 16),
          ),
        );
      }
      if (upcoming.length > 2) rest.append('+' + (upcoming.length - 2));
    }
    const f = current && actionProgress(current, p, api.content);
    progress.style.width = Math.round((f || 0) * 100) + '%';
  }
  return { el, refresh };
}
