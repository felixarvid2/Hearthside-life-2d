import type { WorldState } from '../../core/types';
import type { Square } from '../../life/square/model';
import { ref } from '../../life/shared';
import { currentWeather } from '../weather';
import { seasonFor } from '../../core/season';

export type Heater = { owner: string; set: number };
export type Indoor = {
  // hundredths of a degree, addressed by level, square and polygon piece
  temperatures: Record<string, number>;
  // These are user settings attached to the wall opening, not a screen icon.
  open: Record<string, boolean>;
  lined: Record<string, boolean>;
  heaters: Record<string, Heater>;
};
export type ClimateBook = {
  indoor?: Record<string, Indoor>;
};
const fresh = (): Indoor => ({ temperatures: {}, open: {}, lined: {}, heaters: {} });
export function indoor(s: WorldState, id: string) {
  const x = s.journal!.square;
  return ((x.indoor ??= {})[id] ??= fresh());
}
export function recoverAir(s: WorldState, x: Square, raw?: Square) {
  for (const [id, b] of Object.entries(raw?.indoor || {})) {
    if (!ref(id) || !s.lots[id] || !b) continue;
    const out = ((x.indoor ??= {})[id] = fresh());
    const lot = s.lots[id];
    const valid = (k: string) => {
      const [l, a, z, i] = k.split(/[:.]/).map(Number);
      return /^\d+:\d+:\d+\.\d+$/.test(k) && l < lot.levels && a < lot.width && z < lot.depth && i < 7200;
    };
    for (const [k, n] of Object.entries(b.temperatures || {}))
      if (valid(k) && Number.isSafeInteger(n) && n >= -5000 && n <= 9000) out.temperatures[k] = n;
    for (const [k, f] of Object.entries(b.heaters || {}))
      if (
        valid(k) &&
        f &&
        ref(f.owner) &&
        s.households[f.owner] &&
        Number.isSafeInteger(f.set) &&
        f.set >= 5 &&
        f.set <= 32
      )
        out.heaters[k] = { owner: f.owner, set: f.set };
    for (const field of ['open', 'lined'] as const)
      for (const [k, v] of Object.entries(b[field] || {})) if (ref(k) && v === true) out[field][k] = true;
  }
}
// Mean of this half day's weather. Ice and storm thresholds in the rest of
// the game still refer to the public forecast, not an individual room.
export function climate(s: WorldState) {
  const w = currentWeather(s),
    hot = seasonFor(s.clock.minutes, s.settings) === 'summer',
    storm = Math.floor(s.clock.minutes / 1440) % 3 === 1;
  if (w === 'snow') return storm ? ([-16, '❄❄'] as const) : ([-4, '❄'] as const);
  if (w === 'rain') return storm ? ([9, '⛈'] as const) : ([12, '☂'] as const);
  return hot && storm ? ([37, '☀☀'] as const) : ([hot ? 25 : 18, '☀'] as const);
}
export function weatherNow(s: WorldState) {
  const [mean, sky] = climate(s);
  const season = seasonFor(s.clock.minutes, s.settings),
    w = currentWeather(s);
  const hour = (s.clock.minutes % 1440) / 60;
  const wave = Math.cos(((hour - 15) * Math.PI) / 12);
  const sun =
    Math.max(0, Math.cos(((hour - 12) * Math.PI) / 12)) * (w === 'rain' ? 0.12 : w === 'snow' ? 0.34 : 1);
  const outside =
    w === 'snow'
      ? mean + wave * 2
      : w === 'rain'
        ? mean + wave * 2 - (season === 'winter' ? 4 : 0)
        : season === 'winter'
          ? 1 + wave * 5
          : mean + wave * 4 - (season === 'autumn' ? 4 : 0);
  return { outside: Math.round(outside * 10) / 10, sun, sky };
}
