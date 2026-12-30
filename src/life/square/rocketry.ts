import type { WorldState, Person } from '../../core/types';
import { tileKey } from '../../core/ids';
import { addMemory } from '../../sim/relationships';
import { buildNavGrid, isFree, reachableMask, edgeOpen } from '../../world/navgrid';
import { computeRooms } from '../../world/rooms';
import {
  type FlightPlan,
  type Lane,
  isLane,
  orbits,
  landing,
  trajectory,
  steer,
} from '../../world/flightPlan';
import { type Job, point, task } from '../chapter';
import { fail, ok, type LifeContext } from '../shared';
import { type View, type Option, book, add, log, clamp, bond } from './model';

// A clear, reachable patch of open sky, also on lots with curved walls.
export function findPad(v: View) {
  const { lot, db, h, town } = v;
  const nav = buildNavGrid(lot, db, 0);
  const reached = reachableMask(nav, lot.entry);
  const indoors = new Set(
    computeRooms(lot, 0)
      .filter((r) => !r.outdoor)
      .flatMap((r) => r.tiles.map((t) => t.z * lot.width + t.x)),
  );
  const { width: w, depth: d } = lot;
  const available = (x: number, z: number) => {
    const i = z * w + x;
    if (!isFree(nav, x, z) || !reached[i] || indoors.has(i) || lot.elevations?.[tileKey(0, x, z)])
      return false;
    for (let level = 1; level < lot.levels; level++) if (lot.floors[tileKey(level, x, z)]) return false;
    return true;
  };
  const clear = (x: number, z: number) => {
    if (!Number.isInteger(x) || !Number.isInteger(z) || x < 1 || x >= w - 1 || z < 1 || z >= d - 1)
      return false;
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = z - 1; j <= z + 1; j++) {
        if (
          !available(i, j) ||
          (i > x - 1 && !edgeOpen(nav, { x: i - 1, z: j }, { x: i, z: j })) ||
          (j > z - 1 && !edgeOpen(nav, { x: i, z: j - 1 }, { x: i, z: j }))
        )
          return false;
      }
    return true;
  };
  const current = h.t.padLot === lot.id;
  if (current && clear(h.n.padX, h.n.padZ)) return { x: h.n.padX, z: h.n.padZ };
  const centre = town.t.site4 === lot.id ? { x: 12, z: 8 } : { x: 2, z: d - 5 };
  for (let r = 0; r <= d + w; r++)
    for (let i = -r; i <= r; i++) {
      const x = centre.x + i;
      for (const z of [centre.z + r - Math.abs(i), centre.z - r + Math.abs(i)]) {
        if (clear(x, z)) return { x, z };
      }
    }
}
export function flying(s: WorldState, id: string) {
  return s.journal?.chapters.jobs.find((j) => j.key === 'square.space' && j.orbit && j.who.includes(id));
}
export function command(s: WorldState, p: Person, v: string) {
  const j = flying(s, p.id);
  if (!j?.orbit || j.started === undefined || !/^([012]),([012])$/.test(v))
    return fail('Choose a lane and instrument during flight.');
  const [lane, instrument] = v.split(',').map(Number);
  const age = s.clock.minutes - j.started;
  if (!isLane(lane) || !isLane(instrument) || !steer(j.orbit, age, lane, instrument))
    return fail('Check fuel and remaining flight time.');
  return ok;
}
function destination(u: View['u']): Lane {
  return isLane(u.n.targetOrbit) ? u.n.targetOrbit : 0;
}
function rememberPad(v: View, pad: { x: number; z: number }) {
  v.h.t.padLot = v.lot.id;
  v.h.n.padX = pad.x;
  v.h.n.padZ = pad.z;
}
export function launch(c: LifeContext, v: View) {
  const { s, p, h, u, lot, home } = v;
  const a = v.actions.find((z) => z.key === 'space');
  const pad = findPad(v);
  if (
    !a ||
    !pad ||
    a.why ||
    s.journal!.chapters.jobs.some((j) => j.lot === lot.id && j.key === 'square.space')
  )
    return fail('Please wait for a clear launch pad.');
  const target = destination(u);
  const plan: FlightPlan = {
    pad,
    target,
    boost: Math.min(6, Math.max(0, h.n.boost || 0)),
    seed: (Math.floor(v.now) * 127 + (h.n.flight || 0) * 93 + v.local.length) % 0x7fffffff,
    commands: [],
  };
  const result = task(
    c,
    [p, ...(a.group || [])],
    'square.space',
    83,
    landing(target),
    point(pad.x, pad.z + 1),
    '',
    36,
    'star',
  );
  if (result.ok) {
    const j = s.journal!.chapters.jobs.find(
      (j) => j.house === home.id && j.key === 'square.space' && !j.orbit && j.who[0] === p.id,
    )!;
    j.orbit = plan;
    rememberPad(v, pad);
  }
  return result;
}
export function missionResult(c: LifeContext, j: Job) {
  const s = c.s,
    x = s.journal!.square,
    f = j.orbit;
  if (!f || j.started === undefined) return;
  const h = book(x, j.house);
  const { hits, score, samples, best } = trajectory(f, j.duration);
  const team = j.who.map((id) => s.people[id]).filter(Boolean);
  if (!team.length) return;
  const pilot = team[0];
  const record = 'recordFlight' + f.target;
  const text = '🚀 ' + pilot.firstName + ' · ' + orbits[f.target][0] + ' · ' + hits + '✦ · ' + score;
  h.t.flight = text;
  h.n[record] = Math.max(h.n[record] || 0, score);
  add(h, 'flight');
  h.n.chapter36 = 1;
  if (samples[1]) add(h, 'gem', samples[1]);
  if (samples[0]) add(h, 'skyPhoto', samples[0]);
  if (samples[2]) add(h, 'skySignal', samples[2]);
  for (const q of team) {
    const u = book(x, q.id);
    add(u, 'star');
    if (hits >= 3) add(u, 'findings');
    if (best >= 3) add(u, 'astro');
    const entry = 'orbit.' + f.target;
    add(u, entry);
    u.n.bestFlight = Math.max(u.n.bestFlight || 0, score);
    q.needs.fun = clamp(q.needs.fun + 9 + hits);
    q.needs.energy = clamp(q.needs.energy - 4);
    if (team.length > 1) q.needs.social = clamp(q.needs.social + 12);
    c.sim.practice(q, q.lifeStage === 'child' ? 'creativity' : 'logic', 10 + hits * 2);
    if (q !== pilot) bond(s, pilot, q, 5);
    addMemory(s, q, {
      kind: 'other',
      importance: u.n[entry] === 1 ? 3 : 2,
      text,
      ...(team.length > 1 ? { withId: q === pilot ? team[1].id : pilot.id } : {}),
    });
  }
  log(s, j.house, pilot.firstName, text);
}
export function launchPanel(v: View, storm: boolean) {
  const { show, act, work, s, home, town, h, p, u, lot, adult, local } = v;
  const n = Math.max(0, Math.min(3, h.n.rocket || 0));
  const boost = Math.min(6, Math.max(0, h.n.boost || 0));
  if (h.t.flight) show(h.t.flight);
  if (h.n.flight)
    show('◉ ' + (h.n.skyPhoto || 0) + ' · ◆ ' + (h.n.gem || 0) + ' · ✦ ' + (h.n.skySignal || 0));
  show('🚀 ' + n + '/3 · ↑ ' + boost + '/6');
  const here = lot.id === town.t.site4 || lot.id === home.homeLotId;
  if (!here) {
    show('Vid hemmet eller på Stjärnberget.|At home or at Stjärnberget.');
    return;
  }
  if (s.journal?.chapters.jobs.some((j) => j.house === home.id && j.key === 'square.space')) {
    show('Flygning pågår.|Flight in progress.');
    return;
  }
  const pad = findPad(v);
  if (!pad) {
    show('Saknar en fri yta på 3 × 3 utomhus.|Needs a clear 3 × 3 outdoor space.');
    return;
  }
  const goal = point(pad.x, pad.z + 1);
  const canHelp = adult || p.lifeStage === 'teen';
  if (n && h.t.padLot && s.lots[h.t.padLot] && h.t.padLot !== lot.id) {
    show('⌖ ' + s.lots[h.t.padLot].name);
    if (canHelp)
      work('bringRocket', 'Flytta hit raketen|Move the rocket here', 36, () => rememberPad(v, pad), {
        minutes: 30,
        goal,
        cost: 12,
      });
    return;
  }
  if (!canHelp) {
    show('En vuxen kan ta med dig som besättning.|An adult can bring you as crew.');
    return;
  }
  if (n < 3) {
    const parts = [
      'Bygg startramp|Build a launch pad',
      'Montera motor|Install engine',
      'Fäst kapseln|Attach the capsule',
    ];
    work(
      'build',
      parts[n],
      36,
      () => {
        add(h, 'rocket');
        rememberPad(v, pad);
      },
      { cost: 45, goal, binding: String(n) },
    );
    return;
  }
  if (boost < 6)
    work(
      'boost',
      'Uppgradera raketen|Upgrade the rocket',
      38,
      () => {
        rememberPad(v, pad);
        add(h, 'boost');
      },
      { cost: 18, goal, why: !u.n.astro && !u.n.findings ? '🔭' : '' },
    );
  const target = destination(u);
  const candidates = local.filter((q) => q !== p && !['baby', 'toddler'].includes(q.lifeStage));
  const crew = candidates.filter((q) => u.t.crew?.split(',').includes(q.id)).slice(0, 3);
  show(
    orbits[target][0] +
      ' · ★ ' +
      (h.n['recordFlight' + target] || 0) +
      '|' +
      orbits[target][1] +
      ' · ★ ' +
      (h.n['recordFlight' + target] || 0),
  );
  act(
    'destination',
    'Flygmål|Destination',
    (_, id) => {
      u.n.targetOrbit = +id;
    },
    {
      options: [target, (target + 1) % 3, (target + 2) % 3].map(
        (i) =>
          [
            String(i),
            orbits[i][0] +
              ' · ' +
              landing(i as Lane) +
              ' min|' +
              orbits[i][1] +
              ' · ' +
              landing(i as Lane) +
              ' min',
          ] as Option,
      ),
    },
  );
  if (adult) {
    for (const q of candidates) {
      const on = crew.includes(q);
      act(
        'crew.' + q.id,
        (on ? '✓ ' : '+ ') +
          q.firstName +
          ' · ' +
          (on ? 'Kliv av|✓ ' + q.firstName + ' · Leave crew' : 'Följ med|+ ' + q.firstName + ' · Join crew'),
        () => {
          u.t.crew = (on ? crew.filter((a) => a !== q) : [...crew, q]).map((a) => a.id).join(',');
        },
        { why: !on && crew.length >= 3 ? 'Fullsatt|Full' : '' },
      );
    }
  }
  const req = !adult
    ? '18+'
    : !u.n.astro
      ? '🔭'
      : storm
        ? 'Invänta klart väder|Wait for clear weather'
        : target > boost
          ? 'Uppgradera till nivå ' + target + '|Upgrade to level ' + target
          : '';
  work(
    'space',
    'Starta resan · ' + (crew.length + 1) + ' ombord|Launch · ' + (crew.length + 1) + ' on board',
    83,
    () => {
      // Compatibility for a trip already in progress in a 30.0 save.
      add(h, 'flight');
      add(u, 'star');
      if ((u.n.astro || 0) + boost >= 3) add(h, 'gem');
    },
    { minutes: landing(target), goal, group: crew, why: req },
  );
  if (h.n.skyPhoto)
    work(
      'developSky',
      'Framkalla stjärnfoton|Develop sky photos',
      17,
      (c) => {
        add(h, 'skyPhoto', -1);
        add(u, 'findings');
        c.sim.practice(p, 'logic', 18);
        addMemory(s, p, { kind: 'other', importance: 2, text: '◉ ' + h.t.flight });
      },
      { minutes: 12 },
    );
  if (h.n.skySignal)
    work(
      'traceSky',
      'Analysera radiosignalen|Analyse radio signal',
      38,
      (c) => {
        add(h, 'skySignal', -1);
        add(u, 'radio');
        add(u, 'astro');
        c.sim.practice(p, 'logic', 16);
      },
      { minutes: 15 },
    );
}
