import {finishTour} from './square/museum'
import {finishCall} from './village'
import {calledTaxi} from './taxi'
import {judge} from './square/fair'
import {finishPet} from './year'
import {atVenue} from './venueContext';
import type { WorldState } from '../core/types';
import type { GameEvent } from '../core/events';
import { type LifeContext, member, fail, natural, ref } from './shared';
import {finishCouple} from './couple'
import { type Choice, type Chapters, chapters, syncJobs, stop } from './chapter';
import {campResult} from './square/events'
import {shiftFinished} from './square/work'
import {scoreBout,fencingTick} from './square/fencing'
import {resolveStory} from './square/moments'
import {careerDone} from './square/vocations'
import {finishSquare} from './square'
import {arcDone} from './arcLife'
import { runWeek, weekTick, weekDone, validWeek } from './week';
import { runShop, shopFinish, sale, validShop } from './workshop';
import { runCamp, campTick, campFinish, validCamp } from './tallskar';
export function readChapters(s: WorldState, x?: Chapters) {
  const out = chapters(s, x);
  for (const id of Object.keys(s.households)) {
    const w = x?.weeks?.[id],
      b = x?.shops?.[id],
      t = x?.camps?.[id];
    if (w && validWeek(w)) out.weeks[id] = w;
    if (b && validShop(b)) out.shops[id] = b;
    if (t && validCamp(t, s)) out.camps[id] = t;
  }
  return out;
}
export function chapterAction(c: LifeContext, a: Choice) {
  if (
    !member(c.s, a.personId) ||
    !natural(a.n ?? 0) ||
    (a.id && !ref(a.id)) ||
    (a.other && !ref(a.other)) ||
    (a.ids && (!Array.isArray(a.ids) || !a.ids.every(ref))) ||
    (a.days && (!Array.isArray(a.days) || !a.days.every((n) => natural(n) && n < 7))) ||
    (a.point && ![a.point.x, a.point.z, a.point.level].every(natural))
  )
    return fail('Invalid choice.');
  return a.page === 'week' ? runWeek(c, a) : a.page === 'shop' ? runShop(c, a) : runCamp(c, a);
}
import {afterBath} from './square/baths'
import {nextPitch} from './square/summit'
import {scoreRun} from './square/piste'
import {finishTrial} from './square/forest'
import {missionResult} from './square/rocketry'
export function chapterEvent(c: LifeContext, e: GameEvent) {
  const k = c.s.journal?.chapters;
  if (!k) return;
  if (e.type === 'tick' && Number.isInteger(e.minutes)) {
    syncJobs(c);
    fencingTick(c);
    weekTick(c);
    campTick(c);
  }
  if (e.type !== 'action.finished') return;
  if (e.interactionId === 'sit') sale(c, e.actionId, e.result === 'done');
  if (e.interactionId !== 'chapterTask') return;
  const job = k.jobs.find((j) => j.pending.includes(e.actionId));
  if (!job) return;
  c=atVenue(c,job.house,job.lot);
  if (e.result !== 'done') {
    stop(c, job);
    return;
  }
  job.pending.splice(job.pending.indexOf(e.actionId), 1);
  if (job.pending.length) return;
  stop(c, job);
  if(job.key==='village.call')return finishCall(c,job)
  if(job.key==='taxi.call')return calledTaxi(c,job)
  if(job.key==='couple')return finishCouple(c,job)
  if(job.n===39&&/^square\.spa[0-5]$/.test(job.key))return afterBath(c,job)
  if(job.ascent)return nextPitch(c,job)
  if(job.descent)return scoreRun(c,job)
  if(job.practice)return finishTrial(c,job)
  if(job.key==='square.space'&&job.orbit)return missionResult(c,job)
  if(job.key==='museum.tour')return finishTour(c,job)
  if(job.key==='fair.judge')return judge(c,job)
  if(job.key.startsWith('pet.'))return finishPet(c,job)
  if(job.key==='outing.square')return campResult(c,job)
  if(job.bout)return scoreBout(c,job)
  if(job.key==='creator.story')return resolveStory(c,job)
  if(job.key==='creator.shift')return careerDone(c,job)
  if(job.key==='shift.extra')return shiftFinished(c,job)
  if(job.key.startsWith('square.'))return finishSquare(c,job)
  if (/^(arc\.|first\.|ball$|friends$)/.test(job.key)) return arcDone(c,job)
  if (job.key.startsWith('camp')) campFinish(c, job);
  else if (['craft', 'drawer', 'folding'].includes(job.key)) shopFinish(c, job);
  else weekDone(c, job);
}
