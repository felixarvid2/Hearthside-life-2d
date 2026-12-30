import {recipeList} from './recipeList'
import {isGallery,caseNo,collections} from '../../life/square/museum'
import {joinery} from '../../world/woodshop'
import {artistLabel,artOf} from '../../world/handmade'
import {activityList} from '../live/nearby'
import {titleOf,iconOf} from '../live/apps'
import {cosies} from '../live/cosy'
import {isAdult} from '../../core/relations'
import {partnerFor} from '../../life/couple'
import {spread} from '../../life/square'
import {optionLabel} from '../book/square'
import {localize} from '../language'
import {stations} from '../../content/square'
import { programmes, sameScreen, screenContent } from '../../content/programmes';
import { readToken } from '../../game/core/menu';
import { picture } from '../../../pixel/screens';
import {activities} from '../live/phone'
import {t} from '../book/text'
// Context menu for Live mode: api.options(person, pick) grouped, disabled entries with their reason, anchored
// near the target with api.view.anchorOf(pick) and kept inside the visible area. Closes on outside tap
// (taps on the canvas are consumed by the input layer), Esc, or after choosing an entry.

import type { MenuOption, PickResult } from '../../game/api';
import type { Id } from '../../core/types';
import { fishSpecies } from '../../content/fishing';
import { avoidToasts, toast } from '../kit/components';
import { h, shieldWorld } from '../kit/dom';
import { icon } from '../kit/icons';
import { layout } from '../kit/layout';
import { humanize } from './format';
import { placeAbove, type Rect } from './insets';
import type { Shell } from './shell';
import { currentOpener, restoreFocus } from '../kit/focus';
import { sectionsOf } from './socialModel';

const GROUPS: Array<{ id: MenuOption['group']; label: string }> = [
  { id: 'self', label: 'For themselves' },
  { id: 'social', label: 'Social' },
  { id: 'object', label: 'Use' },
  { id: 'move', label: 'Move' },
];

export interface ContextMenu {
  open(personId: Id, pick: PickResult, at?: { x: number; y: number }): void;
  close(): boolean;
  isOpen(): boolean;
  reposition(): void;
  destroy(): void;
}

export function createContextMenu(sh: Shell, visibleArea: () => Rect): ContextMenu {
  const { api } = sh;
  const el = h('div', { class: 'ctx-menu', role: 'menu' });
  el.hidden = true;
  shieldWorld(el);
  sh.layer.appendChild(el);
  let current: { personId: Id; pick: PickResult; at?: { x: number; y: number } } | null = null;
  let opener: HTMLElement | null = null;
  let armed = false;
  el.addEventListener('pointerdown', () => { armed = true; }, true);

  const targetTitle = (pick: PickResult): string => {
    const st = api.state();
    if (!st) return '';
    switch (pick.kind) {
      case 'person': {
        const p = st.people[pick.personId];
        return p ? `${p.firstName} ${p.lastName}` : 'Someone';
      }
      case 'object': {
        for (const lot of Object.values(st.lots)) {
          const o = lot.objects[pick.objectId];
          if (o) {
            const index=caseNo(o)
            if(lot.id===st.journal?.square.books.town?.t.site0&&index>=0&&st.journal?.square.books.town?.n['find'+index])return collections[index][+(document.documentElement.lang!=='sv')]
            const name = st.journal?.heirlooms.find(x=>x.objectId===o.id)?.name ?? (joinery(o)?.name||artistLabel(o,document.documentElement.lang!=='sv')||api.content.objects[o.defId]?.name||humanize(o.defId));
            // Condition shows in the title so a disabled "Broken" entry is easy to understand.
            return o.condition?.broken ? `${name} (broken)` : (o.condition?.dirt ?? 0) >= 0.6 ? `${name} (filthy)` : (o.condition?.dirt ?? 0) >= 0.35 ? `${name} (dirty)` : name;
          }
        }
        return 'Object';
      }
      case 'item': {
        const it = st.items[pick.itemId];
        if (it?.kind === 'dishes') return `Dirty dishes${it.portions > 1 ? ` (${it.portions} plates)` : ''}`;
        if (it?.kind === 'mess') return it.recipeId === 'crumbs' ? 'Crumbs' : it.recipeId === 'spill' ? 'Spill' : 'Puddle';
        if (it?.kind === 'gift') return `${api.content.gifts?.[it.recipeId]?.name ?? 'Gift'} (for ${st.people[it.ownerPersonId ?? '']?.firstName ?? 'someone'})`;
        if (it?.kind === 'fish') return `${fishSpecies(it.recipeId)?.name ?? 'Fish'}${it.portions > 1 ? ` (${it.portions} fish)` : ''}`;
        return it ? `${api.content.recipes[it.recipeId]?.name ?? 'Meal'}${it.portions > 1 ? ` (${it.portions} servings)` : ''}` : 'Meal';
      }
      case 'floor': return 'This spot';
      case 'wall': return 'Wall';
      default: return '';
    }
  };

  const onDocDown = (e: PointerEvent) => {
    if (!current) return;
    const t = e.target as Node | null;
    if (t && el.contains(t)) return;
    if (t instanceof HTMLElement && t.id === 'game-canvas') return; // the input layer consumes canvas taps
    close();
  };
  const onKey = (e: KeyboardEvent) => {
    if (!current) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); sh.sound('close'); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const items = [...el.querySelectorAll<HTMLButtonElement>('.ctx-item:not(:disabled)')];
      if (!items.length) return;
      e.preventDefault();
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
      items[next]?.focus();
    }
  };
  document.addEventListener('pointerdown', onDocDown, true);
  window.addEventListener('keydown', onKey, true);

  const choose = (personId: Id, o: MenuOption) => {
    const r = api.queue(personId, o);
    if (r.ok) { sh.sound('click'); close(); }
    else { sh.sound('error'); toast(r.reason, 'warning'); }
  };

  const open = (personId: Id, pick: PickResult, at?: { x: number; y: number }) => {
    const options = api.options(personId, pick);
    const st = api.state();
    const actor = st?.people[personId];
    const remote=pick.lotId&&st?.lots[pick.lotId]&&(actor?.location.kind!=='lot'||actor.location.lotId!==pick.lotId)?st.lots[pick.lotId]:undefined;
    const object = pick.kind === 'object' && !remote && st ? st.lots[st.activeLotId]?.objects[pick.objectId] : undefined;
    const atMirror = object && api.content.objects[object.defId]?.tags.includes('mirror');
    const changeHair = actor && actor.lifeStage !== 'baby' && actor.householdId === st?.activeHouseholdId &&
      (atMirror || (pick.kind === 'person' && pick.personId === personId));
    const extra=actor&&st&&!remote?activityList(sh,st,actor,pick):[]
    if (!options.length && !changeHair && !extra.length) {
      close();
      toast(`Nothing ${actor?.firstName ?? 'they'} can do with that right now.`, 'info', 2500);
      return;
    }
    if (!current) opener = currentOpener();
    current = { personId, pick, ...(at ? { at } : {}) };
    armed = false;
    if (!remote && (pick.kind === 'person' || pick.kind === 'object' || pick.kind === 'item')) api.view.reveal(pick); // small or off-screen: bring it into view
    const title = targetTitle(pick)+(remote?' · '+remote.name:'');
    const closeBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-icon ctx-close', ariaLabel: 'Close menu', title: 'Close menu' }, icon('close', 20));
    closeBtn.addEventListener('click', () => { close(); sh.sound('close'); });
    const sections: HTMLElement[] = [];
    const groups = GROUPS.map((g) => ({ g, items: options.filter((o) => o.group === g.id) })).filter((x) => x.items.length);
    const compact = layout().compact;
    // Compact menu where nothing can be done: one line with the commonest reason instead of a wall of locked entries.
    const allOff = compact && options.length > 0 && options.every((o) => !o.enabled);
    const showPicker = (heading:string, grid:HTMLElement) => {
      const back = h('button', {type:'button', class:'ctx-item programmes-back', role:'menuitem',
        onClick: () => open(personId, pick, at)}, '‹ ', t('Tillbaka','Back'));
      el.replaceChildren(h('div', {class:'ctx-head'}, h('div', {class:'ctx-title',text:heading}), closeBtn),
        h('div', {class:'ctx-body'},grid,back));
      el.setAttribute('aria-label',heading);
      reposition();
      (grid.querySelector<HTMLButtonElement>('[aria-checked=true]') ?? grid.querySelector('button'))?.focus({preventScroll:true});
    }
    const browse = (o: MenuOption) => {
      const token = readToken(o.token, o.interactionId);
      if (!token) return;
      const game = o.interactionId === 'playComputerGames';
      const heading = game ? t('Välj spel', 'Choose game') : t('Välj program', 'Choose show');
      const grid = h('div', { class: 'programme-grid', attrs: { translate: 'no' } });
      const head = actor?.queue[0];
      const active = head && sameScreen(head, o.interactionId, token.target) && screenContent(head);
      for (const [id, sv, en] of programmes(o.interactionId)) {
        const label = t(sv, en);
        const thumb = h('canvas', {attrs: {width: 32, height: 18, 'aria-hidden': 'true'}});
        thumb.getContext('2d')!.drawImage(picture(id, 4), 0, 0);
        const button = h('button', { type:'button', class: 'ctx-item programme', role: 'menuitemradio',
          attrs: {'aria-checked': active === id ? 'true' : 'false'}, dataset: {programme: id},
          onClick: () => choose(personId, {...o, token: {...token, data: {...token.data, programme: id}}}) },
          thumb, h('span', {text: label}));
        grid.append(button);
      }
      showPicker(heading,grid)
    };
    const itemButton = (o: MenuOption): HTMLButtonElement => {
      const b = h('button', { type: 'button', class: ['ctx-item', o.hint && 'has-hint'], role: 'menuitem', disabled: !o.enabled },
        h('span', { class: 'ctx-icon' }, icon(o.icon || 'info', 20)),
        h('span', { class: 'ctx-text' },
          h('span', { class: 'ctx-label-row' }, h('span', { class: 'ctx-label', text: o.label }), o.hint ? h('span', { class: ['ctx-hint', `hint-${o.hint.split(' ')[0]!.toLowerCase()}`], text: o.hint }) : null),
          !o.enabled && o.reason ? h('span', { class: 'ctx-reason' }, icon('lock', 13), h('span', { text: o.reason })) : null));
      if (!o.enabled) b.setAttribute('aria-label', `${o.label}, unavailable: ${o.reason ?? 'not possible right now'}`);
      // Ignore the synthetic click a touch tap on the world can fire on the menu that just opened under the
      // finger ("ghost click"): only clicks that began inside the menu, or keyboard activation, count.
      const media = programmes(o.interactionId).length > 0;
      if (media) {
        b.dataset.media = o.interactionId;
        b.append(h('span', {class:'programme-arrow',attrs:{'aria-hidden':'true'}},'›'));
      }
      b.addEventListener('click', (e) => {
        if (e.detail !== 0 && !armed) return;
        if (media) browse(o);
        else choose(personId, o);
      });
      return b;
    };
    for (const { g, items } of groups) {
      const list = h('div', { class: 'ctx-group', role: 'group', ariaLabel: g.label });
      if (groups.length > 1) list.appendChild(h('div', { class: 'ctx-group-label', text: g.label }));
      const parts = sectionsOf(g.id, items);
      for (const part of parts) {
        const sec = h('div', { class: 'ctx-section', role: 'group', ariaLabel: part.label || g.label });
        if (part.label && (parts.length > 1 || g.id === 'social')) sec.appendChild(h('div', { class: 'ctx-section-label', text: part.label }));
        const on = part.items.filter((o) => o.enabled), off = part.items.filter((o) => !o.enabled);
        for (const o of on) {
           sec.appendChild(itemButton(o))
           const recipes=actor&&st&&!remote&&recipeList(api,st,actor,o,showPicker,t=>choose(personId,t))
           if(recipes)sec.append(recipes)
        }
        if (allOff) for (const o of off) sec.appendChild(itemButton(o));
        else if (off.length > 0) {
          // Unavailable entries keep their reasons but fold away on small screens so the usable ones stay in reach.
          const fold = h('details', { class: 'ctx-unavail' }, h('summary', { class: 'ctx-unavail-sum' }, icon('lock', 13), h('span', { text: `Unavailable (${off.length})` })), ...off.map(itemButton));
          fold.open = !compact || on.length === 0 && off.length <= 2;
          sec.appendChild(fold);
        }
        list.appendChild(sec);
      }
      sections.push(list);
    }
    let body: HTMLElement[] = sections;
    if (allOff) {
      const counts = new Map<string, number>();
      for (const o of options) counts.set(o.reason ?? '', (counts.get(o.reason ?? '') ?? 0) + 1);
      const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
      const fold = h('details', { class: 'ctx-unavail ctx-unavail-all' },
        h('summary', { class: 'ctx-unavail-sum' }, icon('lock', 13), h('span', { class: 'ctx-all-off', text: top || 'Nothing available right now' }), h('span', { class: 'ctx-all-count', text: `${options.length} actions` })),
        ...sections);
      fold.open = false;
      body = [fold];
    }
    const target=pick.kind==='person'?pick.personId:object?.id
    const shortcuts=new Set<string>()
    const shortcut=(key:string,label:string,glyph:string,focus?:string)=>{
      shortcuts.add(key)
      body.unshift(h('button',{class:'ctx-item',role:'menuitem',dataset:{activity:key},onClick:()=>{close();activities(sh,key,focus,{target})}},icon(glyph,20),label))
    }
    const world=api.state()!, chapters=world.journal?.chapters
    const town=world.journal?.square?.books.town?.t
    if(pick.kind==='person'&&town?.visitors&&world.people[pick.personId]?.householdId===town.visitors&&world.journal?.square?.books[world.activeHouseholdId]?.n.magic)
        shortcut('57',t('Stjärnspråk','Star language'),'star')
    if(town?.harbour===world.activeLotId&&world.journal?.square?.books[world.activeHouseholdId]?.n.magic){
       if(object?.defId==='fountain-park'||pick.kind==='person'&&pick.personId===town.guild2)shortcut('56',t('Fyren och önskebrunnen','Beacon and wishing well'),'star')
       if(object?.defId==='service-counter'||pick.kind==='person'&&[town.guild0,town.guild1].includes(pick.personId))shortcut('58',t('Handel i Solsund','Trade in Solsund'),'shop')
    }
    if(pick.kind==='person'&&world.people[pick.personId]?.householdId===world.activeHouseholdId){
      shortcut('together',t('Tillsammans','Together'),'people')
      if(pick.personId===personId)shortcut('taxi',titleOf('taxi'),'car')
      shortcut('week',t('Familjeveckan','Family week'),'family',pick.personId)
    }
    if(!remote&&pick.kind==='object'){
      const id=pick.objectId,def=world.lots[world.activeLotId].objects[id]?.defId||''
      const station=stations.find(z=>def==='square-'+z.id)
      const craft=artOf(object)
      const gallery=world.activeLotId===world.journal?.square.books.town?.t.site0&&isGallery(world,object)
      if(gallery&&actor){
        shortcut('8',t('Museets samling','Museum collection'),'star',id)
        const a=spread(world,api.content,actor,8).actions.find(a=>a.piece===id&&a.minutes)
        if(a)body.unshift(h('button',{class:'ctx-item',type:'button',role:'menuitem',dataset:{museum:a.key},onClick:()=>{
           close()
           const r=api.manage({kind:'square',step:8,key:a.key,personId:actor.id})
           if(!r.ok)toast(localize(r.reason),'warning')
        }},icon('search',20),optionLabel(a.title)+' · '+a.minutes+' min'))
      }
      if(!gallery&&craft&&actor&&object&&world.journal){
        shortcut('8',t('Ställ ut på museet','Exhibit at the museum'),'star',id)
        shortcut('32',t('Mitt hantverk','My work'),'brush',id)
        const choices=spread(world,api.content,actor,32).actions.filter(a=>a.piece===id&&!a.input&&!a.options&&!a.why&&!a.key.startsWith('store.'))
        for(const a of choices.reverse()){
          shortcuts.add(a.key)
          const label=optionLabel(a.title)+(a.cost?' · $'+a.cost:'')+(a.minutes?' · '+a.minutes+' min':'')
          body.unshift(h('button',{class:'ctx-item',type:'button',role:'menuitem',dataset:{handmade:a.key},onClick:()=>{
             close()
             const result=api.manage({kind:'square',step:32,key:a.key,personId:actor.id})
             if(!result.ok)toast(localize(result.reason),'warning')
          }},icon([2,4].includes(craft.kind)?'hunger':'star',20),label))
        }
      }
      if(station&&actor&&world.journal){
        const step=station.chapter,glyph=iconOf(String(step))
        shortcut(String(step),titleOf(String(step)),glyph)
        const choices=spread(world,api.content,actor,step,false,undefined,id).actions
        for(const a of choices.filter(a=>a.station===id&&!a.input&&!a.options&&!a.why).reverse()){
          shortcuts.add('do.'+a.key)
          const label=optionLabel(a.title)+(a.cost?' · $'+a.cost:'')+(a.minutes?' · '+a.minutes+' min':'')
          body.unshift(h('button',{class:'ctx-item',type:'button',role:'menuitem',dataset:{station:a.key},
            onClick:()=>{
              close()
              const r=api.manage({kind:'square',step,key:a.key,personId:actor.id,station:id})
              if(!r.ok)toast(localize(r.reason),'warning')
              else api.view.focusPerson(actor.id)
            }},icon(glyph,20),label))
        }
      }
      if(/fridge|stove/.test(def))shortcut('pantry',t('Skafferi','Pantry'),'hunger')
      if(/billiard-table|counter/.test(def))shortcut('cafe',t('Eget kafé','My café'),'money')
      if(/fridge/.test(def))shortcut('week',t('Gemensam frukost','Breakfast together'),'hunger')
      if(/workbench|table-dining|desk-|bench-|chair-|sofa/.test(def)||chapters?.shops[world.activeHouseholdId]?.placed.some(x=>x.ids.includes(id)))shortcut('wood',t('Snickeriet','Workshop'),'build',id)
      if(/bed-/.test(def))shortcut('week',t('Kvällsrutin','Bedtime'),'book','night')
    }
    if(extra.length){
      const focus=pick.kind==='person'?pick.personId:target
      const first=extra.find(id=>!shortcuts.has(id)&&!['materials','cosy','wood','clubhouse'].includes(id))
      if(first&&pick.kind==='object'&&!shortcuts.size)shortcut(first,titleOf(first),iconOf(first),focus)
      const more=h('button',{class:'ctx-item ctx-activities',role:'menuitem',onClick:()=>{
        close()
        activities(sh,'nearby',focus,{title,list:extra,target})
      }},icon('list',20),t('Fler aktiviteter','More activities'))
      body.splice(shortcuts.size,0,more)
    }
    if (changeHair) {
      body.unshift(h('button', {
        type: 'button', class: 'ctx-item change-hair', role: 'menuitem',
        onClick: () => { close(); api.events.emit({ type: 'ui.request', what: 'editHair', personId }); },
      }, icon('hair', 20), t('Byt frisyr', 'Change hairstyle')));
    }
    if(pick.kind==='person'){
      if(personId!==pick.personId)shortcut('heart',t('Relationer','Relationships'),'heart',pick.personId)
      else shortcut('details24',t('Min stil','My style'),'person')
      body.push(h('button',{class:'ctx-item',role:'menuitem',onClick:()=>{close();activities(sh,'village',pick.personId)}},icon('social',20),t('Kvartersliv','Neighbourhood life')))
    }
    if(!remote&&pick.kind==='object'){
      const state=api.state(),id=pick.objectId,def=state?.lots[state.activeLotId].objects[id]?.defId
      if(def==='billiard-table'||def==='model-railway'){
        const train=def==='model-railway'
        body.unshift(h('button',{class:'ctx-item',role:'menuitem',onClick:()=>{close();activities(sh,'clubhouse',id)}},icon(train?'train':'billiards',20), t(train?'Bygg tågbana':'Spela tillsammans',train?'Edit railway':'Play together')))
      }
    }
    if(!remote&&actor&&isAdult(actor)&&(
      (object&&api.content.objects[object.defId]?.slots.filter(a=>a.kind==='sleep').length>=2)||
      (pick.kind==='person'&&partnerFor(world,actor)?.id===pick.personId&&isAdult(world.people[pick.personId]))
    )){
      body.unshift(h('button',{class:'ctx-item ctx-cosy',role:'menuitem',onClick:()=>{close();cosies(sh,actor,object?.id)}},icon('heart',20),t('Myspys','Cuddle')))
    }
    el.replaceChildren(
      h('div', { class: 'ctx-head'  }, h('div', { class: 'ctx-title' }, h('span', { class: 'ctx-target', text: title }), actor && !(pick.kind === 'person' && pick.personId === personId) ? h('span', { class: 'ctx-actor', text: t('Som ', 'as ')+actor.firstName }) : null), closeBtn),
      h('div', { class: 'ctx-body' }, ...body),
    );
    el.setAttribute('aria-label', `Actions${title ? ` for ${title}` : ''}`);
    el.hidden = false;
    reposition();
    sh.sound('open');
    queueMicrotask(() => (el.querySelector('.ctx-item:not(:disabled)') as HTMLElement | null)?.focus({ preventScroll: true }));
  };

  const reposition = () => {
    if (!current) return;
    const area = visibleArea();
    const a = api.view.anchorOf(current.pick);
    const pt = a ? sh.canvasToRoot(a) : current.at ? sh.canvasToRoot(current.at) : { x: (area.left + area.right) / 2, y: (area.top + area.bottom) / 2 };
    const maxH = Math.max(120, area.bottom - area.top);
    el.style.maxHeight = `${maxH}px`;
    el.style.left = '0px';
    el.style.top = '0px';
    const box = { w: el.offsetWidth, h: Math.min(el.offsetHeight, maxH) };
    const pos = placeAbove(pt, box, area);
    el.style.left = `${pos.left}px`;
    el.style.top = `${pos.top}px`;
    el.dataset.side = pos.below ? 'below' : 'above';
    avoidToasts(el.getBoundingClientRect());
  };

  const close = (): boolean => {
    if (!current) return false;
    current = null;
    el.hidden = true;
    el.replaceChildren();
    avoidToasts(null);
    const back = opener;
    opener = null;
    restoreFocus(back, el); // keyboard users land back on the control that opened the menu
    return true;
  };

  return {
    open, close, reposition,
    isOpen: () => current !== null,
    destroy: () => { avoidToasts(null); document.removeEventListener('pointerdown', onDocDown, true); window.removeEventListener('keydown', onKey, true); el.remove(); },
  };
}
