import type { WorldState, Person } from '../../core/types';
import type { ContentDB } from '../../content/types';
import { bodyOf } from '../../world/city/body';
import { soundOf, soundField, type Source } from './acoustics';
import { quietHours } from '../../life/square/agreements';
import { book, bond, log, clamp, type View } from '../../life/square/model';

/** Only residents in earshot are affected. Compare the sound at their
 * actual head position, including when a tenant is visiting another flat. */
export function disturbance(s: WorldState, db: ContentDB, p: Person, source: Source) {
  const x = s.journal!.square,
    now = s.clock.minutes;
  let field: ReturnType<typeof soundField> | undefined;
  const loud = new Map<string, number>();
  for (const q of Object.values(s.people)) {
    if (q.householdId === p.householdId || !s.households[q.householdId]) continue;
    const dest = bodyOf(q);
    if (!dest || s.households[q.householdId].homeLotId !== dest.lotId) continue;
    const agreement = x.leases.find(
      (a) => a.tenant === q.householdId || (a.tenant === p.householdId && a.owner === q.householdId),
    );
    if (agreement ? !quietHours(agreement, now) : now % 1440 >= 420 && now % 1440 < 1320) continue;
    const b = x.books[q.householdId];
    if (b && now < (b.n.quietUntil || 0)) continue;
    const sleeping =
      q.anim.id === 'sleep' ||
      (q.queue[0]?.phase === 'perform' && /sleep|nap/i.test(q.queue[0].interactionId));
    field ??= soundField(s, db, source);
    const level = field(dest),
      threshold = sleeping ? 39 : 55;
    if (level < threshold) continue;
    loud.set(q.householdId, Math.max(level, loud.get(q.householdId) ?? 0));
    const impact = Math.min(sleeping ? 12 : 4, 1 + Math.ceil((level - threshold) / 3));
    q.needs.energy = clamp(q.needs.energy - impact);
    bond(s, q, p, -(sleeping ? 2 : 1));
    const head = book(x, q.id);
    head.n.lastDb = level;
    head.n.disturbed = Math.floor(now);
  }
  for (const [house, db] of loud) {
    const b = book(x, house);
    b.t.noise = p.id;
    b.n.noiseLevel = db;
    b.n.noiseAt = Math.floor(now);
    b.n.quietUntil = Math.floor(now) + 60;
    log(s, house, p.firstName, '🔊 ' + db + ' dB · ' + s.lots[source.lotId].name);
  }
  return loud;
}
export function listen(s: WorldState, db: ContentDB, p: Person, key?: string) {
  const source = soundOf(s, db, p, key);
  if (source) disturbance(s, db, p, source);
}
export function streetSounds(s: WorldState, db: ContentDB) {
  for (const p of Object.values(s.people)) listen(s, db, p);
  for (const j of s.journal?.chapters.jobs || []) {
    if (j.started === undefined) continue;
    const who = s.people[j.who[0]];
    if (who && bodyOf(who)?.lotId === j.lot) listen(s, db, who, j.key);
  }
  for (const e of s.homeEvents || []) {
    const who = s.people[e.hostId];
    if (e.status === 'running' && who && bodyOf(who)?.lotId === e.lotId) listen(s, db, who, 'party');
  }
}
export function noisePage(v: View) {
  const { step, h, x, s, p, show, act, work, now, home } = v;
  if (step !== 3) return;
  const volume = h.n.volume || 0;
  act(
    'soundLevel',
    'Volym hemma|Home volume',
    (_, n) => {
      h.n.volume = +n;
    },
    {
      options: [-24, -12, -6, 0, 6, 10].map((n) => [
        '' + n,
        (n === volume ? '✓ ' : '') + (n > 0 ? '+' : '') + n + ' dB',
      ]),
    },
  );
  const q = s.people[h.t.noise];
  if (!q || now - (h.n.noiseAt ?? now) > 2880) return;
  const db = h.n.noiseLevel || 0;
  const at = (h.n.noiseAt || 0) % 1440;
  show(
    '🔊 ' +
      q.firstName +
      ' · ' +
      db +
      ' dB · ' +
      String(Math.floor(at / 60)).padStart(2, '0') +
      ':' +
      String(at % 60).padStart(2, '0'),
  );
  const a = x.leases.find((l) => l.tenant === home.id);
  work(a ? 'quiet.' + a.id : 'quiet', 'Be om lugn och ro|Ask for quiet', 88, () => {
    bond(s, p, q, 2);
    const source = book(x, q.householdId);
    source.n.hush = Math.floor(s.clock.minutes) + 480;
    log(s, q.householdId, p.firstName, '☾ 8 h · ' + db + ' dB');
    delete h.t.noise;
  });
}
