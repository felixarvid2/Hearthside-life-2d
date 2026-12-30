import type { View } from '../../life/square/model';
import { type Book, box, btn, field, h, muted, row, select, strong, t, tag } from './kit';
import { drawRings, sampleFlower } from '../../../pixel/woodland';
import { type Aim, blooms, encodeAim, bullseye, drift } from '../../world/woodland';
import { fieldSample, onList, jersey, rangeClosed } from '../../life/square/forest';
import './forestDay.css';

export function forestDay(b: Book, v: View) {
  const { s, p, u, x, h: house, actions } = v;
  const board = box(),
    taken = new Set<string>();
  board.classList.add('forest-game');
  const ids = onList(house);
  const sample = fieldSample(v);
  const ix = t('sv', 'en') === 'sv' ? 0 : 1;
  const tr = (label: string) => label.split('|')[ix] || label.split('|')[0];
  const send = (key: string, value = '') => {
    const a = actions.find((q) => q.key === key);
    if (!a) return;
    if (b.run({ kind: 'square', step: 38, personId: p.id, key, value }) && a.minutes) {
      b.close();
      b.api.view.focusPerson(p.id);
    }
  };
  const aim: Aim = { x: 0, y: 0, power: 76, herb: -1 };
  const action = (key: string, title?: string, play = false) => {
    taken.add(key);
    const a = actions.find((q) => q.key === key);
    const button = btn(
      title || tr(a?.title || key),
      () => send(key, play ? encodeAim(aim) : ''),
      play ? 'play' : undefined,
      play,
    );
    button.disabled = !!a?.why || !a;
    button.dataset.key = key;
    return button;
  };
  const pick = (key: string, value: number) => {
    const a = actions.find((q) => q.key === key);
    if (!a) return;
    const list = select(a.options || [], String(value));
    list.dataset.choice = key;
    list.onchange = () => send(key, list.value);
    taken.add(key);
    return field(tr(a.title), list);
  };
  const card = box();
  card.classList.add('field-day');
  if (ids.length) {
    const label = house.n.elimination ? t('Utslagstävling', 'Elimination') : t('Lagkamp', 'Teams');
    card.append(row(strong(label), tag((house.n.round || 0) + ' / ' + (house.n.roundsMax || 3))));
    for (const id of ids) {
      const person = s.people[id],
        record = x.books[id];
      if (!person || !record) continue;
      const side = house.n.elimination ? '' : jersey(record) + ' ';
      const score = record.n.out ? t('Publik', 'Watching') : String(record.n.roundScore || 0);
      const key = 'shirt38.' + id;
      card.append(
        row(actions.some((a) => a.key === key) ? action(key) : muted(side + person.firstName), strong(score)),
      );
    }
    if (actions.some((a) => a.key.startsWith('shirt38.')))
      card.append(muted(t('Tryck på ett namn för att byta lag.', 'Tap a name to switch teams.')));
  } else if (house.t.lastEvent) card.append(muted(house.t.lastEvent));
  const inPlay = s.journal!.chapters.jobs.some((j) => j.practice && j.house === v.home.id);
  if (inPlay) card.append(strong(t('Omgång pågår', 'Round in progress')));
  else if (rangeClosed(s))
    card.append(strong(t('Väderpaus · poängen är sparade', 'Weather delay · scores saved')));
  if (card.childElementCount) board.append(card);
  if (inPlay || rangeClosed(s)) return { board, taken };
  const shoot = actions.find((a) => a.key === 'bow' || a.key === 'round');
  if (!shoot) return { board, taken };
  const bow = box();
  if (ids.length && shoot.why) bow.append(strong(tr(shoot.why)));
  const personal = !ids.length || (ids.includes(p.id) && !u.n.out);
  const inform = h('div', { class: 'forest-result' });
  if (personal) {
    const keys = h('canvas', {
      class: 'aim-target',
      tabIndex: 0,
      role: 'application',
      ariaLabel: t('Sikta med fingret eller piltangenterna', 'Aim by touch or arrow keys'),
    });
    keys.width = keys.height = 116;
    const c = keys.getContext('2d')!;
    const power = h('input', {
      type: 'range',
      attrs: { min: 40, max: 100, step: 1, value: 76 },
      ariaLabel: t('Styrka', 'Power'),
    });
    const nudge = muted('');
    const label = tag('76%');
    const info = row(strong(t('Styrka', 'Power')), label);
    const bound = (a: number) => Math.round(Math.max(-100, Math.min(100, a)));
    const paint = () => {
      c.clearRect(0, 0, 116, 116);
      drawRings(c, 58, 58, 45);
      const mark = bullseye(aim, sample.distance, sample.wind);
      const d = drift(sample.distance, sample.wind, aim.power);
      const x = 58 + Math.round(0.5 * aim.x),
        y = 58 + Math.round(0.5 * aim.y);
      const done = ids.length || (u.n.bow || 0) > 1;
      if (!done) {
        c.fillStyle = '#135042';
        c.fillRect(56 + Math.round(0.5 * mark.x), 56 + Math.round(0.5 * mark.y), 5, 5);
        c.fillStyle = '#8de9be';
        c.fillRect(57 + Math.round(0.5 * mark.x), 57 + Math.round(0.5 * mark.y), 3, 3);
      }
      for (const size of [3, 1]) {
        c.fillStyle = size === 1 ? '#ffffdd' : '#2b1d32';
        const i = (size - 1) / 2;
        c.fillRect(x - 6, y - i, 13, size);
        c.fillRect(x - i, y - 6, size, 13);
      }
      label.textContent = aim.power + '%';
      nudge.textContent =
        t('Vind ', 'Wind ') +
        (d.x < 0 ? '← ' : '→ ') +
        Math.abs(d.x) +
        '   ·   ' +
        t('Höjd ', 'Height ') +
        (d.y > 0 ? '↓ ' : '↑ ') +
        Math.abs(d.y);
      keys.setAttribute('aria-valuetext', aim.x + ', ' + aim.y);
    };
    keys.onpointerdown = (e) => {
      keys.setPointerCapture(e.pointerId);
      pointer(e);
    };
    keys.onpointermove = (e) => {
      if (keys.hasPointerCapture(e.pointerId)) pointer(e);
    };
    function pointer(e: PointerEvent) {
      const rect = keys.getBoundingClientRect();
      aim.x = bound(((e.clientX - rect.x) / rect.width - 0.5) * 232);
      aim.y = bound(((e.clientY - rect.y) / rect.height - 0.5) * 232);
      paint();
    }
    keys.onkeydown = (e) => {
      const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
      const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
      if (!dx && !dy) return;
      e.preventDefault();
      aim.x = bound(aim.x + dx * (e.shiftKey ? 10 : 1));
      aim.y = bound(aim.y + dy * (e.shiftKey ? 10 : 1));
      paint();
    };
    power.oninput = () => {
      aim.power = +power.value;
      paint();
    };
    const distance = pick('range', sample.distance);
    if (distance) bow.append(distance);
    bow.append(
      row(
        tag('★'.repeat(sample.distance)),
        strong(t('Skott ', 'Shot ') + (u.n.lastAim ?? '–') + '/10'),
        tag('★ ' + (u.n.rangeBest ?? '–')),
      ),
      keys,
      nudge,
      info,
      power,
    );
    if (!ids.length) bow.append(action('bow', undefined, true));
    paint();
  }
  if (personal) {
    const picture = sampleFlower(sample.herb);
    const header = h(
      'div',
      { class: 'plant-focus' },
      picture,
      box(
        strong(t('Hitta samma växt', 'Find this plant')),
        muted(t('Jämför blad och kronblad.', 'Compare leaves and petals.')),
      ),
    );
    const guide = h('div', { class: 'plant-picks' });
    const study = action(ids.length ? 'round' : 'plants', undefined, true);
    study.disabled = true;
    for (let i = 0; i < blooms.length; i++) {
      const label = blooms[i][ix];
      const entry = h(
        'button',
        {
          type: 'button',
          dataset: { bloom: String(i) },
          title: label,
          ariaLabel: label,
          attrs: { 'aria-pressed': false },
          onClick: () => {
            aim.herb = i;
            study.disabled = !!shoot.why;
            inform.textContent = label;
            for (const button of guide.querySelectorAll('button'))
              button.setAttribute('aria-pressed', String(button === entry));
          },
        },
        sampleFlower(i),
      );
      guide.append(entry);
    }
    const plants = box();
    plants.classList.add('field-day');
    if (blooms[u.n.lastPick])
      plants.append(muted((u.n.correct ? '✓ ' : '✕ ') + t('Senast ', 'Last ') + blooms[u.n.lastPick][ix]));
    plants.append(header, guide, inform, study);
    board.append(bow, plants);
  } else board.append(action('round', t('Heja på laget', 'Cheer for the team'), true));
  if (!ids.length) {
    const choices = h('div', { class: 'camp-members' });
    for (const a of actions.filter((q) => q.key.startsWith('pick38.'))) {
      const el = action(a.key);
      el.setAttribute('aria-pressed', String(!house.n['no38.' + a.key.slice(7)]));
      choices.append(el);
    }
    const rounds = pick('rounds', house.n.length38 || 3);
    if (rounds) board.append(rounds);
    if (choices.childElementCount) board.append(choices);
  }
  board.append(row(tag('☘ ' + (house.n.herb || 0)), tag(t('Örtmedel ', 'Remedies ') + (house.n.med || 0))));
  return { board, taken };
}
