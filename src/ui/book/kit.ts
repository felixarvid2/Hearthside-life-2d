import type { GameAPI, Result } from '../../game/api';
import type { WorldState, Household, Person } from '../../core/types';
import type { LifeCommand } from '../../life/game';
import type { Shell } from '../hud/shell';
import { avatar } from '../../../pixel/figures.js';
import { currentOutfit } from '../../characters/outfits';
import { button } from '../kit/components';
import { h, type Child } from '../kit/dom';
import { icon } from '../kit/icons';
import { t } from './text';
export { h, icon, t };
export { localize as tr } from '../language';
export { formatMoney as money } from '../../core/money';
export interface Book {
  chapters: Page[];
  section: (group: Page['group']) => string;
  sh: Shell;
  api: GameAPI;
  s: WorldState;
  home: Household;
  p: Person;
  people: Person[];
  now: number;
  day: number;
  close(): void;
  focus?: string;
  go(id: string, personId?: string, focus?: string): void;
  refresh(): void;
  message(text: string, error?: boolean): void;
  run(action: LifeCommand, success?: string, redraw?: boolean): boolean;
  result(r: Result, success?: string, redraw?: boolean): boolean;
}
export interface Page {
  id: string;
  icon: string;
  title: () => string;
  group: 'day' | 'family' | 'homes' | 'studio';
  draw: (b: Book) => HTMLElement;
}
export function box(...children: Child[]) {
  return h('div', { class: 'hb-stack' }, ...children);
}
export function row(...children: Child[]) {
  return h('div', { class: 'hb-row' }, ...children);
}
export function grid(...children: Child[]) {
  return h('div', { class: 'hb-grid' }, ...children);
}
export function panel(...children: Child[]) {
  return h('section', { class: 'hb-card' }, ...children);
}
export function strong(text: string) {
  return h('strong', { text });
}
export function line(text: string) {
  return h('p', { text });
}
export function muted(text: string) {
  return h('p', { text, class: 'hb-muted' });
}
export function tag(text: string) {
  return h('span', { class: 'hb-tag', text });
}
export function heading(text: string, glyph?: string) {
  return h('h3', {}, glyph && icon(glyph, 20), text);
}
export function btn(label: string, fn: () => void, glyph?: string, primary = false) {
  return button({ label, icon: glyph, variant: primary ? 'primary' : 'secondary', onClick: fn });
}
export function small(label: string, glyph: string, fn: () => void) {
  return button({ label, icon: glyph, iconOnly: true, variant: 'ghost', onClick: fn });
}
export function field(text: string, el: HTMLElement) {
  return h('label', { class: 'hb-field' }, h('span', { text }), el);
}
export function select(items: readonly (readonly [string, string])[], value?: string) {
  const el = h(
    'select',
    { class: 'text-input' },
    ...items.map(([id, text]) => h('option', { value: id, text })),
  );
  if (value !== undefined && items.some(([id]) => id === value)) el.value = value;
  return el;
}
export function time(n: number) {
  const minute = Math.floor(n) % 1440;
  return String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0');
}
export function clock(n: number) {
  return h('input', { type: 'time', class: 'text-input', value: time(n), attrs: { step: 60 } });
}
export function toMinutes(el: HTMLInputElement) {
  return el.valueAsNumber / 60000;
}
export function textInput(value = '', max = 32) {
  return h('input', { type: 'text', class: 'text-input', value, attrs: { maxlength: max } });
}
export function numberInput(value: number, min = 0, max = 9999999) {
  return h('input', {
    type: 'number',
    class: 'text-input',
    value: String(value),
    attrs: { min, max, step: 1, inputmode: 'numeric' },
  });
}
export function check(label: string, checked = false) {
  const el = h('input', { type: 'checkbox' });
  el.checked = checked;
  return { el, view: h('label', { class: 'hb-check' }, el, label) };
}
export function portrait(p: Person) {
  return h('img', {
    class: 'hb-face',
    attrs: { src: avatar(p.appearance,currentOutfit(p),0,false,false,false,'',p.lifeStage).toDataURL(), alt: '' },
  });
}
export function personOptions(people: Person[]) {
  return people.map((p) => [p.id, p.firstName + ' ' + p.lastName] as const);
}
export function dayName(day: number) {
  return t(
    ['Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag', 'Söndag'][day % 7]!,
    ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][day % 7]!,
  );
}
export function dateTime(n: number) {
  return dayName(Math.floor(n / 1440)) + ' ' + time(n);
}
export function progress(n: number, max: number) {
  return h('progress', {
    attrs: { max: Math.max(1, max), value: Math.max(0, Math.min(n, max)), 'aria-label': n + ' / ' + max },
  });
}
