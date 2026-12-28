import { NEED_IDS } from '../../core/types';
import { h, setText } from '../kit/dom';
import { icon } from '../kit/icons';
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
  const toggle = h(
    'button',
    {
      type: 'button',
      class: 'vitals-toggle',
      ariaLabel: 'Needs and actions',
      title: 'Needs and actions',
      onClick: () => {
        preferred = toggle.getAttribute('aria-expanded') !== 'true';
        try {
          localStorage.setItem(key, String(preferred));
        } catch {}
        refresh();
      },
    },
    icon('heart', 22),
    name,
  );
  const needs = h('button', {
    type: 'button',
    class: 'vitals-bars',
    ariaLabel: 'Needs',
    onClick: () => show('needs'),
  });
  const bars = NEED_IDS.map((id) => {
    const bar = h('i');
    const value = h('span');
    needs.append(
      h(
        'span',
        { class: 'vital' },
        h('span', { text: NEED_LABELS[id] }),
        h('span', { class: 'vital-track' }, bar),
        value,
      ),
    );
    return { id, bar, value };
  });
  const label = h('span');
  const rest = h('span', { class: 'vitals-next' });
  const progress = h('i');
  const actions = h(
    'button',
    { type: 'button', class: 'vitals-actions', title: 'Queue', onClick: () => show('queue') },
    label,
    rest,
    progress,
  );
  const el = h('div', { class: 'vitals hud-box' }, toggle, needs, actions);
  let last = '';
  function refresh() {
    const expanded = preferred ?? (window.innerWidth >= 1100 && window.innerHeight >= 650);
    const id = api.selected();
    const p = id && api.state()?.people[id];
    el.hidden = !p;
    if (!p) return;
    if (toggle.getAttribute('aria-expanded') !== String(expanded)) {
      toggle.setAttribute('aria-expanded', String(expanded));
      el.classList.toggle('folded', !expanded);
    }
    toggle.classList.toggle(
      'urgent',
      bars.some((b) => p.needs[b.id] < 20),
    );
    if (!expanded) return;
    setText(name, p.firstName);
    for (const { id, bar, value } of bars) {
      const n = Math.round(p.needs[id]);
      if (value.textContent === String(n)) continue;
      setText(value, String(n));
      bar.style.width = n + '%';
      bar.style.backgroundColor = n < 20 ? '#cb4644' : n < 45 ? '#e79b1f' : '#419663';
    }
    const [current, ...upcoming] = p.queue;
    const sig = p.queue.map((a) => a.interactionId).join('|') + '/' + p.queue.length;
    if (sig !== last) {
      last = sig;
      setText(label, current ? interactionName(api.content, current.interactionId) : 'No actions');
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
