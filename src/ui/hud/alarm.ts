import type { WorldState } from '../../core/types';
import { isAdult } from '../../core/relations';
import { t } from '../book/text';
import { h, setText } from '../kit/dom';
import type { Shell } from './shell';
import { burning } from '../../sim/emergency/heat';
import { outdoors } from '../../sim/emergency/evacuation';
import './alarm.css';
export function alarmStrip(sh: Shell) {
  const { api } = sh;
  let first = '',
    driver = '',
    victim = '',
    drill = false,
    fighting = false;
  const send = (key: string) => {
    const s = api.state();
    if (!s || !first) return;
    const cmd = api.manage({ kind: 'square', step: 27, personId: first, key });
    sh.sound(cmd.ok ? 'click' : 'error');
    if (cmd.ok) update(s);
  };
  const watch = h('button', { type: 'button', onClick: () => api.view.focusPerson(victim || first) });
  const direct = h('button', {
    type: 'button',
    onClick: () => send(drill ? 'endDrill' : fighting ? 'stopFighting' : 'extinguish'),
  });
  const help = h('button', {
    type: 'button',
    onClick: () => (driver ? api.view.focusPerson(driver) : send('rescue')),
  });
  const el = h(
    'div',
    { class: 'town-alarm', role: 'group', attrs: { translate: 'no' } },
    watch,
    direct,
    help,
  );
  el.hidden = true;
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  function label(b: HTMLButtonElement, text: string, accessible: string) {
    b.title = b.ariaLabel = accessible;
    setText(b, text);
  }
  function update(s?: WorldState | null) {
    const h = s?.households[s.activeHouseholdId],
      x = s?.journal?.square;
    const a = h?.homeLotId && x?.alarms?.[h.homeLotId];
    el.hidden = !a;
    if (!s || !h || !a) return;
    const list = Object.keys(a.people).filter((id) => id !== a.team && s.people[id]);
    const outside = list.filter((id) => outdoors(a, id)).length;
    const q = s.people[api.selected() ?? ''];
    first =
      q && isAdult(q) && q.householdId === h.id
        ? q.id
        : (h.memberIds.find((k) => s.people[k] && isAdult(s.people[k])) ?? '');
    victim =
      list.find((id) => ['shelter', 'descend'].includes(a.people[id].mode)) ??
      list.find((id) => !outdoors(a, id)) ??
      list[0] ??
      '';
    drill = !!a.drill;
    const live = burning(a).length;
    const me = a.people[first];
    fighting = me?.mode === 'fight';
    el.dataset.drill = String(drill);
    const title = drill ? t('Brandövning', 'Fire drill') : t('Brand', 'Fire');
    el.ariaLabel = title;
    const safe = outside + '/' + list.length;
    label(
      watch,
      (drill ? '⚑' : live ? '🔥 ' + live : '✓') + ' · 🚪 ' + safe,
      title +
        ' · ' +
        t('I säkerhet ', 'Safe ') +
        safe +
        ' · ' +
        t('Följ ', 'Follow ') +
        (s.people[victim]?.firstName ?? ''),
    );
    direct.hidden =
      !first ||
      (!drill &&
        (!live || !!me?.guard || !!me?.help || !!me?.lifted || s.people[first].location.lotId !== a.lot));
    label(
      direct,
      drill ? '✓' : fighting ? '↪' : t('Släck', 'Put out'),
      drill
        ? t('Avsluta övning', 'End drill')
        : fighting
          ? t('Till samlingsplatsen', 'Leave')
          : t('Släck själv', 'Use extinguisher'),
    );
    driver = a.team ?? '';
    help.hidden = drill || (!live && !driver);
    const there = a.response !== undefined;
    label(
      help,
      '🚒 ' + (a.call !== undefined ? (there ? '✓' : '→') : '$25'),
      driver ? t('Följ utryckningen', 'Follow the engine') : t('Ring räddningstjänst', 'Call fire brigade'),
    );
    help.disabled = !driver && (a.call !== undefined || h.funds < 2500 || !first);
  }
  return { el, update };
}
