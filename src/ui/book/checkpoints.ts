import { type Book, btn, muted, heading, line, box, panel, t, field, textInput } from './kit';
import { writeJson, readButton } from './studio/files';
import { importWorld } from '../../persistence/exportImport';

type Copy = { id?: number; device: string; at: string; data: string; seed: number; label: string };
async function copies(add: Copy[] = []): Promise<Copy[]> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('hearthside-pixel-checkpoints', 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore('copies', { autoIncrement: true, keyPath: 'id' });
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  return new Promise((resolve, reject) => {
    const tx = db.transaction('copies', 'readwrite'),
      store = tx.objectStore('copies');
    for (const record of add) store.add(record);
    const all = store.getAll();
    all.onsuccess = () => {
      for (const r of all.result.slice(0, -10)) store.delete(r.id);
    };
    tx.oncomplete = () => {
      db.close();
      resolve(all.result.slice(-10).reverse());
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}
export function identify(json: string) {
  const o = JSON.parse(json);
  return typeof o.device === 'string' ? o.device.slice(0, 32) : '–';
}
export function checkpoints(b: Book) {
  const device = textInput(t('Min enhet', 'My device'), 32),
    stage = box();
  const record = (data: string, name: string) => {
    const r = importWorld(data, b.api.content);
    if (!r.ok) throw Error('World');
    const s = r.state;
    return {
      device: name.slice(0, 32),
      at: r.exportedAt?.slice(0, 16).replace('T', ' ') || '–',
      data,
      seed: s.seed,
      label:
        s.households[s.activeHouseholdId].name +
        ' · D' +
        (1 + Math.floor(s.clock.minutes / 1440)) +
        ' · ' +
        Math.floor(s.clock.minutes / 60) +
        ' h',
    };
  };
  const remember = async (...data: string[]) => {
    try {
      const list = await copies(data.map((z, i) => record(z, i ? identify(z) : device.value)));
      stage.replaceChildren();
      for (const r of list) {
        stage.append(
          box(
            line(r.device + ' · ' + r.label),
            muted('#' + r.seed + ' · ' + r.at + ' UTC'),
            btn(t('Öppna kopia', 'Open copy'), async () => {
              if (
                !window.confirm(
                  t('Ersätt den öppna världen med kopian?', 'Replace your open world with this copy?'),
                )
              )
                return;
              const result = await b.api.importWorld(r.data);
              if (result.ok) b.close();
              else b.message(result.reason, true);
            }),
            btn(t('Ladda ner', 'Download'), () => void writeJson(b, 'copy-' + r.id + '.json', r.data)),
          ),
        );
      }
      return true;
    } catch {
      b.message(
        t(
          'Kunde inte spara kopior lokalt. Kontrollera fil och ledigt utrymme.',
          'Could not save local copies. Check file and free space.',
        ),
        true,
      );
      return false;
    }
  };
  const local = () => JSON.stringify({ ...JSON.parse(b.api.exportWorld()!), device: device.value });
  return {
    device,
    remember,
    local,
    el: panel(
      heading(t('Återställningspunkter', 'Restore points'), 'save'),
      field(t('Enhetsnamn', 'Device name'), device),
      muted(
        t(
          'De tio senaste kopiorna finns i den här webbläsaren. Välj en fil från en annan enhet eller en synkad mapp för att spara båda.',
          'This browser keeps ten copies. Choose a file from another device or a synced folder to preserve both versions.',
        ),
      ),
      btn(t('Spara kopia', 'Keep copy'), () => void remember(local())),
      btn(t('Visa kopior', 'Show copies'), () => void remember()),
      btn(t('Exportera till fil', 'Export to file'), () => void writeJson(b, 'world.json', local())),
      readButton(b, t('Behåll båda filerna', 'Keep both files'), 25 * 1024 * 1024, (text) => {
        void remember(local(), text);
      }),
      stage,
    ),
  };
}
