import type { WorldState } from '../core/types';
import type { ContentDB } from '../content/types';
import { formatClock } from '../core/clock';
import { checksum } from './json';
import { importWorld } from './exportImport';

// A seed describes content, not ownership. Two new versions of the same
// starter family need different roots. Only revisions actually exchanged
// (file, checkpoint or direct connection) are part of the ancestry.
export type Mark = { root: string; id: string; parents: string[]; snapshot: string };
export type Summary = {
  device: string;
  at: string;
  seed: number;
  label: string;
  bytes: number;
  mark?: Mark;
  members: number;
  lots: number;
  ticks: number;
  name: string;
};
export type Comparison = 'unknown' | 'different' | 'same' | 'ahead' | 'behind' | 'conflict';
export const limit = 25 * 1024 * 1024;
export const deviceName = (name: unknown) =>
  typeof name === 'string'
    ? name
        .replace(/[<>\x00-\x1f]/g, '')
        .trim()
        .slice(0, 32) || '–'
    : '–';
export function randomId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, '0')).join(
    '',
  );
}
const ID = (s: string) => typeof s === 'string' && /^[a-f0-9]{32}$/.test(s);
export function validMark(m?: Mark): m is Mark {
  return (
    !!m &&
    ID(m.id) &&
    ID(m.root) &&
    Array.isArray(m.parents) &&
    m.parents.length <= 64 &&
    m.parents.every(ID) &&
    !m.parents.includes(m.id) &&
    new Set(m.parents).size === m.parents.length &&
    typeof m.snapshot === 'string' &&
    /^\d{1,9}:[a-f0-9]{1,8}$/.test(m.snapshot)
  );
}
export function compareCopies(a?: Mark, b?: Mark): Comparison {
  if (!validMark(a) || !validMark(b)) return 'unknown';
  if (a.root !== b.root) return 'different';
  if (a.id === b.id && a.snapshot === b.snapshot) return 'same';
  const child = a.parents.includes(b.id),
    parent = b.parents.includes(a.id);
  return child !== parent ? (child ? 'ahead' : 'behind') : 'conflict';
}
export function branch(state: WorldState, data: string, device: string) {
  const raw = JSON.parse(data);
  const world = raw.world;
  const parent = validMark(world.originCopy) ? (world.originCopy as Mark) : undefined;
  delete world.originCopy;
  // This is a local change detector, never proof that an imported file is trusted.
  const snapshot = checksum(JSON.stringify(world));
  const mark: Mark =
    parent?.snapshot === snapshot
      ? parent
      : {
          root: parent?.root || randomId(),
          id: randomId(),
          parents: parent ? [parent.id, ...parent.parents].slice(0, 64) : [],
          snapshot,
        };
  const next = JSON.stringify({ ...raw, device: deviceName(device), world: { ...world, originCopy: mark } });
  if (new Blob([next]).size > limit) throw Error('25 MB');
  state.originCopy = mark;
  return next;
}
export function describe(text: string, db: ContentDB): Summary {
  const bytes = new Blob([text]).size;
  if (bytes > limit) throw Error('25 MB');
  const checked = importWorld(text, db);
  if (!checked.ok) throw Error('World');
  const s = checked.state,
    raw = JSON.parse(text);
  const hh = s.households[s.activeHouseholdId];
  if (!hh || !Number.isFinite(s.clock.minutes)) throw Error('World');
  const at =
    typeof checked.exportedAt === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(checked.exportedAt)
      ? checked.exportedAt.slice(0, 16).replace('T', ' ')
      : '–';
  const label =
    hh.name.slice(0, 52) +
    ' · D' +
    (1 + Math.floor(s.clock.minutes / 1440)) +
    ' · ' +
    formatClock(s.clock.minutes);
  const mark = validMark(s.originCopy) ? s.originCopy : undefined;
  return {
    bytes,
    device: deviceName(raw.device),
    label,
    seed: s.seed,
    at,
    mark,
    name: hh.name.slice(0, 52),
    members: hh.memberIds.length,
    lots: Object.keys(s.lots).length,
    ticks: s.clock.ticks,
  };
}
