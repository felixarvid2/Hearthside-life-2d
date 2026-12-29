import { avatar, images } from '../../../pixel/figures.js';
import type { Appearance } from '../../core/types';
import type { CreatorContext } from './context';
import type { Binder } from './widgets';
import { h } from '../kit/dom';

export function fold(name: string, ...children: HTMLElement[]) {
  return h('details', { class: 'cr-fold' }, h('summary', { text: name }), ...children);
}

export function pictures<T extends { id: string; name: string }>(
  ctx: CreatorContext,
  b: Binder,
  label: string,
  options: T[],
  selected: () => string | null,
  pick: (item: T) => void,
  style: (a: Appearance, item: T) => void,
  mode = 'head',
) {
  const grid = h('div', { class: 'cr-pictures', role: 'radiogroup', ariaLabel: label });
  const caption = h('span', { class: 'cr-caption' });
  const tiles = options.map((item) => {
    const c = h('canvas', {});
    c.width = c.height = 40;
    const btn = h(
      'button',
      {
        class: 'cr-tile',
        type: 'button',
        role: 'radio',
        ariaLabel: item.name,
        title: item.name,
        dataset: { id: item.id },
      },
      c,
    );
    btn.onclick = () => pick(item);
    grid.append(btn);
    return { btn, c, item };
  });
  let rendered = '';
  b.fn(() => {
    const p = ctx.session.current,
      outfit = p.outfits.outfits.everyday[0];
    const key = JSON.stringify([p.appearance, outfit,p.lifeStage]);
    caption.textContent = options.find((item) => item.id === selected())?.name || '';
    for (const { btn, c, item } of tiles) {
      btn.setAttribute('aria-checked', String(selected() === item.id));
      if (key === rendered || !images.look10?.naturalWidth || !outfit) continue;
      const a = structuredClone(p.appearance);
      style(a, item);
      const g = c.getContext('2d')!;
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, 40, 40);
      const fig = avatar(a, { ...outfit, accessories: [] },0,false,false,false,'',p.lifeStage);
      if (mode === 'body') g.drawImage(fig, 0, 7, 40, 46, 3, 0, 34, 40);
      else if (mode === 'eyes') g.drawImage(fig, 10, 14+({baby:7,toddler:5,child:3,teen:1,elder:1,adult:0,youngAdult:0}[p.lifeStage]||0), 24, 16, 0, 7, 40, 26);
      else g.drawImage(fig, 0, 0);
    }
    if (images.look10?.naturalWidth) rendered = key;
  });
  return h('div', { class: 'cr-gallery' }, caption, grid);
}
