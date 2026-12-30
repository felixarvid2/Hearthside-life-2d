import type { WorldState } from '../../core/types';
import { type Entry, type View, book } from './model';
import { decode, encode, frameCount, fullRack, pinCount } from '../../world/tenpin';

export function beforeThrow(u?: Entry) {
  const left = u?.n.pins;
  const mask = u?.n.rack;
  if (left === undefined || left < 1 || left >= 10) return fullRack;
  // Earlier games only stored the count. Reconstruct the back row first.
  return mask && mask < 1024 && pinCount(mask) === left ? mask : fullRack - (1 << (10 - left)) + 1;
}
// Skill improves release accuracy. Once queued, actual launch parameters
// are fixed so an interruption or a reload does not reroll the shot.
export function launchValue(u: Entry, value: string) {
  const input = decode(value);
  if (!input) return value;
  const level = u.n.bowl || 0;
  const drift = Math.round(Math.sin((level + 1) * 1.903) * Math.max(0, 12 - level));
  const aim = Math.max(-90, Math.min(90, input.aim + drift));
  return encode({ ...input, aim });
}
const current = (s: WorldState, lot: string, pid: string) => {
  const l = s.people[pid]?.location;
  return l?.kind === 'lot' && l.lotId === lot;
};
function active(s: WorldState, lot: string, lane: string) {
  const x = s.journal!.square;
  const holder = x.books[lot]?.t['lane.' + lane];
  if (!holder) return;
  const b = x.books[holder];
  if (
    !b ||
    !current(s, lot, holder) ||
    b.t.rackLane !== lane ||
    (beforeThrow(b) === fullRack && !b.n.secondBall)
  )
    return;
  return holder;
}
export function otherLeague(s: WorldState, lot: string, lane: string) {
  const x = s.journal!.square;
  return Object.values(s.households).find((q) => {
    const data = x.books[q.id]?.t;
    return data?.alley === lane && data?.lane?.split(',').some((id) => current(s, lot, id));
  });
}
export function keepLane(v: View) {
  const { p, lot, h, land, actions, u, home, s } = v;
  const bowl = actions.find((a) => a.key === 'bowl')!;
  const lane = bowl?.station;
  if (!lane || lot.objects[lane]?.defId !== 'square-bowling') return;
  const series = actions.find((a) => a.key === 'series');
  const holder = active(s, lot.id, lane);
  const league = otherLeague(s, lot.id, lane);
  const held = !!holder && holder !== p.id;
  const other = league && league.id !== home.id;
  const label = held ? s.people[holder].firstName : other ? league.name : '';
  const order = h.t.lane?.split(',').filter((id) => current(s, lot.id, id));
  const locked = order?.includes(p.id) && h.t.alley && lot.objects[h.t.alley];
  if (label) bowl.why = label;
  if (
    u.t.rackLane &&
    u.t.rackLane !== lane &&
    active(s, lot.id, u.t.rackLane) === p.id &&
    lot.objects[u.t.rackLane] &&
    !lot.objects[u.t.rackLane].condition.broken
  )
    bowl.why = 'Avsluta serien på samma bana|Finish the frame on your lane';
  if (locked && h.t.alley !== lane) bowl.why = 'Välj er bokade bana|Use your booked lane';
  if (series) {
    series.station = lane;
    if (
      label ||
      s.journal!.chapters.jobs.some(
        (j) => j.station === lane || (j.key === 'square.bowl' && j.house === home.id),
      )
    )
      series.why = 'Banan är upptagen|Lane in use';
    const reserve = series.run;
    series.run = (c, id) => {
      const r = reserve(c, id);
      if (r && !r.ok) return r;
      h.t.alley = lane;
      for (const pid of h.t.lane.split(',')) {
        const player = book(v.x, pid);
        player.t.rackLane = lane;
        player.n.rack = fullRack;
        player.n.secondBall = 0;
      }
      land.t['lane.' + lane] = p.id;
    };
  }
  const play = bowl.run;
  bowl.run = (c, id) => {
    const r = play(c, id);
    if (r && !r.ok) return r;
    u.t.rackLane = lane;
    land.t['lane.' + lane] = p.id;
  };
  const n =
    Object.values(lot.objects)
      .filter((o) => o.defId === 'square-bowling')
      .findIndex((o) => o.id === lane) + 1;
  v.show('🎳 ' + n + ' · ' + p.firstName);
}
// Keep the unattended spare standing next to the correct group even when
// the camera follows a different household.
export function onLane(s: WorldState, lot: string, lane: string, still: boolean) {
  if (!s?.journal) return;
  const j = s.journal.chapters.jobs.find(
    (a) => a.key === 'square.bowl' && a.station === lane && a.lot === lot,
  );
  const id = j?.who[0] || active(s, lot, lane);
  const u = id ? s.journal.square.books[id] : undefined;
  const rack = beforeThrow(u);
  const progress =
    j?.started === undefined ? 0 : Math.min(1, Math.max(0, (s.clock.minutes - j.started) / j.duration));
  const frame = still
    ? 0
    : Math.min(frameCount - 1, Math.floor(Math.max(0, (progress - 0.25) / 0.72) * frameCount));
  return {
    frame,
    shot: { rack, value: j?.id || '1', rolling: !!j && j.started !== undefined && progress >= 0.25 },
  };
}
