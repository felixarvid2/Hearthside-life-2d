import type { ContentDB } from '../../content/types';
import type { Lot, WorldState } from '../../core/types';
import { roomAddress, roomArea, roomAtPoint, type Room } from '../../world/rooms';
import { poseOf } from '../../world/free/pose';
import { boundaries } from '../../world/free/edges';
import { cell } from '../../sim/cafeTraffic';
import { cafeRooms } from '../cafe';
import { fail, ref } from '../shared';
import { type View, type Lease, log } from './model';

export type Proposal = { from: string; day: number; rent: number; confirmed?: true };
export type Terms = {
  rooms?: string[];
  until?: string;
  offer?: Proposal;
  waived?: boolean;
};
const timePattern = /^(?:0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$/;
const reasonable = (n: number) => Number.isInteger(n) && n >= 0 && n <= 50000;
const minutes = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));

export function restoreTerms(a: Lease) {
  if (!Array.isArray(a.rooms) || a.rooms.some((id) => !ref(id))) delete a.rooms;
  if (!timePattern.test(a.rule)) a.rule = '22:00';
  if (!a.until || !timePattern.test(a.until)) delete a.until;
  const p = a.offer;
  if (
    !a.tenant ||
    !p ||
    ![a.tenant, a.owner].includes(p.from) ||
    !reasonable(p.rent) ||
    !Number.isSafeInteger(p.day) ||
    p.day < 0 ||
    (p.confirmed != null && p.confirmed !== true)
  )
    delete a.offer;
  if (a.waived !== true) delete a.waived;
}

export function quietHours(a: Lease, now: number) {
  const start = minutes(a.rule),
    end = minutes(a.until || '07:00'),
    at = now % 1440;
  return start > end ? at >= start || at < end : at >= start && at < end;
}

export function assignedRooms(lot: Lot, a: Lease, rooms = cafeRooms(lot)) {
  const owned = new Set(a.tiles);
  return rooms.filter(
    (r) =>
      !r.outdoor &&
      (r.tiles.some((t) => owned.has(cell(t, r.level))) ||
        (!r.tiles.length && a.rooms?.includes(roomAddress(r)))),
  );
}

export function valuation(db: ContentDB, lot: Lot, a: Lease) {
  const rooms = cafeRooms(lot);
  const assigned = assignedRooms(lot, a, rooms),
    owned = new Set(a.tiles);
  // Area is measured from the real wall paths. A merged room in dispute
  // only contributes the portion of the old unit the tenant can still use.
  const area =
    Math.round(
      100 *
        assigned.reduce((sum, r) => {
          const part = r.tiles.length
            ? r.tiles.filter((t) => owned.has(cell(t, r.level))).length / r.tiles.length
            : 1;
          return sum + part * roomArea(r);
        }, 0),
    ) / 100;
  const walls = new Set(assigned.flatMap((r) => r.sides.map((s) => s.wallId)));
  const windows = new Set<string>();
  for (const level of new Set(assigned.map((r) => r.level)))
    for (const z of boundaries(lot, level, db))
      if (z.opening && !z.door && walls.has(z.wall.id)) windows.add(z.opening.id);
  const functions = new Set<string>();
  let value = 0;
  for (const o of Object.values(lot.objects)) {
    const def = db.objects[o.defId];
    if (!def || o.condition.broken) continue;
    const here = poseOf(o, def.footprint);
    const room = roomAtPoint(
      rooms.filter((r) => r.level === o.level),
      here,
    );
    if (!room || !assigned.includes(room)) continue;
    if (room.tiles.length && !owned.has(cell({ ...here, level: o.level }))) continue;
    const kind = o.defId.toLowerCase();
    for (const k of ['bed', 'shower', 'toilet', 'stove', 'fridge', 'sink'])
      if (kind.includes(k)) functions.add(k);
    value += Math.max(0, o.purchasePrice || 0) / 100;
  }
  const estimate = Math.min(
    50000,
    Math.round(
      ((area * 1.6 + windows.size * 3 + functions.size * 6 + Math.sqrt(value) * 0.29) *
        (50 + a.condition / 2)) /
        100,
    ),
  );
  return { area, windows: windows.size, functions, estimate, assigned };
}

export function changeRent(s: WorldState, db: ContentDB, a: Lease, day: number) {
  const p = a.offer;
  if (!p || !a.tenant || p.day >= day) return;
  const other = p.from === a.owner ? a.tenant : a.owner;
  if (p.confirmed) {
    a.rent = p.rent;
    delete a.offer;
    for (const id of [a.owner, a.tenant])
      log(s, id, s.lots[a.lot].name, '✓ ' + a.room + ' · $' + a.rent + ' · D' + (day + 1));
  } else if (!s.households[other]?.isPlayable && s.activeHouseholdId !== other) {
    const market = valuation(db, s.lots[a.lot], a).estimate;
    const accepts =
      other === a.owner
        ? p.rent >= Math.floor(Math.min(market, a.rent) * 0.9)
        : p.rent <= a.rent || (!a.issue && p.rent <= market && s.households[other].funds >= p.rent * 500);
    if (accepts) p.confirmed = true;
    else delete a.offer;
    log(s, p.from, s.households[other].name, (accepts ? '✓ ' : '✕ ') + a.room + ' · $' + p.rent);
  } else if (day - p.day >= 7) delete a.offer;
}

export function contract(v: View, a: Lease) {
  const { s, db, step, day, home, act, show, adult } = v;
  const land = s.lots[a.lot],
    u = valuation(db, land, a),
    tag = ' · ' + land.name + ' · ' + a.room;
  if (step !== 2) return u;
  show(
    (a.waived ? '⚠ ' : '') +
      u.area +
      ' m² · ' +
      u.windows +
      ' ◫ · ' +
      u.functions.size +
      '/6 · ≈ $' +
      u.estimate +
      '/d',
  );
  const tips: string[] = [];
  if (!u.windows) tips.push('Fönster|Windows');
  if (!u.functions.has('bed')) tips.push('Säng|Bed');
  if (!u.functions.has('stove') || !u.functions.has('fridge')) tips.push('Kök|Kitchen');
  if (!u.functions.has('shower') || !u.functions.has('toilet')) tips.push('Badrum|Bathroom');
  if (tips.length)
    show(
      '＋ ' +
        tips.map((k) => k.split('|')[0]).join(' · ') +
        '|＋ ' +
        tips.map((k) => k.split('|')[1]).join(' · '),
    );
  if (a.waived) show('Hyran pausad tills bostaden är återställd.|Rent suspended until the flat is restored.');
  const p = a.offer;
  if (p)
    show(
      '✎ ' +
        s.households[p.from].name +
        ' · $' +
        p.rent +
        ' · ' +
        (p.confirmed ? '✓ 00:00' : 'D' + (p.day + 8)),
    );
  if (!adult) return u;
  if (!a.tenant) {
    act(
      'value.' + a.id,
      'Använd riktpris $' + u.estimate + tag + '|Use estimate $' + u.estimate + tag,
      () => {
        a.rent = u.estimate;
      },
    );
    act(
      'hours.' + a.id,
      'Tysta timmar' + tag + '|Quiet hours' + tag,
      (_, val) => {
        const [from, to, ...extra] = val.trim().replace(/\s/g, '').split(/[-–]/);
        if (!timePattern.test(from) || !timePattern.test(to) || extra.length) return fail('22:00–07:00');
        a.rule = from;
        a.until = to;
      },
      { input: '22:00–07:00' },
    );
  }
  if (!p) {
    const label = a.tenant
      ? 'Föreslå hyra' + tag + '|Propose rent' + tag
      : 'Sätt hyra' + tag + '|Set rent' + tag;
    act(
      'price.' + a.id,
      label,
      (_, val) => {
        if (!/^\d{1,5}$/.test(val.trim()) || !reasonable(+val)) return fail('$0–50 000');
        if (a.tenant) {
          if (+val === a.rent || a.waived) return fail('–');
          a.offer = { from: home.id, day, rent: +val };
          log(s, a.owner === home.id ? a.tenant : a.owner, home.name, '✎ ' + a.room + ' · $' + val);
        } else a.rent = +val;
      },
      { input: '$ / d · 0–50 000' },
    );
  } else if (!p.confirmed) {
    if (p.from !== home.id)
      act('accept.' + a.id, 'Godkänn · 00:00' + tag + '|Accept · 00:00' + tag, () => {
        p.confirmed = true;
      });
    act('decline.' + a.id, '✕ $' + p.rent + tag, () => {
      delete a.offer;
    });
  }
  return u;
}
