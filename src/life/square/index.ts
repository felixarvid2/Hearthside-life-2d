import {echoControl} from './haunting'
import {thrust} from './fencing'
import {planTrip} from './resort'
import {beginBath} from './baths'
import {setOut,trailControl} from './summit'
import {takeLift,skiSignal} from './piste'
import {rangeJobs,beginTrial} from './forest'
import {launch,command as flyCommand} from './rocketry'
import {decode} from '../../world/tenpin'
import {keepLane,launchValue} from './tenpin'
import {festivalCommands} from './festival'
import {signal} from '../../sim/animals/track'
import type { WorldState, Person } from '../../core/types';
import type { ContentDB } from '../../content/types';
import { type LifeContext, fail, ok, member, note, ref } from '../shared';
import { type Command, view, pay, log, clean, book } from './model';
import { type Job, task } from '../chapter';
import { stations } from '../../content/square';
import { resolveSlots } from '../../world/slots';
import { outing } from './outings';
import { homeLife } from './homeLife';
import { professions } from './profession';
import { district, prepareSite } from './district';
import { chart, sailClub } from '../../world/city/shore';
import { townPage } from './town';
import {request} from '../callout'
import {participant} from './cases'
import {local} from '../chapter'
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
  station?:string,
) {
  const v = view(s, db, p, step);
  if (step < 10) townPage(v);
  else if (step < 20) workPage(v);
  else if (step < 30) farmPage(v);
  else if (step < 42) leisurePage(v);
  else if (step < 50) studioPage(v, end, startedAt);
  else legacyPage(v,end,startedAt);
  if(step===7)festivalCommands(v,end,startedAt);
  workplace(v);
  if (step === 15||step===32) studioPage(v);
  if (step < 10) district(v);
  else if (step < 20) professions(v);
  else if (step < 30) homeLife(v);
  else if (step < 42) outing(v,end);
  if(step===31&&!station){
    const place=v.h.t.lane?.split(',').includes(p.id)?v.h.t.alley:v.u.t.rackLane
    if(place&&v.lot.objects[place]?.defId==='square-bowling'&&!v.lot.objects[place].condition.broken)station=place
  }
  const active = stations.filter((z) => step === z.chapter);
  if (active.length)
    for (const z of active) {
      const o = Object.values(v.lot.objects).find((a) => (!station||a.id===station)&&a.defId === 'square-' + z.id && !a.condition.broken);
      if(!o&&station)for(const a of v.actions)if(z.keys.includes(a.key))a.why='Stationen är inte tillgänglig.|This station is unavailable.'
      if (!o) continue;
      const slot = resolveSlots(v.lot, o, db.objects[o.defId])[0];
      if (!slot) continue;
      for (const a of v.actions)
        if (z.keys.includes(a.key)) {
          a.goal = { ...slot.approach, level: o.level };
          a.station=o.id
          a.minutes = Math.max(5, Math.round((a.minutes || 25) * 0.75));
        }
    }
  if(step===31)keepLane(v);
  return v;
}
export function runSquare(c: LifeContext, a: Command, end = false, startedAt?: number,design?:string,attended?:string[]) {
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
  if(a.step===51&&a.key==='drift'&&!end&&typeof a.value==='string')return echoControl(c,p,a.key,a.value)
  if(a.step===50&&a.key==='foil'&&!end)return thrust(s,p,a.value??'')
  if(a.step===39&&a.key==='summitCue'&&!end)return trailControl(s,p,a.value??'')
  if(a.step===39&&a.key==='skiCue'&&!end)return skiSignal(s,p,a.value??'')
  if(a.step===36&&a.key==='steer'&&!end)return flyCommand(s,p,a.value??'')
  if(a.step===22&&!end&&['dismount','assist','stride','cue'].includes(a.key))return signal(s,p,a.key,a.value??'')?ok:fail('Wait until you approach the marker.')
  if(a.step===40&&a.key==='chart'&&!end){
    if(!a.value||!/^\d{1,2}$/.test(a.value)||+a.value>=35)return fail('Choose a chart location.')
    const i=+a.value
    book(s.journal!.square,p.householdId)
    prepareSite(c,2)
    const port=sailClub(s)
    if(!port)return fail('Wait for the sailing club to open.')
    const r=c.sim.steer(p,'course',chart(port,i%7,Math.floor(i/7)))
    if(r)s.journal!.square.books[p.householdId].n.chapter40=1
    return r?ok:fail('Wait for a safe opening on the water.')
  }
  if(a.step===40 && a.key==='course'&&!end) {
    const pair=a.value?.split(',')||[]
    if(pair.length!==2||pair.some(v=>!v||!Number.isFinite(+v)||v.length>20)||
      s.activeLotId!==s.journal?.square?.books.town?.t.site2)return fail('Choose a point in the sea.')
    return c.sim.steer(p,'course',{x:+pair[0],z:+pair[1]})?ok:fail('Wait for a safe opening on the water.')
  }
  const page = spread(s, c.db, p, a.step, end, startedAt,a.station),
    action = page.actions.find((z) => z.key === a.key),
    value = a.value ?? '';
  if (
    !action ||
    (a.station!==undefined&&(!ref(a.station)||a.station!==action.station))||
    action.link ||
    action.why ||
    !clean(value, a.key === 'install' ? 8192 : a.key==='motif'?1024:320) ||
    (action.input && (!value.trim() || value.length > 36)) ||
    (action.options && !action.options.some((o) => o[0] === value)&&!(a.step===31&&a.key==='bowl'&&decode(value)))
  )
    return fail('Choose an available option.');
  if((end||a.step===41)&&action.binding!==undefined&&value!==action.binding)return fail('Activity cancelled.')
  const { home, h } = page;
  if (action.cost && home.funds < action.cost * 100) return fail('Not enough funds.');
  if (!end && action.minutes) {
    if(a.step===41&&(/^(dig[1-3]?|study[1-3])$/.test(a.key)||a.key.startsWith('offer.'))){
       const site=a.key.startsWith('offer.')?0:2
       if(page.lot.id!==page.town.t['site'+site])return planTrip(c,page,site,a.key,value,[p])
       if(s.journal!.chapters.jobs.some(j=>j.house===home.id&&j.key==='square.'+a.key))return fail('Already in use.')
    }
    if(a.step===36&&a.key==='space')return launch(c,page)
    if(a.step===39&&/^spa[0-5]$/.test(a.key))return beginBath(c,page,a.key,value,attended)
    if(a.step===39&&a.key==='peak')return setOut(c,page,value,attended)
    if(a.step===39&&/^snow[012]$/.test(a.key))return takeLift(c,page,a.key,value)
    if(a.step===38&&rangeJobs.includes(a.key))return beginTrial(c,page,a.key,value)
    const shared = [
      'slide',
      'shoes',
      'tub',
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
      c.s.journal!.chapters.jobs.some((j) => j.lot === page.lot.id && j.key === 'square.' + a.key && (a.key!=='bowl'||j.station===action.station))
    )
      return fail('Already in use.');
    if(a.step===54&&a.key==='harvest'){
      const plant=page.lot.objects[value]
      action.goal={x:plant.x,z:plant.z,level:plant.level}
    }
    const guest=participant(page,a.key)
    if(guest&&!local(s,guest)){
      return request(c,p,{guest,code:'square.'+a.key,step:a.step,minutes:action.minutes,
        value,goal:action.goal,scene:action.scene!})
    }
    return task(
      c,
      [p, ...(guest?[guest]:action.group || [])],
      'square.' + a.key,
      action.scene!,
      action.minutes,
      action.goal,
      a.step===31&&a.key==='bowl'?launchValue(page.u,value):action.binding??value,
      a.step,
      'family',
      action.station,
      a.step===15&&(a.key==='ink'||a.key.startsWith('client.'))?h.t.motif:
        a.step===32&&a.key.startsWith('art32.')?String(h.n.paint||0)+':'+(h.t.motif||''):undefined,
    );
  }
  if (end && !action.minutes) return fail('Activity cancelled.');
  const result = action.run(c, value,design,attended);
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
    { kind: 'square', personId: j.who[0], step: j.n, key: j.key.slice(7), value: j.id, station:j.station },
    true,
    j.at,
    j.design,
    j.who,
  );
  if (!result.ok) note(c, result.reason, j.who[0]);
}
