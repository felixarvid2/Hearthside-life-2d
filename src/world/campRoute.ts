import { seasonDays } from '../core/season';
import type { WorldState, Household } from '../core/types';
import type { Entry } from '../life/square/model';

export const meetings = [
  ['bow', 'Bågskytte', 'Archery', 55, 40],
  ['fire', 'Lägereld', 'Campfire', 69, 40],
  ['songs', 'Sång', 'Sing along', 35, 40],
  ['toast', 'Marshmallows', 'Marshmallows', 5, 35],
  ['story', 'Spökhistoria', 'Ghost story', 42, 35],
  ['plants', 'Örtvandring', 'Herb walk', 66, 45],
  ['clouds', 'Väderdagbok', 'Weather journal', 17, 30],
  ['stars', 'Stjärnskådning', 'Stargazing', 69, 35],
  ['soup', 'Lägersoppa', 'Camp soup', 5, 40],
  ['print', 'Naturtryck', 'Leaf rubbing', 17, 40],
  ['map', 'Orientering', 'Orienteering', 42, 45],
  ['stretch', 'Morgongympa', 'Stretching', 13, 30],
  ['cards', 'Kortklubb', 'Card club', 10, 35],
  ['shelter', 'Bygg ett vindskydd', 'Build a shelter', 36, 45],
] as const;
export const slotsAtCamp = [
  [9, 'Morgon', 'Morning', [8, 9, 10]],
  [12, 'Förmiddag', 'Morning session', [11, 12, 13, 14]],
  [15, 'Eftermiddag', 'Afternoon', [13, 14, 15, 16]],
  [18, 'Middag', 'Evening', [17, 18, 19, 20]],
  [20, 'Kväll', 'Nightfall', [19, 20, 21]],
] as const;
export const allowedDays = (h: Entry) => Math.max(1, Math.min(14, h.n.duration || 2));
export const campDay = (h: Entry, day: number) => day - (h.n.campBack - allowedDays(h) + 1);
export function campParty(home: Household, h: Entry) {
  const list =
    h.n.campBack && h.t.campIds
      ? h.t.campIds.split(',')
      : home.memberIds.filter((id) => !h.n['stayHome.' + id]);
  return home.memberIds.filter((id) => list.includes(id));
}
export function stopFor(h: Entry, i: number) {
  for (let d = Math.min(13, i); d > 0; d--) if (h.t['stop.' + d]) return h.t['stop.' + d];
  return h.t.site;
}
export function dayPlan(h: Entry, d: number) {
  return slotsAtCamp
    .map(([slot, , , allowed]) => {
      const pick = 'program' + slot,
        time = 'slot' + slot;
      const code = h.t[pick + '.' + d] || h.t[pick] || '-';
      const start = h.n[time + '.' + d] || h.n[time] || slot;
      const hour = (allowed as readonly number[]).includes(start) ? start : slot;
      const possible = (d !== 0 || hour >= 11) && (d < allowedDays(h) - 1 || hour < 16);
      return {
        slot,
        hour,
        code,
        possible,
        event: possible ? meetings.find((m) => m[0] === code) : undefined,
      };
    })
    .sort((a, b) => a.hour - b.hour);
}
export function intervalDays(s: WorldState, h: Entry) {
  if (h.n.trip === 3) {
    const year = 4 * seasonDays(s.settings);
    return Math.ceil(allowedDays(h) / year) * year;
  }
  return h.n.trip === 1 ? Math.max(7, Math.ceil(allowedDays(h) / 7) * 7) : 0;
}
export function campSchedule(s: WorldState, home: Household, h: Entry, day: number) {
  const n = h.n,
    days = allowedDays(h);
  const step = intervalDays(s, h);
  const offset = day - n.nextCamp;
  const active = n.campBack ? campDay(h, day) : -1;
  const d =
    active >= 0 && active < days ? active : n.trip && offset >= 0 ? (step ? offset % step : offset) : -1;
  if (d < 0 || d >= days) return [];
  const site = s.lots[stopFor(h, d)];
  if (!site) return [];
  const people = campParty(home, h),
    at = day * 1440;
  const items: { kind: 'outing' | 'return'; label: string; start: number; end?: number; people: string[] }[] =
    [];
  if (!d || stopFor(h, d - 1) !== site.id)
    items.push({ kind: 'outing', start: at + (d ? 435 : 600), people, label: '⛺ ' + site.name });
  for (const { event, hour } of dayPlan(h, d))
    if (event)
      items.push({
        kind: 'outing',
        label: '⛺ ' + event[1] + ' · ' + site.name,
        start: at + hour * 60,
        end: at + hour * 60 + event[4],
        people,
      });
  if (d === days - 1) items.push({ kind: 'return', start: at + 960, people, label: '⛺ ' + home.name });
  return items;
}
export function siteNow(h: Entry) {
  return h.t.campPlace || h.t.site;
}
export type Pitch = { x: number; z: number; level: number; people: string[] };
export function tentSites(h: Entry): Pitch[] {
  const n = Math.max(0, Math.min(8, h.n.pitches || 0));
  return Array.from({ length: n }, (_, i) => ({
    x: h.n['pitchX.' + i],
    z: h.n['pitchZ.' + i],
    level: 0,
    people: (h.t['pitch.' + i] || '').split(',').filter(Boolean),
  })).filter((e) => Number.isSafeInteger(e.x) && Number.isSafeInteger(e.z) && e.x >= 1 && e.z >= 1);
}
