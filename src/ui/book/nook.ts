import {
  type Module,
  copyLayout,
  validShape,
  linked,
  isSeat,
  nook,
  occupant,
  tools,
} from '../../life/modules';
import { h, t, btn, box, row, muted, select } from './kit';
import type { Rot } from '../../core/types';
export function nookEditor(initial: Module[] | undefined, change: () => void) {
  let layout = initial ? copyLayout(initial) : nook();
  const history: Module[][] = [];
  const labels = [
    t('Bänk', 'Bench'),
    t('Hörn', 'Corner'),
    t('Stol', 'Chair'),
    t('Bord', 'Table'),
    t('Runt bord', 'Round table'),
    t('Vrid', 'Turn'),
    t('Ta bort', 'Remove'),
  ];
  const tool = select(labels.map((label, i) => [String(i), label]));
  const note = muted('');
  const grid = h('div', { class: 'join-grid', ariaLabel: t('Kökshörna', 'Dining nook') });
  const undo = btn(
    t('Ångra', 'Undo'),
    () => {
      const old = history.pop();
      if (old) {
        layout = old;
        draw();
        change();
      }
    },
    'undo',
  );
  const vector = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ];
  function edit(next: Module[]) {
    if (!validShape(next) && next.length) {
      note.textContent = t('Lämna plats för hela delen.', 'Leave room for the whole module.');
      return;
    }
    if (history.length === 40) history.shift();
    history.push(layout);
    layout = next;
    draw();
    change();
  }
  function paint(x: number, z: number, drag = false) {
    const n = +tool.value,
      old = occupant(layout, x, z);
    if ((n >= 5 && !old) || (drag && old && n !== 6)) return;
    const rest = layout.filter((m) => m !== old);
    if (n === 6) return edit(rest);
    if (n === 5 || (old?.part === tools[n] && !drag))
      return edit([...rest, { ...old!, r: ((old!.r + 1) % 4) as Rot }]);
    // Snap seats toward the nearest edge of a table, then inherit adjacent bench direction.
    const neighbour = vector.map(([dx, dz]) => occupant(rest, x + dx, z + dz));
    const edge = neighbour.findIndex((m) => m && !isSeat(m));
    const side = neighbour.find((m) => m?.part === 'bench');
    const r = (edge !== -1 ? edge : side?.r || 0) as Rot;
    edit([...rest, { part: tools[n], x, z, r: n >= 3 ? 0 : r }]);
  }
  for (let z = 0; z < 6; z++)
    for (let x = 0; x < 6; x++) {
      const cell = h('button', { type: 'button', onClick: () => paint(x, z) });
      cell.addEventListener('dragstart', (e) => e.preventDefault());
      cell.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse' && e.buttons === 1 && +tool.value !== 5) paint(x, z, true);
      });
      grid.append(cell);
    }
  function draw() {
    Array.from(grid.children).forEach((el, i) => {
      const x = i % 6,
        z = Math.floor(i / 6),
        m = occupant(layout, x, z);
      el.className = m?.part || '';
      el.textContent = !m
        ? ''
        : m.part === 'table'
          ? ['━', '┃'][m.r % 2]
          : m.part === 'round'
            ? ['◜', '◝', '◟', '◞'][x - m.x + 2 * (z - m.z)]
            : m.part === 'corner'
              ? ['┏', '┗', '┛', '┓'][m.r]
              : ['↓', '→', '↑', '←'][m.r];
      el.setAttribute(
        'aria-label',
        x +
          1 +
          ', ' +
          (z + 1) +
          ' · ' +
          (m ? labels[tools.indexOf(m.part)] + ' ' + el.textContent : t('Ledig', 'Empty')),
      );
    });
    note.textContent = linked(layout)
      ? layout.filter(isSeat).length + t(' sittplatser', ' seats')
      : t('Koppla ihop minst ett bord och en sittplats.', 'Connect at least one table and seat.');
    undo.disabled = !history.length;
  }
  const presets = row(...['L', 'I', 'U'].map((shape, i) => btn(shape, () => edit(nook(i)))), undo);
  const view = box(
    presets,
    row(tool),
    grid,
    note,
    muted(
      t(
        'Välj en del och tryck i rutnätet. Tryck igen för att vrida. Pilarna visar sittriktningen.',
        'Pick a module and tap a tile. Tap again to rotate. Arrows show seating direction.',
      ),
    ),
  );
  draw();
  return {
    view,
    layout: () => copyLayout(layout),
    load(a?: Module[]) {
      history.length = 0;
      layout = copyLayout(a || nook());
      draw();
    },
  };
}
