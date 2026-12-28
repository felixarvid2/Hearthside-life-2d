import type { GameEvent } from '../core/events';
import { isCaregiverStage, isDependentStage } from '../core/lifeStages';
import { addMemory } from '../sim/relationships';
import { addMoodlet } from '../sim/mood';
import { atHome, fail, member, members, minute, natural, note, ok, ref, type LifeContext } from './shared';

export const tasks = ['careFeed', 'careChange', 'careCuddle', 'carePlay', 'careBed'] as const;
export type Task = (typeof tasks)[number];
export const firstNames = {
  careFeed: 'First family meal',
  careChange: 'First changing time',
  careCuddle: 'First cuddle',
  carePlay: 'First game together',
  careBed: 'First bedtime story',
};
export interface Watch {
  childId: string;
  personId: string;
  task: Task;
  at: number;
  last: number;
  status: 'planned' | 'queued' | 'done' | 'missed';
  action?: string;
}
export interface First {
  childId: string;
  personId: string;
  stage: 'baby' | 'toddler';
  task: Task;
  at: number;
  celebrated: boolean;
  memory: string;
}
export type NurseryCommand =
  | { kind: 'carePlan'; childId: string; personId: string; task: Task; at: number }
  | { kind: 'giveCare' | 'removeCare'; childId: string; task: Task }
  | { kind: 'celebrateFirst'; memory: string };
export function validWatch(a: Watch) {
  return (
    ref(a.personId) &&
    ref(a.childId) &&
    tasks.includes(a.task) &&
    minute(a.at) &&
    (a.last === -1 || natural(a.last)) &&
    ['planned', 'queued', 'done', 'missed'].includes(a.status) &&
    (!a.action || ref(a.action))
  );
}
export function validFirst(f: First) {
  return (
    ref(f.childId) &&
    ref(f.personId) &&
    ref(f.memory) &&
    tasks.includes(f.task) &&
    Number.isFinite(f.at) &&
    ['toddler', 'baby'].includes(f.stage) &&
    typeof f.celebrated === 'boolean'
  );
}
function care(c: LifeContext, a: Watch) {
  const child = member(c.s, a.childId),
    person = member(c.s, a.personId);
  if (!child || !person || !atHome(c.s, person) || !atHome(c.s, child))
    return fail('Both people need to be at home.');
  if (a.action && person.queue.some((q) => q.id === a.action)) return fail('Already in the queue.');
  const result = c.sim.queue(a.personId, {
    interactionId: a.task,
    target: { kind: 'person', personId: a.childId },
    source: 'player',
  });
  if (result.ok) {
    a.action = result.actionId;
    a.status = 'queued';
  }
  return result;
}
export function nurseryCommand(c: LifeContext, a: NurseryCommand) {
  const { s } = c,
    j = s.journal!;
  if (a.kind === 'celebrateFirst') {
    const f = j.firsts.find((x) => x.memory === a.memory),
      child = f && member(s, f.childId);
    if (!f || !child || f.celebrated) return fail('Choose a new milestone.');
    if (!atHome(s, child)) return fail('Come home first.');
    const present = members(s).filter((p) => atHome(s, p));
    if (present.length < 2) return fail('Wait for a family member to come home.');
    f.celebrated = true;
    for (const p of present) {
      addMoodlet(c.db, p, 'celebrating', s.clock.minutes, 'family');
      if (p !== child)
        addMemory(s, p, {
          kind: 'other',
          importance: 3,
          withId: child.id,
          text: child.firstName + ' · ' + firstNames[f.task],
        });
    }
    note(c, child.firstName + ' ★ ' + firstNames[f.task], child.id);
    return ok;
  }
  const child = member(s, a.childId);
  if (!child || !isDependentStage(child.lifeStage)) return fail('Choose a baby or toddler.');
  const old = j.care.find((x) => x.childId === child.id && x.task === a.task);
  if (a.kind === 'giveCare') return old ? care(c, old) : fail('Assign a caregiver first.');
  if (a.kind === 'carePlan') {
    const p = member(s, a.personId);
    if (!p || !isCaregiverStage(p.lifeStage) || !tasks.includes(a.task) || !minute(a.at))
      return fail('Choose a caregiver and time.');
    j.care.push({ childId: child.id, task: a.task, personId: p.id, at: a.at, last: -1, status: 'planned' });
  }
  j.care = j.care.filter((x) => x !== old);
  return ok;
}
export function nurseryEvent(c: LifeContext, e: GameEvent) {
  const { s } = c,
    j = s.journal!;
  if (e.type === 'action.finished' && e.interactionId.startsWith('care')) {
    for (const a of j.care)
      if (a.action === e.actionId) {
        a.status = e.result === 'done' ? 'done' : 'missed';
        delete a.action;
      }
  }
  if (e.type === 'birthday' && e.stage !== 'toddler') j.care = j.care.filter((x) => x.childId !== e.personId);
  if (e.type !== 'care.given') return;
  const child = member(s, e.childId),
    task = e.interactionId as Task;
  if (!child || !tasks.includes(task) || (child.lifeStage !== 'baby' && child.lifeStage !== 'toddler'))
    return;
  if (j.firsts.some((f) => f.childId === child.id && f.task === task && f.stage === child.lifeStage)) return;
  const memory = addMemory(s, child, {
    kind: 'other',
    importance: 3,
    withId: e.personId,
    text: firstNames[task],
  });
  j.firsts.unshift({
    childId: child.id,
    personId: e.personId,
    stage: child.lifeStage,
    task,
    at: s.clock.minutes,
    celebrated: false,
    memory: memory.id,
  });
  if (j.firsts.length > 400) j.firsts.length = 400;
  note(c, child.firstName + ' · ' + memory.text, child.id);
}
export function nurseryTick(c: LifeContext) {
  const { s } = c;
  for (const a of s.journal!.care) {
    if (s.clock.minutes % 1440 !== a.at || a.last >= s.clock.minutes || !member(s, a.childId)) continue;
    a.last = s.clock.minutes;
    const r = care(c, a);
    if (!r.ok) a.status = 'missed';
  }
}
