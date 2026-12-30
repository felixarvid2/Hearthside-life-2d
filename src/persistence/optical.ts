import { limit, randomId } from './lineage';
import { deflate } from './localLink';
import { checksum } from './json';

// With 315 bytes per image a phone can show a full code, including its
// margin, even at 320 CSS pixels. A repeated loop covers dropped frames.
// A missing image can also be requested by number.
const length = 315,
  maxCount = 4000;
export async function film(text: string) {
  const bytes = new TextEncoder().encode(text);
  if (!bytes.length || bytes.length > limit) throw Error('Size');
  const packed = await deflate(bytes, true, length * maxCount);
  const total = Math.ceil(packed.length / length);
  const prefix = ['HLF1', randomId().slice(0, 16), checksum(text), total].join('.');
  return Array.from(
    { length: total },
    (_, i) =>
      prefix + '.' + i + '.' + btoa(String.fromCharCode(...packed.subarray(i * length, (i + 1) * length))),
  );
}
export function scanner() {
  let expected = '',
    sum = '',
    total = 0;
  const parts = new Map<number, Uint8Array<ArrayBuffer>>();
  let first = 0;
  function read(code: string) {
    if (code.length > 500) return;
    const m = /^(HLF1\.[a-f0-9]{16}\.(\d{1,9}:[a-f0-9]{1,8})\.(\d{1,4}))\.(\d{1,4})\.([a-zA-Z0-9+/=]+)$/.exec(
      code,
    );
    if (!m || (expected && m[1] !== expected)) return;
    const n = +m[3],
      pos = +m[4];
    if (n > maxCount || pos >= n || parts.has(pos)) return;
    let bytes: Uint8Array<ArrayBuffer>;
    try {
      bytes = Uint8Array.from(atob(m[5]), (x) => x.charCodeAt(0));
    } catch {
      return;
    }
    if (!bytes.length || bytes.length > length || (pos < n - 1 && bytes.length !== length)) return;
    expected = m[1];
    sum = m[2];
    total = n;
    parts.set(pos, bytes);
    while (parts.has(first)) first++;
    return { count: parts.size, total, first: first + 1, done: first === total };
  }
  async function finish() {
    if (!total || first !== total) throw Error('Incomplete');
    const raw = await new Blob(Array.from({ length: total }, (_, i) => parts.get(i)!)).arrayBuffer();
    const data = await deflate(new Uint8Array(raw), false, limit);
    const text = new TextDecoder('utf-8', { fatal: true }).decode(data);
    if (checksum(text) !== sum) throw Error('Unreadable');
    return text;
  }
  return { read, finish };
}
