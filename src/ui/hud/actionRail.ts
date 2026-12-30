import { programmes } from '../../content/programmes';
import type { Shell } from './shell';
import { h } from '../kit/dom';
import { icon, ICON_NAMES } from '../kit/icons';
import { interactionIcon, interactionName, actionProgress } from './format';
import { t, tr } from '../book/kit';
const symbols: [RegExp, string][] = [
  [/sleep|nap|putToBed/i, 'bed'],
  [/cook|bake|grill/i, 'pot'],
  [/snack|meal|eat|food/i, 'hunger'],
  [/bath|shower|wash/i, 'hygiene'],
  [/toilet/i, 'bladder'],
  [/swim|pool/i, 'pool'],
  [/homework|read|school/i, 'book'],
  [/goHere|travel|leaveLot|walk/i, 'steps'],
  [/jog|workout/i, 'gym'],
  [/job|work/i, 'briefcase'],
  [/chat|talk|greet/i, 'social'],
  [/clean|mop/i, 'sparkle'],
  [/outfit/i, 'shirt'],
  [/tv|computer|streamVideo/i, 'screen'],
];
export function actionRail(sh: Shell) {
  const { api } = sh;
  const el = h('div', {
    class: 'action-rail',
    role: 'group',
    ariaLabel: t('Aktivitetskö', 'Action queue'),
    attrs: { translate: 'no' },
  });
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  el.addEventListener('wheel', (e) => e.stopPropagation());
  let key = '';
  function refresh() {
    const p = api.state()?.people[api.selected() || ''];
    const hidden = api.mode() !== 'live' || !p?.queue.length;
    if (el.hidden !== hidden) el.hidden = hidden;
    if (!p || hidden) return;
    const sig =
      document.documentElement.lang +
      p.id +
      p.queue.map((x) => x.id + ':' + x.interactionId + ':' + x.data.programme + ':' + !!x.cancelRequested).join('/');
    if (key !== sig) {
      key = sig;
      const current = el.firstElementChild?.getAttribute('data-key');
      el.replaceChildren(
        ...p.queue.map((a, i) => {
          const id = a.interactionId,
            show = programmes(id).find(([key]) => key === a.data.programme),
            name = a.data.cosy ? t('Myspys','Cuddle') : show ? t(show[1], show[2]) : tr(interactionName(api.content, id));
          const glyph = id==='chapterTask' ? String(a.data.icon) : a.data.duet ? (a.data.duet==='pool'?'billiards':a.data.duet==='train'?'train':a.data.duet==='read'?'book':'social') : symbols.find(([r]) => r.test(id))?.[1] || interactionIcon(api.content, id);
          const b = h(
            'button',
            {
              type: 'button',
              dataset: { key: a.id, action: id },
              disabled: a.cancelRequested,
              ariaLabel: (i ? '' : t('Pågår. ', 'Current. ')) + t('Avbryt ', 'Cancel ') + name,
              onClick: () => {
                if (api.selected() !== p.id || !p.queue.includes(a)) return;
                api.cancel(p.id, a.id);
                sh.sound('close');
                refresh();
              },
            },
            icon(ICON_NAMES.includes(glyph) ? glyph : api.content.socials[id] ? 'social' : 'star', 24),
          );
          if (!i) b.setAttribute('aria-current', 'step');
          return b;
        }),
      );
      if (current !== p.queue[0].id) el.scrollTop = 0;
    }
    const progress = Math.round(100 * (actionProgress(p.queue[0], p, api.content) ?? 0)) + '%';
    if (el.style.getPropertyValue('--done') !== progress) el.style.setProperty('--done', progress);
  }
  return { el, refresh };
}
