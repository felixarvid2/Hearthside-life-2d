import {unprinted} from '../../building/facings';
import type { ContentDB } from '../../content/types';
import type { WorldState } from '../../core/types';
import { newId } from '../../core/ids';
import { fail, ok, type LifeContext } from '../shared';
import { type Blueprint, maxDesigns } from './model';
import { type Scheme, schemeValid } from './palettes';
import { byteLength, cleanPlan } from './share';

export interface Collection {
  designs: Blueprint[];
  palettes: Scheme[];
}
export type CollectionCommand = { kind: 'mergeLibrary'; items: Collection };
export const worldBytes = 25 * 1024 * 1024;
const format = 'hearthside.library';
const invalid = 'Choose a Hearthside design library.';
const full = 'There is not enough room for every new item. Remove designs or palettes first.';
const sizeError = 'This collection exceeds 25 MB.';
const palette = ({ name, wall, floor, body, detail, wallPattern, floorPattern }: Scheme): Scheme => ({
  name: name.trim(),
  wall,
  floor,
  body,
  detail,
  wallPattern,
  floorPattern,
});
function clean(db: ContentDB, v: Collection) {
  try {
    if (
      !v ||
      !Array.isArray(v.designs) ||
      !Array.isArray(v.palettes) ||
      v.designs.length > maxDesigns ||
      v.palettes.length > 36 ||
      !v.palettes.every(schemeValid)
    )
      return fail(invalid);
    const items: Collection = { designs: [], palettes: v.palettes.map(palette) };
    for (const a of v.designs) {
      const plan = cleanPlan(db, a);
      if (!plan) return fail(invalid);
      items.designs.push(plan);
    }
    return { ok: true as const, items };
  } catch {
    return fail(invalid);
  }
}
export function collectionFile(s: WorldState, db: ContentDB, pictures=false) {
  const r = clean(db, s.journal!);
  if (!r.ok) return r;
  if(!pictures)for(const d of r.items.designs)d.objects=d.objects.map(unprinted);
  const text = JSON.stringify({ format, version: 1, ...r.items });
  return byteLength(text) > worldBytes ? fail(sizeError) : { ok: true as const, text };
}
export function readCollection(db: ContentDB, text: string) {
  if (typeof text !== 'string') return fail(invalid);
  if (text.length > worldBytes || byteLength(text) > worldBytes) return fail(sizeError);
  try {
    const data = JSON.parse(text.replace(/^\uFEFF/, ''));
    return data?.format === format && data.version === 1 ? clean(db, data) : fail(invalid);
  } catch {
    return fail(invalid);
  }
}

/** Add only new items. Ignore save-local IDs. Two different designs with the same
 * name are retained; repeating the transfer must not grow the library. */
function additions<T>(existing: T[], source: T[]) {
  const seen = new Set(existing.map((v) => JSON.stringify(v)));
  return source.filter((v) => {
    const key = JSON.stringify(v);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
export function mergePreview(s: WorldState, db: ContentDB, items: Collection) {
  const incoming = clean(db, items);
  if (!incoming.ok) return incoming;
  const local = clean(db, s.journal!);
  if (!local.ok) return local;
  const designs = additions(local.items.designs, incoming.items.designs);
  const palettes = additions(local.items.palettes, incoming.items.palettes);
  if (
    local.items.designs.length + designs.length > maxDesigns ||
    local.items.palettes.length + palettes.length > 36
  )
    return fail(full);
  const skipped = items.designs.length + items.palettes.length - designs.length - palettes.length;
  return { ok: true as const, designs, palettes, skipped };
}
export function mergeLibrary(c: LifeContext, a: CollectionCommand) {
  const result = mergePreview(c.s, c.db, a.items);
  if (!result.ok) return result;
  const j = c.s.journal!;
  const id = <T>(v: T) => ({ ...v, id: newId(c.s, 'plan') });
  j.designs.unshift(...result.designs.map(id));
  j.palettes.unshift(...result.palettes.map(id));
  return ok;
}
