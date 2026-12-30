import type { Listing } from '../life/square/gallery';
import { listing, toListing } from '../life/square/gallery';

export type Kept = { id: number; item: Listing; when: number; source: string; star: boolean };
type Update = { new?: Listing[]; source?: string; star?: number; forget?: number };

async function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('hearthside-player-collection', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('items', { keyPath: 'id', autoIncrement: true });
    req.onerror = req.onblocked = () => reject(Error('Collection'));
    req.onsuccess = () => {
      req.result.onversionchange = () => req.result.close();
      resolve(req.result);
    };
  });
}
export async function savedOffers(change: Update = {}) {
  const incoming = change.new?.map(toListing) ?? [];
  if (incoming.length > 100 || !incoming.every(listing)) throw Error('Content');
  const db = await open();
  return new Promise<Kept[]>((resolve, reject) => {
    const tx = db.transaction('items', 'readwrite');
    const store = tx.objectStore('items');
    const read = store.getAll();
    let all: Kept[] = [];
    read.onsuccess = () => {
      all = read.result;
      const star = all.find((g) => g.id === change.star);
      if (star) {
        star.star = !star.star;
        store.put(star);
      }
      const old = all.find((g) => g.id === change.forget);
      if (old && !old.star) {
        store.delete(old.id);
        all = all.filter((g) => g !== old);
      }
      const source = (change.source || 'file').slice(0, 72);
      const additions: Omit<Kept, 'id'>[] = [];
      for (const z of incoming) {
        if (
          [...all, ...additions].some(
            (r) => r.source === source && JSON.stringify(r.item) === JSON.stringify(z),
          )
        )
          continue;
        additions.push({ item: z, source, star: false, when: Date.now() });
      }
      if (
        additions.length &&
        (additions.length + all.length > 240 ||
          [...all, ...additions].reduce((n, r) => n + r.item.data.length, 0) > 40 * 1024 * 1024)
      ) {
        tx.abort();
        return;
      }
      for (const r of additions) {
        const add = store.add(r);
        add.onsuccess = () => all.push({ ...r, id: Number(add.result) });
      }
    };
    tx.oncomplete = () => {
      db.close();
      resolve(all.sort((a, b) => b.id - a.id));
    };
    tx.onabort = () => {
      db.close();
      reject(Error('Library full'));
    };
  });
}
