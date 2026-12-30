import type { WorldState, Person } from '../../core/types';
import { type LifeContext, fail } from '../shared';
import { type Square, type Entry, type View, book, add, clamp, log, bond } from './model';
import { point, task, free, type Job } from '../chapter';
import { climate } from '../../sim/air/records';
import {
  type Practice,
  type Mark,
  type Range,
  blooms,
  decodeAim,
  bullseye,
  otherMark,
} from '../../world/woodland';
import { clearing } from '../../world/clearing';
import { addMemory } from '../../sim/relationships';
import { walkingStart } from '../chapter';
import { scheduleVisit, isVisitPending } from '../../sim/visitors';
import { localOrGuest } from '../../sim/city/residents';

export const rangeJobs = ['bow', 'plants', 'round', 'contest'];
const eligible = (p: Person) => !['baby', 'toddler'].includes(p.lifeStage);
export function rangeClosed(s: WorldState) {
  const sky = climate(s)[1];
  return sky === '⛈' || sky === '❄❄';
}
export function findRange(v: View): Range | undefined {
  const { lot, db, s, p } = v;
  const clear = clearing(lot, db);
  const origin = walkingStart(p) ?? lot.entry;
  const { x, z } = origin;
  const avoid = Object.values(s.people)
    .filter((q) => q !== p && q.location.kind === 'lot' && q.location.lotId === lot.id)
    .flatMap((q) => (q.location.kind === 'lot' ? [q.location] : []));
  let best: Range | undefined,
    cost = Infinity;
  for (let i = 1; i < lot.width - 1; i++)
    for (let j = 1; j < lot.depth - 1; j++) {
      const c = Math.hypot(i - x, j - z);
      if (c >= cost) continue;
      for (const [dx, dz] of [
        [0, -1],
        [-1, 0],
        [1, 0],
        [0, 1],
      ]) {
        const tx = i + dx * 4,
          tz = j + dz * 4;
        if (
          !clear(i + dx, j + dz) ||
          !clear(tx - dx, tz - dz) ||
          avoid.some(
            (q) =>
              q.level === 0 &&
              Math.abs(q.x - (i + 2 * dx + 0.5)) < 1 + 2 * Math.abs(dx) &&
              Math.abs(q.z - (j + 2 * dz + 0.5)) < 1 + 2 * Math.abs(dz),
          )
        )
          continue;
        best = { x: i, z: j, tx, tz };
        cost = c;
        break;
      }
    }
  return best;
}
export function fieldSample(v: View) {
  const { h, u, p, lot, day } = v;
  const stage = h.t.regatta ? h.n.round || 0 : (u.n.bow || 0) + (u.n.botany || 0);
  const seed = stage * 31 + day * 19 + lot.id.split('').reduce((sum, c) => sum + c.charCodeAt(0), 0);
  const wind = Math.round(14 * Math.sin(seed * 3.175));
  const distance = Math.max(1, Math.min(4, h.t.regatta ? (stage % 4) + 1 : u.n.range || 1));
  return { seed, wind, distance, herb: (seed + stage * 2) % blooms.length };
}
export const onList = (h: Entry) => h.t.regatta?.split(',').filter(Boolean) ?? [];
// Older competitions only saved a list of IDs and individual points.
export function recoverWoodland(s: WorldState, x: Square) {
  for (const home of Object.values(s.households)) {
    const h = x.books[home.id];
    if (!h?.t.regatta) continue;
    const ids = [
      ...new Set(onList(h).filter((id) => Object.hasOwn(s.people, id) && eligible(s.people[id]))),
    ].slice(0, 12);
    if (!ids.length) {
      delete h.t.regatta;
      continue;
    }
    h.t.regatta = ids.join(',');
    const original = !h.n.roundsMax;
    if (original) h.n.roundsMax = 3;
    h.n.round = Math.min(h.n.roundsMax - 1, Math.max(0, h.n.round || 0));
    if (!Object.hasOwn(s.lots, h.t.forestLot))
      h.t.forestLot = s.people[ids[0]].location.lotId || home.homeLotId || s.activeLotId;
    for (const [i, id] of ids.entries()) {
      const p = book(x, id);
      if (original) {
        p.n.side = i % 2;
        p.n.out = 0;
      }
      if (!p.n.roundScore) p.n.roundScore = 0;
    }
  }
}
export const jersey = (u?: Entry) => (u?.n.side === 1 ? '🔵' : '🟠');
const required = (h: Entry) => ([3, 5, 7, 9].includes(h.n.length38) ? h.n.length38 : 3);
function roster(v: View) {
  const { s, home, local, lot } = v;
  const friends = Object.values(s.people).filter(
    (q) =>
      q.householdId !== home.id &&
      q.location.kind === 'lot' &&
      q.location.lotId === lot.id &&
      !q.cafeVisit &&
      free(s, q),
  );
  return [...local, ...friends].filter(eligible).slice(0, 12);
}
function assign(s: WorldState, h: Entry, ids: string[], elim: boolean, lot: string) {
  const x = s.journal!.square;
  h.t.regatta = ids.join(',');
  h.t.forestLot = lot;
  h.n.round = 0;
  h.n.elimination = Number(elim);
  h.n.roundsMax = elim ? Math.max(1, ids.length - 1) : required(h);
  delete h.t.bench;
  delete h.t.winner;
  delete h.t.lastEvent;
  for (const [i, id] of ids.entries()) {
    const b = book(x, id);
    b.n.roundScore = b.n.out = 0;
    b.n.forestUntil = Math.floor(s.clock.minutes) + 300;
    b.n.side = i % 2;
  }
}
function entrantIds(v: View) {
  const ids = onList(v.h);
  return ids.filter((id) => v.s.people[id] && !v.x.books[id]?.n.out);
}
export function forest(v: View) {
  const { s, x, p, u, h, local, lot, home, act, work, show } = v;
  const ids = onList(h),
    here = roster(v);
  const inside = (id: string) => {
    const a = s.people[id]?.location;
    return a?.kind === 'lot' && a.lotId === lot.id;
  };
  const selected = here.filter((q) => !h.n['no38.' + q.id]);
  const choosing = ids.length === 0;
  const working = s.journal!.chapters.jobs.some((j) => j.house === home.id && j.practice);
  const weather = rangeClosed(s) ? 'Väderpaus|Weather break' : working ? 'Pågår|Under way' : '';
  if (lot.venueType !== 'park') {
    const park = Object.values(s.lots).find((l) => l.venueType === 'park' && l.id !== v.town.t.site1);
    if (park)
      act('walk', '→ ' + park.name, (c) =>
        c.sim.travel(
          local.map((q) => q.id),
          park.id,
        ),
      );
  } else if (home.homeLotId)
    act('return', 'Res hem|Go home', (c) =>
      c.sim.travel(
        local.map((q) => q.id),
        home.homeLotId!,
      ),
    );
  if (h.t.winner) show('🏆 ' + h.t.winner);
  if (!eligible(p)) return;
  if (h.n.herb >= 2)
    work('brew', 'Koka örtmedel|Make herbal remedy', 5, () => {
      add(h, 'herb', -2);
      add(h, 'med');
      for (let i = 0, left = 2; i < blooms.length && left; i++) {
        const count = Math.min(h.n['flower.' + i] || 0, left);
        if (count > 0) {
          add(h, 'flower.' + i, -count);
          left -= count;
        }
      }
    });
  if (h.n.med)
    act(
      'takeMed',
      'Använd på leden|Use on the trail',
      () => {
        add(h, 'med', -1);
        u.n.trailUntil = Math.ceil(s.clock.minutes) + 300;
        p.needs.energy = clamp(p.needs.energy + 12);
      },
      { why: (u.n.trailUntil || 0) > v.now ? '☘' : '' },
    );
  if (!working && choosing) {
    act(
      'range',
      'Träningsavstånd|Practice distance',
      (_, value) => {
        u.n.range = +value;
      },
      {
        options: Array.from({ length: Math.min(4, 1 + Math.floor((u.n.bow || 0) / 2)) }, (_, j) => [
          String(j + 1),
          '★'.repeat(j + 1),
        ]),
      },
    );
    work(
      'bow',
      'Skjut mot tavlan|Target practice',
      55,
      () => {
        add(u, 'bow');
      },
      { why: weather, minutes: 12 },
    );
    work(
      'plants',
      'Identifiera växten|Identify the plant',
      66,
      () => {
        add(u, 'herbs');
        add(h, 'herb');
      },
      { why: weather, minutes: 16 },
    );
    for (const q of here)
      act('pick38.' + q.id, (selected.includes(q) ? '✓ ' : '+ ') + q.firstName, () => {
        h.n['no38.' + q.id] = Number(selected.includes(q));
      });
    act(
      'rounds',
      'Antal omgångar|Number of rounds',
      (_, value) => {
        h.n.length38 = +value;
      },
      { options: [3, 5, 7, 9].map((n) => [String(n), String(n)]) },
    );
    for (const elim of [false, true])
      act(
        elim ? 'contest' : 'challenge',
        elim ? 'Utslagstävling|Elimination' : 'Lagkamp|Team event',
        () => {
          assign(
            s,
            h,
            selected.map((q) => q.id),
            elim,
            lot.id,
          );
        },
        { why: selected.length < 2 ? 'Välj minst två deltagare|Choose at least two people' : '' },
      );
  } else if (!choosing) {
    const active = entrantIds(v);
    const busy = working ? 'Pågår|Under way' : '';
    const allHere = active.every(inside);
    const ready = ids.includes(p.id) || h.t.bench?.split(',').includes(p.id);
    if (ids.includes(p.id) && !u.n.out)
      act(
        'sideline',
        'Bli publik|Spectate',
        () => {
          u.n.out = 1;
          h.t.bench = [...(h.t.bench?.split(',') || []), p.id].join(',');
        },
        { why: busy },
      );
    if (!h.n.round && !h.n.elimination) {
      for (const id of active)
        act(
          'shirt38.' + id,
          jersey(x.books[id]) + ' ' + s.people[id].firstName,
          () => {
            const rec = book(x, id);
            rec.n.side = rec.n.side === 1 ? 0 : 1;
          },
          { why: busy },
        );
    }
    const absent = active
      .map((id) => s.people[id])
      .filter(
        (q) => !inside(q.id) && q.householdId !== home.id && localOrGuest(s, q) && !isVisitPending(s, q.id),
      );
    if (absent.length && lot.id === h.t.forestLot)
      act('regroup', 'Kalla tillbaka deltagare|Invite players back', () => {
        for (const q of absent) {
          const at = Math.ceil(s.clock.minutes) + 24;
          delete book(x, q.id).n.forestUntil;
          scheduleVisit(s, q.id, at, 'woodland:' + q.id + ':' + at, {
            lotId: lot.id,
            invitedBy: p.id,
            curfew: at + 270,
          });
        }
      });
    const sides = new Set(active.map((id) => x.books[id]?.n.side || 0));
    const why =
      weather ||
      (!allHere
        ? 'Samla gruppen|Bring the group together'
        : lot.id !== h.t.forestLot && h.t.forestLot
          ? 'Återvänd till startplatsen|Return to the course'
          : !active.length
            ? 'Ingen tävlar|No contestants'
            : !h.n.elimination && sides.size < 2 && active.length > 1
              ? 'Fördela lagen|Assign teams'
              : '');
    if (ready || local.includes(p))
      work('round', 'Nästa omgång|Next round', 55, () => {}, { why, minutes: 18 });
    act(
      'withdraw38',
      'Avsluta tävlingen|End competition',
      () => {
        for (const id of ids) delete book(x, id).n.forestUntil;
        delete h.t.regatta;
        delete h.t.bench;
      },
      { why: busy },
    );
  }
}
export function beginTrial(c: LifeContext, v: View, key: string, value: string) {
  const { s, p, h, lot, home, x } = v;
  const aim = decodeAim(value);
  if (!aim || key === 'contest') return fail('Choose a target.');
  const outdoor = findRange(v);
  if (!outdoor) return fail('Choose a clear range in the park.');
  const members = key === 'round' ? entrantIds(v) : [p.id];
  if (!members.length || !eligible(p)) return fail('Choose a competitor.');
  const { seed, wind, distance, herb } = fieldSample(v);
  const marks: Record<string, Mark> = {};
  for (const [i, id] of members.entries()) {
    const u = book(x, id);
    const partner = members.find((z) => z !== id && x.books[z]?.n.side === u.n.side);
    const extra =
      partner && key === 'round' && !h.n.elimination ? Math.min(2, x.books[partner]?.n.bow || 0) : 0;
    marks[id] =
      p.id === id
        ? bullseye(aim, distance, wind)
        : otherMark(seed + 37 * i, distance, wind, (u.n.bow || 0) + extra, u.n.herbs || 0, herb);
  }
  const team = [p, ...members.filter((id) => id !== p.id).map((id) => s.people[id])];
  if (key === 'round')
    for (const q of onList(h).map((id) => s.people[id]))
      if (q && !team.includes(q) && free(s, q)) team.push(q);
  const a = v.actions.find((z) => z.key === key);
  if (!a?.minutes || a.why || s.journal!.chapters.jobs.some((j) => j.practice && j.lot === lot.id))
    return fail('Wait for a free target.');
  const trial: Practice = {
    ...outdoor,
    wind,
    distance,
    herb,
    marks,
    members,
    aim,
    round: key === 'round' ? h.n.round || 0 : 0,
  };
  const r = task(c, team, 'square.' + key, a.scene!, a.minutes, point(outdoor.x, outdoor.z), '', 38, 'star');
  if (r.ok) {
    const j = s.journal!.chapters.jobs.find(
      (q) => q.house === home.id && q.key === 'square.' + key && q.who[0] === p.id,
    )!;
    j.practice = trial;
    for (const id of j.who) {
      const person = s.people[id];
      const a = person.queue.find((z) => j.pending.includes(z.id));
      if (a && !members.includes(id)) {
        a.data.spectator = true;
        a.data.scene = 35;
      }
    }
  }
  return r;
}
function settle(s: WorldState, h: Entry, j: Job, trial: Practice) {
  const x = s.journal!.square;
  const ids = trial.members;
  const player = (id: string) => book(x, id);
  const score = (id: string) => player(id).n.roundScore || 0;
  const best = [...ids].sort(
    (a, b) => score(b) - score(a) || trial.marks[b].points - trial.marks[a].points || a.localeCompare(b),
  );
  const current = add(h, 'round');
  let winners: string[] = [];
  if (h.n.elimination) {
    const last = best.pop();
    if (last && ids.length > 1) {
      player(last).n.out = 1;
      h.t.bench = [...(h.t.bench?.split(',') || []), last].join(',');
    }
    if (best.length <= 1) winners = [best[0] || ids[0]];
  } else if (current >= (h.n.roundsMax || 3) || ids.length === 1) {
    const sides = [0, 1]
      .map((side) => ids.filter((id) => (player(id).n.side || 0) === side))
      .filter((team) => team.length);
    const total = (a: string[]) => a.reduce((z, id) => z + score(id), 0) / a.length;
    winners = sides.sort(
      (a, b) => total(b) - total(a) || Math.max(...b.map(score)) - Math.max(...a.map(score)),
    )[0];
    if (sides.length === 2 && total(sides[0]) === total(sides[1])) winners = ids;
  }
  const leaderboard = best
    .concat(ids.filter((id) => !best.includes(id)))
    .map((id) => s.people[id].firstName + ' ' + score(id));
  h.t.lastEvent = leaderboard.join(' · ');
  log(s, j.house, s.people[j.who[0]].firstName, '🏹 ' + current + ' · ' + h.t.lastEvent);
  if (!winners.length) return;
  for (const id of onList(h)) delete book(x, id).n.forestUntil;
  h.t.winner = winners.map((id) => s.people[id].firstName).join(' + ');
  for (const id of winners) {
    add(player(id), 'forestWins');
    add(player(id), 'wins');
    addMemory(s, s.people[id], {
      kind: 'party',
      text: '🏆 ' + h.t.winner + ' · ' + s.lots[j.lot].name,
      importance: 3,
    });
  }
  log(s, j.house, h.t.winner, '🏆 ' + h.t.lastEvent);
  delete h.t.regatta;
  delete h.t.bench;
}
export function finishTrial(c: LifeContext, j: Job) {
  const s = c.s,
    x = s.journal!.square,
    h = book(x, j.house);
  const trial = j.practice;
  if (!trial || rangeClosed(s)) return;
  const gathering = j.key === 'square.round',
    study = j.key !== 'square.bow',
    shot = j.key !== 'square.plants';
  h.n.chapter38 = 1;
  for (const id of j.who) {
    const u = book(x, id),
      p = s.people[id],
      m = trial.marks[id];
    if (!m) {
      add(u, 'spectated');
      p.needs.fun = clamp(p.needs.fun + 13);
      continue;
    }
    const found = m.guessed === trial.herb;
    if (shot) {
      add(u, 'bow');
      u.n.lastAim = m.points;
      u.n.lastAimX = m.x;
      u.n.lastAimY = m.y;
      u.n.rangeBest = Math.max(u.n.rangeBest || 0, m.points);
      if (m.points === 10) add(u, 'bullseyes');
    }
    if (study) {
      add(u, 'botany');
      u.n.lastPick = trial.herb;
      u.n.correct = +found;
      if (found) {
        add(u, 'herbs');
        add(h, 'herb');
        add(h, 'flower.' + trial.herb);
      }
    }
    if (gathering) {
      const team = trial.members.filter((q) => q !== id && x.books[q]?.n.side === u.n.side);
      const mentor = !h.n.elimination && team.find((q) => trial.marks[q].guessed === trial.herb);
      add(u, 'roundScore', m.points + (found ? 6 : mentor ? 3 : 0));
      if (mentor) {
        bond(s, p, s.people[mentor], 3);
        add(u, 'learned');
      }
    }
    c.sim.practice(
      p,
      p.lifeStage === 'child' ? 'creativity' : shot ? 'fitness' : 'logic',
      8 + (shot ? m.points : 0) + (study && found ? 5 : 0),
    );
    p.needs.energy = clamp(p.needs.energy - (u.n.trailUntil > s.clock.minutes ? 1 : 4));
    p.needs.fun = clamp(p.needs.fun + 10);
  }
  if (gathering) settle(s, h, j, trial);
  else
    log(
      s,
      j.house,
      s.people[j.who[0]].firstName,
      shot ? '🏹 ' + trial.marks[j.who[0]].points + '/10' : '☘ ' + blooms[trial.herb][0],
    );
}
