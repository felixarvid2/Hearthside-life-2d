import { clocks24 } from '../core/clock';
// UI text only. Keep the simulation, identifiers and exported saves locale-independent.
import { jobText } from '../content/jobs';
import catalogue from './sv.json';
import overrides from './sv-edited.json';

const strings: Record<string, string> = { ...catalogue, ...overrides, ...jobText };
const key = 'hearthside-pixel.language';
type Locale = 'en' | 'sv';
let locale: Locale = 'en';
type Original = { source: string; display: string };
const originals = new WeakMap<Node, Map<string, Original>>();
const cache = new Map<string, string>();
const patterns = Object.keys(strings)
  .filter(
    (s) =>
      s.includes('@') &&
      !s.includes('@@') &&
      s.replace(/@/g, '').trim().length >= 4 &&
      s.split('@').length <= 6,
  )
  .sort((a, b) => b.length - a.length)
  .map((s) => {
    const parts = s.split('@');
    return { parts, template: strings[s] };
  });

// Split on literal separators. A long player-entered string must never trigger regex backtracking.
function match(text: string, parts: string[]): string[] | null {
  if (!text.startsWith(parts[0]!) || !text.endsWith(parts[parts.length - 1]!)) return null;
  let index = parts[0]!.length;
  const values: string[] = [];
  for (let i = 1; i < parts.length; i++) {
    const end = i === parts.length - 1 ? text.length - parts[i]!.length : text.indexOf(parts[i]!, index);
    if (end < index) return null;
    values.push(text.slice(index, end));
    index = end + parts[i]!.length;
  }
  return values;
}
function phrase(text: string, depth = 0): string {
  if (!text || depth > 4 || text.length > 600) return text;
  const exact=Object.prototype.hasOwnProperty.call(strings, text);
  const departure=text.match(/^(.+) set off for (.+) \(about (\d+) minutes\)\.$/);
  if(departure)return departure[1]+' gav sig av till '+departure[2]+' (cirka '+departure[3]+' minuter).';
  const arrival=text.match(/^(.+) arrived at (.+)\.$/);
  if(arrival)return arrival[1]+' kom fram till '+arrival[2]+'.';
  const bill=text.match(/^A household bill is overdue\. A (.+) late fee was added \((.+) due\)\.$/);
  if(bill)return 'En räkning har förfallit. Avgiften på '+bill[1]+' gör att du nu ska betala '+bill[2]+'.';
  if(text==='The utilities were cut off: an unpaid bill passed its grace period. Electronics and appliances will not work until it is paid.')return 'Elen är avstängd på grund av en obetald räkning. Betala för att kunna använda elektronik och vitvaror igen.';
  if(exact)return strings[text]!;
  if (text.startsWith('On the way to ')) return 'På väg till '+text.slice(14);
  if (text.startsWith('Go to ')) return 'Åk till '+text.slice(6);
  if (/^Arrives [0-2]?[0-9]:[0-5][0-9]$/.test(text)) return 'Framme '+text.slice(8);
  if (/^Back around [0-2]?[0-9]:[0-5][0-9]$/.test(text)) return 'Tillbaka cirka '+text.slice(12);
  if (text==='That line has changed. Taking a direct route.') return 'Linjen har ändrats. Vi tar en direktresa.';
  if (text==='Choose a street address.') return 'Välj en adress i staden.';
  if (text==='Choose who goes.') return 'Välj vilka som följer med.';

  if (!/[a-zA-Z]/.test(text)) return text;
  const step = text.match(/^(\d+) of (\d+)( done)?$/);
  if (step) return step[1] + ' av ' + step[2] + (step[3] ? ' klara' : '');
  if (text.includes(' - ') && text.includes(', day '))
    return text
      .split(' - ')
      .map((x) => phrase(x, depth + 1))
      .join(' – ');
  const numbered = text.match(/^(\d+\. )(.+)$/);
  if (numbered) return numbered[1]! + phrase(numbered[2]!, depth + 1);
  // Named reunions can contain a middle dot inside an otherwise ordinary feed
  // sentence. Translate the sentence before breaking a HUD row into columns.
  const announcement = /^(?:Food is on the table|Nobody came to the|The .* (has begun|was called off|fell through)|A great |A good |An okay |A disappointing )/.test(text)
    || text.includes(' arrived for the ') || text.endsWith(' - done!');
  if (text.includes(' · ') && !announcement)
    return text
      .split(' · ')
      .map((x) => phrase(x, depth + 1))
      .join(' · ');
  for (const { parts, template } of patterns) {
    const values = match(text, parts);
    if (values)
      return template.replace(/\$([1-5])/g, (_, n) => phrase(values[Number(n) - 1] ?? '', depth + 1));
  }
  const names = text.match(/^([\p{Lu}][\p{L},'’ -]{0,80}) and ([\p{Lu}][\p{L}'’-]{0,30})$/u);
  if (names) return names[1] + ' och ' + names[2];
  const labeled = text.match(/^([^:]{1,48}): (.+)$/);
  if (labeled) return phrase(labeled[1]!, depth + 1) + ': ' + phrase(labeled[2]!, depth + 1);
  const bonus = text.match(/^(.+?) (\([+-]\d+\))$/);
  if (bonus) return phrase(bonus[1]!, depth + 1) + ' ' + bonus[2];
  const suffix = text.match(/^(.+?)( \(\$?\d+.*\)| \d+|…| \+|:)$/);
  if (suffix) return phrase(suffix[1]!, depth + 1) + suffix[2];
  return text;
}
export function localize(raw: string): string {
  if (locale === 'en' || !raw) return raw ? clocks24(raw) : raw;
  return swedish(raw);
}
/** Locale-independent entry point for checking catalogue and generated lines. */
export function swedish(raw: string): string {
  const hit = cache.get(raw);
  if (hit !== undefined) return hit;
  const result = clocks24(raw).replace(/\S(?:.*\S)?/g, (part) => phrase(part));
  if (cache.size > 5000) cache.clear();
  cache.set(raw, result);
  return result;
}
const attrs = ['title', 'aria-label', 'placeholder', 'alt', 'aria-valuetext'];
function update(n: Node, attr = '') {
  const element = attr ? (n as Element) : n.parentElement;
  if (
    !element ||
    element.closest(
      '[translate=no], .slot-family, .member-name, .cr-member:not(.cr-member-add) .cr-member-name, .cr-top-name, .pp-name, .is-filled:not(.is-auto) .slot-name, textarea, script, style, svg',
    )
  )
    return;
  const current = attr ? element.getAttribute(attr) : n.nodeValue;
  if (!current) return;
  const record = originals.get(n);
  const prev = record?.get(attr);
  const source = prev?.display === current ? prev.source : current;
  const display =
    locale === 'sv' && source === 'Back' && element.closest('.cr-pv-views') ? 'Bakifrån' : localize(source);
  if (!prev && display === source) return;
  const saved = record ?? new Map();
  saved.set(attr, { source, display });
  if (!record) originals.set(n, saved);
  if (display !== current) {
    if (attr) element.setAttribute(attr, display);
    else n.nodeValue = display;
  }
}
function translateTree(root: Node) {
  function one(n: Node) {
    if (n.nodeType === Node.TEXT_NODE) update(n);
    else if (n instanceof HTMLElement) for (const attr of attrs) if (n.hasAttribute(attr)) update(n, attr);
  }
  one(root);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) one(walker.currentNode);
}
function choose(next: Locale) {
  locale = next;
  document.documentElement.lang = next;
  try {
    localStorage.setItem(key, next);
  } catch {
    /* session only */
  }
  for (const el of document.querySelectorAll<HTMLButtonElement>('[data-locale]')) {
    el.setAttribute('aria-pressed', String(el.dataset.locale === locale));
  }
  translateTree(document.body);
  window.dispatchEvent(new Event('resize'));
}
export function setupLanguage() {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(key);
  } catch {}
  choose(stored === 'sv' || (stored !== 'en' && navigator.language.startsWith('sv')) ? 'sv' : 'en');
  const observer = new MutationObserver((records) => {
    if (locale === 'en') return;
    for (const record of records) {
      if (!record.target.isConnected) continue;
      if (record.type === 'attributes') update(record.target, record.attributeName!);
      else if (record.type === 'characterData') update(record.target);
      else for (const n of record.addedNodes) if (n.isConnected) translateTree(n);
    }
  });
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: attrs,
  });
}
export function languagePicker() {
  const el = document.createElement('div');
  el.className = 'language-picker';
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', 'Language');
  for (const id of ['sv', 'en'] as const) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.locale = id;
    btn.lang = id;
    btn.translate = false;
    btn.textContent = id === 'sv' ? 'SV' : 'EN';
    btn.title = id === 'sv' ? 'Svenska' : 'English';
    btn.setAttribute('aria-label', btn.title);
    btn.setAttribute('aria-pressed', String(locale === id));
    btn.onclick = () => choose(id);
    el.append(btn);
  }
  return el;
}
export function matchesSource(el: HTMLElement, text: string) {
  const node = el.firstChild;
  if (!node || node !== el.lastChild) return false;
  const previous = originals.get(node)?.get('');
  return previous?.source === text && previous.display === node.nodeValue;
}
