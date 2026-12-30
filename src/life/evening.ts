import {localOrGuest} from '../sim/city/residents';
import { freeSurfaceTiles } from '../sim/cooking';
import { isDishStation } from '../content/capabilities';
import { pairMoment, together } from './village';
import type { WorldState, Person, TilePos } from '../core/types';
import { active, member, fail, natural, ok, ref, type LifeContext } from './shared';
import { rotatedSize, facingTo } from '../core/geometry';
import { walkingStart } from './chapter';
import { tileKey } from '../core/ids';
import type { Tile } from '../core/nav';
import { scheduleVisit, isVisitPending } from '../sim/visitors';
import { hashString } from '../sim/context';
import { transact } from '../core/state';
import { shiftOn } from '../sim/careers';
import { applyRelDelta } from '../sim/relationships';
import { project, legacyAction, legacyTick, type Succession, readLegacy } from './station';

export type Pair = {
  suspended?: number;
  surface?: { x: number; z: number; id: string };
  paint?: number;
  kind: string;
  table: string;
  lot: string;
  players: string[];
  ids: string[];
  score: number[];
  turn: number;
  next: number;
  start: number;
  auto: boolean;
  end: number;
  shot: number;
  bank: boolean;
};
export type Club = {
  name: string;
  badge: string;
  members: string[];
  day: number;
  lot: string;
  until: number;
  meet: number;
  entries: string[];
  votes: Record<string, string>;
  champ: string;
  bracket: string[];
  trophies: string[];
  last: string;
  show: boolean;
};
type Rails = { tiles: string; link: string; stops: string; alternate: boolean };
export type Evening = {
  pairs: Pair[];
  clubs: Record<string, Club>;
  rails: Record<string, Rails>;
  legacy: Succession;
};
export type EventAction = {
  kind: 'evening';
  action: string;
  personId: string;
  id?: string;
  value?: string;
  n?: number;
  m?: number;
  ids?: string[];
  flag?: boolean;
};
export function readEvening(s: WorldState, x?: Evening): Evening {
  const data: Evening = { pairs: [], clubs: {}, rails: {}, legacy: readLegacy(s, x?.legacy) };
  const valid = (v: string[]) =>
    Array.isArray(v) && v.length <= 80 && v.every((i) => ref(i) && !!s.people[i]);
  if (Array.isArray(x?.pairs))
    data.pairs = x.pairs
      .filter(
        (p) =>
          p &&
          valid(p.players) &&
          p.players.length === 2 &&
          Array.isArray(p.ids) &&
          p.ids.length === 2 &&
          p.ids.every(ref) &&
          s.lots[p.lot] &&
          ['dance', 'train', 'pool', 'hug', 'read', ...together].includes(p.kind) &&
          Array.isArray(p.score) &&
          p.score.length === 2 &&
          p.score.every(natural) &&
          [p.next, p.start, p.turn, p.end, p.shot].every(Number.isFinite) &&
          [0, 1].includes(p.turn) &&
          typeof p.table === 'string',
      )
      .slice(0, 64);
  for (const [id, b] of Object.entries(x?.clubs || {}))
    if (
      ref(id) &&
      s.households[id] &&
      b &&
      typeof b.name === 'string' &&
      typeof b.badge === 'string' &&
      /^[01]{25}$/.test(b.badge) &&
      [b.members, b.entries, b.bracket, b.trophies].every(valid) &&
      b.votes &&
      typeof b.votes === 'object' &&
      [b.day, b.until, b.meet].every(natural)
    )
      data.clubs[id] = b;
  for (const [id, r] of Object.entries(x?.rails || {}))
    if (
      ref(id) &&
      r &&
      /^[0-7]{18}$/.test(r.tiles) &&
      /^[0-3]{18}$/.test(r.stops) &&
      typeof r.link === 'string'
    )
      data.rails[id] = r;
  return data;
}
export const oval = () => ({
  tiles: '411115200002311116',
  link: '',
  stops: '000000000000000000',
  alternate: false,
});
// Each cell has north,east,south,west exits. Switches take the alternate branch on request.
export const exits = ['', '13', '02', '01', '12', '23', '30', '123'];
export function railPath(tiles: string, alternate = false) {
  const width = tiles.length / 3,
    start = tiles.search(/[1-7]/),
    path: number[] = [];
  if (start < 0) return path;
  let i = start,
    from = Number(exits[+tiles[i]][0]);
  for (let n = 0; n < tiles.length * 2; n++) {
    const ports = exits[+tiles[i]];
    if (!ports?.includes(String(from))) break;
    path.push(i);
    const choices = ports.replace(String(from), '');
    const d = Number(choices[alternate && choices.length > 1 ? 1 : 0]);
    if ((d === 1 && i % width === width - 1) || (d === 3 && i % width === 0)) break;
    i += [-width, 1, width, -1][d];
    from = (d + 2) % 4;
    if (i === start && path.length > 3 && exits[+tiles[i]].includes(String(from))) return path;
  }
  return [];
}
export function club(s: WorldState, h = s.activeHouseholdId): Club {
  return (s.journal!.evening.clubs[h] ??= {
    name: '',
    members: [],
    day: 5,
    lot: s.activeLotId,
    badge: '0010001110111110111000100',
    until: 0,
    meet: 0,
    entries: [],
    votes: {},
    bracket: [],
    champ: '',
    trophies: [],
    last: '',
    show: false,
  });
}
export const here = (p: Person, lot: string) => p?.location.kind === 'lot' && p.location.lotId === lot;
const busy = (p: Person) => p.queue.some((a) => a.source !== 'autonomy' && !a.cancelRequested);
export function start(c: LifeContext, a: EventAction, p: Person, q: Person) {
  const { s, db } = c,
    l = s.lots[s.activeLotId],
    e = s.journal!.evening,
    kind = a.action,
    station =
      kind === 'dishes'
        ? Object.values(l.objects).find((z) => isDishStation(db.objects[z.defId]) && !z.condition.broken)?.id
        : a.id,
    o = l.objects[station || ''],
    game = ['pool', 'train'].includes(kind);
  if (
    !q ||
    q === p ||
    !here(p, l.id) ||
    !here(q, l.id) ||
    busy(p) ||
    busy(q) ||
    [p, q].some((w) => ['baby', 'toddler'].includes(w.lifeStage)) ||
    e.pairs.some((x) => x.players.includes(p.id) || x.players.includes(q.id))
  )
    return fail('Choose two free people on this lot.');
  if (
    game &&
    (!o ||
      o.defId !== (kind === 'pool' ? 'billiard-table' : 'model-railway') ||
      e.pairs.some((x) => x.table === o.id) ||
      Object.values(s.people).some((w) =>
        w.queue.some((i) => i.target.kind === 'object' && i.target.objectId === o.id),
      ))
  )
    return fail('Choose a free table.');
  if (
    kind === 'pool' &&
    Object.values(s.journal!.trades).some((t) =>
      t.shops.some((x) => x.type === 12 && x.branch?.station[3] === o.id && x.branch.returns.length),
    )
  )
    return fail('Reserved for a club.');
  if (kind === 'train') {
    const r = e.rails[o.id] || oval();
    if (!railPath(r.tiles, r.alternate).length) return fail('Connect the track first.');
  }
  if (p.location.kind !== 'lot') return fail('Come home first.');
  let goals: TilePos[] = [];
  const near = game || kind === 'dishes';
  if (near && !o) return fail('No working sink or dishwasher.');
  const x = near ? o.x : Math.floor(p.location.x),
    z = near ? o.z : Math.floor(p.location.z),
    level = near ? o.level : p.location.level;
  const { w, d } = near ? rotatedSize(db.objects[o.defId].footprint, o.rot) : { w: 1, d: 1 };
  const spots = near
    ? [
        [x, z + d],
        [x + w - 1, z - 1],
        [x - 1, z],
        [x + w, z + d - 1],
        [x + w - 1, z + d],
        [x, z - 1],
      ]
    : [
        [x, z],
        [x + 1, z],
        [x, z + 1],
        [x - 1, z],
        [x, z - 1],
      ];
  if (kind === 'dishes') spots.push([x - 1, z + d], [x + w, z + d], [x - 1, z - 1], [x + w, z - 1]);
  // For a rotated table use its actual edge. Assign the pair together,
  // avoiding positions which would block a partner who has further to walk.
  const options = near && o.pose ? c.sim.nav.standTilesNear(l.id,o.id).map(t=>({...t,level}))
    :spots.map(([x,z])=>({x,z,level}))
  const walks = [p,q].map(who => {
    const start=walkingStart(who)
    return options.map(t=>{
      if(!start||(!('at' in t)&&!c.sim.nav.isWalkable(l.id,t.level,t.x,t.z)))return null
      return c.sim.nav.findPath(l.id,start.level,start,[t])
    })
  })
  let best=Infinity
  const contains=(walk:Tile[],tile:TilePos)=>walk.some(t=>tileKey(t.level??level,t.x,t.z)===tileKey(tile.level,tile.x,tile.z))
  for(const [i,a] of options.entries())for(const [j,b] of options.entries()){
    if(a.x===b.x&&a.z===b.z)continue
    const u=walks[0][i],v=walks[1][j]
    if(!u||!v)continue
    const penalty=Number(contains(u,b))+Number(contains(v,a))
    const separation=Math.hypot(a.x-b.x,a.z-b.z)
    const score=Math.max(u.length,v.length)+.3*(u.length+v.length)+12*penalty+
      (game?Math.max(0,1.8-separation)*2:3*Math.abs(separation-1))
    if(score<best){best=score;goals=[a,b]}
  }
  if (goals.length < 2) return fail('Leave two free spaces beside the table.');
  const handoff = ['passCup', 'bread', 'parcel'].includes(kind);
  const occupied = [p, q].some(
    (w) =>
      w.queue.some((a) => a.data.carried || a.data.itemTaken) ||
      Object.values(s.people).some((t) => t.carriedBy === w.id),
  );
  const pair: Pair = {
    kind,
    lot: l.id,
    table: near ? o.id : '',
    players: [p.id, q.id],
    ids: [],
    score: [0, 0],
    turn: 0,
    start: 0,
    next: 0,
    auto: !a.flag,
    end: 0,
    shot: 0,
    bank: false,
  };
  if (handoff) {
    // Serve on a free adjacent surface when someone has their hands full,
    // or when passing a basket along a dining table.
    if (kind === 'parcel') pair.paint = e.legacy.projects[p.id]?.color;
    if (
      occupied ||
      kind === 'bread' ||
      (s.weather?.current === 'rain' && !l.floors[level + ':' + x + ':' + z])
    ) {
      const tiles = Object.values(l.objects)
        .flatMap((obj) => {
          const def = db.objects[obj.defId];
          if (
            !def ||
            obj.level !== level ||
            obj.condition.broken ||
            !['counter', 'dining', 'end', 'coffee', 'desk'].includes(def.subcategory || '')
          )
            return [];
          return freeSurfaceTiles({ state: s, content: db }, l.id, { def, obj }).map((t) => ({
            ...t,
            id: obj.id,
            d: Math.max(...goals.map((u) => Math.hypot(u.x - t.x, u.z - t.z))),
          }));
        })
        .filter((t) => t.d <= 2.25)
        .sort((a, b) => a.d - b.d);
      if (tiles.length) pair.surface = { id: tiles[0].id, x: tiles[0].x, z: tiles[0].z };
    }
  }
  for (const [i, who] of [p, q].entries()) {
    const result = c.sim.queue(who.id, {
      interactionId: 'playTogether',
      source: who.isNpc ? 'schedule' : 'player',
      target: { kind: 'tile', ...goals[i] },
      // A brisk walk to the table keeps both players ready together.
      data: { duet: kind, table: pair.table, ...(game?{pace:1.1}:{}) },
    });
    if (!result.ok) {
      if (i) c.sim.cancel(p.id, pair.ids[0]);
      return result;
    }
    pair.ids.push(result.actionId);
  }
  e.pairs.push(pair);
  return ok;
}
function stroke(c: LifeContext, r: Pair, aim?: number, power?: number, bank = false) {
  const { s } = c,
    now = s.clock.minutes,
    i = r.turn,
    p = s.people[r.players[i]],
    skill = p.skills.logic?.level || 1;
  const success =
    aim === undefined
      ? hashString(p.id + now) % 10 < 5 + skill / 2
      : Math.abs(aim - (bank ? 24 : 67)) <= 6 + skill && Math.abs(power! - (bank ? 82 : 55)) <= 12 + skill;
  if (success) r.score[i]++;
  r.shot = now;
  r.bank = bank;
  r.next = now + 5;
  const b = club(s, pairHome(s, r));
  b.last = p.firstName + ' ' + (success ? '✓' : '×') + '  ' + r.score.join(' – ');
  if (r.score[i] >= 3) {
    const skill = (p.skills.logic ??= { level: 1, xp: 0 });
    skill.xp += 12;
    r.end = now + 2;
    b.champ = p.id;
    if (b.bracket.length >= 2 && b.bracket.slice(0, 2).every((id) => r.players.includes(id)))
      advance(b, p.id);
  } else r.turn = 1 - i;
}
function pairHome(s: WorldState, r: Pair) {
  return s.people[r.players[0]].householdId;
}
function advance(b: Club, winner: string) {
  b.bracket.splice(0, 2);
  b.bracket.push(winner);
  if (b.bracket.length === 1) {
    b.champ = winner;
    b.trophies = [winner, ...b.trophies].slice(0, 40);
    b.bracket = [];
  }
}
export function invite(s: WorldState, p: Person, lotId: string, at: number, end: number, by: string) {
  if (localOrGuest(s,p) && p.location.lotId!==lotId && !isVisitPending(s, p.id))
    scheduleVisit(s, p.id, at, 'club:' + p.id + ':' + at, { lotId, invitedBy: by, curfew: end });
}
export function eveningAction(c: LifeContext, a: EventAction) {
  const { s } = c,
    e = s.journal!.evening,
    p = member(s, a.personId),
    id = a.id || '',
    v = a.value || '',
    q = s.people[v],
    b = club(s),
    n = a.n || 0,
    l = s.lots[s.activeLotId],
    now = Math.ceil(s.clock.minutes);
  const no = fail('Check the time, location and participants.');
  if (!p || !natural(n) || v.length > 100 || id.length > 120) return no;
  switch (a.action) {
    case 'dance':
    case 'hug':
    case 'read':
    case 'pool':
    case 'train':
      return start(c, a, p, q);
    case 'shot':
    case 'auto': {
      const r = e.pairs.find((r) => r.kind === 'pool' && r.lot === l.id && r.table === id);
      if (!r || r.end) return no;
      if (a.action === 'auto') {
        r.auto = !r.auto;
        return ok;
      }
      if (!r.start || r.next > now || r.auto || !Number.isFinite(a.m)) return no;
      stroke(c, r, n, a.m, a.flag);
      return ok;
    }
    case 'rails': {
      if (
        l.objects[id]?.defId !== 'model-railway' ||
        !/^([0-7]{18})[0-3]{18}$/.test(v) ||
        !railPath(v.slice(0, 18), a.flag).length
      )
        return fail('Connect the track first.');
      const link = a.ids?.[0] || '';
      if (link && (link === id || l.objects[link]?.defId !== 'model-railway')) return no;
      e.rails[id] = { tiles: v.slice(0, 18), stops: v.slice(18), link, alternate: !!a.flag };
      return ok;
    }
    case 'invite': {
      if (!q || q === p || !localOrGuest(s,q) || q.location.lotId===s.activeLotId || isVisitPending(s, q.id)) return no;
      const day = Math.floor(now / 1440),
        at = Math.max(now + 2, day * 1440 + 930),
        end = day * 1440 + n;
      if (at >= end || n > 1380 || n < 960) return no;
      invite(s, q, l.id, at, end, p.id);
      return ok;
    }
    case 'club': {
      const ids = [...new Set([p.id, ...(a.ids || [])])];
      if (
        !v.trim() ||
        !/^([01]{25})$/.test(id) ||
        n > 6 ||
        ids.length > 12 ||
        !ids.every((x) => ref(x) && s.people[x])
      )
        return no;
      Object.assign(b, { name: v.slice(0, 28), badge: id, members: ids, day: n, lot: l.id });
      return ok;
    }
    case 'party': {
      if (!b.name || b.lot !== l.id || !here(p, l.id)) return no;
      b.until = now + 180;
      b.meet = now;
      b.votes = {};
      b.show = true;
      for (const i of b.members) if (s.people[i]) invite(s, s.people[i], l.id, now + 1, b.until, p.id);
      return ok;
    }
    case 'exhibit': {
      const model = e.legacy.projects[p.id];
      const ready = model?.step === 3 && now >= model.next;
      const table = ['model-railway', 'billiard-table'].includes(l.objects[id]?.defId);
      if (
        (model?.step ? !ready : !table) ||
        b.entries.includes(p.id) ||
        b.entries.length >= 12 ||
        !here(p, l.id)
      )
        return no;
      if (b.name && b.lot !== l.id) return no;
      b.lot = l.id;
      b.entries.push(p.id);
      b.show = true;
      return ok;
    }
    case 'vote':
      if (!b.show || !b.entries.includes(v) || p.id === v || b.votes[p.id]) return no;
      b.votes[p.id] = v;
      return ok;
    case 'return':
      b.show = false;
      b.entries = [];
      b.votes = {};
      return ok;
    case 'bracket': {
      const ids = [...new Set(a.ids || [])];
      if (![4, 8].includes(ids.length) || ids.some((i) => !b.members.includes(i))) return no;
      for (let i = ids.length - 1; i > 0; i--) {
        const j = hashString(ids[i] + now) % (i + 1);
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      b.bracket = ids;
      b.champ = '';
      return ok;
    }
    case 'delay':
      if (b.bracket.length < 4) return no;
      b.bracket.push(...b.bracket.splice(0, 2));
      return ok;
    case 'bye':
      if (
        b.bracket.length < 2 ||
        !b.bracket.slice(0, 2).includes(v) ||
        !here(q, l.id) ||
        here(s.people[b.bracket.find((i) => i !== v)!], l.id)
      )
        return no;
      advance(b, v);
      return ok;
    default:
      return legacyAction(c, a, p);
  }
}
export function discover(s: WorldState, id: string, interest: string) {
  if (!s.journal?.evening || !s.people[id]) return;
  const f = project(s.journal.evening.legacy, id);
  const tries = (f.tries ??= {});
  tries[interest] = (tries[interest] || 0) + 1;
}
export function eveningTick(c: LifeContext) {
  const { s } = c,
    e = s.journal!.evening,
    now = s.clock.minutes;
  legacyTick(c);
  for (const [hid, b] of Object.entries(e.clubs)) {
    if (!s.households[hid]) continue;
    if (
      now % 1440 === 1020 &&
      Math.floor(now / 1440) % 7 === b.day &&
      b.name &&
      s.activeLotId === b.lot &&
      s.activeHouseholdId === hid &&
      b.until <= now
    ) {
      b.meet = now;
      b.until = now + 180;
      for (const id of b.members)
        if (s.people[id] && !shiftOn(c.db, s.people[id], Math.floor(now / 1440)))
          invite(s, s.people[id], b.lot, now + 1, b.until, b.members[0]);
    }
    if (b.show && b.until > now && b.entries.length)
      for (const p of Object.values(s.people))
        if (here(p, b.lot) && p.householdId !== hid && !b.votes[p.id]) {
          const ids = b.entries.filter((id) => id !== p.id);
          if (ids.length) b.votes[p.id] = ids[hashString(p.id + b.meet) % ids.length];
        }
  }
  for (const r of [...e.pairs]) {
    if (r.suspended !== undefined) {
      const [p, q] = r.players.map((i) => s.people[i]);
      if (!p || !q || !s.lots[r.lot]?.objects[r.table] || now - r.suspended >= 1440) {
        e.pairs.splice(e.pairs.indexOf(r), 1);
        continue;
      }
      if (s.activeLotId !== r.lot || !here(p, r.lot) || !here(q, r.lot) || busy(p) || busy(q)) continue;
      e.pairs.splice(e.pairs.indexOf(r), 1);
      const res = start(
        c,
        { kind: 'evening', action: 'pool', personId: p.id, id: r.table, flag: !r.auto },
        p,
        q,
      );
      if (res.ok) Object.assign(e.pairs.at(-1)!, { score: r.score, turn: r.turn });
      else e.pairs.push(r);
      continue;
    }
    const who = r.players.map((id) => s.people[id]),
      acts = who.map((p, i) => p?.queue.find((a) => a.id === r.ids[i]));
    const obj = s.lots[r.lot]?.objects[r.table];
    const broken =
      (!!r.table && !obj) || acts.some((a, i) => !a || a.cancelRequested || !here(who[i], r.lot));
    if (broken || (r.end && now >= r.end)) {
      e.pairs.splice(e.pairs.indexOf(r), 1);
      who.forEach((p, i) => {
        if (acts[i]) c.sim.cancel(p.id, r.ids[i]);
      });
      if (!broken && ['pool', 'train'].includes(r.kind))
        for (const id of r.players) discover(s, id, r.kind === 'train' ? 'rail' : 'pool');
      if (!broken) applyRelDelta(s, who[0].id, who[1].id, { friendship: 3 }, now);
      if (!broken && r.kind === 'train' && e.rails[r.table]?.stops.includes('1'))
        transact(s, c.events, pairHome(s, r), e.rails[r.table].link ? 4000 : 1500, 'family', 'Model railway');
      continue;
    }
    if (!acts.every((a) => a?.phase === 'perform')) continue;
    if (!r.start) {
      r.start = now;
      r.next = now + (r.auto ? 3 : 0);
      if (r.kind !== 'pool') r.end = now + (r.kind === 'hug' ? 7 : together.includes(r.kind) ? 14 : 30);
    }
    pairMoment(c, r);
    who.forEach((p, i) => {
      const loc = p.location,
        other = who[1 - i].location;
      if (loc.kind === 'lot' && other.kind === 'lot') {
        const size = obj ? rotatedSize(c.db.objects[obj.defId].footprint, obj.rot) : null;
        loc.facing = facingTo(
          loc.x,
          loc.z,
          obj ? obj.x + size!.w / 2 : other.x,
          obj ? obj.z + size!.d / 2 : other.z,
        );
      }
      if (now - r.start < 50) {
        p.needs.fun = Math.min(
          100,
          p.needs.fun +
            (e.legacy.projects[p.id]?.hobby === (r.kind === 'train' ? 'rail' : r.kind) ? 0.95 : 0.55),
        );
        p.needs.social = Math.min(100, p.needs.social + 0.4);
      }
    });
    if (r.kind === 'pool' && !r.end && r.next <= now && r.auto) stroke(c, r);
    if (now - r.start > 120 && !r.end) r.end = now + 1;
  }
}
