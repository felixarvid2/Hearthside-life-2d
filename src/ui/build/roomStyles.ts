import type { GameAPI } from '../../game/api';
import { validStyle, type RoomStyle } from './roomStyleModel';
import { h } from '../kit/dom';
import { button, confirmDialog, promptDialog, toast } from '../kit/components';

const key = 'hearthside-pixel.room-styles.v1';
export function roomStyles(api: GameAPI, current: () => RoomStyle, use: (s: RoomStyle) => void) {
  type Entry = { name: string; style: RoomStyle };
  let saved: Entry[] = [];
  try {
    const rows = JSON.parse(localStorage.getItem(key) || '[]');
    if (Array.isArray(rows))
      saved = rows.filter((r) => typeof r?.name === 'string' && r.name.length <= 30 && r.style);
  } catch {
    /* local storage can be disabled */
  }
  const list = h('div');
  function persist(next: Entry[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      toast('Could not save styles on this device.', 'error');
      return false;
    }
    saved = next;
    render();
    return true;
  }
  async function save() {
    const style = current();
    const name = (
      await promptDialog({
        title: 'Name your style',
        label: 'Name',
        value: '',
        confirm: 'Save',
        maxLength: 30,
      })
    )?.trim();
    if (!name) return;
    if (
      saved.some((entry) => entry.name === name) &&
      !(await confirmDialog({ title: 'Overwrite', text: name, confirm: 'Overwrite', danger: true }))
    )
      return;
    if (persist([{ name, style }, ...saved.filter((e) => e.name !== name)])) toast('Style saved.', 'success');
  }
  function render() {
    list.replaceChildren(
      ...saved.map((entry) => {
        const apply = button({
          label: 'Apply',
          small: true,
          onClick: () => {
            if (!validStyle(api.content, entry.style)) {
              toast('This style is unavailable.', 'warning');
              return;
            }
            use(entry.style);
            toast('Style applied.', 'success');
          },
        });
        const remove = button({
          label: 'Delete style',
          icon: 'trash',
          iconOnly: true,
          small: true,
          onClick: async () => {
            if (
              await confirmDialog({
                title: 'Delete style',
                text: entry.name,
                confirm: 'Delete',
                danger: true,
              })
            )
              persist(saved.filter((e) => e !== entry));
          },
        });
        return h(
          'div',
          { class: 'room-style-row' },
          h('strong', { text: entry.name, attrs: { translate: 'no' } }),
          apply,
          remove,
        );
      }),
    );
  }
  render();
  return h(
    'details',
    { class: 'room-styles' },
    h('summary', { text: 'Room styles' }),
    h('p', { class: 'bb-note', text: 'Save the door, window, height and finishes. Draw the size yourself.' }),
    button({ icon: 'save', label: 'Save style', small: true, onClick: save }),
    list,
  );
}
