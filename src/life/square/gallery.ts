import { deflate } from '../../persistence/localLink';
import type { ContentDB } from '../../content/types';
import type { HouseholdDraft } from '../../core/drafts';
import { unprinted } from '../../building/facings';
import { importHouseholdTemplate, exportHouseholdTemplate } from '../../characters/creator';
import { checksum } from '../../persistence/json';
import { designFile } from '../studio/share';
import { recoverPlan, type Recovery } from '../studio/replacements';
import { costs } from '../studio/model';
import { parsePack, type Pack } from './studio';

export type Listing = {
  author: string;
  tag: string;
  data: string;
  series?: string;
  edition?: number;
  license?: string;
  group?: string;
  note?: string;
};
export type Edition = Listing & {
  name: string;
  series: string;
  edition: number;
  license: string;
  price: number;
  kind: 'room' | 'house' | 'family' | 'addon';
  archive?: Recovery;
  pack?: Pack;
  family?: HouseholdDraft;
};
export type Collection = { format: 'hearthside-market'; version: 1; items: Listing[] };
const words = (s: unknown, n: number) =>
  typeof s === 'string' && s.length <= n && !/[\x00-\x1f<>|\u202a-\u202e\u2066-\u2069]/.test(s);
export function listing(o: Listing) {
  return (
    !!o &&
    words(o.author, 40) &&
    words(o.tag, 50) &&
    typeof o.data === 'string' &&
    o.data.length > 0 &&
    o.data.length <= 4e6 &&
    (o.series === undefined || (typeof o.series === 'string' && /^[a-zA-Z0-9._-]{1,68}$/.test(o.series))) &&
    (o.edition === undefined || (Number.isSafeInteger(o.edition) && o.edition > 0 && o.edition <= 9999)) &&
    (o.license === undefined || ['use', 'credit', 'remix'].includes(o.license)) &&
    (o.group === undefined || words(o.group, 48)) &&
    (o.note === undefined || words(o.note, 140))
  );
}
export function catalog(text: string): Listing[] | null {
  if (typeof text !== 'string' || text.length > 25 * 1024 * 1024) return null;
  try {
    const a = JSON.parse(text);
    if (
      a?.format === 'hearthside-market' &&
      a.version === 1 &&
      Array.isArray(a.items) &&
      a.items.length <= 100 &&
      a.items.every(listing)
    )
      return a.items;
  } catch {}
  return null;
}
export function collection(items: Listing[]) {
  const data: Collection = { format: 'hearthside-market', version: 1, items: items.map(toListing) };
  if (data.items.length > 100 || !data.items.every(listing)) throw Error('Collection');
  const body = JSON.stringify(data);
  if (new Blob([body]).size > 25 * 1024 * 1024) throw Error('25 MB');
  return body;
}
export function toListing({ author, tag, data, series, edition, license, group, note }: Listing): Listing {
  return { author, tag, data, series, edition, license, group, note };
}
export const seriesId = (kind: string, name: string) =>
  kind + '.' + checksum(name.trim().toLowerCase()).replace(':', '.');
export function edition(db: ContentDB, item: Listing): Edition | undefined {
  if (!listing(item)) return;
  const { data } = item;
  try {
    const raw = JSON.parse(data);
    if (!raw?.format) return;
    let name = '',
      price = 0,
      kind: Edition['kind'],
      archive: Recovery | undefined,
      family: HouseholdDraft | undefined,
      pack: Pack | undefined;
    if (raw.format === 'hearthside-life/household') {
      if (data.length > 500000) return;
      const incoming = importHouseholdTemplate(raw, db);
      if (!incoming.ok || incoming.issues.length) return;
      family = incoming.draft;
      for (const m of family.members) {
        m.bio = '';
        m.careerId = null;
      }
      name = family.name;
      kind = 'family';
    } else if (raw.format === 'hearthside.design') {
      archive = recoverPlan(db, data);
      if (!archive) return;
      name = archive.plan.name;
      price = costs(db, archive.plan).total;
      kind = archive.plan.kind;
    } else if (raw.format === 'hearthside-addon') {
      pack = parsePack(data);
      if (!pack) return;
      name = pack.name;
      price = (pack.cost || 0) * 100;
      kind = 'addon';
    } else return;
    if (!words(name, 52)) return;
    const author = item.author || pack?.author || '';
    const tag = item.tag || pack?.tag || '';
    const series = item.series || seriesId(kind, name);
    return {
      ...toListing(item),
      name,
      kind,
      edition: pack?.revision || item.edition || 1,
      license: pack?.license || item.license || 'use',
      price,
      author,
      tag,
      archive,
      family,
      pack,
      series,
    };
  } catch {
    return;
  }
}
// A gallery export is reconstructed from the approved payload. A web
// save, photos, account identifiers and extra metadata never pass through.
export function forSharing(db: ContentDB, e: Edition): Listing {
  let data = '';
  if (e.pack) data = JSON.stringify(e.pack);
  if (e.family) data = JSON.stringify(JSON.parse(exportHouseholdTemplate(e.family)));
  if (e.archive) {
    const a = e.archive.plan;
    const out = designFile(db, { ...a, objects: a.objects.map(unprinted) });
    if (out.ok) data = out.text;
  }
  if (!data) throw Error('Content');
  return { ...toListing(e), data };
}

export function groups(entries: Edition[]) {
  const all = new Map<string, Edition[]>();
  for (const e of entries) {
    const id = JSON.stringify([e.kind, e.author.toLowerCase(), e.series]);
    if (!all.has(id)) all.set(id, []);
    const versions = all.get(id)!;
    if (!versions.some((v) => v.edition === e.edition && v.data === e.data)) versions.push(e);
  }
  return [...all.values()].map((a) => a.sort((m, n) => n.edition - m.edition));
}
const threadLimit = 65500;
export async function contribution(data: string) {
  if (data.length < threadLimit) return data;
  const raw = new TextEncoder().encode(data);
  if (raw.length > 4_000_000) throw Error('Large');
  const frame = await deflate(raw, true, 49000);
  return 'HLG1Z.' + btoa(String.fromCharCode(...frame));
}
export async function issues(db: ContentDB, items: unknown[]) {
  let budget = 8_000_000;
  const results: Edition[] = [];
  for (const value of items.slice(0, 100)) {
    if (!value || typeof value !== 'object') continue;
    const e = value as {
      user?: { login?: string };
      pull_request?: unknown;
      number?: number;
      body?: string;
      state?: string;
      labels?: { name: string }[];
    };
    if (
      !e.user?.login ||
      !Number.isInteger(e.number) ||
      e.pull_request ||
      typeof e.body !== 'string' ||
      e.body.length > 66000 ||
      e.state !== 'open' ||
      !Array.isArray(e.labels) ||
      !e.labels.some((x) => x?.name === 'gallery')
    )
      continue;
    let body = e.body.match(/HEARTHSIDE-FILE\s*\n([^\n]+)/)?.[1]?.trim();
    if (!body) continue;
    if (body.startsWith('HLG1Z.')) {
      try {
        const bytes = Uint8Array.from(atob(body.slice(6)), (x) => x.charCodeAt(0));
        const raw = await deflate(bytes, false, Math.min(budget, 4_000_000));
        body = new TextDecoder('utf-8', { fatal: true }).decode(raw);
      } catch {
        continue;
      }
    }
    budget -= body.length;
    if (budget < 0) break;
    const shares = catalog(body) ?? [{ data: body, tag: '', author: '' }];
    for (const z of shares) {
      const visible = edition(db, { ...z, author: e.user.login, tag: z.tag || '#' + e.number });
      if (visible) results.push(visible);
    }
  }
  return results;
}
