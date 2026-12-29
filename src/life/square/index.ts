import type { WorldState, Person } from '../../core/types';
import type { ContentDB } from '../../content/types';
import { type LifeContext, fail, ok, member, note, ref } from '../shared';
import { type Command, view, pay, log, clean } from './model';
import { type Job, task } from '../chapter';
import { stations } from '../../content/square';
import { resolveSlots } from '../../world/slots';
import { outing } from './outings';
import { homeLife } from './homeLife';
import { professions } from './profession';
import { district } from './district';
import { townPage } from './town';
import { workplace } from './practice';
import { workPage } from './work';
import { farmPage } from './farm';
import { leisurePage } from './leisure';
import { studioPage } from './studio';
import { legacyPage } from './legacy';

export function spread(
  s: WorldState,
  db: ContentDB,
  p: Person,
  step: number,
  end = false,
  startedAt?: number,
) {
  const v = view(s, db, p, step);
  if (step < 10) townPage(v);
  else if (step < 20) workPage(v);
  else if (step < 30) farmPage(v);
  else if (step < 42) leisurePage(v);
  else if (step < 50) studioPage(v, end, startedAt);
  else legacyPage(v);
  workplace(v);
  if (step === 15) studioPage(v);
  if (step < 10) district(v);
  else if (step < 20) professions(v);
  else if (step < 30) homeLife(v);
  else if (step < 42) outing(v);
  const active = stations.filter((z) => step === z.chapter);
  if (active.length)
    for (const z of active) {
      const o = Object.values(v.lot.objects).find((a) => a.defId === 'square-' + z.id && !a.condition.broken);
      if (!o) continue;
      const slot = resolveSlots(v.lot, o, db.objects[o.defId])[0];
      if (!slot) continue;
      for (const a of v.actions)
        if (z.keys.includes(a.key)) {
          a.goal = { ...slot.approach, level: o.level };
          a.minutes = Math.max(5, Math.round((a.minutes || 25) * 0.75));
        }
    }
  return v;
}
export function runSquare(c: LifeContext, a: Command, end = false, startedAt?: number) {
  const { s } = c,
    p = member(s, a.personId);
  if (!p || !ref(a.key) || !Number.isInteger(a.step) || a.step < 0 || a.step >= 60)
    return fail('Unknown chapter.');
  if (
    !end &&
    a.step === 59 &&
    s.journal!.chapters.jobs.some((j) => j.house === p.householdId && j.key === 'square.pass')
  )
    return fail('Handing over keys.');
  const page = spread(s, c.db, p, a.step, end, startedAt),
    action = page.actions.find((z) => z.key === a.key),
    value = a.value ?? '';
  if (
    !action ||
    action.link ||
    action.why ||
    !clean(value, a.key === 'install' ? 900 : 320) ||
    (action.input && (!value.trim() || value.length > 36)) ||
    (action.options && !action.options.some((o) => o[0] === value))
  )
    return fail('Choose an available option.');
  const { home, h } = page;
  if (action.cost && home.funds < action.cost * 100) return fail('Not enough funds.');
  if (!end && action.minutes) {
    const shared = [
      'slide',
      'shoes',
      'tub',
      'spa0',
      'concert',
      'bowl',
      'build',
      'dig',
      'wash',
      'dry0',
      'dry1',
      'round',
      'race',
      'pass',
    ];
    if (
      shared.includes(a.key) &&
      c.s.journal!.chapters.jobs.some((j) => j.lot === page.lot.id && j.key === 'square.' + a.key)
    )
      return fail('Already in use.');
    return task(
      c,
      [p, ...(action.group || [])],
      'square.' + a.key,
      action.scene!,
      action.minutes,
      action.goal,
      value,
      a.step,
    );
  }
  if (end && !action.minutes) return fail('Activity cancelled.');
  const result = action.run(c, value);
  if (result && !result.ok) return result;
  if (action.cost) pay(c, home.id, -action.cost, action.title.split('|')[0]);
  if (!['move0', 'move1', 'move2', 'move3'].includes(a.key))
    log(s, home.id, p.firstName, action.title.split('|')[0]);
  h.n['chapter' + a.step] = 1;
  return ok;
}
export function finishSquare(c: LifeContext, j: Job) {
  if (j.house !== c.s.activeHouseholdId || j.lot !== c.s.activeLotId) return;
  const result = runSquare(
    c,
    { kind: 'square', personId: j.who[0], step: j.n, key: j.key.slice(7), value: j.id },
    true,
    j.at,
  );
  if (!result.ok) note(c, result.reason, j.who[0]);
}
