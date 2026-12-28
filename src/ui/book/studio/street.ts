import type { WorldState } from '../../../core/types';
import { images } from '../../../../pixel/figures.js';
import { captureHouse, type District } from '../../../life/studio/district';
import { holes, key, levels } from '../../../life/studio/model';
import { type Book, h, t } from '../kit';

const W = 960,
  H = 550,
  cx = 480,
  cy = 280,
  dx = 148,
  dy = 74;
function point(i: number) {
  const a = i % 3,
    b = Math.floor(i / 3);
  return { x: cx + dx * (a - b), y: cy + dy * (a + b - 2) };
}

/** Render a town square from the same layered pixel sprites used on the live lots.
 * This is a separate canvas, so the player camera and selected floor stay put. */
export function street(b: Book, d: District, state: WorldState = b.s, open?: (index: number) => void) {
  const c = h('canvas', { attrs: { width: W, height: H }, role: 'img', ariaLabel: d.name });
  const parent = h('div', { class: 'hb-street' }, c);
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const hash = (i: number) => Math.abs(((i + 1) * 33641) ^ ((i + 4) * 31783)) % 997;
  function bush(x: number, y: number, n: number) {
    const image = images['bush' + (n % 5)];
    if (image) g.drawImage(image, Math.round(x) - 15, Math.round(y) - 18, 30, 21);
  }
  function tree(x: number, y: number, n: number) {
    const image = images['tree' + (n % 5)];
    if (image) g.drawImage(image, Math.round(x) - 36, Math.round(y) - 66, 72, 76);
  }
  function diamond(x: number, y: number, rx: number, color: string) {
    g.beginPath();
    g.moveTo(x - rx, y);
    g.lineTo(x, y - rx / 2);
    g.lineTo(x + rx, y);
    g.lineTo(x, y + rx / 2);
    g.closePath();
    g.fillStyle = color;
    g.fill();
  }
  const meadow = images.meadow;
  const grass = meadow && g.createPattern(meadow, 'repeat');
  g.fillStyle = grass || '#96c959';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 190; i++) {
    const x = (hash(i) * 13) % W,
      y = (hash(i + 55) * 27) % H;
    if (Math.abs(x - cx) + 2 * Math.abs(y - cy) > 472 && y < cy) tree(x, y, hash(i));
  }
  diamond(cx, cy + 6, 454, '#794634');
  diamond(cx, cy + 3, 454, '#be814c');
  diamond(cx, cy, 454, '#ffe1a0');
  diamond(cx, cy, 450, '#dfad74');
  diamond(cx, cy, 446, '#ebc98e');
  const order = Array.from({ length: 9 }, (_, i) => i).sort((a, b) => point(a).y - point(b).y);
  const buttons: HTMLButtonElement[] = [];
  for (const i of order) {
    const { x, y } = point(i);
    diamond(x, y + 3, 133, '#a16749');
    diamond(x, y + 1, 133, '#846040');
    diamond(x, y, 132, '#f8e0a6');
    diamond(x, y, 127, '#7ba85a');
    diamond(x, y, 123, '#a6cf63');
    if (grass) {
      g.fillStyle = grass;
      g.fill();
    }
    for (let j = 0; j < 16; j++) {
      g.fillStyle = j % 2 ? '#cab074' : '#f9dfa1';
      g.fillRect(x - 132 + j * 8, y + j * 4 + 3, 3, 2);
      g.fillRect(x + 128 - j * 8, y + j * 4 + 3, 3, 2);
    }
  }
  for (const i of order) {
    const { x, y } = point(i),
      lotId = d.plots[i],
      lot = lotId && state.lots[lotId];
    if (lot) {
      const a = captureHouse(lot, b.api.content, lot.name),
        skip = holes(b.api.content, a);
      if (skip.size) a.cells = a.cells.filter((v) => !skip.has(key(v)));
      const view = b.api.thumbnails.blueprint?.(a, levels(a) - 1, 0, lot.kind !== 'venue', false, true);
      if (view) {
        g.drawImage(view, x - 121, y - 82, 242, 148);
        view.width = 1;
      }
      bush(x + 100, y, i);
      bush(x - 96, y + 7, i + 2);
    } else {
      tree(x - 54, y - 14, i);
      bush(x - 33, y - 12, i + 1);
      bush(x + 54, y + 10, i + 3);
      bush(x + 40, y + 17, i);
      if (i % 2 === 0) tree(x + 67, y - 9, i + 4);
    }
    if (!open) continue;
    const home = lot && lot.id === b.home.homeLotId;
    const label = i + 1 + ' · ' + (lot ? lot.name : t('Ledig tomt', 'Empty plot'));
    const pin = h('button', {
      type: 'button',
      class: ['hb-pin', !!lot && 'built', !!home && 'home'],
      ariaLabel: label,
      title: label,
      text: home ? '★' : String(i + 1),
      style: { left: (100 * x) / W + '%', top: (100 * (y + (lot ? 28 : 0))) / H + '%' },
      onClick: () => open(i),
    });
    buttons[i] = pin;
  }
  for (let i = 0; i < 160; i++) {
    const x = (hash(i + 4) * 17) % W,
      y = (hash(i + 106) * 17) % H;
    if (Math.abs(x - cx) + 2 * Math.abs(y - cy) > 546 && y >= cy) tree(x, y + 24, hash(i));
  }
  if (open) {
    // Paint back to front, but keep the tab order consistent with the addresses.
    parent.append(...buttons);
    c.onclick = (e) => {
      const rect = c.getBoundingClientRect();
      const x = ((e.clientX - rect.left) * W) / rect.width,
        y = ((e.clientY - rect.top) * H) / rect.height;
      const match = order.find((i) => Math.abs(x - point(i).x) + 2 * Math.abs(y - point(i).y) <= dx);
      if (match !== undefined) open(match);
    };
  }
  return parent;
}
