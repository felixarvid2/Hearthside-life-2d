import type { GameAPI } from '../../game/api';
import type { PlacedObject, WorldState } from '../../core/types';
import { copyLayers, type Facing } from '../../building/facings';
import { modal, toast } from '../kit/components';
import { h, btn, t, tr, row, field } from '../book/kit';

const clipboard = new WeakMap<WorldState, Facing>();
const partOf = (n: number) => (n > 0 && n !== 255 ? (n - 1) >> 3 : -1);
export function printMenu(api: GameAPI, o: PlacedObject) {
  const sample = api.thumbnails.material,
    s = api.state()!;
  if (!sample || !s) return;
  let angle = o.rot as number;
  const changes = copyLayers(o.facings ?? []);
  const initial = sample(o, changes, angle);
  if (!initial?.inks.length) return;
  const counts = initial.inks.map(() => 0);
  for (const p of initial.parts) if (partOf(p) >= 0) counts[partOf(p)]++;
  let part = changes[0]?.part ?? counts.indexOf(Math.max(...counts));
  if (!initial.inks[part]) part = 0;
  const m = modal({ title: t('Mönster & material', 'Pattern & material') });
  m.el.classList.add('site-dialog', 'hl-mat');
  m.body.setAttribute('translate', 'no');
  const holder = h('div', { class: 'mat-object' }),
    chips = h('div', { class: 'mat-parts' });
  const ink = h('input', { type: 'color', ariaLabel: t('Färg', 'Colour') });
  const cm = h('input', { type: 'range', attrs: { min: 10, max: 450, step: 5 } }),
    width = h('output');
  const mirror = h('input', { type: 'checkbox' }),
    reverse = h('input', { type: 'checkbox' });
  const files = h('input', { type: 'file', attrs: { accept: 'image/png,image/jpeg,image/webp' } });
  const print = h('canvas', { attrs: { width: 12, height: 12 } }),
    ctx = print.getContext('2d')!;
  const paste = btn(t('Klistra in', 'Paste'), () => {
    const layer = clipboard.get(s);
    if (layer) {
      put({ ...layer, part });
      update();
    }
  });
  const copy = btn(t('Kopiera', 'Copy'), () => {
    clipboard.set(s, { ...current() });
    paste.disabled = false;
    toast(t('Material kopierat', 'Material copied'), 'success', 1200);
  });
  const apply = btn(
    t('Spara', 'Save'),
    () => {
      const result = api.manage({ kind: 'facing', id: o.id, layers: changes });
      if (!result.ok) {
        toast(tr(result.reason), 'error');
        return;
      }
      m.close();
    },
    'check',
    true,
  );
  const reset = btn(t('Återställ del', 'Reset part'), () => {
    const at = changes.findIndex((f) => f.part === part);
    if (at >= 0) changes.splice(at, 1);
    update();
  });
  const label = h('span');
  const keep = initial.inks.map((_, i) => {
    const b = h('button', { type: 'button', class: 'mat-part', ariaLabel: t('Del ', 'Part ') + (i + 1) });
    b.onclick = () => {
      part = i;
      update();
    };
    return b;
  });
  chips.append(...keep);
  function current(): Facing {
    return changes.find((f) => f.part === part) ?? { part, ink: initial!.inks[part], cm: 65 };
  }
  function put(next: Facing) {
    next.zone = initial!.regions[part];
    const i = changes.findIndex((f) => f.part === part);
    if (i < 0) changes.push(next);
    else changes[i] = next;
  }
  function preview() {
    const data = sample!(o, changes, angle);
    if (!data) return;
    const { image, parts } = data;
    const canvas = h('canvas', { attrs: { width: image.width, height: image.height } });
    const g = canvas.getContext('2d')!;
    g.drawImage(image, 0, 0);
    canvas.style.width =
      Math.max(1, Math.floor(Math.min(230 / image.width, 148 / image.height))) * image.width + 'px';
    canvas.onclick = (e) => {
      const r = canvas.getBoundingClientRect();
      const p = partOf(
        parts[
          Math.floor(((e.clientY - r.top) * image.height) / r.height) * image.width +
            Math.floor(((e.clientX - r.left) * image.width) / r.width)
        ],
      );
      if (p < 0 || !keep[p]) return;
      part = p;
      update();
    };
    holder.replaceChildren(canvas);
    const item = current();
    print.hidden = !item.pixels;
    if (item.pixels)
      for (let i = 0; i < 144; i++) {
        ctx.fillStyle = '#' + item.pixels.slice(i * 6, i * 6 + 6);
        ctx.fillRect(i % 12, Math.floor(i / 12), 1, 1);
      }
    label.textContent = t('Del ', 'Part ') + (part + 1);
    width.textContent = item.cm + ' cm';
    cm.disabled = reverse.disabled = !item.pixels;
    for (const [i, b] of keep.entries()) {
      const sw = changes.find((f) => f.part === i);
      b.style.backgroundColor = sw?.ink || initial!.inks[i];
      b.setAttribute('aria-pressed', String(i === part));
      b.textContent = sw?.pixels ? '✿' : '';
    }
    reset.disabled = !changes.some((f) => f.part === part);
  }
  function update() {
    const a = current();
    ink.value = a.ink;
    cm.value = String(a.cm);
    reverse.checked = !!a.reverse;
    mirror.checked = !!a.mirror;
    paste.disabled = !clipboard.has(s);
    files.value = '';
    preview();
  }
  ink.oninput = () => {
    put({ ...current(), ink: ink.value, pixels: undefined });
    preview();
  };
  cm.oninput = () => {
    put({ ...current(), cm: +cm.value });
    preview();
  };
  mirror.onchange = () => {
    put({ ...current(), mirror: mirror.checked });
    preview();
  };
  reverse.onchange = () => {
    put({ ...current(), reverse: reverse.checked });
    preview();
  };
  files.onchange = async () => {
    const file = files.files?.[0],
      target = part;
    if (!file) return;
    files.value = '';
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 8000000)
      return toast(t('Välj PNG, JPG eller WebP under 8 MB', 'Choose PNG, JPG or WebP under 8 MB'), 'error');
    try {
      const image = await createImageBitmap(file);
      if (target !== part || !m.body.isConnected) {
        image.close();
        return;
      }
      ctx.fillStyle = '#ffe8cc';
      ctx.fillRect(0, 0, 12, 12);
      const d = Math.min(image.width, image.height);
      ctx.drawImage(image, (image.width - d) / 2, (image.height - d) / 2, d, d, 0, 0, 12, 12);
      image.close();
      const data = ctx.getImageData(0, 0, 12, 12).data;
      const hex = (v: number) => Math.round(v).toString(16).padStart(2, '0');
      const pixels = Array.from(data)
        .filter((_, j) => j % 4 !== 3)
        .map(hex)
        .join('');
      const average = [0, 1, 2]
        .map((n) => hex(data.reduce((sum, c, i) => sum + (i % 4 === n ? c : 0), 0) / 144))
        .join('');
      put({ ...current(), ink: '#' + average, pixels });
      update();
    } catch {
      toast(t('Kunde inte läsa bilden', 'Could not read the image'), 'error');
    }
  };
  const file = btn(t('Egen bild', 'Your image'), () => files.click(), 'camera');
  files.hidden = true;
  const turn = (d: number) => {
    angle = (angle + d + 4) % 4;
    preview();
  };
  const texture = h('div', { class: 'mat-controls' }, label, ink, file, files, print);
  m.body.append(
    h(
      'div',
      { class: 'mat-tray' },
      btn('↶', () => turn(-1)),
      holder,
      btn('↷', () => turn(1)),
    ),
    h('span', { class: 'mat-tip', text: t('Tryck på en del av möbeln', 'Tap a part of the furniture') }),
    chips,
    texture,
    h('label', { class: 'mat-controls' }, t('Mönster', 'Pattern'), cm, width),
    row(field(t('Vänd mönster', 'Flip print'), reverse), field(t('Spegla del', 'Mirror part'), mirror)),
    row(copy, paste),
    row(reset, apply),
  );
  update();
}
