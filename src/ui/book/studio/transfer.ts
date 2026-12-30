import {hasPrint} from '../../../building/facings';
import { collectionFile, readCollection, mergePreview, worldBytes } from '../../../life/studio/transfer';
import { byteLength } from '../../../life/studio/share';
import { costs, maxDesigns } from '../../../life/studio/model';
import { localExtras, readExtras } from '../../device';
import { importWorldFile } from '../../screens/saves';
import { installDialog } from '../../screens/install';
import {
  type Page,
  box,
  btn,
  check,
  grid,
  h,
  heading,
  line,
  money,
  muted,
  panel,
  row,
  strong,
  t,
  tag,
  tr,
} from '../kit';
import { readButton, safeName, writeJson } from './files';
import { miniature } from './board';

export const transfer: Page = {
  id: 'transfer',
  group: 'studio',
  icon: 'swap',
  title: () => t('Byt enhet', 'Switch devices'),
  draw(b) {
    const { s, home, api } = b,
      db = api.content,
      j = s.journal!;
    const extras = localExtras(db);
    const withExtras = check(
      t('Ta med favoritlooks och rumsstilar', 'Include favourite looks and room styles'),
      true,
    );
    const world = btn(
      t('Hämta flyttfil', 'Download transfer file'),
      () => {
        const world = api.exportWorld();
        if (!world) return;
        const data = JSON.parse(world);
        if (withExtras.el.checked && (extras.looks.length || extras.styles.length)) {
          const items = readExtras(db, extras);
          if (!items) {
            b.message(t('Favoriterna ryms inte i filen.', 'The favourites are too large to include.'), true);
            return;
          }
          data.creatorShelves = items;
        }
        const text = JSON.stringify(data);
        if (byteLength(text) > worldBytes) {
          b.message(t('Flyttfilen är större än 25 MB.', 'The transfer file exceeds 25 MB.'), true);
          return;
        }
        void writeJson(b, 'Hearthside-' + safeName(home.name) + '-world.json', text);
      },
      'export',
      true,
    );
    const move = panel(
      heading(t('Hela min värld', 'My entire world'), 'home'),
      row(
        tag(home.name),
        tag(j.districts.length + t(' kvarter', ' neighbourhoods')),
        tag(j.album.length + t(' foton', ' photos')),
      ),
      line(
        t(
          'Alla hushåll, kvarter, foton, släkthistorik och byggbiblioteket följer med. Förvara filen privat.',
          'All households, neighbourhoods, photos, family history and your design library are included. Keep this file private.',
        ),
      ),
      extras.looks.length || extras.styles.length
        ? box(
            withExtras.view,
            muted(
              extras.looks.length +
                t(' favoritlooks', ' favourite looks') +
                ' · ' +
                extras.styles.length +
                t(' rumsstilar', ' room styles'),
            ),
          )
        : null,
      row(
        world,
        btn(
          t('Öppna värld', 'Open world'),
          () => {
            void importWorldFile(b.sh, b.close);
          },
          'import',
        ),
      ),
      muted(
        t(
          'Välj Ladda spel och Importera en värld på den nya enheten. Spara sedan spelet på den enheten. Gör en ny överföring när du byter tillbaka.',
          'On your new device, choose Load Game and Import a world file. Save the game on that device. Transfer again when you switch back.',
        ),
      ),
      btn(t('Spela offline', 'Play offline'), installDialog, 'info'),
    );
    const preview = box();
    const incoming = readButton(b, t('Öppna byggbibliotek', 'Open design library'), worldBytes, (text) => {
      preview.replaceChildren();
      b.message('');
      const read = readCollection(db, text);
      if (!read.ok) {
        b.message(tr(read.reason), true);
        return;
      }
      const q = mergePreview(s, db, read.items);
      if (!q.ok) {
        b.message(tr(q.reason), true);
        return;
      }
      preview.append(
        strong(t('Förhandsgranska', 'Preview')),
        line(
          q.designs.length +
            t(' nya ritningar', ' new designs') +
            ' · ' +
            q.palettes.length +
            t(' nya paletter', ' new palettes') +
            ' · ' +
            q.skipped +
            t(' dubbletter', ' duplicates'),
        ),
      );
      if (!q.designs.length && !q.palettes.length) return;
      if (q.designs[0]) preview.append(miniature(b, q.designs[0], false));
      for (const a of q.designs) preview.append(line(a.name + ' · ' + money(costs(db, a).total)));
      for (const v of q.palettes)
        preview.append(
          row(
            ...[v.wall, v.floor, v.body, v.detail].map((color) =>
              h('span', {
                style: { backgroundColor: color, border: '1px solid #6c3e24', width: '16px', height: '16px' },
              }),
            ),
            line(v.name),
          ),
        );
      preview.append(
        row(
          btn(
            t('Lägg till i biblioteket', 'Add to library'),
            () => {
              b.run(
                { kind: 'mergeLibrary', items: read.items },
                t('Biblioteket är uppdaterat.', 'Library updated.'),
              );
            },
            'plus',
            true,
          ),
          btn(t('Avbryt', 'Cancel'), () => preview.replaceChildren(), 'close'),
        ),
      );
    });
    const save = btn(
      t('Hämta byggbibliotek', 'Download design library'),
      () => {
        const include=j.designs.some(d=>d.objects.some(hasPrint))&&window.confirm(t(
          'Ta med egna bilder? Avbryt för att dela utan bilder.',
          'Include your own pictures? Cancel to share without images.'));
        const r = collectionFile(s, db,include);
        if (!r.ok) {
          b.message(tr(r.reason), true);
          return;
        }
        void writeJson(b, 'Hearthside-library.json', r.text);
      },
      'export',
    );
    save.disabled = !j.designs.length && !j.palettes.length;
    const share = panel(
      heading(t('Bara byggbiblioteket', 'Design library only'), 'book'),
      row(
        tag(j.designs.length + ' / ' + maxDesigns + t(' ritningar', ' designs')),
        tag(j.palettes.length + ' / 36' + t(' paletter', ' palettes')),
      ),
      line(
        t(
          'Flytta hus, rum och paletter till ett annat spel. Dina befintliga skapelser finns kvar. Inga familjer eller bilder ingår.',
          'Bring houses, rooms and palettes into another game. Existing creations stay. No families or photos are included.',
        ),
      ),
      row(save, incoming),
      preview,
      btn(t('Dela en enda ritning', 'Share one design'), () => b.go('share'), 'export'),
    );
    return grid(move, share);
  },
};
