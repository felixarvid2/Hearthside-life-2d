import {hasPrint,unprinted} from '../../../building/facings';
import type { Blueprint, Design } from '../../../life/studio/model';
import { designFile } from '../../../life/studio/share';
import { saveTextFile } from '../../kit/saveFile';
import { type Book, btn, h, t, tr } from '../kit';

export const safeName = (name: string) =>
  name
    .trim()
    .replace(/[^a-zA-Z0-9äöåÄÖÅ_-]+/g, '-')
    .slice(0, 45);
export async function writeJson(b: Book, name: string, text: string) {
  try {
    if (await saveTextFile(name, text)) b.message(t('Filen har sparats.', 'File saved.'));
  } catch {
    b.message(
      t(
        'Filen kunde inte sparas. Kontrollera ledigt utrymme.',
        'Could not save your file. Check available space.',
      ),
      true,
    );
  }
}

export function readButton(b: Book, title: string, max: number, show: (text: string) => void) {
  const file = h('input', { type: 'file', attrs: { accept: '.json,application/json', hidden: true } });
  const open = btn(
    title,
    () => {
      file.value = '';
      file.click();
    },
    'import',
  );
  file.onchange = async () => {
    const selected = file.files?.[0];
    file.value = '';
    if (!selected) return;
    if (selected.size > max) {
      b.message(t('För stor fil. Max ', 'File too large. Limit ') + max / 1024 / 1024 + ' MB.', true);
      return;
    }
    open.disabled = true;
    try {
      const text = await selected.text();
      if (open.isConnected && b.api.state() === b.s) show(text);
    } catch {
      b.message(t('Kunde inte läsa filen.', 'Unable to open the file.'), true);
    } finally {
      open.disabled = false;
    }
  };
  return h('div', { class: 'hb-read' }, file, open);
}
export function exportDesign(b: Book, a: Blueprint) {
  return btn(
    t('Exportera ritning', 'Export design'),
    () => {
      const include=!a.objects.some(hasPrint)||window.confirm(t('Ta med egna bilder på möbler, tavlor och mattor? Avbryt för att dela utan bilder.','Include personal pictures on furniture, art and rugs? Cancel to share without images.'))
      const r = designFile(b.api.content, include?a:{...a,objects:a.objects.map(unprinted)});
      if (!r.ok) {
        b.message(tr(r.reason), true);
        return;
      }
      void writeJson(b, 'Hearthside-' + a.kind + '-' + safeName(a.name) + '.json', r.text);
    },
    'export',
  );
}
export function shareLink(b: Book, a?: Design) {
  return btn(t('Dela skapelser', 'Share creations'), () => b.go('share', undefined, a?.id), 'export');
}
