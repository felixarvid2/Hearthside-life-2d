import { fold,pictures } from '../pictures'
// Use the same sprite as the live view, without hats hiding the cut.

import type { HairDef } from '../../../content/types';
import { toggleSwitch } from '../../kit/controls';
import { h } from '../../kit/dom';
import type { StepDef } from '../context';
import { modularFacialHairSection, modularHairSection, lookOf } from './modularParts';
import { Binder, choiceChips, colorField, hint, section, shade, smallButton } from '../widgets';

const LENGTHS: ReadonlyArray<{ id: HairDef['length']; label: string }> = [
  { id: 'shaved', label: 'Shaved' }, { id: 'short', label: 'Short' }, { id: 'medium', label: 'Medium' }, { id: 'long', label: 'Long' },
];
export const hairStep: StepDef = {
  enter(ctx) {
    ctx.preview.hideHats = true;
    if (ctx.kind === 'wardrobe') ctx.preview.setCategory(ctx.ui.clothingCategory, ctx.ui.outfitIndex[ctx.ui.clothingCategory]);
    ctx.preview.enterFace();
  },
  leave(ctx) { ctx.preview.hideHats = false; ctx.preview.leaveFace(); },
  key: (ctx) => `${ctx.session.currentIndex}|${ctx.ui.hairLength}|${ctx.session.current.appearance.hair.highlight !== null}|${ctx.modular() ? `m:${lookOf(ctx.session).bodyId}:${ctx.session.current.lifeStage}` : ''}`,
  build(ctx) {
    const s = () => ctx.session;
    const hair = () => ctx.session.current.appearance.hair;
    const content = ctx.api.content;
    const b = new Binder();
    const commit = () => s().endEdit();

    const modular = ctx.modular();
    if (modular) {
      // Quaternius style: the manifest's hairstyles and facial hair (thumbnails); the colour is the shared hair colour. Highlights are classic-only.
      const color = b.add(colorField({
        label: 'Hair colour', swatches: content.hairColors ?? [], value: () => hair().color,
        onPick: (c) => ctx.report(s().setHairColor(c)), onCommit: commit,
      }));
      const el = h('div', { class: 'cr-step cr-step-hair cr-step-modular' },
        modularHairSection(ctx, modular, b),
        modularFacialHairSection(ctx, modular, b),
        section('Colour', color, hint('Highlights belong to the classic style and do not show here. Facial hair takes the hair colour.')),
        h('div', { class: 'cr-actions' }, smallButton('Reset hair', 'undo', () => ctx.report(s().resetCategory('hair')))),
      );
      return { el, sync: () => b.sync() };
    }

    const styles = Object.values(content.hair ?? {}).filter((x) => x.status === 'ready');
    const lengths = LENGTHS.filter((l) => styles.some((x) => x.length === l.id));
    const filter = lengths.length > 1 ? b.add(choiceChips<'all' | HairDef['length']>({
      label: 'Show lengths',hideLabel:true, options: [{ id: 'all', label: 'All' }, ...lengths],
      value: () => ctx.ui.hairLength,
      onPick: (id) => { if (id !== ctx.ui.hairLength) { ctx.ui.hairLength = id; ctx.refresh(); } },
    })) : null;
    const shown = styles.filter((x) => ctx.ui.hairLength === 'all' || x.length === ctx.ui.hairLength);
    const grid=pictures(ctx,b,'Hairstyles',shown,()=>hair().styleId,def=>ctx.report(s().setHairStyle(def.id)),(a,def)=>{a.hair.styleId=def.id})
    const color = b.add(colorField({
      label: 'Hair colour', swatches: content.hairColors ?? [], value: () => hair().color,
      onPick: (c) => ctx.report(s().setHairColor(c)), onCommit: commit,
    }));

    const hasHighlight = hair().highlight !== null;
    const highlight = toggleSwitch({
      label: 'Highlights', value: hasHighlight,
      onChange: (on) => { ctx.report(s().setHairHighlight(on ? shade(hair().color, 0.35) : null)); commit(); ctx.refresh(); },
    });
    b.fn(() => highlight.set(hair().highlight !== null));
    const highlightColor = hasHighlight ? b.add(colorField({
      label: 'Highlight colour', swatches: content.hairColors ?? [], value: () => hair().highlight ?? hair().color,
      onPick: (c) => ctx.report(s().setHairHighlight(c)), onCommit: commit,
    })) : null;

    const facial = Object.values(content.facialHair ?? {}).filter((x) => x.status === 'ready');
    const facialChips = ctx.kind === 'creator' ? pictures(ctx,b,'Facial hair',[{id:'',name:'None'},...facial],()=>hair().facialHairId||'',def=>ctx.report(s().setFacialHair(def.id||null)),(a,def)=>{a.hair.facialHairId=def.id||null}) : null;
    const el = h('div', { class: 'cr-step cr-step-hair' },
      section('Hairstyle',fold('Hair colour',color),filter,grid),highlight.el, highlightColor,
      facialChips && section('Facial hair', facialChips, hint('All styles are available to everyone.')),
      ctx.kind === 'creator' && h('div', { class: 'cr-actions' }, smallButton('Reset hair', 'undo', () => ctx.report(s().resetCategory('hair')))),
    );
    const swatch=el.querySelector('summary')!
    b.fn(()=>{swatch.style.borderRight='32px solid '+hair().color})
    return { el, sync: () => b.sync() };
  },
};
