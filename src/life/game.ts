import type { WorldState } from '../core/types';
import type { GameEvent } from '../core/events';
import type { Result } from '../game/api';
import type { ContentDB } from '../content/types';
import { natural, fail, type LifeContext } from './shared';
import { routineCommand, routineTick, routineValid, type Routine, type RoutineCommand } from './routines';

export interface Journal {
  routines:Routine[];
}
export type LifeCommand = RoutineCommand;

export function entries<T>(v: T[] | undefined, validate:(item:T)=>boolean, max=200):T[] {
  return Array.isArray(v)?v.slice(0,max).filter(x=>{try{return !!x && validate(x);}catch{return false;}}):[];
}
/** Optional, version-tolerant extension of the save. No scheduled jobs are inferred for an older world. */
export function prepareJournal(s:WorldState,db:ContentDB) {
  const raw:Partial<Journal>=s.journal??{};
  s.journal={
    routines:entries(raw.routines,r=>routineValid(r)&&(r.last===-1||natural(r.last))&&natural(r.queued)&&!!s.people[r.personId]),
  };
}
export function manage(c:LifeContext,a:LifeCommand):Result {
  switch(a.kind) {
    case 'routine': case 'routineNow': case 'removeRoutine':return routineCommand(c,a);
    default:return fail('Unknown choice.');
  }
}
export function observe(c:LifeContext,e:GameEvent) {
  if(e.type==='tick' && Number.isInteger(e.minutes)) {
    routineTick(c);
  }
}
