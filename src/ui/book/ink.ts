import type { View } from '../../life/square/model';
import { positions, inkPattern, inked, inkAt, pigment, designs } from '../../life/square/ink';
import {
  type Book,
  h,
  panel,
  heading,
  field,
  btn,
  select,
  small,
  row,
  muted,
  textInput,
  t,
  tag,
} from './kit';
import { PatternBoard, designCanvas, sampler } from './inkBoard';
import { writeJson } from './studio/files';
import { importAppearance } from '../../characters/creator';
import { currentOutfit } from '../../characters/outfits';
import { avatar } from '../../../pixel/figures';
import { drawClip } from '../../../pixel/quarter';
import { inkPainter } from '../../../pixel/ink';
import './ink.css';

const position = (key: string) => {
  const label = positions.find((e) => e[0] === key)?.[1]?.split('|');
  return label ? t(label[0], label[1]) : key;
};
export function studioProof(b: Book, v: View, id: string) {
  const t = v.u.t;
  if (id !== t.proofId || !inkPattern.test(t.proofInk) || !t.proofLook) return;
  const q = importAppearance(t.proofLook, b.api.content);
  if (!q.ok || !q.outfits) return;
  const pose = t.proofPose,
    part = t.proofPart,
    back = pose === 'back';
  const p = {
    ...b.p,
    appearance: q.appearance,
    outfits: q.outfits,
    lifeStage: ['elder', 'youngAdult'].includes(t.proofStage)
      ? (t.proofStage as 'elder' | 'youngAdult')
      : ('adult' as const),
  };
  const outfit = currentOutfit(p),
    c = h('canvas', { class: 'ink-proof', ariaLabel: position(part) });
  c.width = 432;
  c.height = 272;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const box = (x: number, y: number, w: number, h: number, col: string) => {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  };
  box(0, 0, c.width, c.height, '#603743');
  box(4, 4, c.width - 8, c.height - 8, '#fff2c7');
  box(14, 14, 215, 244, '#85c4ba');
  for (let j = 0; j < 14; j++) box(15 + 15 * j, 14, 4, 244, '#77afa9');
  box(14, 219, 215, 39, '#518281');
  box(48, 229, 144, 12, '#386067');
  const fig = avatar(q.appearance, outfit, 0, back, false, pose === 'profile', 'joy', p.lifeStage);
  const wave = pose === 'wave',
    hips = pose === 'pose';
  g.save();
  g.translate(122, 224);
  g.scale(4, 4);
  const tattoos = inkPainter(
    g,
    { t: { ink: t.proofInk, placement: part } },
    p,
    outfit,
    back,
    false,
    false,
    true,
  );
  drawClip(
    g,
    fig,
    p,
    {
      x: wave ? 15 : hips ? 7 : 10,
      y: wave ? -26 : hips ? -10 : -7,
      l: hips ? -6 : -10,
      h: hips ? -10 : -7,
      head: wave ? -1 : 0,
      turn: pose === 'profile' ? 1 : 0,
      foot: hips ? 2 : 0,
      tilt: wave ? -0.07 : 0,
      down: 0,
      prop: '',
      verb: '',
      scene: 37,
    },
    outfit,
    false,
    back,
    tattoos,
  );
  g.restore();
  box(239, 14, 178, 180, '#d29460');
  box(244, 19, 168, 170, '#f1c48f');
  g.drawImage(designCanvas(t.proofInk), 250, 25, 156, 156);
  g.fillStyle = '#402634';
  g.font = '18px Pixel, monospace';
  g.fillText(q.name, 242, 217, 172);
  g.font = '14px Pixel, monospace';
  g.fillText(position(part), 242, 242, 172);
  return c;
}

export function motif(b: Book, v: View) {
  const board = new PatternBoard(v.h.t.motif);
  const area = h('div', {
    class: 'sq-pixels ink-paper',
    role: 'group',
    ariaLabel: t('Rita ett motiv', 'Draw a motif'),
  });
  const undo = small(t('Ångra', 'Undo'), 'undo', () => {
    board.rollback();
    paint();
  });
  const redo = small(t('Gör om', 'Redo'), 'redo', () => {
    board.rollback(true);
    paint();
  });
  const turn = small(t('Vrid', 'Rotate'), 'rotateRight', () => {
    board.rotate();
    paint();
  });
  const toggle = (label: string, glyph: string, fn: () => boolean) => {
    const button = small(label, glyph, () => button.setAttribute('aria-pressed', String(fn())));
    button.setAttribute('aria-pressed', 'false');
    return button;
  };
  const bucket = toggle(t('Fyll', 'Fill'), 'roller', () => (board.fill = !board.fill));
  const mirror = toggle(t('Spegla', 'Mirror'), 'swap', () => (board.mirror = !board.mirror));
  const windowBox = h('div', { class: 'ink-viewport' }, area);
  let magnified = false;
  const direction = h(
    'div',
    { class: 'ink-pan' },
    ...[
      ['back', -1, 0, t('Vänster', 'Left')],
      ['up', 0, -1, t('Upp', 'Up')],
      ['down', 0, 1, t('Ner', 'Down')],
      ['next', 1, 0, t('Höger', 'Right')],
    ].map(([glyph, x, y, label]) =>
      small(String(label), String(glyph), () => {
        const a = windowBox.clientWidth * 0.68;
        windowBox.scrollBy(Number(x) * a, Number(y) * a);
      }),
    ),
  );
  direction.hidden = true;
  const zoom = toggle(t('Förstora ritytan', 'Magnify drawing area'), 'zoomIn', () => {
    magnified = !magnified;
    direction.hidden = !magnified;
    windowBox.classList.toggle('magnified', magnified);
    if (!magnified) windowBox.scrollTo(0, 0);
    return magnified;
  });
  const size = select(
    [8, 16, 24, 32].map((n) => ['' + n, n + ' × ' + n] as const),
    String(board.n),
  );
  size.classList.add('ink-size');
  size.setAttribute('aria-label', t('Upplösning', 'Resolution'));
  size.onchange = () => {
    board.resize(+size.value);
    paint();
  };
  let pointer = -1;
  const palette = h('div', { class: 'ink-palette' });
  const colours = t(
    'Suddgummi|Svart|Gråviolett|Lila|Röd|Rosa|Orange|Aprikos|Gul|Vit|Lime|Grön|Mörkgrön|Turkos|Blå|Indigo',
    'Eraser|Black|Slate|Purple|Red|Pink|Orange|Apricot|Yellow|White|Lime|Green|Dark green|Turquoise|Blue|Indigo',
  ).split('|');
  function choose(i: number) {
    board.brush = i.toString(16);
    Array.from(palette.children).forEach((el, j) => el.setAttribute('aria-pressed', String(j === i)));
  }
  pigment.forEach((c, i) => {
    const chip = h(
      'button',
      { type: 'button', title: colours[i], ariaLabel: colours[i], onClick: () => choose(i) },
      i === 0 ? '×' : '',
    );
    chip.style.background = c || '#fff3d4';
    palette.append(chip);
  });
  choose(1);
  const paint = () => {
    const n = board.n;
    undo.disabled = !board.undoStack.length;
    redo.disabled = !board.redoStack.length;
    if (area.children.length !== n * n) {
      size.value = String(n);
      area.style.gridTemplateColumns = 'repeat(' + n + ',minmax(0,1fr))';
      area.replaceChildren(
        ...board.cells.map((_, i) =>
          h('button', {
            type: 'button',
            tabIndex: i === 0 ? 0 : -1,
            ariaLabel: (i % n) + 1 + ',' + (Math.floor(i / n) + 1),
            onClick: (e: MouseEvent) => {
              if (!e.detail) {
                board.begin(i);
                board.stop();
                paint();
              }
            },
            on: {
              keydown: (e: KeyboardEvent) => {
                const k: Record<string, number> = { ArrowDown: n, ArrowUp: -n, ArrowRight: 1, ArrowLeft: -1 };
                if (!k[e.key]) return;
                e.preventDefault();
                const el = area.children[i + k[e.key]] as HTMLButtonElement;
                if (!el) return;
                (area.children[i] as HTMLButtonElement).tabIndex = -1;
                el.tabIndex = 0;
                el.focus();
              },
            },
          }),
        ),
      );
    }
    for (let i = 0; i < board.cells.length; i++) {
      const el = area.children[i] as HTMLButtonElement;
      const value = board.cells[i];
      if (el.dataset.ink === value) continue;
      el.dataset.ink = value;
      el.style.background =
        pigment[parseInt(value, 16)] || ((Math.floor(i / n) + i) % 2 ? '#f2c897' : '#ffdfaa');
      el.setAttribute('aria-pressed', String(value !== '0'));
    }
  };
  const at = (e: PointerEvent) => {
    const q = area.getBoundingClientRect(),
      n = board.n;
    const x = Math.floor(((e.clientX - q.x - area.clientLeft) * n) / area.clientWidth);
    const z = Math.floor(((e.clientY - q.y - area.clientTop) * n) / area.clientHeight);
    return x < 0 || x >= n || z < 0 || z >= n ? -1 : z * n + x;
  };
  area.onpointerdown = (e) => {
    if (pointer >= 0 || e.button !== 0) return;
    e.preventDefault();
    area.setPointerCapture(e.pointerId);
    pointer = e.pointerId;
    board.begin(at(e));
    paint();
  };
  area.onpointermove = (e) => {
    if (pointer === e.pointerId) {
      board.extend(at(e));
      paint();
    }
  };
  area.onlostpointercapture =
    area.onpointercancel =
    area.onpointerup =
      (e) => {
        if (pointer === e.pointerId) {
          board.stop();
          pointer = -1;
        }
      };
  paint();
  const name = textInput(t('Mitt motiv', 'My motif'), 36);
  const all = [...new Set([...designs(v.h), ...sampler])];
  const shelf = h(
    'div',
    { class: 'ink-shelf' },
    ...all.map((a, i) =>
      h(
        'button',
        {
          type: 'button',
          ariaLabel: t('Använd motiv ', 'Use design ') + (i + 1),
          onClick: () => {
            board.replace(a);
            paint();
          },
        },
        designCanvas(a),
      ),
    ),
  );
  const view = panel(
    heading(t('Motivverkstad', 'Design studio'), 'build'),
    row(size, undo, redo, turn, mirror, bucket, zoom),
    direction,
    windowBox,
    palette,
    row(
      btn(t('Rensa', 'Clear'), () => {
        board.replace('0'.repeat(board.cells.length));
        paint();
      }),
      btn(
        t('Spara motiv', 'Save motif'),
        () => b.run({ kind: 'square', step: v.step, personId: v.p.id, key: 'motif', value: board.pattern }),
        'star',
        true,
      ),
    ),
    shelf,
    h(
      'details',
      {},
      h('summary', { text: t('Dela motiv', 'Share design') }),
      field(t('Namn', 'Name'), name),
      btn(
        t('Dela enbart motivet', 'Share pattern only'),
        () =>
          void writeJson(
            b,
            'motif.json',
            JSON.stringify({
              format: 'hearthside-addon',
              version: 1,
              type: 'ink',
              name: name.value,
              author: '',
              tag: '',
              level: 0,
              pattern: board.pattern,
            }),
          ),
        'export',
      ),
    ),
  );
  view.classList.add('ink-shop');
  if (v.step === 15) {
    const worn = inked(v.u.t);
    for (const [part] of worn) {
      const artist = b.s.people[v.u.t['artist.' + part] || v.u.t.artist];
      const pixels = inkAt(v.u.t, part);
      const recall = h(
        'button',
        {
          class: 'ink-swatch',
          type: 'button',
          ariaLabel: t('Redigera ', 'Edit ') + position(part),
          onClick: () => {
            board.replace(pixels);
            paint();
            area.scrollIntoView({ block: 'center' });
          },
        },
        designCanvas(pixels),
      );
      view.append(row(recall, tag(position(part)), artist && muted(artist.firstName)));
    }
  }
  return view;
}
