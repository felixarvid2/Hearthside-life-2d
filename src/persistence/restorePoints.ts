import type { Summary } from './lineage';
import { compareCopies } from './lineage';

export type Entry = Summary & { id?: number; pin?: boolean };
export type RestorePoint = Entry & { data: string };
type Change = { add?: RestorePoint[]; pin?: number; remove?: number; keep?: number };
const title = 'hearthside-pixel-checkpoints';
const metadata = (r: RestorePoint) => {
  const { data, ...card } = r;
  return { ...card, bytes: card.bytes ?? new Blob([data]).size };
};
async function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(title, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      const content = db.objectStoreNames.contains('copies')
        ? req.transaction!.objectStore('copies')
        : db.createObjectStore('copies', { autoIncrement: true, keyPath: 'id' });
      const info = db.createObjectStore('list', { keyPath: 'id' });
      // Migrate old copies in place. Never parse ten full worlds at once.
      const scan = content.openCursor();
      scan.onsuccess = () => {
        const cursor = scan.result;
        if (cursor) {
          info.put(metadata(cursor.value));
          cursor.continue();
        }
      };
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(Error('Other tab'));
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}
export async function readPoint(id: number) {
  const db = await open();
  return new Promise<string>((resolve, reject) => {
    const tx = db.transaction('copies');
    const result = tx.objectStore('copies').get(id);
    tx.oncomplete = () => {
      db.close();
      if (!result.result?.data) reject(Error('Missing'));
      else resolve(result.result.data);
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}
export function keepRecent(list: Entry[], limit: number) {
  const seen = new Map<string, number>(),
    purge = new Set<number>();
  for (const e of [...list].sort((a, b) => b.id! - a.id!)) {
    if (e.pin) continue;
    const root = e.mark?.root || 'legacy-' + e.seed;
    const n = (seen.get(root) || 0) + 1;
    seen.set(root, n);
    if (n > limit && e.id) purge.add(e.id);
  }
  return purge;
}
export async function indexCopies(change: Change = {}) {
  const db = await open();
  return new Promise<Entry[]>((resolve, reject) => {
    const tx = db.transaction(['copies', 'list'], 'readwrite');
    const content = tx.objectStore('copies'),
      info = tx.objectStore('list');
    let list: Entry[] = [];
    const request = info.getAll();
    request.onsuccess = () => {
      list = request.result;
      const added = new Set<number>();
      if (change.pin) {
        const c = list.find((m) => m.id === change.pin);
        if (c) {
          c.pin = !c.pin;
          info.put(c);
        }
      }
      if (change.remove && !list.some((e) => e.id === change.remove && e.pin)) {
        content.delete(change.remove);
        info.delete(change.remove);
        list = list.filter((m) => m.id !== change.remove);
      }
      function insert(r: RestorePoint) {
        // Retaining a pair with identical revision IDs still keeps different
        // exports if either the device or the world payload differs.
        const prior = list.find(
          (e) =>
            e.device === r.device &&
            e.bytes === r.bytes &&
            e.at === r.at &&
            compareCopies(e.mark, r.mark) === 'same',
        );
        if (prior?.id) {
          const check = content.get(prior.id);
          check.onsuccess = () => {
            if (check.result?.data === r.data) {
              added.add(prior.id!);
              next();
            } else add(r);
          };
        } else add(r);
      }
      function add(r: RestorePoint) {
        const req = content.add(r);
        req.onsuccess = () => {
          const entry = { ...metadata(r), id: Number(req.result) };
          list.push(entry);
          info.add(entry);
          added.add(entry.id);
          next();
        };
      }
      let cursor = 0;
      function next() {
        if (change.add && cursor < change.add.length) {
          insert(change.add[cursor++]);
          return;
        }
        if (!change.add?.length) return;
        const removals = keepRecent(list, Math.max(10, Math.min(100, change.keep || 30)));
        for (const id of added) removals.delete(id);
        // Protect copies which could still be the local side of a conflict.
        for (const m of list) {
          if (!m.id || !removals.has(m.id)) continue;
          if (
            !change.add.some(
              (a) =>
                a.mark?.root &&
                a.mark.root === m.mark?.root &&
                ['ahead', 'same'].includes(compareCopies(a.mark, m.mark)),
            )
          )
            removals.delete(m.id);
        }
        for (const id of removals) {
          content.delete(id);
          info.delete(id);
        }
        list = list.filter((r) => !removals.has(r.id!));
      }
      next();
    };
    tx.oncomplete = () => {
      db.close();
      resolve(list.sort((a, b) => b.id! - a.id!));
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}
