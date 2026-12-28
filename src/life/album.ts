import type { Person, WorldState } from '../core/types';
import { newId } from '../core/ids';
import { active, fail, member, ok, ref, type LifeContext } from './shared';

export const PHOTO_LIMIT = 40;
export const PHOTO_BYTES = 180000;
export interface Photo {
  id: string;
  householdId: string;
  personId: string;
  name: string;
  sourceId: string;
  memory: string;
  when: number;
  at: number;
  caption: string;
  image: string;
  pinned: boolean;
}
export interface MemoryChoice {
  id: string;
  text: string;
  at: number;
}
export type AlbumCommand =
  | { kind: 'photo'; personId: string; sourceId: string; caption: string; image: string }
  | { kind: 'caption'; id: string; caption: string }
  | { kind: 'pinPhoto' | 'deletePhoto'; id: string };
export function familyMoments(s: WorldState, p: Person): MemoryChoice[] {
  const events: MemoryChoice[] = [];
  for (const m of p.memories) events.push({ id: m.id, text: m.text, at: m.at });
  for (const ev of s.homeEvents ?? [])
    if (
      ev.startAt <= s.clock.minutes &&
      ev.status !== 'cancelled' &&
      (ev.householdId === p.householdId || ev.arrivedIds.includes(p.id))
    )
      events.push({ id: ev.id, text: ev.title, at: ev.startAt });
  for (const e of s.feed)
    if (e.personId === p.id && ['family', 'social', 'career', 'aspiration'].includes(e.kind))
      events.push({ id: e.id, text: e.text, at: e.at });
  events.sort((a, b) => b.at - a.at);
  events.unshift({
    id: 'now',
    text: active(s).name + ' · ' + s.lots[s.activeLotId]!.name,
    at: s.clock.minutes,
  });
  return events;
}
export function photoValid(x: Photo) {
  return (
    [x.id, x.householdId, x.personId, x.sourceId].every(ref) &&
    typeof x.name === 'string' &&
    x.name.length <= 160 &&
    typeof x.memory === 'string' &&
    x.memory.length <= 600 &&
    Number.isFinite(x.at) &&
    Number.isFinite(x.when) &&
    typeof x.caption === 'string' &&
    x.caption.length <= 140 &&
    typeof x.pinned === 'boolean' &&
    typeof x.image === 'string' &&
    x.image.length <= PHOTO_BYTES &&
    /^data:image\/(?:webp|jpeg|png);base64,[a-zA-Z0-9+/]{20,}={0,2}$/.test(x.image)
  );
}
export function householdPhotos(s: WorldState) {
  return s
    .journal!.album.filter((x) => x.householdId === s.activeHouseholdId || !!member(s, x.personId))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at - a.at);
}
export function albumCommand(c: LifeContext, a: AlbumCommand) {
  const { s } = c,
    j = s.journal!;
  if (a.kind === 'photo') {
    const p = member(s, a.personId);
    if (!p) return fail('Choose a household member.');
    const m = familyMoments(s, p).find((x) => x.id === a.sourceId);
    if (!m) return fail('Choose a memory.');
    if (j.album.length >= PHOTO_LIMIT) return fail('Album full. Remove a photo to make space.');
    const x: Photo = {
      id: 'draft',
      householdId: p.householdId,
      personId: p.id,
      name: p.firstName + ' ' + p.lastName,
      sourceId: m.id,
      memory: m.text.slice(0, 600),
      when: m.at,
      at: s.clock.minutes,
      caption: a.caption.trim(),
      image: a.image,
      pinned: false,
    };
    if (!photoValid(x)) return fail('Choose a valid photo and a short caption.');
    x.id = newId(s, 'mem');
    j.album.unshift(x);
    return ok;
  }
  const x = householdPhotos(s).find((x) => x.id === a.id);
  if (!x) return fail('Select a family photo.');
  if (a.kind === 'pinPhoto') x.pinned = !x.pinned;
  if (a.kind === 'caption') {
    if (a.caption.length > 140) return fail('Keep the caption under 140 characters.');
    x.caption = a.caption.trim();
  }
  if (a.kind === 'deletePhoto') j.album = j.album.filter((f) => f !== x);
  return ok;
}
