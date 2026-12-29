import { fold } from '../pictures'
// Identity step: names, pronouns (presets or custom), voice and pitch, walking style, romantic interest, bio.

import { availableLifeStages, BIO_MAX_LENGTH, NAME_MAX_LENGTH, pronounPresetOf, WALK_STYLES, type PronounPreset } from '../../../characters/creator';
import { STAGE_LABELS } from '../../../core/lifeStages';
import type { LifeStage } from '../../../core/types';
import { PRONOUN_MAX_LENGTH } from '../../../characters/names';
import { segmented } from '../../kit/components';
import { toggleSwitch } from '../../kit/controls';
import { h, setText } from '../../kit/dom';
import type { CreatorContext, StepDef } from '../context';
import { Binder, choiceChips, hint, section, signedFormat, sliderField, textField } from '../widgets';

export function genderPicker(ctx: CreatorContext, binder: Binder) {
  const picker = segmented<'a'|'b'>({
    label: 'Gender',
    options: [{ id: 'a', label: 'Man' }, { id: 'b', label: 'Woman' }],
    value: ctx.session.current.appearance.frame,
    onChange: value => ctx.report(ctx.session.setFrame(value)),
  });
  binder.fn(() => picker.set(ctx.session.current.appearance.frame));
  picker.el.classList.add('gender-options');
  picker.el.querySelector('.field-label')?.remove();
  return section('Gender', picker.el);
}

type PronounChoice = PronounPreset | 'custom';
type Interest = 'any' | 'a' | 'b' | 'none';

const customShown = (ctx: CreatorContext): boolean =>
  ctx.ui.customPronouns.has(ctx.session.currentIndex) || pronounPresetOf(ctx.session.current.pronouns) === 'custom';

export const identityStep: StepDef = {
  key: (ctx) => `${ctx.session.currentIndex}|${customShown(ctx)}`,
  build(ctx) {
    const s = () => ctx.session;
    const p = () => ctx.session.current;
    const b = new Binder();
    const commit = () => s().endEdit();

    // ---- names
    const names = h('div', { class: 'cr-two' },
      b.add(textField({ label: 'First name', max: NAME_MAX_LENGTH, value: () => p().firstName, onInput: (v) => ctx.report(s().setFirstName(v)), onCommit: commit })),
      b.add(textField({ label: 'Last name', max: NAME_MAX_LENGTH, value: () => p().lastName, onInput: (v) => ctx.report(s().setLastName(v)), onCommit: commit })));

    // ---- pronouns
    const pronounSeg = segmented<PronounChoice>({
      label: 'Pronouns',
      options: [{ id: 'she', label: 'She/her' }, { id: 'he', label: 'He/him' }, { id: 'they', label: 'They/them' }, { id: 'custom', label: 'Custom' }],
      value: customShown(ctx) ? 'custom' : (pronounPresetOf(p().pronouns) as PronounChoice),
      onChange: (v) => {
        const i = s().currentIndex;
        if (v === 'custom') { ctx.ui.customPronouns.add(i); ctx.refresh(); return; }
        const wasCustom = customShown(ctx);
        ctx.ui.customPronouns.delete(i);
        ctx.report(s().setPronouns(v));
        if (wasCustom) ctx.refresh();
      },
    });
    b.fn(() => pronounSeg.set(customShown(ctx) ? 'custom' : (pronounPresetOf(p().pronouns) as PronounChoice)));
    const example = h('p', { class: 'cr-example', attrs: { 'aria-live': 'polite' } });
    b.fn(() => {
      const pr = p().pronouns;
      const name = p().firstName.trim() || 'They';
      setText(example, `Example: ${name} packed ${pr.possessive || '…'} bag. Ask ${pr.object || '…'} about the trip; ${pr.subject || '…'} loves to talk.`);
    });
    let custom: HTMLElement | null = null;
    if (customShown(ctx)) {
      const field = (label: string, key: 'subject' | 'object' | 'possessive', ph: string) => b.add(textField({
        label, max: PRONOUN_MAX_LENGTH, placeholder: ph, value: () => p().pronouns[key],
        onInput: (v) => ctx.report(s().setPronouns({ ...p().pronouns, [key]: v })), onCommit: commit,
      }));
      custom = h('div', { class: 'cr-three' }, field('Subject', 'subject', 'they'), field('Object', 'object', 'them'), field('Possessive', 'possessive', 'their'));
    }

    // ---- voice
    const voices = Object.values(ctx.api.content.voices ?? {});
    const voice = voices.length > 0
      ? b.add(choiceChips({ label: 'Voice', options: voices.map((v) => ({ id: v.id, label: v.name })), value: () => p().voice.preset, onPick: (id) => ctx.report(s().setVoicePreset(id)) }))
      : hint('No voice presets are available yet.');
    const pitch = b.add(sliderField({
      label: 'Voice pitch', min: -1, max: 1, step: 0.05, value: () => p().voice.pitch,
      format: (v) => (Math.abs(v) < 0.025 ? 'Natural' : `${v < 0 ? 'Lower' : 'Higher'} ${signedFormat(Math.abs(v))}`),
      onInput: (v) => ctx.report(s().setVoicePitch(v)), onCommit: commit,
    }));

    // ---- walk
    const walk = b.add(choiceChips({ label: 'Walking style', options: WALK_STYLES.map((w) => ({ id: w.id, label: w.name })), value: () => p().walkStyle, onPick: (id) => ctx.report(s().setWalkStyle(id)) }));

    // ---- romance
    const interestOf = (): Interest => {
      const list = p().romance.interestedIn;
      if (list.length === 0) return 'none';
      if (list.includes('any') || (list.includes('a') && list.includes('b'))) return 'any';
      return list[0] === 'b' ? 'b' : 'a';
    };
    const interest = segmented<Interest>({
      label: 'Romantic interest',
      options: [{ id: 'any', label: 'Anyone' }, { id: 'a', label: 'Men' }, { id: 'b', label: 'Women' }, { id: 'none', label: 'Not interested' }],
      value: interestOf(),
      onChange: (v) => ctx.report(s().setRomanceInterest(v === 'none' ? [] : [v])),
    });
    b.fn(() => interest.set(interestOf()));
    const open = toggleSwitch({ label: 'Open to romance', hint: 'When off, they are not looking for romance right now.', value: p().romance.open, onChange: (on) => ctx.report(s().setRomanceOpen(on)) });
    b.fn(() => open.set(p().romance.open));

    // ---- life stage (only the stages whose bodies exist are offered)
    const stages = availableLifeStages();
    const stageSeg = segmented<LifeStage>({
      label: 'Life stage',
      options: stages.map((st) => ({ id: st, label: STAGE_LABELS[st] })),
      value: p().lifeStage,
      onChange: (v) => ctx.report(s().setLifeStage(v)),
    });
    b.fn(() => stageSeg.set(p().lifeStage));

    // ---- bio
    const bio = b.add(textField({
      label: 'Short bio', max: BIO_MAX_LENGTH, multiline: true, counter: true, placeholder: 'A sentence or two about them (optional).',
      value: () => p().bio, onInput: (v) => ctx.report(s().setBio(v)), onCommit: commit,
    }));

    for (const control of [pronounSeg,stageSeg]) control.el.querySelector('.field-label')?.remove();
    const el = h('div', { class: 'cr-step cr-step-identity' },
      section('Name', names),
      genderPicker(ctx, b),
      section('Life stage', stageSeg.el, hint(stages.length < 7 ? 'More life stages appear as their bodies are finished. Little ones need a parent or guardian in the household, and somebody young adult or older must run it.' : 'Little ones need a parent or guardian in the household, and somebody young adult or older must run it.')),
      fold('More options',
      section('Pronouns', pronounSeg.el, custom, custom ? hint('Custom pronouns are used everywhere the game talks about them.') : null, example),
      section('Voice', voice, pitch),
      section('Walk', walk, hint('The style is saved now; matching walk animations arrive in a later update.')),
      section('Romance', interest.el, hint('Romantic interest uses the selected gender. Pronouns are independent.'), open.el),
      section('About', bio)),
    );
    if(custom)(el.querySelector('details') as HTMLDetailsElement).open=true;
    return { el, sync: () => b.sync() };
  },
};
