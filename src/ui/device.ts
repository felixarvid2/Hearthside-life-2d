import type { ContentDB } from '../content/types';
import type { FinishRef } from '../core/types';
import { type Look, haircut, validLook, readLooks, saveLooks } from '../life/looks';
import { validStyle, type RoomStyle } from './build/roomStyleModel';
import { validFinish } from '../life/studio/model';
import { byteLength } from '../life/studio/share';

const key = 'hearthside-pixel.room-styles.v1';
export type StyleEntry = { name: string; style: RoomStyle };
export interface Extras {
  version: 1;
  looks: Look[];
  styles: StyleEntry[];
}
function styleEntry(db: ContentDB, { name, style }: StyleEntry): StyleEntry {
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    name.length > 30 ||
    !validStyle(db, style) ||
    (style.wall && !validFinish(db, style.wall, true)) ||
    (style.floor && !validFinish(db, style.floor))
  )
    throw new Error('Invalid room style');
  const surface = (v: FinishRef | null) =>
    v ? { designId: v.designId, paletteId: v.paletteId, tint: v.tint, pattern: v.pattern } : null;
  const { height, wall, floor, doorDef, doorSide, windowDef, windowSide } = style;
  return {
    name,
    style: { height, wall: surface(wall), floor: surface(floor), doorDef, doorSide, windowDef, windowSide },
  };
}
function lookEntry(db: ContentDB, v: Look): Look {
  if (
    !validLook(v, db) ||
    typeof v.outfit.name !== 'string' ||
    typeof v.outfit.id !== 'string' ||
    typeof v.hair.styleId !== 'string'
  )
    throw new Error('Invalid outfit');
  const { name, category, hair, outfit: o } = v;
  const layers = Object.fromEntries(
    Object.entries(o.layers).map(([k, { garmentId, pattern, color, patternColor }]) => [
      k,
      { garmentId, pattern, color, patternColor },
    ]),
  );
  return {
    name,
    category,
    hair: haircut(hair),
    outfit: {
      id: o.id,
      name: o.name,
      layers,
      accessories: o.accessories.map(({ accessoryId, color }) => ({ accessoryId, color })),
    },
  };
}
/** Only the two creator shelves are portable. Language, preferences, in-progress
 * games on this device and browser storage keys never come from the file. */
export function localExtras(db: ContentDB): Extras {
  const styles: StyleEntry[] = [],
    looks: Look[] = [];
  for (const a of readLooks(db))
    try {
      looks.push(lookEntry(db, a));
    } catch {
      /* Skip a retired catalogue item. */
    }
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(data))
      for (const a of data)
        try {
          styles.push(styleEntry(db, a));
        } catch {
          /* Unavailable on this device. */
        }
  } catch {
    /* Local storage may be disabled. */
  }
  return { version: 1, looks, styles };
}
export function readExtras(db: ContentDB, raw: Extras): Extras | null {
  try {
    if (
      raw?.version !== 1 ||
      !Array.isArray(raw.styles) ||
      !Array.isArray(raw.looks) ||
      raw.looks.length > 40 ||
      raw.styles.length > 2000 ||
      byteLength(JSON.stringify(raw)) > 2 * 1024 * 1024
    )
      return null;
    return {
      version: 1,
      styles: raw.styles.map((a) => styleEntry(db, a)),
      looks: raw.looks.map((a) => lookEntry(db, a)),
    };
  } catch {
    return null;
  }
}
function merge<T extends { name: string }>(existing: T[], source: T[], max: number) {
  const result = [...existing],
    names = new Set(existing.map((a) => a.name)),
    seen = new Set(existing.map((a) => JSON.stringify(a)));
  for (const entry of source) {
    const value = { ...entry };
    let n = 1;
    while (names.has(value.name) && !seen.has(JSON.stringify(value))) {
      const suffix = ' (' + ++n + ')';
      value.name = entry.name.slice(0, max - suffix.length) + suffix;
    }
    if (names.has(value.name)) continue;
    seen.add(JSON.stringify(value));
    names.add(value.name);
    result.push(value);
  }
  return result;
}
export function receiveExtras(db: ContentDB, extra: Extras) {
  const local = localExtras(db);
  const styles = merge(local.styles, extra.styles, 30);
  const looks = merge(local.looks, extra.looks, 32);
  if (looks.length > 40) return false;
  try {
    const old = localStorage.getItem(key);
    if (styles.length > local.styles.length) localStorage.setItem(key, JSON.stringify(styles));
    if (looks.length > local.looks.length && !saveLooks(looks)) {
      if (old === null) localStorage.removeItem(key);
      else localStorage.setItem(key, old);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
