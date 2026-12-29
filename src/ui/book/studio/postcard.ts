import type { Person } from '../../../core/types';
import type { District } from '../../../life/studio/district';
import { currentOutfit } from '../../../characters/outfits';
import type { Gathering } from '../../../life/quarter';
import { householdPhotos } from '../../../life/album';
import { avatar } from '../../../../pixel/figures.js';
import { displayPhoto, encodePhoto } from '../album';
import { modal } from '../../kit/components';
import { type Book, btn, box, h, line, row, t } from '../kit';

/** A keepsake of the built street at this moment. Draw the original sprites,
 * not the number buttons, and keep the result in the ordinary family album. */
function printCard(b: Book, d: District, party: Gathering, street: HTMLCanvasElement) {
  const c = h('canvas', { attrs: { width: 720, height: 550 } });
  const g = c.getContext('2d')!;
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  const brown = '#5c3032',
    honey = '#e59a49',
    cream = '#fff0c1',
    green = '#245b52',
    mint = '#539572';
  rect(0, 0, 720, 550, brown);
  rect(5, 5, 710, 540, honey);
  rect(9, 9, 702, 532, cream);
  rect(15, 15, 690, 520, green);
  rect(18, 18, 684, 514, cream);
  g.imageSmoothingEnabled = false;
  g.drawImage(street, 20, 64, 680, 390);
  rect(20, 64, 680, 3, brown);
  rect(20, 452, 680, 3, brown);
  rect(20, 455, 680, 4, honey);
  g.textAlign = 'center';
  g.font = '32px Pixel, sans-serif';
  g.fillStyle = green;
  g.fillText(d.name, 360, 51, 418);
  const star = ['...y...', '...y...', '..yyy..', 'yyycyyy', '..yyy..', '...y...', '...y...'];
  for (const x of [51, 83, 115, 605, 637, 669]) {
    const scale = x === 83 || x === 637 ? 4 : 3;
    for (const [j, l] of star.entries())
      for (const [i, ch] of [...l].entries())
        if (ch !== '.') {
          const px = x + (i - 3) * scale,
            py = 38 + (j - 3) * scale;
          rect(px, py + 2, scale, scale, '#ae6530');
          rect(px, py, scale, scale, ch === 'c' ? '#ffeb79' : '#ffb937');
        }
  }
  const guests = [party.host, ...(party.companions ?? []), ...party.attended]
    .map((id) => b.s.people[id])
    .filter((p): p is Person => !!p);
  const step = Math.min(146, 646 / Math.max(1, guests.length));
  for (const [i, p] of guests.entries()) {
    const x = Math.round(360 + (i - (guests.length - 1) / 2) * step);
    const size = Math.round(Math.min(103, step * 1.1));
    const width = Math.round((size * 40) / 56);
    const left = x - Math.floor(width / 2);
    const y = 494;
    rect(left - 3, y - size + 4, width + 6, size + 4, brown);
    rect(left - 6, y - size + 8, width + 12, size - 4, brown);
    rect(left - 3, y - size + 7, width + 6, size - 4, cream);
    rect(left, y - size + 4, width, size + 1, cream);
    rect(left + 1, y - size + 7, width - 2, size - 7, mint);
    g.drawImage(avatar(p.appearance,currentOutfit(p),0,false,false,false,'',p.lifeStage), left, y - size, width, size);
    g.font = '19px Pixel, sans-serif';
    g.fillStyle = brown;
    g.fillText(p.firstName, x, 523, step - 7);
  }
  for (const x of [15, 697])
    for (const y of [15, 527]) {
      rect(x - 2, y - 2, 12, 12, green);
      rect(x + 1, y + 1, 6, 6, '#ffe584');
    }
  return encodePhoto(c);
}

export function postcardButton(b: Book, d: District, party: Gathering | undefined, map: HTMLElement) {
  const photo = householdPhotos(b.s).find((x) => x.sourceId === d.id);
  if (photo) return btn(t('Visa vykort', 'View postcard'), () => displayPhoto(photo), 'camera');
  if (!party) return null;
  return btn(
    t('Gör ett vykort', 'Make a postcard'),
    () => {
      const image = printCard(b, d, party, map.querySelector('canvas')!);
      if (!image) {
        b.message(t('Kunde inte skapa vykortet.', 'Could not create the postcard.'), true);
        return;
      }
      const m = modal({ title: d.name, wide: true });
      const label = t('Vykort från kvarteret', 'Neighbourhood postcard');
      m.body.setAttribute('translate', 'no');
      const save = btn(
        t('Fäst i albumet', 'Pin in album'),
        () => {
          m.close();
          if (!b.run({ kind: 'postcard', districtId: d.id, personId: b.p.id, image }, undefined, false))
            return;
          b.go('quarter', undefined, d.id);
          b.message(t('Vykortet finns i familjealbumet.', 'The postcard is in your family album.'));
        },
        'pin',
        true,
      );
      m.body.append(
        box(
          h('img', { class: 'hb-print large', attrs: { src: image, alt: label } }),
          line(
            t(
              'Dagens kvarter med gästerna från festen. Bilden följer med familjefilen.',
              'The street as it looks today, with your party guests. The image travels with the family file.',
            ),
          ),
          row(save, btn(t('Avbryt', 'Cancel'), m.close, 'close')),
        ),
      );
    },
    'camera',
    true,
  );
}
