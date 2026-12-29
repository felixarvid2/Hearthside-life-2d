import type { Person } from '../../core/types';
import { avatar } from '../../../pixel/figures.js';
import { currentOutfit } from '../../characters/outfits';
import { familyMoments, householdPhotos, PHOTO_BYTES, PHOTO_LIMIT, type Photo } from '../../life/album';
import { confirmDialog, modal, promptDialog } from '../kit/components';
import {
  type Book,
  type Page,
  box,
  btn,
  dateTime,
  field,
  grid,
  h,
  heading,
  line,
  muted,
  panel,
  row,
  select,
  small,
  strong,
  t,
  tag,
  textInput,
  tr,
} from './kit';

export function capture(people: Person[], portrait: boolean) {
  const view = document.querySelector<HTMLCanvasElement>('#game-canvas');
  if (!view || !view.width) return '';
  const c = h('canvas'),
    g = c.getContext('2d')!;
  const scale = Math.min(1, 640 / Math.max(view.width, view.height));
  c.width = portrait ? 540 : Math.round(view.width * scale);
  c.height = portrait ? 300 : Math.round(view.height * scale);
  if (portrait) {
    // A group print uses the current home as backdrop and each member's real clothes and hair.
    const z = Math.max(c.width / view.width, c.height / view.height);
    g.drawImage(
      view,
      (c.width - view.width * z) / 2,
      (c.height - view.height * z) / 2,
      view.width * z,
      view.height * z,
    );
    g.fillStyle = 'rgba(71,38,47,.30)';
    g.fillRect(0, 0, c.width, c.height);
    const sorted = [...people].sort((a, b) => a.firstName.localeCompare(b.firstName));
    const dx = Math.min(135, 500 / sorted.length);
    g.imageSmoothingEnabled = false;
    for (const [i, p] of sorted.entries()) {
      const x = Math.round(c.width / 2 + (i - (sorted.length - 1) / 2) * dx);
      const y = 256 + (i % 2 === 0 ? 0 : 10);
      const size = Math.round(
        Math.min(218, dx * 1.76) *
          { baby: 0.48, toddler: 0.62, child: 0.76, teen: 0.92, youngAdult: 1, adult: 1, elder: 0.96 }[
            p.lifeStage
          ],
      );
      g.fillStyle = '#452d3a80';
      g.beginPath();
      g.ellipse(x, y - 6, dx * 0.42, 9, 0, 0, 2 * Math.PI);
      g.fill();
      g.drawImage(
        avatar(p.appearance,currentOutfit(p),0,false,false,false,'',p.lifeStage),
        Math.round(x - (size * 20) / 56),
        y - size,
        Math.round((size * 40) / 56),
        size,
      );
    }
  } else g.drawImage(view, 0, 0, c.width, c.height);
  return encodePhoto(c);
}
export function encodePhoto(c: HTMLCanvasElement) {
  for (const [format, q] of [
    ['image/webp', 0.94],
    ['image/webp', 0.82],
    ['image/jpeg', 0.84],
    ['image/jpeg', 0.65],
  ] as const) {
    const encoded = c.toDataURL(format, q);
    if (encoded.length <= PHOTO_BYTES && encoded.length > 30) return encoded;
  }
  return '';
}
export function displayPhoto(photo: Photo) {
  const m = modal({ title: photo.name, wide: true });
  m.body.setAttribute('translate', 'no');
  m.body.append(
    box(
      h('img', { class: 'hb-print large', attrs: { src: photo.image, alt: photo.caption || photo.memory } }),
      strong(photo.caption),
      line(tr(photo.memory)),
      muted(t('Dag ', 'Day ') + (Math.floor(photo.when / 1440) + 1) + ' · ' + dateTime(photo.when)),
    ),
  );
}
export function photoCard(b: Book, x: Photo) {
  const edit = async () => {
    const caption = await promptDialog({
      title: t('Ändra bildtext', 'Edit caption'),
      label: t('Bildtext', 'Caption'),
      maxLength: 140,
      value: x.caption,
      confirm: t('Spara', 'Save'),
    });
    if (caption !== null) b.run({ kind: 'caption', id: x.id, caption });
  };
  const remove = async () => {
    if (
      await confirmDialog({
        title: t('Ta bort fotot?', 'Delete photo?'),
        text: x.caption || x.memory,
        confirm: t('Ta bort', 'Delete'),
        danger: true,
      })
    )
      b.run({ kind: 'deletePhoto', id: x.id }, t('Fotot har tagits bort.', 'Photo deleted.'));
  };
  return panel(
    h(
      'button',
      {
        class: 'hb-print-button',
        type: 'button',
        onClick: () => displayPhoto(x),
        ariaLabel: t('Visa bild', 'View photo'),
      },
      h('img', { class: 'hb-print', attrs: { src: x.image, alt: x.caption || x.memory, loading: 'lazy' } }),
    ),
    row(strong(x.name), x.pinned && tag(t('Fäst', 'Pinned'))),
    line(x.caption),
    muted(tr(x.memory)),
    muted(t('Dag ', 'Day ') + (1 + Math.floor(x.when / 1440)) + ' · ' + dateTime(x.when)),
    row(
      btn(
        x.pinned ? t('Lossa', 'Unpin') : t('Fäst', 'Pin'),
        () => b.run({ kind: 'pinPhoto', id: x.id }),
        'pin',
      ),
      btn(t('Ändra', 'Edit'), edit, 'tag'),
      small(t('Radera', 'Delete'), 'trash', remove),
    ),
  );
}
export const album: Page = {
  id: 'album',
  group: 'family',
  icon: 'camera',
  title: () => t('Familjealbum', 'Family album'),
  draw(b) {
    const choices = familyMoments(b.s, b.p);
    const event = select(
      choices.map((m) => [
        m.id,
        m.id === 'now' ? t('Här och nu', 'Here and now') : dateTime(m.at) + ' · ' + tr(m.text),
      ]),
      b.focus,
    );
    const memory = muted('');
    event.onchange = () => {
      memory.textContent = tr(choices.find((x) => x.id === event.value)!.text);
    };
    const text = textInput('', 140);
    const preview = h('img', { class: 'hb-print', attrs: { alt: t('Förhandsvisning', 'Preview') } });
    let image = '';
    const print = () =>
      b.run(
        { kind: 'photo', personId: b.p.id, caption: text.value, sourceId: event.value, image },
        t('Bilden finns i albumet.', 'Photo added to album.'),
      );
    const add = btn(t('Spara i albumet', 'Add to album'), print, 'save', true);
    function shoot(group: boolean) {
      image = capture(b.people, group);
      if (image) preview.src = image;
      else b.message(t('Det gick inte att ta bilden.', 'Could not capture photo.'), true);
      add.disabled = !image;
    }
    shoot(true);
    memory.textContent = tr(choices.find((x) => x.id === event.value)?.text ?? choices[0]!.text);
    const photos = householdPhotos(b.s);
    const saved = grid(...photos.map((x) => photoCard(b, x)));
    return box(
      panel(
        grid(
          box(
            preview,
            row(
              btn(t('Porträtt', 'Portrait'), () => shoot(true), 'people'),
              btn(t('Spelvy', 'Scene'), () => shoot(false), 'camera'),
            ),
          ),
          box(
            field(t('Minne för ', 'Memory for ') + b.p.firstName, event),
            memory,
            field(t('Bildtext', 'Caption'), text),
            add,
          ),
        ),
      ),
      row(
        heading(t('Våra foton', 'Our photos'), 'book'),
        tag(b.s.journal!.album.length + ' / ' + PHOTO_LIMIT + t(' i världen', ' in world')),
      ),
      !photos.length &&
        muted(
          t(
            'Välj ett minne och spara första bilden. Både fotot och texten följer med i sparfilen.',
            'Choose a memory to add your first photo. Images and captions travel with the save.',
          ),
        ),
      saved,
    );
  },
};
