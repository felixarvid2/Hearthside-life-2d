import { type Book, box, btn, muted, row, h, strong, t, tag } from './kit';
import type { View } from '../../life/square/model';
import { artifact } from '../../../pixel/ruins';
import {
  gateClue,
  glyphs,
  periods,
  styles,
  specimen,
  ruins,
  targetMass,
  weights,
  mass,
  solved,
  ringValues,
} from '../../world/ruins';
import { seedOf, tracked, countAt } from '../../life/square/ruins';
import './ruins.css';

export function fieldNotes(b: Book, v: View) {
  const { s, p, h: house, u, actions } = v;
  const data = house.n,
    seed = seedOf(v);
  const taken = new Set<string>(),
    board = box(),
    ix = t('sv', 'en') === 'sv' ? 0 : 1;
  board.classList.add('ruin-notes');
  const item = (key: string) => actions.find((z) => z.key === key);
  const send = (key: string, value: string) => {
    const a = item(key);
    if (!a) return;
    if (b.run({ kind: 'square', step: 41, key, value, personId: p.id }) && a.minutes) {
      b.close();
      b.api.view.focusPerson(p.id);
    }
  };
  const button = (key: string, label?: string, value?: string, selected = false) => {
    taken.add(key);
    const a = item(key);
    const text = label || a?.title?.split('|')[ix] || key;
    const el = btn(text, () => send(key, value ?? a?.binding ?? ''), undefined, selected);
    el.dataset.key = key;
    if (value !== undefined) el.dataset.glyph = value;
    el.disabled = !a || !!a.why;
    return el;
  };
  const keys = (...children: HTMLElement[]) => h('div', { class: 'ruin-keys' }, ...children);
  if (!data.temple) return { board, taken };
  const gear = row(
    tag('★ ' + (u.n.research || 0)),
    tag('◆ ' + (data.gem || 0)),
    tag('🏺 ' + tracked(house).length + '/16'),
  );
  if (item('tools')) gear.append(button('tools', t('Verktyg $25', 'Tools $25')));
  else gear.append(tag('⛏ ✓'));
  board.append(gear);
  if (!data.gate)
    board.append(row(strong('☀ ➜ ☽ ➜ ?'), button('gate', '☽', 'moon'), button('gate', '☀', 'sun')));
  const pick = Number(b.target?.startsWith('ruin.') ? b.target.slice(5) : -1);
  const order = ruins.map((_, i) => i).sort((a, c) => Number(c === pick) - Number(a === pick));
  for (const i of order) {
    const r = ruins[i],
      stage = countAt(house, i);
    const header = row(strong(r.glyph + ' ' + r.name[ix]), tag(data[r.open] ? '✓ ' + stage + '/4' : '–'));
    const card = box(header);
    card.dataset.place = String(i);
    card.classList.add('ruin-chamber');
    card.style.borderColor = r.ink;
    if (i === pick) card.classList.add('tapped');
    if (i === 1 && item('seal')) {
      const seal = gateClue(data);
      card.append(
        muted(t('Fyll i det saknade tecknet.', 'Fill in the missing glyph.')),
        row(
          strong(glyphs[(seal + 2) % 3] + ' → ? → ' + glyphs[(seal + 1) % 3]),
          tag((data.seals || 0) + '/3'),
        ),
        keys(...glyphs.map((g, k) => button('seal', g, String(k)))),
      );
    }
    if (!data.gate) {
      if (i === 1 && item('seal')) board.append(card);
      continue;
    }
    const visit = 'study' + i,
      dig = i ? 'dig' + i : 'dig';
    if (item(visit)) {
      const act = item(visit)!;
      if (act.why) {
        card.append(muted((act.why.split('|')[ix] || act.why) + ' · ' + t('Behövs', 'Needed')));
        if (i === 3 && data.gem && !v.town.n.find3)
          card.append(
            btn(t('Skänk en ädelsten', 'Donate a gemstone'), () => b.go('square', p.id, '8'), 'arts'),
          );
      }
      card.append(button(visit));
    }
    if (i === 2 && item('weigh')) {
      const selected = data.counterweight || 0;
      card.append(
        row(
          strong(t('Balansera vikterna', 'Balance the scales')),
          tag(mass(selected) + ' / ' + targetMass(seed)),
        ),
        keys(...weights.map((n, k) => button('weigh', String(n), String(k), !!(selected & n)))),
      );
    }
    if (i === 3 && item('stars')) {
      const arrows = ['↑', '→', '↓', '←'],
        target = ringValues(solved(seed));
      card.append(
        muted(
          t(
            'Vrid ringarna från vänster. Nästa ring följer med.',
            'Turn from the left. The next ring follows.',
          ),
        ),
        row(strong(t('Mål ', 'Goal ') + target.map((n) => arrows[n]).join('   '))),
        keys(
          ...ringValues(data.astrolabe || 0).map((n, k) =>
            button('stars', arrows[n], String(k), target[k] === n),
          ),
        ),
      );
    }
    if (item(r.open)) card.append(button(r.open));
    if (item(dig)) {
      const a = item(dig)!;
      card.append(button(dig, t('Gräv ut lager ', 'Dig layer ') + (1 + stage) + ' · ' + a.minutes + ' min'));
    }
    board.append(card);
  }
  const list = tracked(house).sort(
    (a, b) => Number(b + 1 === data.lastUnearthed) - Number(a + 1 === data.lastUnearthed),
  );
  if (!list.length) return { board, taken };
  board.append(row(strong(t('Fyndjournal', 'Field journal')), tag('🏺 ' + list.length)));
  if (item('expert')) board.append(button('expert'));
  for (const i of list) {
    const a = specimen(i, seed),
      state = data['antique.' + i];
    const c = h('canvas', { class: 'find-sprite', attrs: { width: '20', height: '20' } });
    artifact(c.getContext('2d')!, i, 10, 10);
    const label = a.name[ix];
    const header = row(
      c,
      box(strong(label), muted(ruins[i >> 2].name[ix] + ' · ' + t('Dag ', 'Day ') + data['dugOn.' + i])),
    );
    const card = box(header);
    card.classList.add('ruin-case');
    if (state === 1) card.append(button('scrub.' + i));
    else if (state === 2) {
      const date = 'date.' + i;
      const label =
        t('Spår ', 'Trace ') + styles[a.mould][ix] + ' · ' + t('Slitage ', 'Wear ') + styles[a.wear][ix];
      card.append(
        muted(label),
        muted(
          t(
            'Våg hör till byn, band till hamnen och stråle till staden. Olika mönster betyder kopia.',
            'Waves belong to the village, braids to the port and sunbeams to the city. Different patterns mean a copy.',
          ),
        ),
      );
      const choices = [...periods.map((k) => k[ix]), t('Kopia', 'Replica')];
      const opts = keys(
        ...choices.map((name, k) =>
          button(date, name, String(k), !!data['inspect.' + i] && k === (a.replica ? 3 : a.period)),
        ),
      );
      opts.classList.add('two');
      card.append(opts);
    } else {
      const tag0 = state === 4 ? t('Kopia', 'Replica') : periods[a.period][ix];
      const tail =
        state === 5 ? t(' · På museet', ' · In museum') : state === 6 ? t(' · Såld', ' · Sold') : '';
      card.append(muted('✓ ' + tag0 + tail));
      if (state === 3)
        card.append(keys(button('offer.' + i), button('value.' + i, t('Sälj $', 'Sell $') + a.worth)));
    }
    board.append(card);
  }
  return { board, taken };
}
