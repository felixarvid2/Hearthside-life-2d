import {TICK_MINUTES} from '../core/clock';
import {postOf} from '../world/city/body';
import type { CareerDef } from '../content/types';
import { contracts, workplaces } from '../content/jobs';
import type { Person } from '../core/types';
import { addFeed, transact } from '../core/state';
import { formatMoney } from '../core/money';
import { addSkillXp } from './skills';
import { checkPromotion, shiftWindowOf, type ShiftWindow } from './careers';
import { checkAspiration } from './aspirations';
import type { SimCtx } from './context';

export type WorkAction = { kind: 'workday'; personId: string } & (
  | { action: 'station'; index: number; careful: boolean }
  | { action: 'accept'; index: number }
  | { action: 'work' | 'deliver' | 'abandon' }
);
export const priority = (day: number) => day % 4;
export const duration = (careful: boolean) => (careful ? 65 : 35);
export const fee = (def: CareerDef, level: number, index: number) =>
  Math.round(def.levels[level - 1].hourlyWage * [1.5, 2.25, 3.25][index]);
export const projectLength = (index: number) => 3 + index;
export function projectCheck(ctx: SimCtx, p: Person) {
  const cs = p.career,
    project = cs?.project;
  if (!cs || !contracts[cs.careerId] || !project || project.step >= projectLength(project.brief))
    return 'Choose a commission.';
  if (p.location.kind !== 'lot' || p.location.lotId !== ctx.state.households[p.householdId]?.homeLotId)
    return 'Return home first.';
  return null;
}
export function workOnProject(ctx: SimCtx, p: Person) {
  if (projectCheck(ctx, p)) return;
  const cs = p.career!,
    project = cs.project!,
    def = ctx.content.careers[cs.careerId];
  project.step++;
  addSkillXp(ctx, p, def.skills[0], 22);
  addSkillXp(ctx, p, def.skills[1], 10);
  if (project.step === projectLength(project.brief))
    addFeed(
      ctx.state,
      ctx.events,
      'career',
      p.firstName + ' · ' + contracts[def.id][project.brief] + ' · Ready to deliver',
      p.id,
    );
}
const fail = (reason: string) => ({ ok: false as const, reason });
const ok = { ok: true } as const;
export function workday(ctx: SimCtx, a: WorkAction) {
  const s = ctx.state,
    p = s.people[a.personId],
    cs = p?.career;
  if (!p || p.isNpc || p.householdId !== s.activeHouseholdId || !cs) return fail('Choose a person.');
  const def = ctx.content.careers[cs.careerId];
  if (a.action === 'station') {
    const shift = cs.shift,
      w = shift && shiftWindowOf(ctx.content, p, shift.occurrence);
    if (
      !w ||
      !def.active ||
      !workplaces[def.id] ||
      shift?.status !== 'atWork' ||
      p.location.kind !== 'offlot' ||
      p.location.place !== 'work' || !postOf(p)
    )
      return fail('Wait for work or school.');
    if (
      !Number.isInteger(a.index) ||
      a.index < 0 ||
      a.index >= 4 ||
      cs.site?.until ||
      cs.site?.done.includes(a.index)
    )
      return fail('Choose another station.');
    const start = Math.max(ctx.now, w.start),
      until = start + duration(a.careful);
    if (until > w.end) return fail('Not enough time left.');
    cs.site = {
      station: a.index,
      previous: cs.site?.station ?? -1,
      done: cs.site?.done ?? [],
      bonus: cs.site?.bonus ?? 0,
      start,
      until,
      careful: a.careful,
    };
    return ok;
  }
  if (
    !def.freelance ||
    p.location.kind !== 'lot' ||
    p.location.lotId !== s.households[p.householdId]?.homeLotId
  )
    return fail('Return home first.');
  if (p.queue.some((x) => x.interactionId === 'freelanceWork')) return fail('Finish your current task.');
  if (a.action === 'accept') {
    if (cs.project || !Number.isInteger(a.index) || a.index < 0 || a.index > 2)
      return fail('Choose a commission.');
    cs.project = { brief: a.index, step: 0, started: ctx.now };
    return ok;
  }
  const project = cs.project;
  if (!project) return fail('Choose a commission.');
  if (a.action === 'abandon') {
    delete cs.project;
    return ok;
  }
  if (a.action !== 'deliver' || project.step !== projectLength(project.brief))
    return fail('Finish your current task.');
  const label = contracts[def.id][project.brief],
    amount = fee(def, cs.level, project.brief);
  const result = transact(s, ctx.events, p.householdId, amount, 'wage', def.name + ' · ' + label, {
    occurrence: 'gig:' + p.id + ':' + project.started,
  });
  if (!result.ok) return result;
  delete cs.project;
  cs.daysWorked++;
  cs.performance = Math.min(100, cs.performance + 10 + project.brief * 3);
  ctx.events.emit({ type: 'career', personId: p.id, what: 'paid', amount });
  addFeed(s, ctx.events, 'money', p.firstName + ' · ' + label + ' · +' + formatMoney(amount), p.id);
  checkPromotion(ctx, p, def);
  checkAspiration(ctx, p);
  return ok;
}

// Runs from the real shift clock, including while the player is watching another household member.
export function finishStation(ctx: SimCtx, p: Person, w: ShiftWindow) {
  const cs = p.career!,
    x = cs.site!;
  if (!x.until || ctx.now < x.until) return;
  const post=postOf(p);
  // A station must be reached, and the task must get actual time on the
  // equipment. A busy station may delay this task beyond its shift.
  if(post?.key!=='station:'+x.station||post.reached===undefined||ctx.now<post.reached+(x.careful?36:14)){
    if(ctx.now<w.end)x.until=ctx.now+TICK_MINUTES;
    else x.until=0;
    return;
  }
  x.until = 0;
  x.done.push(x.station);
  const urgent = x.station === priority(w.day) && ctx.now <= w.start + 90;
  const bonus = Math.round(
    w.level.hourlyWage * ((x.careful ? 0.65 : 0.3) + (urgent ? 0.75 : 0) + (x.done.length === 4 ? 1 : 0)),
  );
  x.bonus += bonus;
  cs.performance = Math.min(100, cs.performance + (x.careful ? 4 : 2) + (urgent ? 3 : 0));
  addSkillXp(ctx, p, w.career.skills[x.station % 2], x.careful ? 32 : 16);
  transact(
    ctx.state,
    ctx.events,
    p.householdId,
    bonus,
    'career',
    w.career.name + ' · Station ' + (x.station + 1),
    { occurrence: 'station:' + w.occurrence + ':' + x.station },
  );
  addFeed(
    ctx.state,
    ctx.events,
    'career',
    p.firstName + ' · ' + w.career.name + ' · +' + formatMoney(bonus),
    p.id,
  );
}
