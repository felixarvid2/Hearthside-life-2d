import type { Shell } from '../hud/shell';
import type { Result } from '../../game/api';
import { modal } from '../kit/components';
import { h, tr } from '../book/kit';
import './sheet.css';

/** Pause for choices or text entry. Dismissing a second sheet must not
 * resume the game while its parent panel is still asking for input. */
export function sheet(sh: Shell, title: string, name: string) {
  const { api } = sh,
    world = api.state(),
    speed = api.speed();
  sh.closePanels();
  sh.closeContextMenu();
  sh.dismissHint();
  if (api.mode() === 'live') api.setSpeed(0);
  const box = modal({
    prompt:false,
    title,
    onClose: () => {
      if (api.mode() === 'live' && speed !== 0 && api.state() === world) api.setSpeed(speed);
    },
  });
  box.el.classList.add('life-sheet', name);
  box.el.setAttribute('translate', 'no');
  const message = h('p', { class: 'sheet-info', role: 'status' });
  const content = h('div', { class: 'life-form' });
  box.body.classList.add('hb');
  box.body.append(content, message);
  function accept(r: Result) {
    message.classList.toggle('bad', !r.ok);
    if (!r.ok) {
      message.textContent = tr(r.reason);
      message.scrollIntoView({ block: 'nearest' });
      sh.sound('error');
      return false;
    }
    sh.sound('click');
    box.close();
    return true;
  }
  return { ...box, content, message, accept };
}
