import type { WorldState } from '../../core/types';
import { flightScreen } from '../../../pixel/rocket';
import { flying } from '../../life/square/rocketry';
import { type Lane, trajectory, orbits, instruments } from '../../world/flightPlan';
import { h, setText } from '../kit/dom';
import { t } from '../book/text';
import type { Shell } from './shell';
import './cockpit.css';

export function cockpit(sh: Shell) {
  const { api } = sh;
  let id = '',
    stamp = '',
    folded = false;
  const main = h('canvas');
  main.width = 144;
  main.height = 72;
  const g = main.getContext('2d')!;
  const label = h('button', {
    class: 'flight-watch',
    type: 'button',
    onClick: () => api.view.focusPerson(id),
  });
  const stats = h('span', { class: 'flight-score' });
  const fold = h('button', {
    class: 'flight-collapse',
    type: 'button',
    onClick: () => {
      folded = !folded;
      stamp = '';
      update(api.state());
    },
  });
  const header = h('div', { class: 'flight-header' }, label, stats, fold);
  const state = h('div', { class: 'flight-report', attrs: { 'aria-live': 'polite' } });
  const readout = h('div', { class: 'flight-display' }, main);
  function send(axis: 0 | 1, n: Lane) {
    const s = api.state();
    if (!s || api.selected() !== id) return;
    const j = flying(s, id);
    if (!j?.orbit || j.started === undefined) return;
    const { lane, instrument } = trajectory(j.orbit, s.clock.minutes - j.started);
    const value = (axis === 0 ? n : lane) + ',' + (axis === 1 ? n : instrument);
    const r = api.manage({ kind: 'square', key: 'steer', value, step: 36, personId: id });
    sh.sound(r.ok ? 'click' : 'error');
    if (r.ok) {
      stamp = '';
      update(s);
    }
  }
  const lanes = ([0, 1, 2] as const).map((i) =>
    h('button', {
      type: 'button',
      dataset: { lane: String(i) },
      text: ['◀︎', '●', '▶︎'][i],
      onClick: () => send(0, i),
    }),
  );
  const tools = ([0, 1, 2] as const).map((i) =>
    h('button', { type: 'button', dataset: { instrument: String(i) }, onClick: () => send(1, i) }),
  );
  const controls = h('div', { class: 'flight-controls' }, ...lanes, ...tools);
  const body = h('div', { class: 'flight-body' }, readout, state, controls);
  const el = h('div', { class: 'flight-panel', attrs: { translate: 'no' }, role: 'group' }, header, body);
  el.hidden = true;
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  main.addEventListener('click', (e) => {
    const rect = main.getBoundingClientRect();
    send(0, Math.max(0, Math.min(2, Math.floor((3 * (e.clientX - rect.x)) / rect.width))) as Lane);
  });
  function update(s?: WorldState | null) {
    id = api.selected() || '';
    const j = s && flying(s, id);
    if (!s || !j?.orbit) {
      el.hidden = true;
      stamp = '';
      folded = false;
      return;
    }
    const f = j.orbit,
      age = j.started !== undefined ? s.clock.minutes - j.started : 0;
    const index = t('sv', 'en') === 'sv' ? 0 : 1;
    const key = [j.at, j.started, id, age, index, f.commands.length, api.settings().reducedMotion].join(',');
    if (stamp === key) return;
    stamp = key;
    el.hidden = false;
    const data = trajectory(f, age);
    const { lane, instrument, next } = data;
    const ready = j.started !== undefined;
    const destination = orbits[f.target][index];
    const positions = [t('Vänster', 'Left'), t('Mitten', 'Middle'), t('Höger', 'Right')];
    const time = next ? Math.ceil(next.at - age) : Math.max(0, Math.ceil(j.duration - age));
    const action = !ready ? t('Ombordstigning', 'Boarding') : next ? destination : t('Landar', 'Landing');
    const message = next
      ? positions[next.lane] + ' · ' + instruments[next.instrument][index]
      : t('Hemfärd', 'Returning');
    const count = data.passes.length;
    setText(label, action + ' · ' + (ready ? count + '/' + data.marks.length : '×' + j.who.length));
    setText(stats, '★ ' + data.score + ' ϟ ' + data.charge);
    body.hidden = folded || !ready;
    fold.hidden = !ready;
    setText(fold, folded ? '+' : '−');
    fold.setAttribute('aria-label', folded ? t('Visa flygningen', 'Show flight') : t('Minimera', 'Collapse'));
    if (body.hidden) return;
    flightScreen(g, f, data, age, api.settings().reducedMotion);
    const text = message + ' · ' + time + ' min';
    if (state.dataset.message !== text) {
      state.dataset.message = text;
      setText(state, text);
      main.setAttribute('aria-label', text);
    }
    for (const i of [0, 1, 2] as const) {
      const z = tools[i],
        b = lanes[i];
      const name = instruments[i][index];
      setText(z, instruments[i][2] + ' ' + name);
      b.setAttribute('aria-label', positions[i]);
      z.setAttribute('aria-pressed', String(i === instrument));
      b.setAttribute('aria-pressed', String(i === lane));
      z.disabled = !next;
      b.disabled = !next || Math.abs(i - lane) > data.charge;
      z.classList.toggle('aim', next?.instrument === i);
      b.classList.toggle('aim', next?.lane === i);
    }
    controls.hidden = !next;
    el.classList.toggle('descent', !next);
  }
  return { el, update };
}
