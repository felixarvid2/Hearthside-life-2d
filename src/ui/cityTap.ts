import {echoOf} from '../world/city/spirits'
import {dialCab} from './live/dispatch'
import {atAddress,animalChoices} from './live/nearby'
import {mailbox} from './hud/mailbox';
import { lineChoice, timetable } from './hud/timetable';
import type { Shell } from './hud/shell';
import type { PickResult, Result } from '../game/api';
import type { Person } from '../core/types';
import { bodyOf, postOf } from '../world/city/body';
import { cityOf, flats } from '../world/city/blocks';
import { passageFor, travelFor } from '../sim/city/connections';
import { sample } from '../world/city/itinerary';
import { stations } from '../life/schoolDay';
import { poolAt } from '../world/pools';
import { t } from './book/text';
import { rowButton } from './kit/controls';
import { modal, toast } from './kit/components';
import { h } from './kit/dom';
import { openWorkplace } from './hud/workplace';
import { activities } from './live/phone';
import { hoursText, venueInfo } from '../world/neighbourhood';
import { formatClock } from '../core/clock';
import { transport, routeModes } from '../sim/journey';

type At = { x: number; y: number };
function indicate(sh: Shell, r: Result, ripple: () => void) {
  if (r.ok) {
    sh.sound('tap');
    ripple();
  } else {
    sh.sound('error');
    toast(r.reason, 'warning', 2600);
  }
  return true;
}
function address(sh: Shell, p: Person, lotId: string, done: (r: Result) => boolean) {
  const api = sh.api,
    s = api.state()!,
    lot = s.lots[lotId],
    city = cityOf(s);
  if (!lot) return;
  const m = modal({ title: lot.name });
  const from = s.lots[p.location.lotId ?? s.activeLotId] ?? s.lots[s.activeLotId];
  const mode = transport(s, from, lot),
    v = venueInfo(lot);
  const visitors = Object.values(s.people).filter((o) => bodyOf(o)?.lotId === lot.id);
  const line = h('p', {
    class: 'muted-note',
    text: [v && hoursText(v), visitors.map((o) => o.firstName).join(' · ')].filter(Boolean).join(' · '),
  });
  if (line.textContent) m.body.append(line);
  const rows = h('div', { class: 'menu-choices' });
  rows.append(
    rowButton({
      icon: 'center',
      title: t('Visa tomten', 'View property'),
      onClick: () => {
        m.close();
        api.view.focusPlot(lotId);
      },
    }),
  );
  if(lot.kind==='residential'&&!lot.buildSiteFor)
    rows.append(rowButton({icon:'letter',title:t('Brevlåda','Mailbox'),onClick:()=>{m.close();mailbox(sh,p,lotId)}}))
  const site=city.plots.get(lotId);
  if(site?.steps){
    for(const unit of flats(city,site))if(unit.id!==lotId){
      const label=unit.lift?unit.lift<0?t('Källare','Cellar'):t('Våning ','Floor ')+unit.lift/3:t('Entréplan','Ground floor')
      rows.append(rowButton({icon:'stairs',title:unit.lot.name,subtitle:label,onClick:()=>{
        m.close();api.view.focusPlot(unit.id);address(sh,p,unit.id,done)
      }}))
    }
  }
  const timetableRow = lineChoice(sh, p, lotId, () => m.close());
  if (timetableRow) rows.append(timetableRow);
  const go = (walk: boolean) => {
    const r = api.manage({ kind: 'streetMove', personId: p.id, lotId, walk });
    if (r.ok) m.close();
    done(r);
  };
  if (p.location.kind !== 'lot' || p.location.lotId !== lot.id) {
    if(mode===5){
      rows.append(rowButton({icon:'stairs',title:t('Ta trappan','Take the stairs'),subtitle:p.firstName,onClick:()=>go(false)}))
    } else if (mode && !travelFor(s, p.id)) {
      const [sv, en] = routeModes[mode].split('|');
      rows.append(
        rowButton({ icon: 'car', title: t(sv, en), subtitle: p.firstName, onClick: () => go(false) }),
      );
    }
    if (mode!==5&&(!mode || city.plots.get(from.id)?.island === city.plots.get(lot.id)?.island)) {
      rows.append(
        rowButton({
          icon: 'walk',
          title: t('Gå hit', 'Walk here'),
          subtitle: p.firstName,
          onClick: () => go(true),
        }),
      );
    }
  }
  if(p.location.kind==='lot'&&p.location.lotId!==lotId&&mode!==5&&lotId!==s.journal?.chapters.island&&!lot.buildSiteFor)
    rows.append(rowButton({icon:'car',title:t('Ring taxi hit','Call a taxi here'),onClick:()=>{m.close();dialCab(sh,p,lotId)}}))
  if(s.journal)rows.append(rowButton({icon:'list',title:t('Aktiviteter här','Things to do here'),onClick:()=>{
    m.close()
    activities(sh,'nearby',lotId,{title:lot.name,list:atAddress(s,lot)})
  }}))
  for (const other of visitors) {
    const mine = other.householdId === s.activeHouseholdId && !other.isNpc;
    rows.append(
      rowButton({
        icon: 'person',
        title: [other.firstName, other.lastName].join(' '),
        subtitle: mine ? t('Följ', 'Follow') : t('Visa på plats', 'Show here'),
        onClick: () => {
          m.close();
          if (mine) api.select(other.id);
          api.view.focusPerson(other.id);
        },
      }),
    );
  }
  m.body.append(rows);
  m.footer.append(
    h('button', { class: 'btn btn-ghost', text: t('Stäng', 'Close'), onClick: () => m.close() }),
  );
}
function onTheMove(sh: Shell, p: Person, other: Person, done: (r: Result) => boolean) {
  const api = sh.api,
    s = api.state()!,
    route = passageFor(s, other.id),
    assignment = postOf(other);
  const lot = assignment?.lotId ?? route?.to;
  const m = modal({ title: other.firstName + ' ' + other.lastName });
  const rows = h('div', { class: 'menu-choices' });
  const subtitle = [lot && s.lots[lot]?.name, route && !route.stand && formatClock(route.end)]
    .filter(Boolean)
    .join(' · ');
  rows.append(
    rowButton({
      icon: 'center',
      title: t('Följ', 'Follow'),
      subtitle,
      onClick: () => {
        m.close();
        api.view.focusPerson(other.id);
      },
    }),
  );
  if (route?.purpose==='paddle' && s.journal?.chapters?.camps[s.activeHouseholdId]?.paddle?.occurrence===route.id) {
    rows.append(rowButton({icon:'map',title:t('Kanottur','Canoe trip'), onClick:()=>{m.close();activities(sh,'camp');}}));
  }
  if (lot && other !== p) {
    rows.append(
      rowButton({
        icon: 'map',
        title: t('Besök', 'Visit') + ' · ' + s.lots[lot].name,
        onClick: () => {
          m.close();
          address(sh, p, lot, done);
        },
      }),
    );
  }
  if (route?.stand && route.end <= s.clock.minutes && other !== p) {
    rows.append(
      rowButton({
        icon: 'walk',
        title: t('Gå fram', 'Walk over'),
        onClick: () => {
          const pos = sample(route.stops, s.clock.minutes);
          const r = api.manage({
            kind: 'streetMove',
            personId: p.id,
            stop: { x: pos.x + 0.6, z: pos.z },
            walk: true,
          });
          if (r.ok) m.close();
          done(r);
        },
      }),
    );
  }
  if (other !== p)
    rows.append(
      rowButton({
        icon: 'people',
        title: t('Kvartersliv', 'Neighbourhood life'),
        onClick: () => {
          m.close();
          activities(sh, 'village', other.id);
        },
      }),
    );
  m.body.append(rows);
}
// Return false for the ordinary local menu. When an actor is out in the
// street even their home is a destination, including its pool and furniture.
export function cityTap(sh: Shell, pick: PickResult, at: At, ripple: () => void) {
  const { api } = sh,
    s = api.state(),
    id = api.selected();
  if (!s || !id) return false;
  const actor = s.people[id],
    loc = actor?.location,
    lotId = pick.lotId ?? s.activeLotId,
    lot = s.lots[lotId];
  if (!actor || !lot) return false;
  const done = (r: Result) => indicate(sh, r, ripple);
  const echo=echoOf(s)
  if(pick.kind==='spirit'){
     activities(sh,'51',undefined,{target:'echo.'+pick.owner})
     return true
  }
  if(echo?.pilot===id&&(pick.kind==='floor'||pick.kind==='address')){
     const t=pick.kind==='floor'?{...pick.tile,level:pick.level}:lot.entry
     done(api.manage({kind:'square',step:51,key:'drift',value:[lotId,t.x+.5,t.z+.5,t.level].join(','),personId:id}))
     return true
  }
  const clue=s.journal?.square.books[actor.id]
  if(pick.kind==='floor'&&clue?.t.case13&&clue.t.sceneLot===lotId&&!clue.n.photoEvidence&&
     clue.n.traceLevel===pick.level&&pick.tile.x===clue.n.traceX&&pick.tile.z===clue.n.traceZ&&
     loc?.kind==='lot'&&loc.lotId===lotId&&lotId===s.activeLotId){
    done(api.manage({kind:'square',step:13,key:'evidence',personId:id}))
    return true
  }
  if(pick.kind==='ruin'){activities(sh,'41',undefined,{target:'ruin.'+pick.room});return true}
  if(pick.kind==='resort'){activities(sh,'39',undefined,{target:'resort.'+pick.key});return true}
  if(pick.kind==='piste'){activities(sh,'39',undefined,{target:'piste.'+pick.grade});return true}
  if(pick.kind==='range'){activities(sh,'38');return true}
  if(pick.kind==='tents'){activities(sh,'37');return true}
  if(pick.kind==='rocket'){activities(sh,'36');return true}
  if(pick.kind==='festival'){activities(sh,'7');return true}
  if(pick.kind==='animal'){
    animalChoices(sh,pick.animalId)
    return true
  }
  if(pick.kind==='mailbox'){
    mailbox(sh,actor,pick.lotId,pick.line);
    return true;
  }
  if (pick.kind === 'busStop') {
    timetable(sh, actor, pick.lotId, pick.line);
    return true;
  }
  if (pick.kind === 'address') {
    address(sh, actor, pick.lotId, done);
    return true;
  }
  if (pick.kind==='sea') {
    done(api.manage({kind:'square',step:40,key:'course',personId:id,
      value:pick.at.x.toFixed(3)+','+pick.at.z.toFixed(3)}))
    return true
  }
  if (pick.kind === 'street')
    return done(api.manage({ kind: 'streetMove', personId: id, stop: pick.at, walk: true }));
  if (pick.kind === 'person') {
    const other = s.people[pick.personId];
    if (!other) return false;
    if (other.householdId === s.activeHouseholdId && !other.isNpc && actor !== other) {
      api.select(other.id);
      api.view.focusPerson(other.id);
      sh.sound('select');
      return true;
    }
    if (other.location.kind === 'offlot') {
      if (
        actor === other &&
        postOf(actor)?.type === 'work' &&
        api.content.careers[actor.career?.careerId ?? '']?.active
      ) {
        openWorkplace(sh, actor);
        return true;
      }
      onTheMove(sh, actor, other, done);
      return true;
    }
  }
  const post = postOf(actor);
  if (post?.lotId === lotId) {
    if (post.type === 'work' && actor.career && api.content.careers[actor.career.careerId]?.active) {
      const index = pick.kind === 'object' ? (lot.employment?.stations.indexOf(pick.objectId) ?? -1) : -1;
      if (index >= 0)
        return done(api.manage({ kind: 'workday', personId: id, action: 'station', index, careful: false }));
      openWorkplace(sh, actor);
      return true;
    }
    if (post.type === 'school') {
      const dest =
        pick.kind === 'floor' ? pick.tile : pick.kind === 'object' ? lot.objects[pick.objectId] : null;
      if (dest) {
        const i =
          pick.kind === 'floor' ? -1 : stations.findIndex(([x, z]) => Math.hypot(dest.x - x, dest.z - z) < 2);
        return done(
          api.manage({
            kind: 'arc',
            action: 'schoolWalk',
            personId: id,
            n: i < 0 ? 6 : i,
            value: dest.x + ',' + dest.z,
          }),
        );
      }
    }
  }
  if (loc.kind === 'lot' && loc.lotId === lotId && lotId === s.activeLotId) return false;
  if (pick.kind === 'floor' && !poolAt(lot, pick.level, pick.tile.x, pick.tile.z)) {
    const target = { ...pick.tile, level: pick.level, actor: id };
    if (loc.kind === 'lot' && loc.lotId === lotId) return done(api.goTo(id, target));
    return done(api.manage({ kind: 'streetMove', personId: id, lotId, target }));
  }
  if (['object', 'item', 'floor', 'person','wall'].includes(pick.kind)) {
    const choice = { ...pick, lotId };
    if (!api.options(id, choice).length) address(sh, actor, lotId, done);
    else sh.openContextMenu(id, choice, at);
    return true;
  }
  return false;
}
