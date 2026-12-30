import type { WorldState, Person } from '../../core/types';
import { type View, book, type Square } from './model';
import { computeRooms, roomAtPoint } from '../../world/rooms';
import { bodyOf } from '../../world/city/body';
import { hashString } from '../../sim/context';
import { isAdult } from '../../core/relations';
import { formatClock } from '../../core/clock';
import { addMemory } from '../../sim/relationships';

export const traces = [
  ['🔵', 'Blå färg|Blue paint', 'Matt pigment från en cykel|Matte pigment from a bike'],
  ['🧶', 'Röda fibrer|Red fibres', 'Tvåfärgat ullgarn|Two-tone wool'],
  ['☘', 'Våta blad|Wet leaves', 'Björkblad från parken|Birch leaves from the park'],
  ['◈', 'Krossat glas|Broken glass', 'Rund kant från en vas|Curved rim of a vase'],
  ['✧', 'Mässingsspån|Brass filings', 'Metall från ett lås|Brass from a lock'],
  ['♧', 'Hjulspår|Tyre tracks', 'Smal släpvagn|Narrow trailer'],
  ['▧', 'Pappersbit|Scrap of paper', 'Avriven biljett|Torn ticket'],
  ['◒', 'Lerig sula|Muddy tread', 'Ett stjärnmönster|Star-shaped tread'],
];
type Meeting = { lot: string; level: number; x: number; z: number; minute: number; people: string[] };
function encounter(
  s: WorldState,
  p: Person,
  others: Person[],
  rooms = new Map<string, ReturnType<typeof computeRooms>>(),
) {
  const a = bodyOf(p);
  if (!a || a.rise || !s.lots[a.lotId]) return;
  const seen: string[] = [],
    key = a.lotId + ':' + a.level;
  let list = rooms.get(key);
  for (const q of others) {
    if (q === p || !isAdult(q)) continue;
    const b = bodyOf(q);
    if (!b || a.lotId !== b.lotId || a.level !== b.level || b.rise || Math.hypot(a.x - b.x, a.z - b.z) > 9)
      continue;
    if (!list) {
      list = computeRooms(s.lots[a.lotId], a.level);
      rooms.set(key, list);
    }
    if (roomAtPoint(list, a) !== roomAtPoint(list, b)) continue;
    seen.push(q.id);
  }
  if (seen.length)
    return {
      lot: a.lotId,
      level: a.level,
      x: Math.floor(a.x),
      z: Math.floor(a.z),
      minute: Math.floor(s.clock.minutes),
      people: seen.slice(0, 12),
    };
}
// Store only the most recent shared sighting. An empty lot or a different
// floor can never manufacture a second account.
export function remember(s: WorldState, x: Square) {
  const rooms = new Map<string, ReturnType<typeof computeRooms>>(),
    adults = Object.values(s.people).filter(isAdult);
  for (const p of adults) {
    const m = encounter(s, p, adults, rooms);
    if (!m) continue;
    const b = book(x, p.id);
    b.t.lastSeen = m.people.join(',');
    b.t.lastSite = m.lot;
    b.n.lastAt = m.minute;
    b.n.lastX = m.x;
    b.n.lastZ = m.z;
    b.n.lastFloor = m.level;
  }
}
function last(s: WorldState, x: Square, p: Person): Meeting | undefined {
  const b = x.books[p.id];
  if (!b?.t.lastSeen || s.clock.minutes - b.n.lastAt > 1440 * 3 || b.n.lastAt > s.clock.minutes) return;
  const lot = s.lots[b.t.lastSite];
  if (!lot || b.n.lastX < 0 || b.n.lastX >= lot.width || b.n.lastZ < 0 || b.n.lastZ >= lot.depth) return;
  return {
    lot: lot.id,
    x: b.n.lastX,
    z: b.n.lastZ,
    level: b.n.lastFloor,
    minute: b.n.lastAt,
    people: b.t.lastSeen.split(','),
  };
}
export function testimony(v: View, who: string) {
  const { s, p, x, others } = v,
    w = s.people[who];
  if (!w) return;
  const combine = (m?: Meeting) => {
    if (!m) return;
    const people = m.people.filter(
      (id) => id !== p.id && id !== who && s.people[id] && isAdult(s.people[id]),
    );
    if (people.length) return { ...m, people };
  };
  return combine(encounter(s, w, others)) ?? combine(last(s, x, w));
}
export function beginInquiry(v: View, witness: Person, meeting: Meeting) {
  const { s, p, u } = v,
    { t, n } = u;
  n.case13type =
    hashString([witness.id, meeting.minute, meeting.lot, n.skill13 || 0].join(':')) % traces.length;
  n.evidence = 0;
  n.photoEvidence = 0;
  n.corroborated = 0;
  n.timeSeen = meeting.minute;
  n.sceneDay = Math.floor(meeting.minute / 1440);
  n.sceneHour = Math.floor(meeting.minute / 60) % 24;
  n.traceX = meeting.x;
  n.traceZ = meeting.z;
  n.traceLevel = meeting.level;
  t.sceneLot = meeting.lot;
  t.candidates = meeting.people.join(',');
  const i = hashString([p.id, meeting.lot, meeting.minute].join('.')) % meeting.people.length;
  t.suspect = meeting.people[i];
  t.second = meeting.people.find((q) => q !== t.suspect) ?? '';
  const suspect = s.people[t.suspect],
    mark = traces[n.case13type][0];
  t.statement =
    s.lots[t.sceneLot].name + ' · ' + formatClock(meeting.minute) + ' · ' + mark + ' · ' + suspect.lastName;
  t.print = suspect.firstName.slice(0, 1) + '… ' + suspect.lastName;
  addMemory(s, witness, { kind: 'other', importance: 2, text: '⌖ ' + t.statement, withId: t.suspect });
  const second = s.people[t.second];
  if (second)
    addMemory(s, second, {
      kind: 'other',
      importance: 2,
      text: '⌖ ' + s.lots[t.sceneLot].name + ' · ' + formatClock(meeting.minute) + ' · ' + t.print,
      withId: t.suspect,
    });
}
export function trace(v: View) {
  const { step, u, show, p, work, lot, s, act, train } = v;
  const { n, t } = u,
    scene = s.lots[t.sceneLot],
    w = s.people[t.case13],
    other = s.people[t.second];
  const kind = traces[n.case13type] ?? traces[0];
  if (!scene || !w) return;
  const marker = Number.isInteger(n.traceX) ? { x: n.traceX, z: n.traceZ, level: n.traceLevel } : scene.entry;
  show('⌖ ' + scene.name + ' · D' + (n.sceneDay + 1) + ' · ' + formatClock(n.timeSeen ?? 60 * n.sceneHour));
  if (scene !== lot)
    act('visit', 'Besök brottsplatsen|Visit the scene', (c) => c.sim.travel([p.id], scene.id));
  else if (!n.photoEvidence)
    work(
      'evidence',
      'Fotografera spåret|Photograph trail',
      49,
      () => {
        n.photoEvidence = 1;
        addMemory(s, p, { kind: 'other', importance: 2, text: '⌖ ' + scene.name + ' · ' + kind[0] });
      },
      { goal: marker },
    );
  if (n.evidence >= 1) show(kind[2]);
  if (n.evidence >= 2) {
    show('✎ ' + w.firstName + ' · ' + (t.statement || '–'));
    if (other && !n.corroborated)
      work(
        'verify',
        'Hör ' + other.firstName + '|Interview ' + other.firstName,
        88,
        () => {
          n.corroborated = 1;
          addMemory(s, p, {
            kind: 'other',
            importance: 2,
            text: '✓ ' + scene.name + ' · ' + t.print,
            withId: other.id,
          });
        },
        { minutes: 20 },
      );
    if (n.corroborated && other)
      show('✎ ' + other.firstName + ' · ' + t.print + ' · ' + formatClock(n.timeSeen));
    if (n.photoEvidence && n.evidence === 2)
      work('compare', 'Jämför med fotografiet|Compare photograph', 43, () => {
        n.evidence = 3;
        train('skill13');
      });
    if (n.evidence === 3) show('✓ ' + s.people[t.suspect]?.firstName);
  }
  if (n.case13 === 3 && other && !n.corroborated && !n.photoEvidence) {
    const a = v.actions.find((a) => a.key === 'prepare');
    if (a) a.why = '✎ ' + other.firstName + ' / ⌖ ' + scene.name;
  }
}
