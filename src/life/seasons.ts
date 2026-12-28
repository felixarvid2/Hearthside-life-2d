import type { GameEvent } from '../core/events';
import type { Season, WorldState } from '../core/types';
import { dayIndex } from '../core/clock';
import { seasonFor, seasonDays, seasonsOn, SEASONS } from '../core/season';
import { active, natural, note, ref, type LifeContext } from './shared';

export interface SeasonRecord {
  householdId: string;
  season: Season;
  start: number;
  days: number;
  year: number;
  shifts: number;
  school: number;
  friends: number;
  birthdays: number;
  explored: string[];
  minutes: number;
}
export function seasonValid(x: SeasonRecord) {
  return (
    ref(x.householdId) &&
    SEASONS.includes(x.season) &&
    [3, 7, 14].includes(x.days) &&
    Array.isArray(x.explored) &&
    x.explored.length <= 100 &&
    x.explored.every(ref) &&
    [x.start, x.year, x.shifts, x.school, x.friends, x.birthdays, x.minutes].every(natural)
  );
}
export function seasonPage(s: WorldState): SeasonRecord {
  const d = dayIndex(s.clock.minutes),
    days = seasonDays(s.settings),
    start = d - (d % days);
  const old = s.journal!.seasons.find(
    (x) => x.householdId === s.activeHouseholdId && x.start === start && x.days === days,
  );
  return (
    old ?? {
      householdId: s.activeHouseholdId,
      season: seasonFor(s.clock.minutes, s.settings),
      start,
      days,
      year: 1 + Math.floor(d / days / 4),
      shifts: 0,
      school: 0,
      friends: 0,
      birthdays: 0,
      explored: [],
      minutes: 0,
    }
  );
}
export function seasonEvent(c: LifeContext, e: GameEvent) {
  const { s } = c;
  if (!seasonsOn(s.settings)) return;
  if (
    e.type === 'tick'
      ? !Number.isInteger(e.minutes)
      : !['career', 'school', 'social', 'birthday', 'travel'].includes(e.type)
  )
    return;
  const j = s.journal!,
    hh = active(s);
  if (!hh) return;
  const x = seasonPage(s);
  if (!j.seasons.includes(x)) {
    j.seasons.unshift(x);
    j.seasons.length = Math.min(80, j.seasons.length);
    if (s.clock.minutes === x.start * 1440 && x.start > 0)
      note(
        c,
        hh.name +
          ' · ' +
          x.year +
          ' · ' +
          { spring: '🌱', summer: '☀', autumn: '🍂', winter: '❄' }[x.season],
      );
  }
  switch (e.type) {
    case 'tick':
      x.minutes++;
      break;
    case 'career':
      if (e.what === 'paid' && e.amount && hh.memberIds.includes(e.personId)) x.shifts++;
      break;
    case 'school':
      if (e.what === 'returned' && hh.memberIds.includes(e.personId)) x.school++;
      break;
    case 'social':
      if (e.accepted && hh.memberIds.includes(e.actorId) && c.db.socials[e.socialId]?.category !== 'mean')
        x.friends++;
      break;
    case 'birthday':
      if (hh.memberIds.includes(e.personId)) x.birthdays++;
      break;
    case 'travel':
      if (
        e.what === 'arrived' &&
        hh.homeLotId !== e.lotId &&
        !x.explored.includes(e.lotId) &&
        x.explored.length < 100
      )
        x.explored.push(e.lotId);
      break;
  }
}
