import { starlight } from '../../life/square/orbitWords';
import { type Book, box, btn, muted, row, h, strong, t, tag } from './kit';
import type { View } from '../../life/square/model';
import { sections, lenses, beaconPattern } from '../../life/square/beacon';
import { lightHouse } from '../../../pixel/lantern';
import './port.css';

export function lantern(b: Book, v: View) {
  const { s, h: house, town, p, step } = v;
  if (!house.n.magic || town.t.harbour !== v.lot.id) return;
  const taken = new Set<string>(),
    board = box(),
    ix = t('sv', 'en') === 'sv' ? 0 : 1;
  board.classList.add('port-board');
  const byKey = (key: string) => v.actions.find((a) => a.key === key);
  const lit = house.n.mystery >= 4;
  const width = 210,
    height = 67;
  const c = h('canvas', {
    attrs: {
      width: String(width),
      height: String(height),
      'aria-label': t('Solsunds fyr', 'Solsund lighthouse'),
    },
  });
  const g = c.getContext('2d')!;
  g.fillStyle = lit ? '#94dcdd' : '#474574';
  g.fillRect(0, 0, width, height);
  const pixel = (x: number, y: number, w: number, r: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), w, r);
  };
  for (let i = 0; i < 12; i++) {
    const a = 10 + i * 19,
      z = ((i * 17) % 32) + 6;
    pixel(a, z, 1, 1, '#fffbc8');
    if (i % 3 === 0) {
      pixel(a - 2, z, 5, 1, '#fffbc8');
      pixel(a, z - 2, 1, 5, '#fffbc8');
    }
  }
  for (let i = -6; i <= 6; i++) {
    const k = Math.round(Math.sqrt(40 - i * i));
    pixel(178 - k, 16 + i, 2 * k, 1, lit ? '#fff5b4' : '#fff4d1');
    if (!lit) pixel(181 - k, 14 + i, 2 * k, 1, '#474574');
  }
  for (let i = 0; i < width; i++) {
    const u = 39 + 6 * Math.cos(i * 0.11) + 4 * Math.cos(i * 0.055);
    pixel(i, u, 1, 65 - u, '#416272');
    pixel(i, u + 3, 1, 60 - u, '#568884');
  }
  pixel(0, 50, width, 20, '#397293');
  for (let i = 0; i < 35; i++)
    pixel((i * 39) % 210, 51 + ((i * 29) % 16), 3 + (i % 6), 1, i % 3 ? '#5493a8' : '#8acae9');
  pixel(68, 55, 78, 3, '#593440');
  pixel(74, 53, 66, 2, '#be9572');
  lightHouse(g, 105, 54, lit || !!town.n.beacon, 0.85, true);
  for (const x of [36, 161]) {
    pixel(x, 45, 2, 13, '#614257');
    for (let i = 0; i < 9; i++) pixel(x - i + 1, 45 + i, 2 + i, 1, x === 36 ? '#fee48c' : '#bdcbff');
    pixel(x - 11, 57, 20, 2, '#4e3950');
    pixel(x - 9, 59, 16, 1, '#b15140');
  }
  board.append(
    c,
    row(
      strong('Solsund'),
      tag('☀ ' + (house.n.sun || 0)),
      tag('☽ ' + (house.n.moon || 0)),
      tag('⚓ ' + Math.min(4, house.n.mystery || 0) + '/4'),
    ),
  );
  if (step !== 56 || !byKey('ring.0')) return { board, taken };
  const goal = beaconPattern(s, house),
    mine = lenses(house);
  const send = (key: string, text?: string) => {
    const a = byKey(key)!;
    taken.add(key);
    const z = btn(text || a.title.split('|')[ix], () => {
      if (b.run({ kind: 'square', step, key, personId: p.id }) && a.minutes) {
        b.close();
        b.api.view.focusPerson(p.id);
      }
    });
    z.dataset.key = key;
    z.disabled = !!a.why;
    return z;
  };
  const keys = h('div', { class: 'port-lens' });
  for (const [i, target] of goal.entries()) {
    const current = mine[i],
      symbol = sections[current];
    const press = send('ring.' + i, symbol + ' ↻');
    press.dataset.match = String(current === target);
    press.setAttribute('aria-label', t('Vrid glas ', 'Rotate lens ') + (i + 1) + ' · ' + symbol);
    keys.append(box(strong(sections[target]), press));
  }
  board.append(
    muted(
      t(
        'Matcha de tre tecknen. Glaset till höger följer med när du vrider.',
        'Match all three signs. Turning a lens also turns its right neighbour.',
      ),
    ),
    keys,
    row(send('clearDial'), send('prism')),
  );
  return { board, taken };
}

export function vocabulary(b: Book, v: View) {
  if (!v.h.n.magic || !v.u.n.astro) return;
  const known = Math.min(9, (v.u.n.signals || 0) + (v.u.n.lessons || 0));
  if (known < 1) return;
  const taken = new Set<string>(),
    board = box(),
    ix = t('sv', 'en') === 'sv' ? 0 : 1;
  board.classList.add('star-book');
  board.append(row(strong(t('Stjärnspråk', 'Star language')), tag(known + '/9')));
  const words = h('div', { class: 'port-words' });
  for (const w of starlight.slice(0, known)) words.append(box(strong(w[1] + ' ' + w[0]), muted(w[2 + ix])));
  board.append(words);
  const choices = v.actions.filter((a) => a.key.startsWith('word.') || a.key.startsWith('phrase.'));
  for (const a of choices.sort(
    (a, c) => Number(c.key.endsWith('.' + b.target)) - Number(a.key.endsWith('.' + b.target)),
  )) {
    const study = box();
    const offer = (title: string, value = '') => {
      const control = btn(title, () => {
        if (b.run({ kind: 'square', step: v.step, key: a.key, value, personId: v.p.id })) {
          b.close();
          b.api.view.focusPerson(v.p.id);
        }
      });
      control.dataset.key = a.key;
      control.disabled = !!a.why;
      if (value) control.dataset.words = value;
      return control;
    };
    taken.add(a.key);
    const title = a.title.split('|')[ix] || a.title;
    if (a.options) {
      study.append(strong(title));
      const q = h('div', { class: 'port-answer' });
      for (const [w, text] of a.options) q.append(offer(text.split('|')[ix] || text, w));
      study.append(q);
    } else study.append(offer(title));
    if (a.why) study.append(muted(a.why.split('|')[ix] || a.why));
    board.append(study);
  }
  return { board, taken };
}
