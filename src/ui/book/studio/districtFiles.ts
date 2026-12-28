import type { District } from '../../../life/studio/district';
import { worldBytes } from '../../../life/studio/transfer';
import {
  familyFile,
  layoutFile,
  previewDistrict,
  readDistrict,
} from '../../../life/studio/neighbourhoodFile';
import { importWorldFile } from '../../screens/saves';
import {
  type Book,
  box,
  btn,
  field,
  grid,
  heading,
  line,
  money,
  muted,
  panel,
  row,
  strong,
  t,
  tag,
  textInput,
  tr,
} from '../kit';
import { readButton, safeName, writeJson } from './files';
import { street } from './street';

export function districtFiles(b: Book, d?: District) {
  const { s, api } = b,
    db = api.content,
    j = s.journal!;
  const world = panel(
    heading(t('Med familj och historia', 'With family history'), 'family'),
    line(
      t(
        'Dela en spelbar värld. Alla kvarter, hushåll, foton, klenoder och hälsningar följer med. Ge bara filen till någon som får se allt.',
        'Share a playable world. It includes all neighbourhoods, households, photos, heirlooms and messages. Give it only to someone you trust with everything.',
      ),
    ),
  );
  const layout = panel(
    heading(t('Bara byggnader', 'Buildings only'), 'build'),
    line(
      t(
        'Dela kvarterets namn, hus, möbler och mötesplatser. Mottagaren får ett nytt kvarter utan boende, foton och släkthistoria.',
        'Share the neighbourhood name, homes, furniture and public places. The recipient gets a new neighbourhood without residents, photos or family history.',
      ),
    ),
  );
  if (d) {
    const full = btn(
      t('Hämta med familjen', 'Download with family'),
      () => {
        const file = api.exportWorld();
        if (!file) return;
        const r = familyFile(s, d, file);
        if (!r.ok) {
          b.message(tr(r.reason), true);
          return;
        }
        void writeJson(b, 'Hearthside-' + safeName(d.name) + '-family.json', r.text);
      },
      'export',
      true,
    );
    const empty = btn(
      t('Hämta utan boende', 'Download without residents'),
      () => {
        const r = layoutFile(s, db, d);
        if (!r.ok) {
          b.message(tr(r.reason), true);
          return;
        }
        void writeJson(b, 'Hearthside-' + safeName(d.name) + '-neighbourhood.json', r.text);
      },
      'export',
    );
    full.disabled = empty.disabled = !d.plots.some(Boolean);
    const plots = d.plots.filter(Boolean);
    const homes = plots.filter((id) => b.s.lots[id!]!.kind === 'residential').length;
    world.append(
      strong(d.name + ' · ' + b.home.name),
      row(
        tag(t('Kvarter', 'Neighbourhoods') + ' · ' + j.districts.length),
        tag(t('Foton', 'Photos') + ' · ' + j.album.length),
        tag(t('Klenoder', 'Heirlooms') + ' · ' + j.heirlooms.length),
        tag(t('Hälsningar', 'Messages') + ' · ' + j.letters.length),
      ),
      full,
    );
    layout.append(
      strong(d.name + ' · ' + plots.length + ' / 9'),
      row(
        tag(t('Bostäder', 'Homes') + ' · ' + homes),
        tag(t('Mötesplatser', 'Public places') + ' · ' + (plots.length - homes)),
      ),
      muted(
        t(
          'Kontrollera namnen på kvarteret och byggnaderna innan du delar.',
          'Check your neighbourhood and building names before sharing.',
        ),
      ),
      empty,
    );
  }
  world.append(
    muted(
      t(
        'Öppna filen under Ladda spel. Den gröna boken öppnas på det delade kvarteret.',
        'Open the file under Load Game. The green book will open on the shared neighbourhood.',
      ),
    ),
    btn(
      t('Öppna med familj', 'Open with family'),
      () => {
        void importWorldFile(b.sh, b.close);
      },
      'import',
    ),
  );
  const review = box();
  const file = readButton(b, t('Öppna utan boende', 'Open without residents'), worldBytes, (text) => {
    b.message('');
    review.replaceChildren();
    const r = readDistrict(db, text);
    if (!r.ok) {
      b.message(tr(r.reason), true);
      return;
    }
    const q = previewDistrict(s, db, r.layout);
    if (!q.ok) {
      b.message(tr(q.reason), true);
      return;
    }
    const input = textInput(r.layout.name, 32);
    review.append(street(b, q.district, q.world), field(t('Kvarterets namn', 'Neighbourhood name'), input));
    for (const [n, id] of q.district.plots.entries())
      if (id) {
        const l = q.world.lots[id]!;
        review.append(
          line(
            n +
              1 +
              ' · ' +
              l.name +
              (l.price ? ' · ' + money(l.price) : l.rent ? ' · ' + money(l.rent) + t('/vecka', '/week') : ''),
          ),
        );
      }
    review.append(
      muted(
        t(
          'Kvarteret läggs till i din värld. Inga familjer flyttas och inget dras från hushållet.',
          'Adds a neighbourhood to your world. Nobody moves and your household pays nothing.',
        ),
      ),
      row(
        btn(
          t('Lägg till kvarter', 'Add neighbourhood'),
          () => {
            if (!b.run({ kind: 'settle', layout: { ...r.layout, name: input.value } }, undefined, false))
              return;
            b.go('quarter', undefined, j.districts.at(-1)!.id);
            b.message(t('Kvarteret är inflyttningsklart.', 'The neighbourhood is ready for residents.'));
          },
          'plus',
          true,
        ),
        btn(t('Avbryt', 'Cancel'), () => review.replaceChildren(), 'close'),
      ),
    );
  });
  layout.append(
    muted(
      t(
        'Öppna den här filtypen här i familjeboken i ett pågående spel.',
        'Open this type of file here in the household book of any running game.',
      ),
    ),
    file,
    review,
  );
  return grid(world, layout);
}
