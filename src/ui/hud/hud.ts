import {currentTable,tallyRounds} from '../../life/square/cards'
import {activities} from '../live/phone'
import {alarmStrip} from './alarm'
import {climbControls} from './trail'
import {spiritControls} from './spirits'
import {foilControls} from './foil'
import {skiControls} from './slalom'
import {cockpit} from './cockpit'
import {reins} from './reins'
import {toast} from '../kit/components'
import { voyage } from '../../world/city/shore'
import { boardingAt } from '../../world/city/itinerary';
import { t as localText } from '../book/text'
import { openBook } from '../book/book';
import { actionRail } from './actionRail';
import { createVitals } from './vitals';
// Live/Buy/Build HUD: top bar (menu, day and time, speed, funds), household strip, mode bar, feed button and
// camera controls. Portrait: compact top bar, strip row under it, bottom bar with modes, floating camera
// cluster. Landscape/desktop: top bar and a bottom HUD bar (strip, modes, camera). Nodes are re-parented when
// the orientation changes so state (selection, open panel) is kept.

import type { CutawayMode, GameMode } from '../../game/api';
import { DAY_NAMES, dayIndex, formatClock, formatDay, weekday, type Speed } from '../../core/clock';
import { SEASON_NAMES, dayWithinSeason, seasonFor } from '../../core/season';
import { formatMoney, formatMoneyShort } from '../../core/money';
import { activeHousehold } from '../../core/state';
import type { Season, WeatherKind } from '../../core/types';
import { WEATHER_NAMES, currentWeather } from '../../sim/weather';
import { h, setText, toggleClass } from '../kit/dom';
import { icon } from '../kit/icons';
import { layout, onLayoutChange } from '../kit/layout';
import {nearby} from '../../life/square/street'
import {walkStops} from '../../life/square/town'
import { journey, following, toggleJourney, routeModes } from '../../sim/journey';
import { createLevelSelector } from './levelSelector';
import { createStrip } from './strip';
import type { Shell } from './shell';

const SPEEDS: Array<{ s: Speed; icon: string; label: string }> = [
  { s: 0, icon: 'pause', label: 'Pause' },
  { s: 1, icon: 'play', label: 'Normal speed' },
  { s: 2, icon: 'fast', label: 'Fast' },
  { s: 3, icon: 'faster', label: 'Very fast' },
];

const SEASON_ICONS: Record<Season, string> = { spring: 'leaf', summer: 'sun', autumn: 'leaf', winter: 'snow' };
const WEATHER_ICONS: Record<WeatherKind, string> = { clear: 'sun', cloudy: 'cloud', rain: 'rain', snow: 'snow' };

const CUTAWAY: Record<CutawayMode, { icon: string; label: string; next: CutawayMode }> = {
  up: { icon: 'wallsUp', label: 'Walls up', next: 'cutaway' },
  cutaway: { icon: 'wallsCut', label: 'Cutaway', next: 'down' },
  down: { icon: 'wallsDown', label: 'Walls down', next: 'up' },
};

export interface Hud {
  el: HTMLElement;
  /** Elements that cover the canvas edges (for insets). */
  covers(): HTMLElement[];
  setMode(m: GameMode): void;
  refresh(): void;
  onSpeed(): void;
  onTick():void;
  onCamera(): void;
  onSelection(): void;
  onPortraits(): void;
  markFeedSeen(): void;
  /** Reflects which shell panel is open on the feed and funds buttons. */
  setOpenPanel(kind: 'person' | 'feed' | 'ledger' | 'bills' | null): void;
  /** Re-reads the trip under way (the "on the way" chip). */
  onTrip(): void;
  resetFeed(): void;
  destroy(): void;
}

function hudButton(o: { icon: string; label: string; showLabel?: boolean; className?: string; onClick: () => void }): HTMLButtonElement {
  const b = h('button', { type: 'button', class: ['hud-btn', o.className], ariaLabel: o.label, title: o.label }, icon(o.icon, 22));
  if (o.showLabel) b.appendChild(h('span', { class: 'hud-btn-label', text: o.label }));
  b.addEventListener('click', o.onClick);
  return b;
}

function toolBtn(o: { icon: string; label: string; onClick: () => void; className?: string }): HTMLButtonElement {
  const lbl = h('span', { class: 'tool-label', text: o.label });
  const b = h('button', { type: 'button', class: ['tool-btn', 'hud-tool', o.className], ariaLabel: o.label, title: o.label }, icon(o.icon), lbl);
  b.addEventListener('click', o.onClick);
  return b;
}

export function createHud(sh: Shell): Hud {
  const { api } = sh;
  let mode: GameMode = api.mode();
  /** Id of the newest feed entry the player has seen; null until the first refresh. */
  let feedSeen: string | null = null;

  // ---- top bar ----
  const menuBtn = hudButton({ icon: 'menu', label: 'Menu', showLabel: true, className: 'menu-btn', onClick: () => { sh.sound('open'); sh.openGameMenu(); } });
  const timeEl = h('span', { class: 'clock-time' });
  const dayEl = h('span', { class: 'clock-day' });
  const pausedTag = h('span', { class: 'clock-paused', text: 'Paused' });
  // Milestone 12: season + weather chip in the clock area ("Autumn, day 3 - Rain"); the text is hidden in the tight
  // portrait bar, where the two icons and the title/aria-label carry the information.
  const seasonIcon = h('span', { class: 'clock-sky-icon clock-season-icon' });
  const weatherIcon = h('span', { class: 'clock-sky-icon clock-weather-icon' });
  const skyText = h('span', { class: 'clock-sky-text' });
  const sky = h('span', { class: 'clock-sky' }, seasonIcon, weatherIcon, skyText);
  const clock = h('div', { class: 'clock', role: 'timer', attrs: { 'aria-live': 'off' } }, timeEl, dayEl, sky, pausedTag);
  const speedBtns = SPEEDS.map((sp) => {
    const b = h('button', { type: 'button', class: 'speed-btn', ariaLabel: sp.label, title: `${sp.label} (${sp.s === 0 ? 'Space' : sp.s})`, dataset: { speed: String(sp.s) } }, icon(sp.icon, 20));
    b.addEventListener('click', () => { api.setSpeed(sp.s); sh.sound('click'); });
    return b;
  });
  const speedGroup = h('div', { class: 'speed', role: 'group', ariaLabel: 'Game speed' }, ...speedBtns);
  const pausedNote = h('div', { class: 'paused-note', role: 'status' }, icon('pause', 16), h('span', { class: 'paused-text' }));
  pausedNote.hidden = true;
  // Two spellings of the amount: the full one, and whole dollars for narrow bars (phone landscape; CSS picks one).
  const fundsFull = h('span', { class: 'funds-full' });
  const fundsShort = h('span', { class: 'funds-short' });
  const fundsAmount = h('span', { class: 'funds-amount' }, fundsFull, fundsShort);
  const fundsTag = h('span', { class: 'funds-tag', text: 'Free building' });
  fundsTag.hidden = true;
  const fundsBtn = h('button', { type: 'button', class: 'funds-btn' }, icon('money', 20), h('span', { class: 'funds-text' }, fundsAmount, fundsTag));
  fundsBtn.addEventListener('click', () => {
    if (sh.isPanelOpen('ledger')) { sh.closePanels(); sh.sound('close'); } else { sh.openPanel('ledger'); sh.sound('open'); }
  });
  const feedBadge = h('span', { class: 'badge feed-badge' });
  feedBadge.hidden = true;
  const feedBtn = h('button', { type: 'button', class: ['hud-btn', 'feed-btn'], ariaLabel: 'Event feed', title: 'Event feed' }, icon('bell', 22), h('span', { class: 'hud-btn-label', text: 'Feed' }), feedBadge);
  feedBtn.addEventListener('click', () => {
    if (sh.isPanelOpen('feed')) { sh.closePanels(); sh.sound('close'); } else { sh.openPanel('feed'); sh.sound('open'); }
  });

  const phone = hudButton({icon:'phone',label:'Phone',showLabel:false,className:'phone-btn',onClick:()=>{sh.sound('open');activities(sh)}})
  const journal = hudButton({icon:'book',label:'Household book',showLabel:true,className:'book-btn',onClick:()=>{sh.sound('open');openBook(sh);}});
  const clothes = hudButton({icon:'shirt',label:'Wardrobe',showLabel:true,className:'clothes',onClick:()=>{
    const personId = api.selected();
    if(personId && mode === 'live') api.events.emit({type:'ui.request',what:'editOutfits',personId});
  }});
  const mapBtn = h('button', { type: 'button', class: ['hud-btn', 'map-btn'], ariaLabel: 'Neighbourhood map', title: 'Neighbourhood map' }, icon('map', 22), h('span', { class: 'hud-btn-label', text: 'Map' }));
  mapBtn.addEventListener('click', () => { sh.sound('open'); sh.openNeighbourhood(); });

  // ---- trip chip: shown while a group is on the way to another lot ----
  const tripTitle = h('span', { class: 'trip-title' });
  const tripSub = h('span', { class: 'trip-sub' });
  const tripChip = h('button', { type: 'button', class: ['hud-trip', 'hud-box'], ariaLabel: 'Trip under way. Open the map' }, icon('car', 22), h('span', { class: 'trip-text' }, tripTitle, tripSub));
  tripChip.hidden = true;
  tripChip.addEventListener('pointerdown', (e) => e.stopPropagation());
  tripChip.setAttribute('translate','no')
  const track = h('span',{class:'journey-track'})
  tripChip.append(track)
  tripChip.addEventListener('click', () => {
    const st=api.state(),route=st&&journey(st)
    if(route){
      toggleJourney(route.event,st!)
      if(!following(route.event)){
        const present=journey(st!)
        const lot=st!.lots[st!.activeLotId]
        if(!present||!following(present.event))api.view.focusPlot(lot.id)
      }
      lastTrip='';updateTrip();sh.sound('toggle')
    }
  });
  const junction=h('select',{class:'sq-junction text-input',ariaLabel:localText('Ändra mål','Change destination')})
  junction.hidden=true
  junction.addEventListener('pointerdown',e=>e.stopPropagation())
  junction.onchange=()=>{
    const r=api.manage({kind:'streetMove',walk:true,lotId:junction.value,personId:junction.dataset.who||''})
    if(!r.ok)tripSub.textContent=r.reason
    junction.selectedIndex=0
  }
  const steer=h('div',{class:'sq-steer'})
  steer.hidden=true
  steer.addEventListener('pointerdown',e=>e.stopPropagation())
  const directions=['←','⌂','→'].map((label,i)=>{
    const b=h('button',{type:'button',text:label,onClick:()=>{
      const st=api.state(),route=st&&journey(st)
      if(!st||!route?.event.data?.walk)return
      const dest=nearby(st,route.event)[i]
      if(!dest||dest.id===route.to.id&&route.event.data?.stopX===undefined)return
      const res=api.manage({kind:'streetMove',walk:true,lotId:dest.id,personId:route.people[0].id})
      if(!res.ok)tripSub.textContent=res.reason
    }})
    steer.append(b)
    return b
  })
  const boat=h('div',{class:'sq-steer sq-boat'})
  boat.hidden=true
  boat.addEventListener('pointerdown',e=>e.stopPropagation())
  const board=h('button',{type:'button',text:'⛵',onClick:()=>{
    const s=api.state()
    if(!s)return
    const r=api.manage({kind:'square',step:40,key:voyage(s)?'dock':'board',personId:api.selected()||''})
    boat.dataset.error=r.ok?'':'⚠'
    if(!r.ok)toast(localText('Välj en ledig vuxen eller tonåring när vädret tillåter.','Select an available adult or teen in fair weather.'),'info')
  }})
  boat.append(board)
  const rudder=['←','↑','↓','→'].map((text,i)=>{
    const b=h('button',{type:'button',text,ariaLabel:localText('Väst|Norr|Söder|Öst','West|North|South|East').split('|')[i],onClick:()=>{
      const res=api.manage({kind:'square',step:40,key:'move'+i,personId:api.selected()||''})
      boat.dataset.error=res.ok?'':'⛈'
    }})
    boat.append(b)
    return b
  })
  let lastTrip = '';

  // ---- strip ----
  const strip = createStrip(sh);

  // ---- mode bar ----
  const modeBtns = (['live', 'buy', 'build'] as const).map((m) => {
    const b = toolBtn({ icon: m, label: m === 'live' ? 'Live' : m === 'buy' ? 'Buy' : 'Build', className: 'mode-btn', onClick: () => {
      if (api.mode() === m || !api.state()) return;
      sh.closeContextMenu();
      api.setMode(m);
      sh.sound('toggle');
    } });
    b.dataset.mode = m;
    return b;
  });
  const modeBar = h('div', { class: 'mode-bar', role: 'group', ariaLabel: 'Game mode' }, ...modeBtns);

  // ---- camera ----
  const wallsBtn = toolBtn({ icon: 'wallsCut', label: 'Cutaway', className: 'walls-btn', onClick: () => { api.view.setCutaway(CUTAWAY[api.view.cutaway()].next); sh.sound('toggle'); onCamera(); } });
  // Milestone 9: roofs on or off (they only draw with the walls up, or while a roof tool is open in Build)
  const roofBtn = toolBtn({ icon: 'roof', label: 'Roof', className: 'roof-btn', onClick: () => {
    api.view.setRoofsVisible?.(!(api.view.roofsVisible?.() ?? true));
    sh.sound('toggle');
    onCamera();
  } });
  roofBtn.hidden = !api.view.setRoofsVisible;
  const centreBtn = toolBtn({ icon: 'center', label: 'Centre', className: 'centre-btn', onClick: () => { const id = api.selected(); if (id) { api.view.focusPerson(id); sh.sound('click'); } } });
  const zoomAtCentre = (f: number) => {
    const c = document.getElementById('game-canvas')?.getBoundingClientRect();
    api.view.zoomAt(f, (c?.width ?? window.innerWidth) / 2, (c?.height ?? window.innerHeight) / 2);
  };
  // Milestone 9: the floor selector (src/ui/hud/levelSelector.ts)
  const levelSel = createLevelSelector(api, (id) => sh.sound(id));
  const camBtns = [
    toolBtn({ icon: 'rotateLeft', label: 'Turn left', onClick: () => { api.view.rotate(-1); sh.sound('click'); } }),
    toolBtn({ icon: 'rotateRight', label: 'Turn right', onClick: () => { api.view.rotate(1); sh.sound('click'); } }),
    toolBtn({ icon: 'zoomIn', label: 'Zoom in', onClick: () => { zoomAtCentre(1.25); sh.sound('click'); } }),
    toolBtn({ icon: 'zoomOut', label: 'Zoom out', onClick: () => { zoomAtCentre(0.8); sh.sound('click'); } }),
    wallsBtn,
    roofBtn,
    centreBtn,
  ];
  const camGroup = h('div', { class: 'camera-bar', role: 'group', ariaLabel: 'Camera', attrs: { id: 'camera-tools' } }, ...camBtns);

  // ---- containers ----
  const topBar = h('header', { class: 'hud-top hud-box' });
  const row2 = h('div', { class: 'hud-row2' });
  const bottomBar = h('nav', { class: 'hud-bottom hud-box', ariaLabel: 'Modes and camera' });
  const cluster = h('div', { class: 'camera-cluster' });
  const rail=actionRail(sh);
  const noticeText=h('span',{})
  const streetNotice=h('button',{class:'village-alert',type:'button',attrs:{hidden:true,translate:'no'},onClick:()=>activities(sh,'village')},icon('star',18),noticeText)
  streetNotice.addEventListener('pointerdown',ev=>ev.stopPropagation())
  const scoreText=h('span',{})
  const match: HTMLButtonElement=h('button',{class:'live-match',type:'button',attrs:{hidden:true,translate:'no'},onClick:()=>match.dataset.card?activities(sh,'30',undefined,{person:match.dataset.card}):activities(sh,'clubhouse',match.dataset.table)},icon('billiards',21),scoreText)
  match.addEventListener('pointerdown',ev=>ev.stopPropagation())
  const alarm=alarmStrip(sh)
  const climbing=climbControls(sh)
  const slalom=skiControls(sh)
  const foil=foilControls(sh)
  const shades=spiritControls(sh)
  const ship=cockpit(sh)
  const horseback=reins(sh)
  const vitals = createVitals(sh);
  const el = h('div', { class: 'hud' }, topBar, row2, bottomBar, cluster, tripChip,junction,steer,boat, alarm.el,climbing.el,slalom.el,foil.el,shades.el, ship.el, horseback.el, vitals.el, rail.el,match,streetNotice);
  for (const n of [topBar, row2, bottomBar, cluster, vitals.el]) n.addEventListener('pointerdown', (e) => e.stopPropagation());

  let portraitLayout: boolean | null = null;
  // The heart stays pinned independently of the temporary camera controls.
  const cameraToggle = h('button', {
    class: 'camera-toggle', type: 'button', attrs: { 'aria-controls': 'camera-tools' },
    onClick: () => { setCameraOpen(camGroup.hidden); sh.sound('toggle'); }
  }, icon('camera', 24));
  const dock = h('div', { class: 'camera-dock hud-box' });
  const dockRow = h('div', { class: 'camera-dock-row' });
  function setCameraOpen(open: boolean) {
    camGroup.hidden = !!portraitLayout && !open;
    cameraToggle.setAttribute('aria-expanded', String(open));
    const hint = open ? 'Hide camera controls' : 'Show camera controls';
    cameraToggle.setAttribute('aria-label', hint);
    cameraToggle.title = hint;
    sh.requestLayout();
  }
  const closeOutside = (event: PointerEvent) => {
    if (portraitLayout && !camGroup.hidden && !cluster.contains(event.target as Node)) setCameraOpen(false);
  };
  document.addEventListener('pointerdown', closeOutside, true);
  cluster.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || camGroup.hidden) return;
    event.stopPropagation();
    event.preventDefault();
    setCameraOpen(false);
    cameraToggle.focus({ preventScroll: true });
  });
  const arrange = () => {
    const portrait = layout().portrait;
    if (portrait === portraitLayout) { vitals.refresh(); return; }
    portraitLayout = portrait;
    setCameraOpen(false);
    camGroup.classList.toggle('hud-box', portrait);
    levelSel.el.classList.toggle('hud-box', portrait);
    vitals.el.classList.toggle('hud-box', !portrait);
    const spacer = () => h('div', { class: 'hud-spacer' });
    if (portrait) {
      // Reuse the same buttons and meters across rotations. Keep the floor picker independent of the drawer.
      dock.replaceChildren(vitals.el, cameraToggle);
      topBar.replaceChildren(menuBtn, clock, spacer(), speedGroup, pausedNote);
      row2.replaceChildren(strip.el, journal, phone, spacer(), fundsBtn);
      bottomBar.replaceChildren(modeBar, spacer(), clothes, mapBtn, feedBtn);
      dockRow.replaceChildren(dock, levelSel.el);
      cluster.replaceChildren(dockRow, camGroup);
      row2.hidden = false;
      cluster.hidden = false;
    } else {
      // landscape: the floor selector sits in the top bar (the bottom bar is full with the member strip, modes and camera)
      topBar.replaceChildren(menuBtn, clock, speedGroup, pausedNote, levelSel.el, spacer(), clothes, mapBtn, feedBtn, fundsBtn);
      bottomBar.replaceChildren(strip.el, journal, phone, modeBar, camGroup);
      el.appendChild(vitals.el);
      row2.replaceChildren();
      row2.hidden = true;
      cluster.replaceChildren();
      cluster.hidden = true;
    }
    lastClock = '';
    refresh();
    sh.requestLayout();
  };

  // ---- updates ----
  let lastClock = '';
  let lastSky = '';
  let lastFunds = '';
  let lastUnread = -1;
  const refresh = () => {
    const st = api.state();
    if (!st) return;
    vitals.refresh();rail.refresh();
    const pair=st.journal?.evening.pairs.find(r=>r.kind==='pool'&&r.lot===st.activeLotId&&r.suspended===undefined)
    const recent=st.journal?.square.cards?.[api.selected()||'']
    const card=currentTable(st,api.selected()||'')||(!pair&&recent?.done&&st.clock.minutes-recent.at<25&&recent.lot===st.activeLotId?recent:undefined)
    match.hidden=api.mode()!=='live'||(!pair&&!card)
    if(card){
      const {won,lost}=tallyRounds(card)
      match.dataset.card=card.id
      setText(scoreText,won+' – '+lost+' · '+(card.done?localText('Slutresultat','Final'):localText('Kort ','Cards ')+(card.turns.length+1)+'/3'))
    }else if(pair){
      delete match.dataset.card
      match.dataset.table=pair.table
      setText(scoreText,pair.score.join(' – ')+' · '+(st.people[pair.players[pair.turn]]?.firstName||'')+(!pair.auto&&pair.start&&pair.next<=st.clock.minutes?' ◎':''))
    }
    const m = st.clock.minutes;
    const local=st.journal?.village
    const party=local?.parties[st.activeHouseholdId],offer=local?.offers[st.activeHouseholdId]
    const notice=party&&party.end>m&&party.lot===st.activeLotId?
      (st.people[party.who]?.firstName||'')+' · '+localText('Förberedelser|Dekorera|Göm er|Håll utkik|Överraskning|Tårtan kommer|Tänd ljusen|Blås ut|Presenter|Familjefoto','Plan|Decorate|Hide|Watch|Surprise|Cake|Light candles|Blow|Presents|Photo').split('|')[Math.max(0,Math.floor((m-party.at)/10))]:
      offer&&offer.until>m?localText('Fråga från ','Request from ')+(st.people[offer.guest]?.firstName||''):
      local?.fair.day===Math.floor(m/1440)&&local.fair.lot===st.activeLotId&&m%1440>=480&&m%1440<1320?localText('Kvartersdag','Street fair')+' · '+local.fair.people.length:''
    streetNotice.hidden=api.mode()!=='live'||!!pair||!!card||!notice
    if(notice)setText(noticeText,notice)
    const portrait = !!portraitLayout;
    const ck = `${Math.floor(m)}|${portrait}`;
    const season = seasonFor(m, st.settings);
    const weather = currentWeather(st);
    const skyKey = `${season}|${dayWithinSeason(m, st.settings)}|${weather}|${st.settings.seasons}|${st.settings.weather}|${portrait}`;
    if (ck !== lastClock || skyKey !== lastSky) {
      const dayInSeason = dayWithinSeason(m, st.settings);
      const label = st.settings.weather === false
        ? `${SEASON_NAMES[season]}, day ${dayInSeason} - Weather off`
        : `${SEASON_NAMES[season]}, day ${dayInSeason} - ${WEATHER_NAMES[weather]}`;
      setText(timeEl, formatClock(m));
      setText(dayEl, portrait ? `${(DAY_NAMES[weekday(m)] ?? '').slice(0, 3)} · Day ${dayIndex(m) + 1}` : formatDay(m));
      setText(skyText, label);
      sky.title = label;
      sky.setAttribute('aria-label', label);
      if (skyKey !== lastSky) {
        lastSky = skyKey;
        seasonIcon.replaceChildren(icon(SEASON_ICONS[season], 16));
        weatherIcon.replaceChildren(icon(WEATHER_ICONS[weather], 16));
      }
      clock.setAttribute('aria-label', `${formatDay(m)}, ${formatClock(m)}. ${label}`);
      lastClock = ck;
    }
    const hh = activeHousehold(st);
    const fk = `${hh?.funds ?? 0}|${st.settings.unlimitedFunds}`;
    if (fk !== lastFunds) {
      lastFunds = fk;
      setText(fundsFull, formatMoney(hh?.funds ?? 0));
      setText(fundsShort, formatMoneyShort(hh?.funds ?? 0));
      fundsTag.hidden = !st.settings.unlimitedFunds;
      const label = `Household funds ${formatMoney(hh?.funds ?? 0)}${st.settings.unlimitedFunds ? ', unlimited building funds' : ''}. Open the ledger`;
      fundsBtn.setAttribute('aria-label', label);
      fundsBtn.title = label;
    }
    // feed badge
    const newest = st.feed[st.feed.length - 1]?.id ?? '';
    if (feedSeen === null) feedSeen = newest;
    const idx = feedSeen ? st.feed.findIndex((f) => f.id === feedSeen) : -1;
    const unread = sh.isPanelOpen('feed') ? 0 : !feedSeen ? st.feed.length : idx < 0 ? Math.min(st.feed.length, 10) : st.feed.length - 1 - idx;
    if (sh.isPanelOpen('feed')) feedSeen = newest;
    if (unread !== lastUnread) {
      lastUnread = unread;
      setText(feedBadge, unread > 9 ? '9+' : String(unread));
      feedBadge.hidden = unread <= 0;
      feedBtn.setAttribute('aria-label', unread > 0 ? `Event feed, ${unread} new` : 'Event feed');
    }
    if (mode === 'live') strip.refresh();
    updateCentre();
    updateTrip();
  };

  const updateTrip = () => {
    const st = api.state();
    const dispatch=st?.journal?.taxis[st.activeHouseholdId]
    if(phone.dataset.cab!==(dispatch?.code||'')){
       phone.classList.toggle('cab-pending',!!dispatch)
       phone.dataset.cab=dispatch?.code||''
    }
    alarm.update(mode==='live'?st:null)
    horseback.update(mode==='live'?st:null)
    ship.update(mode==='live'?st:null)
    climbing.update(mode==='live'?st:null)
    slalom.update(mode==='live'?st:null)
    foil.update(mode==='live'?st:null)
    shades.update(mode==='live'?st:null)
    const route = st && mode === 'live' && journey(st)
    boat.hidden=!(st&&mode==='live'&&!route&&st.journal?.square?.books.town?.t.site2===st.activeLotId)
    if(st&&!boat.hidden){
      const ship=st.journal!.square.books[st.activeHouseholdId]?.n
      const x=ship?.boatX||0,z=ship?.boatY||0
      boat.dataset.coords='⛵ '+x+','+z
      boat.dataset.location=x+','+z
      const trip=voyage(st),returning=!!trip?.helm?.returning
      board.disabled=returning
      const label=trip?localText('Till bryggan','Return to the pier'):localText('Sätt segel','Set sail')
      board.title=label
      board.setAttribute('aria-label',label)
      setText(board,trip?'⚓':localText('Segla','Sail'))
      rudder.forEach((b,i)=>b.disabled=returning||(i===1&&z<=0)||(i===2&&z>=4))
    }
    const show = !!route && following(route.event)
    const riding=route && st ? st.passages?.[route.event.occurrence] : undefined
    const leg=riding && st && boardingAt(riding,st.clock.minutes)
    const k=route ? [leg?.line,route.mode,route.event.occurrence,route.event.data?.walk,route.event.data?.stopX,route.arrival,route.to.id,show,Math.floor(route.progress*100),route.people.length,route.events.length,document.documentElement.lang].join('|'):''
    if(k===lastTrip)return
    lastTrip=k
    junction.hidden=!(route&&show&&route.event.data?.walk===true)
    steer.hidden=junction.hidden
    if(route&&st&&!junction.hidden){
      nearby(st,route.event).forEach((l,i)=>{
        const b=directions[i]
        b.disabled=!l||l.id===route.to.id&&route.event.data?.stopX===undefined
        b.title=l?.name||'–'
        b.setAttribute('aria-label',(i===1?localText('Gå in','Enter'):localText('Gå till','Walk to'))+' · '+b.title)
        if(i===1)setText(b,'⌂ '+b.title)
      })
    }
    if(route&&st&&!junction.hidden&&junction.dataset.dest!==route.event.occurrence+route.to.id){
      junction.dataset.dest=route.event.occurrence+route.to.id
      junction.dataset.who=route.people[0].id
      junction.replaceChildren(h('option',{text:localText('Ändra mål','Change destination'),value:''}),...walkStops(st,route.to.id).map(l=>h('option',{text:l.name,value:l.id})))
    }
    tripChip.hidden=!route
    el.classList.toggle('on-route',show)
    if(route){
      const canoe=route.event.data?.canoe
      const [sv,en]=(canoe?'Kanot|Canoe':route.event.data?.leg&&route.mode===1?'Skolbuss|School bus':routeModes[route.mode]).split('|')
      const street=route.event.data?.stopX!==undefined
      const title=canoe?(route.event.data?.turning?localText('Tillbaka till bryggan','Returning to the pier'):
        route.event.data?.course==='shelter'?localText('Tallskär · Skyddade viken','Tallskär · Sheltered bay'):
        route.event.data?.course==='tour'?localText('Tallskär · Guidning','Tallskär · Guided tour'):
        localText('Tallskär · Runt udden','Tallskär · Around the headland')):street?
        localText('På gatan vid ','Street by ')+route.to.name:(route.from.name)+' → '+route.to.name
      const choice=show&&route.events.at(-1)!==route.event ? localText('Nästa resa','Next trip') : show ? localText('Visa tomt','View lot') : localText('Följ resan','Follow trip')
      const ticket=leg?.line ?? (riding?.ticket ? '' : route.event.data?.line)
      const departure=leg?.start ?? route.event.data?.depart
      const wait=ticket&&typeof departure==='number'&&st&&st.clock.minutes<departure
      const taxi=route.event.data?.taxi
      const mode=taxi?(route.mode===4?localText('Bilfärja','Car ferry'):'Taxi '+taxi)+' ·':ticket?ticket+(wait?' '+formatClock(departure)+' →':' ·'):riding?.ticket?localText('Går','Walking')+' ·':localText(sv,en)+' ·'
      const caption=taxi&&!riding?localText('Till taxin ','To taxi ')+taxi+' · '+choice:mode+' '+route.arrival+' · '+choice
      const glyph=['walk','bus','bike','car','ferry','stairs','boat','car'][route.mode]||'walk'
      if(tripChip.dataset.vehicle!==glyph){
        tripChip.dataset.vehicle=glyph
        tripChip.firstElementChild?.replaceWith(icon(glyph,22))
      }
      setText(tripTitle,title)
      setText(tripSub,caption)
      tripChip.setAttribute('aria-label',[title,route.people.map(p=>p.firstName).join(', '),caption].join('. '))
      tripChip.setAttribute('aria-pressed',String(show))
      track.style.width=(100*route.progress)+'%'
    }
  };

  const onSpeed = () => {
    const s = api.speed();
    const editing = mode === 'buy' || mode === 'build';
    for (const b of speedBtns) {
      const on = Number(b.dataset.speed) === s && !editing;
      toggleClass(b, 'is-active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    speedGroup.hidden = editing;
    pausedNote.hidden = !editing;
    setText(pausedNote.querySelector('.paused-text') as HTMLElement, mode === 'buy' ? 'Paused while shopping' : 'Paused while building');
    toggleClass(clock, 'is-paused', s === 0 && !editing);
    clock.dataset.paused = s === 0 ? 'true' : 'false';
  };

  const onCamera = () => {
    const c = CUTAWAY[api.view.cutaway()] ?? CUTAWAY.cutaway;
    const lbl = wallsBtn.querySelector('.tool-label') as HTMLElement;
    if (wallsBtn.dataset.wallMode !== c.label) {
      wallsBtn.dataset.wallMode = c.label;
      setText(lbl, c.label);
      wallsBtn.replaceChild(icon(c.icon), wallsBtn.firstChild!);
      const t = `${c.label} (tap for ${CUTAWAY[c.next].label.toLowerCase()})`;
      wallsBtn.setAttribute('aria-label', t);
      wallsBtn.title = t;
    }
    const roofsOn = api.view.roofsVisible?.() ?? true;
    roofBtn.setAttribute('aria-pressed', String(roofsOn));
    toggleClass(roofBtn, 'is-active', roofsOn);
    const rt = roofsOn ? 'Roofs shown when the walls are up (tap to hide)' : 'Roofs hidden (tap to show)';
    roofBtn.setAttribute('aria-label', rt);
    roofBtn.title = rt;
  };

  const updateCentre = () => {
    const id = api.selected();
    const p = id ? api.state()?.people[id] : undefined;
    centreBtn.disabled = !p || p.location.kind !== 'lot';
  };

  const setMode = (m: GameMode) => {
    if (m !== mode && portraitLayout) setCameraOpen(false);
    mode = m;
    el.dataset.mode = m;
    for (const b of modeBtns) {
      const on = b.dataset.mode === m;
      toggleClass(b, 'is-active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    phone.hidden = journal.hidden = m !== 'live';
    strip.el.hidden = m !== 'live';
    clothes.disabled = m !== 'live';
    mapBtn.disabled = m !== 'live';
    mapBtn.title = m === 'live' ? 'Neighbourhood map' : 'Return to Live mode to use the map';
    lastTrip = '';
    onSpeed();
    refresh();
    sh.requestLayout();
  };

  // A 250 ms delay is nearly four simulation minutes at maximum speed.
  // Refresh interactive controls on the next painted frame when in use.
  let controlsFrame=0
  const onTick=()=>{
    if(controlsFrame||mode!=='live'||ship.el.hidden&&horseback.el.hidden&&climbing.el.hidden&&slalom.el.hidden&&foil.el.hidden&&shades.el.hidden)return
    controlsFrame=requestAnimationFrame(()=>{
       controlsFrame=0
       const live=mode==='live'?api.state():null
       ship.update(live)
       climbing.update(live)
       slalom.update(live)
       foil.update(live)
       shades.update(live)
       horseback.update(live)
    })
  }
  const unsubLayout = onLayoutChange(arrange);
  arrange();
  setMode(mode);
  onCamera();

  return {
    el,
    covers: () => [topBar, row2, bottomBar].filter((n) => !n.hidden && n.childElementCount > 0),
    setMode,
    refresh,
    onSpeed,
    onTick,
    onCamera,
    onSelection: () => { shades.update(mode==='live'?api.state():null); foil.update(mode==='live'?api.state():null); climbing.update(mode==='live'?api.state():null); slalom.update(mode==='live'?api.state():null); ship.update(mode==='live'?api.state():null); updateTrip();rail.refresh();vitals.refresh(); strip.refresh(); updateCentre(); },
    onPortraits: () => strip.refreshPortraits(),
    markFeedSeen: () => { feedSeen = api.state()?.feed.at(-1)?.id ?? ''; refresh(); },
    setOpenPanel: (kind) => {
      if (kind && portraitLayout && !camGroup.hidden) setCameraOpen(false);
      feedBtn.setAttribute('aria-expanded', String(kind === 'feed'));
      fundsBtn.setAttribute('aria-expanded', String(kind === 'ledger' || kind === 'bills'));
    },
    onTrip: () => { updateTrip(); },
    resetFeed: () => { feedSeen = null; lastTrip = ''; },
    destroy: () => {
      document.removeEventListener('pointerdown', closeOutside, true);
      if(controlsFrame)cancelAnimationFrame(controlsFrame);
      levelSel.destroy();
      unsubLayout();
      el.remove();
    },
  };
}
