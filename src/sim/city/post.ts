import { insertAction, makeAction } from '../queue';
// Handover happens during the van's actual service stop. A delayed or
// diverted round cannot deliver anything by the old printed timetable.
import type { WorldState, Person } from '../../core/types';
import type { SimCtx } from '../context';
import { cityOf, doorId } from '../../world/city/blocks';
import { lineMap, calls } from '../../world/city/lines';
import { schedule, geometry, runId } from './services';
import { book, add } from '../../life/square/model';
import { trade } from '../../life/enterprise';
import { scopedWorld } from '../../life/venueContext';
import { newId } from '../../core/ids';
import { addFeed, transact } from '../../core/state';
import { applyRelDelta } from '../relationships';
import { member, active, fail, ok, type LifeContext } from '../../life/shared';
import { passageFor, travelFor } from './connections';

export type Mail = {
  id: string;
  sender: string;
  to: string;
  created: number;
  kind: 'produce' | 'letter' | 'card';
  text: string;
  card?: number;
  picked?: number;
  pickedBy?: string;
  at?: number;
  carriedBy?: string;
  opened?: number;
  collecting?: string;
  queueTime?: number;
};
export type PostAction = { kind: 'post'; personId: string } & (
  | { action: 'produce' | 'collect' }
  | { action: 'send'; to: string; text: string; card?: number }
);
export const postCards = ['🦊', '🐸', '🦋', '🐻', '🐬'];
export function addressOf(s: WorldState, id: string) {
  const p = s.people[id];
  return p ? s.households[p.householdId]?.homeLotId : undefined;
}
const trim = (v: string) =>
  v
    .replace(/[<>\x00-\x1f|]/g, '')
    .trim()
    .slice(0, 200);
export function postService(s: WorldState, id: string) {
  id = doorId(s, id);
  return lineMap(cityOf(s)).list.find(
    (v) => v.service === 'post' && v.stations.some((stop) => stop.id === id),
  );
}
export function eta(s: WorldState, id: string) {
  id = doorId(s, id);
  const line = postService(s, id);
  if (!line) return;
  const now = s.clock.minutes,
    running = s.passages ?? {};
  let at = Infinity;
  for (const r of Object.values(running)) {
    if (r.publicRun?.service !== 'post' || r.end <= now) continue;
    const c = calls(r).find((v) => v.id === id && v.close >= now);
    if (c) at = Math.min(at, (c.open + c.close) / 2);
  }
  for (const time of schedule(line, now + 0.01, now + 2880)) {
    if (running[runId(line, time)]) continue;
    const call = calls(geometry(line, time)).find((v) => v.id === id);
    if (call) {
      at = Math.min(at, (call.open + call.close) / 2);
      break;
    }
  }
  return isFinite(at) ? Math.max(now, at) : undefined;
}
export function restoreMail(s: WorldState) {
  if (!s.post) return;
  const seen = new Set<string>();
  const stamp = (n?: number) => n === undefined || (Number.isFinite(n) && n >= 0);
  s.post = !Array.isArray(s.post)
    ? []
    : s.post.slice(-768).filter((m) => {
        if (
          !m ||
          typeof m.id !== 'string' ||
          seen.has(m.id) ||
          m.id.length > 120 ||
          !s.people[m.to]?.id ||
          !s.people[m.sender]?.id ||
          typeof m.text !== 'string' ||
          !Number.isFinite(m.created) ||
          !stamp(m.picked) ||
          !stamp(m.at) ||
          !stamp(m.opened) ||
          !stamp(m.queueTime) ||
          !['produce', 'letter', 'card'].includes(m.kind) ||
          (m.kind === 'card' && (!Number.isInteger(m.card) || m.card! < 0 || m.card! >= postCards.length)) ||
          (m.at !== undefined && m.picked === undefined) ||
          (m.opened !== undefined && m.at === undefined)
        )
          return false;
        seen.add(m.id);
        m.text = trim(m.text);
        if (m.collecting && !s.people[m.collecting]) delete m.collecting;
        if (typeof m.pickedBy !== 'string') delete m.pickedBy;
        if (typeof m.carriedBy !== 'string') delete m.carriedBy;
        return true;
      });
}
const place = (s: WorldState, p: Person) => s.households[p.householdId]?.homeLotId;
export function nearBox(s: WorldState, p: Person) {
  const l = p.location;
  if (l.kind !== 'lot' || l.lotId !== place(s, p)) return false;
  const a = s.lots[l.lotId]?.entry;
  return !!a && l.level === a.level && Math.hypot(l.x - a.x - 0.5, l.z - a.z - 0.5) < 1.9;
}
export function inbox(s: WorldState, owner: string) {
  return (s.post ?? []).filter(
    (m) => s.people[m.to]?.householdId === owner && m.opened === undefined && m.at !== undefined,
  );
}
function releaseMail(ctx: Pick<SimCtx, 'state' | 'events' | 'now'>, m: Mail, by: Person) {
  const s = ctx.state,
    receiver = s.people[m.to],
    from = s.people[m.sender];
  if (
    !s.journal ||
    !receiver ||
    m.opened !== undefined ||
    m.at === undefined ||
    by.householdId !== receiver.householdId ||
    !nearBox(s, by)
  )
    return;
  delete m.collecting;
  delete m.queueTime;
  m.opened = ctx.now;
  if (m.kind === 'produce') {
    const owner = receiver.householdId;
    trade(scopedWorld(s, owner, s.households[owner].homeLotId!)).produce += 10;
  } else {
    if (m.kind === 'card') add(book(s.journal.square, receiver.id), 'card' + m.card, 1);
    if (from) {
      applyRelDelta(
        s,
        receiver.id,
        from.id,
        { friendship: m.kind === 'card' ? 5 : 3, familiarity: 2 },
        ctx.now,
      );
      applyRelDelta(s, from.id, receiver.id, { friendship: 1, familiarity: 2 }, ctx.now);
    }
    receiver.needs.social = Math.min(100, receiver.needs.social + 6);
  }
  if (!by.isNpc)
    addFeed(
      s,
      ctx.events,
      'info',
      m.kind === 'produce' ? 'Ten fresh ingredients arrived.' : 'Mail for ' + receiver.firstName + '.',
      by.id,
    );
}
export function post(c: LifeContext, a: PostAction) {
  const s = c.s,
    hh = active(s),
    home = hh.homeLotId,
    sender = member(s, a.personId),
    now = s.clock.minutes;
  const bad = fail('That choice is no longer available.');
  if (!sender || !home || !s.journal || ['baby', 'toddler'].includes(sender.lifeStage)) return bad;
  if (a.action === 'collect') {
    const due = inbox(s, hh.id);
    if (!due.length) return fail('No mail yet.');
    if (nearBox(s, sender)) {
      for (const m of due) releaseMail({ state: s, events: c.events, now }, m, sender);
      return ok;
    }
    const entry = s.lots[home].entry;
    const result =
      sender.location.kind === 'lot' && sender.location.lotId === home
        ? c.sim.queue(sender.id, { interactionId: 'goHere', target: { kind: 'tile', ...entry } })
        : c.sim.direct({ kind: 'streetMove', personId: sender.id, lotId: home, target: { ...entry } });
    if (!result.ok) return result;
    for (const m of due) {
      m.collecting = sender.id;
      m.queueTime = now;
    }
    return ok;
  }
  const list = (s.post ??= []);
  if (
    list.filter((m) => m.opened === undefined && s.people[m.sender]?.householdId === hh.id).length >= 16 ||
    !postService(s, home)
  )
    return fail('No collection available.');
  let m: Mail;
  if (a.action === 'produce') {
    if (sender.lifeStage === 'child') return bad;
    const receipt = transact(s, c.events, hh.id, -2600, 'groceries', 'Grocery delivery');
    if (!receipt.ok) return fail('Not enough funds.');
    m = {
      id: newId(s, 'mail'),
      sender: sender.id,
      to: sender.id,
      kind: 'produce',
      text: '',
      created: now,
      picked: now,
    };
  } else if (a.action === 'send') {
    const receiver = s.people[a.to],
      dest = receiver && place(s, receiver);
    if (
      !receiver?.id ||
      !dest ||
      receiver.householdId === hh.id ||
      !postService(s, dest) ||
      typeof a.text !== 'string'
    )
      return bad;
    const text = trim(a.text),
      card = a.card;
    if (card === undefined && !text) return bad;
    if (
      card !== undefined &&
      (!Number.isInteger(card) ||
        card < 0 ||
        card >= postCards.length ||
        !(s.journal.square.books[sender.id]?.n['card' + card] > 0))
    )
      return bad;
    const receipt = transact(s, c.events, hh.id, -100, 'purchase', 'Postage');
    if (!receipt.ok) return fail('Not enough funds.');
    if (card !== undefined) add(book(s.journal.square, sender.id), 'card' + card, -1);
    m = {
      id: newId(s, 'mail'),
      sender: sender.id,
      to: a.to,
      kind: card === undefined ? 'letter' : 'card',
      text,
      created: now,
      ...(card === undefined ? {} : { card }),
    };
  } else return bad;
  list.push(m);
  if (list.length > 480) s.post = list.filter((v, i) => !v.opened || i >= list.length - 260);
  return ok;
}

export function deliveries(ctx: SimCtx) {
  const { state: s, now } = ctx;
  if (!s.post?.length) return;
  const pending = s.post.filter((m) => m.opened === undefined);
  if (!pending.length) return;
  for (const r of Object.values(s.passages ?? {})) {
    if (r.publicRun?.service !== 'post' || now < r.start || now > r.end) continue;
    for (const stop of calls(r)) {
      if (now < (stop.open + stop.close) / 2 || now > stop.close) continue;
      for (const m of pending) {
        if (m.at !== undefined) continue;
        if (m.picked === undefined) {
          if (
            doorId(s, addressOf(s, m.sender) ?? '') === stop.id &&
            m.created <= (stop.open + stop.close) / 2
          ) {
            m.picked = now;
            m.pickedBy = r.id;
          }
          continue;
        }
        // If the addresses are on different rounds, the parcel must first
        // get to the sorting depot. Never transfer in the middle of a run.
        if (m.pickedBy && r.id !== m.pickedBy && (s.passages?.[m.pickedBy] || r.start < m.picked)) continue;
        if (m.picked <= (stop.open + stop.close) / 2 && doorId(s, addressOf(s, m.to) ?? '') === stop.id) {
          m.at = now;
          m.carriedBy = r.id;
          const p = s.people[m.to];
          if (p && !p.isNpc) addFeed(s, ctx.events, 'info', 'Mail is waiting at the gate.', m.to);
        }
      }
    }
  }
  for (const m of pending) {
    if (m.at === undefined) continue;
    const receiver = s.people[m.to],
      p = m.collecting ? s.people[m.collecting] : receiver;
    if (!p || !receiver || p.householdId !== receiver.householdId) {
      delete m.collecting;
      continue;
    }
    if (m.collecting) {
      if (nearBox(s, p)) releaseMail(ctx, m, p);
      else if (
        now - (m.queueTime ?? 0) > 1 &&
        !p.queue.some((a) => a.interactionId === 'goHere' || a.interactionId === 'travelTo') &&
        !travelFor(s, p.id)
      ) {
        delete m.collecting;
        delete m.queueTime;
      }
    } else if (
      p.isNpc &&
      Number.isInteger(now) &&
      !passageFor(s, p.id) &&
      p.location.kind === 'lot' &&
      p.location.lotId === place(s, p)
    ) {
      if (nearBox(s, p)) releaseMail(ctx, m, p);
      else if (!p.queue.length && now % 3 === 0 && !['baby', 'toddler'].includes(p.lifeStage)) {
        const a = s.lots[p.location.lotId].entry;
        if (ctx.nav.isWalkable(p.location.lotId, a.level, a.x, a.z)) {
          insertAction(
            ctx,
            p,
            makeAction(ctx, p, { interactionId: 'goHere', target: { kind: 'tile', ...a } }, 'schedule'),
          );
          m.collecting = p.id;
          m.queueTime = now;
        }
      }
    }
  }
}
