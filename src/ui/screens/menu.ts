import {field,select,t,box,textInput} from '../book/kit'
import { LOT_SIZES } from '../../world/lots';
import { installDialog } from './install';
import { openBook } from '../book/book';
import { edition, releases } from '../releases';
import { languagePicker } from '../language';
// Main menu over the live backdrop: Continue, New Game, Load Game, Settings; the start-mode chooser (Guided
// Start, Create a Household, Build Sandbox) and the sandbox household picker.

import type { HouseholdDraft } from '../../core/drafts';
import type { StartMode } from '../../core/types';
import { button, modal } from '../kit/components';
import { h, setChildren } from '../kit/dom';
import { icon } from '../kit/icons';
import { rowButton, spinner } from '../kit/controls';
import { formatGameTime, relativeTime } from '../hud/format';
import type { Shell } from '../hud/shell';
import { logoMark } from './boot';
import { openLoadDialog } from './saves';
import { reportDialog } from './common';

export interface MainMenu { el: HTMLElement; card: HTMLElement; destroy(): void }

export interface MainMenuHandlers {
  /** Opens the creator; the app calls api.startNewGame(mode, draft) when it finishes. */
  createHousehold(mode: Extract<StartMode, 'create' | 'sandbox'>, emptyPlot?:number): void;
}

type View = 'main' | 'new' | 'sandbox';

type Latest = Awaited<ReturnType<GameAPIForMenu['latestSave']>>;
type GameAPIForMenu = Shell['api'];

export function createMainMenu(sh: Shell, handlers: MainMenuHandlers): MainMenu {
  const { api } = sh;
  const view = h('div', { class: 'menu-view' });
  const status = h('div', { class: 'menu-status', role: 'alert' });
  status.hidden = true;
  const limits = button({
    label: 'Version 30 · Game status', icon: 'info', small: true, variant: 'secondary',
    onClick: () => {
      const m = modal({ title: t('Spelstatus', 'Game status') });
      const sections = [
        [t('30.1.0 · Mellanversion', '30.1.0 · Preview'), t(
          'Följ invånare mellan tomterna. Tryck på telefonen bredvid boken för aktiviteter och taxi. De 2 000 nya animationerna kommer i en senare uppdatering.',
          'Follow residents between lots. Tap the phone beside the book for activities and taxis. The 2,000 new animations are due in a later update.')],
        [t('Tillsammans', 'Together'), t(
          'Vuxna partners kan välja Myspys vid en dubbelsäng. En animerad pixelruta med hjärtan täcker båda. Välj om de ska försöka få barn.',
          'Adult partners can spend time together at a double bed under an animated mosaic of hearts. Choose whether to try for a baby.')],
        [t('Delning', 'Sharing'), t(
          'Dela hus och tillägg i galleriet. Spara kopior lokalt eller anslut en egen HTTPS-tjänst för privat synk.',
          'Share houses and add-ons in the gallery. Save local copies or connect a private HTTPS sync service.')],
        [t('Bygga', 'Building'), t(
          'Välj Fribygge under hammaren. Rita väggar och kurvor, sätt in dörrar och vrid möbler. Gångvägarna följer rummets form.',
          'Choose free building under the hammer. Draw walls and curves, add doors and turn furniture. Routes follow the shape of the room.')],
        [t('Familjeliv och skola', 'Family and school'), t(
          'Nio åldersfaser har egna rörelser. Alla animationer passar ännu inte varje kroppslängd. I skolan styr du eleven mellan fasta aktiviteter.',
          'Nine age groups have distinct movements. Animations may not line up at every height. At school you direct pupils between preset activities.')],
        [t('Kafé', 'Café'), t(
          'Välj våning i gästlistan. Håll entrén och trapporna fria. Gästerna fortsätter sitt besök när du lämnar tomten.',
          'Choose a floor in the guest list. Keep the entrance and stairs clear. Guests continue their visit when you leave.')],
        [t('Sparade spel', 'Saved games'), t(
          'Exportera gärna din gamla värld innan du byter version. Spara sedan på en ny plats.',
          'Export your old world before updating, then use a new save slot.')],
      ];
      for (const [heading, text] of sections) {
        m.body.append(h('h3', { text: heading }), h('p', { text }));
      }
      const checklist=h('a', {
        text: t('Alla 118 steg och avgränsningar', 'All 118 steps and limitations (Swedish)'),
        attrs: { href: './STATUS-30.md' },
      });
      const contents=document.getElementById('release-checklist')
      if(contents)checklist.addEventListener('click',event=>{
        event.preventDefault()
        const list=modal({title:t('Alla 118 steg','All 118 steps · Swedish'),wide:true})
        list.body.setAttribute('translate','no')
        for(const [v,done,left] of JSON.parse(contents.textContent||'[]')){
          list.body.append(h('h3',{text:v}),h('p',{text:done}),h('p',{},h('strong',{text:'Avgränsning · '}),left))
        }
        list.footer.append(button({label:'Close',onClick:()=>list.close()}))
      })
      m.body.append(h('p',{text:t('Historik för 18.2–30.0. Äldre avgränsningar kan ha ändrats.','History through 30.0. Earlier limitations may have changed.')}),checklist)
      m.footer.append(button({ label: 'Close', variant: 'primary', onClick: () => m.close() }));
    },
  });
  const changes = button({label: 'What’s new', icon:'info', small:true, variant:'ghost', onClick:()=>{
    const m=modal({title:edition});
    for (const [v, sv, en, info, details] of releases) {
      const swedish = document.documentElement.lang === 'sv';
      m.body.append(h('h3', { text: v + ' · ' + (swedish ? sv : en), attrs:{translate:'no'} }),
        h('p', { text: swedish ? info : details, attrs:{translate:'no'} }));
    }
    const notes = [
      ['Mobile camera', 'In portrait mode, tap the camera at the bottom right for all seven controls. Tap outside to close them.'],
      ['Pin needs', 'Tap the heart to keep the selected person’s needs in view. Tap the bars for details or the activity for the queue. Your browser remembers the setting.'],
      ['Language', 'Switch between English and Swedish without closing your game.'],
      ['Create a Household', 'Choose gender, pronouns and romantic interest separately. Every hairstyle and outfit is available.'],
      ['The Berg family', 'Move in with Lo and his daughter Liv. Balance school, work and building a home on a budget.'],
      ['Room styles', 'Save the door, window, height and finishes. Draw the size yourself.'],
      ['Saved games', 'New saves show the names of household members. Your earlier saves still work.']
    ];
    for(const [text,body] of notes) m.body.append(h('h3',{text}),h('p',{text:body}));
    m.footer.append(button({label:'Close',variant:'primary',onClick:()=>m.close()}));
  }});
  const card = h('div', { class: 'menu-card hud-box' },
    h('div', { class: 'menu-brand' }, logoMark(52), h('div', {}, h('h1', { class: 'brand-title', text: 'Hearthside Life' }), h('p', { class: 'brand-tag', text: edition }))),
    limits, status, view, h('div',{class:'edition-options'},languagePicker(),changes,button({label:"Offline",icon:"save",small:true,variant:"ghost",onClick:installDialog})));
  const el = h('div', { class: 'menu-screen' }, card);
  card.addEventListener('pointerdown', (e) => e.stopPropagation());
  let destroyed = false;
  let busy = false;

  const showError = (text: string | null) => {
    status.hidden = !text;
    setChildren(status, text ? [icon('warning', 20), h('span', { text })] : []);
  };

  const setBusy = (text: string | null) => {
    busy = !!text;
    card.classList.toggle('is-busy', busy);
    for (const b of card.querySelectorAll<HTMLButtonElement>('button')) b.disabled = busy || b.dataset.disabled === 'true';
    const old = card.querySelector('.menu-busy');
    old?.remove();
    if (text) card.appendChild(h('div', { class: 'menu-busy', role: 'status' }, spinner(text), h('span', { text })));
  };

  const start = async (mode: StartMode, draft: HouseholdDraft | undefined) => {
    if (busy) return;
    showError(null);
    if (!draft) { showError('No ready-made household is available yet. Try Create a Household instead.'); sh.sound('error'); return; }
    sh.sound('confirm');
    setBusy(`Moving the ${draft.name} household in…`);
    let r: Awaited<ReturnType<typeof api.startNewGame>>;
    try { r = await api.startNewGame(mode, draft); } catch (err) { r = { ok: false, reason: err instanceof Error ? err.message : 'Something went wrong.' }; }
    if (r.ok && draft.scenario === 'city') openBook(sh,'city');
    if (r.ok && draft.scenario === 'neighbourhood') openBook(sh, 'quarter');
    if (destroyed) return;
    setBusy(null);
    if (!r.ok) { showError(`Could not start the game: ${r.reason}`); sh.sound('error'); }
  };

  const back = (to: View) => {
    const b = button({ icon: 'back', label: 'Back', variant: 'ghost', small: true, onClick: () => { sh.sound('click'); go(to); } });
    b.classList.add('menu-back');
    return b;
  };

  // The latest save is fetched once per menu; coming back to the main view renders it without a placeholder.
  let latestKnown: Latest | undefined;
  const latestPromise: Promise<Latest> = api.latestSave().then((l) => (latestKnown = l)).catch(() => (latestKnown = null));

  const renderMain = () => {
    const cont = h('div', { class: 'menu-continue' }, latestKnown === undefined ? h('div', { class: 'menu-skeleton', attrs: { 'aria-hidden': 'true' } }) : null);
    const newGame = button({ icon: 'plus', label: 'New Game', variant: 'secondary', onClick: () => { sh.sound('click'); go('new'); } });
    const list = h('div', { class: 'menu-buttons' },
      cont,
      button({ icon:'play', label:'Quick Play',variant:'primary',onClick:()=>void start('create',api.premadeHouseholds()[0]) }),
      newGame,
      button({ icon: 'load', label: 'Load Game', onClick: () => { sh.sound('open'); void openLoadDialog(sh, { fromMenu: true }); } }),
      button({ icon: 'settings', label: 'Settings', onClick: () => { sh.sound('open'); sh.openSettings(); } }),
      button({ icon: 'help', label: 'Help', onClick: () => { sh.sound('open'); sh.openHelp(); } }));
    setChildren(view, list);
    const fill = (latest: Latest) => {
      if (destroyed || !cont.isConnected) return;
      if (!latest) { cont.remove(); return; }
      newGame.classList.replace('btn-primary', 'btn-secondary');
      const btn = h('button', { type: 'button', class: 'btn btn-primary menu-continue-btn' },
        icon('play', 22),
        h('span', { class: 'menu-continue-text' },
          h('span', { class: 'btn-label', text: 'Continue' }),
          latest.members?.length ? h('span',{class:'slot-family',text:latest.members.join(' · ')}) : null,
          h('span', { class: 'menu-continue-sub', text: `${latest.householdName || 'Saved game'} · ${formatGameTime(latest.gameMinutes)} · ${latest.kind === 'autosave' ? 'autosaved' : 'saved'} ${relativeTime(latest.savedAt)}` })));
      btn.addEventListener('click', async () => {
        if (busy) return;
        showError(null);
        sh.sound('confirm');
        setBusy('Loading your game…');
        let r: Awaited<ReturnType<typeof api.loadFrom>>;
        try { r = await api.loadFrom(latest.slotId); } catch (err) { r = { ok: false, reason: err instanceof Error ? err.message : 'Something went wrong.' }; }
        if (destroyed) return;
        setBusy(null);
        if (!r.ok) { showError(`Could not load the save: ${r.reason}`); sh.sound('error'); return; }
        if (r.report?.length) void reportDialog({ title: 'Loaded with notes', intro: 'The save loaded. A few things were adjusted:', lines: r.report });
      });
      cont.replaceChildren(btn);
    };
    if (latestKnown !== undefined) fill(latestKnown); else void latestPromise.then(fill);
  };

  const foundTown=(premade:HouseholdDraft[])=>{
    const m=modal({title:t('Grunda en stad','Found a town')})
    const name=textInput('Solgläntan',30),district=textInput('Björkvik',28)
    const family=select(premade.map((p,i)=>[String(i),p.name] as const),String(premade.findIndex(p=>p.name==='Ek')))
    const modes=select([['2',t('Stadshistoria','Town story')],['0',t('Familjeliv','Family life')],['1',t('Kreativt','Creative')]])
    const land=select([['0',t('Äng','Meadow')],['1',t('Sjökant','Lakeside')],['2',t('Strand','Beach')],['3',t('Skog','Forest')]])
    m.body.append(box(field(t('Stad','Town'),name),field(t('Kvarter','District'),district),field(t('Landskap','Landscape'),land),field(t('Familj','Household'),family),field(t('Spelläge','Mode'),modes)))
    m.footer.append(button({label:t('Spela','Play'),icon:'play',variant:'primary',onClick:()=>{
      if(!name.value.trim()||!district.value.trim()){(!name.value.trim()?name:district).focus();return}
      m.close()
      void start('create',{...premade[+family.value]!,scenario:'city',town:{name:name.value.trim(),district:district.value.trim(),landscape:+land.value,mode:+modes.value}})
    }}))
  }

  const emptyHome=(premade:HouseholdDraft[])=>{
    const m=modal({title:t('Tom tomt','Empty plot')})
    const size=select(LOT_SIZES.map(v=>[String(v),v+' × '+v] as const))
    const family=select([['new',t('Skapa ett hushåll','Create a household')],...premade.map((p,i)=>[String(i),p.name] as const)])
    const mode=select([['create',t('Familjeliv · $12 000','Family life · $12,000')],['sandbox',t('Kreativt · bygg gratis','Creative · free building')]])
    m.body.append(box(field(t('Hushåll','Household'),family),field(t('Tomtstorlek','Plot size'),size),field(t('Spelläge','Mode'),mode)))
    m.footer.append(button({label:t('Börja bygga','Start building'),icon:'build',variant:'primary',onClick:()=>{
      const play=mode.value==='sandbox'?'sandbox':'create'
      m.close()
      if(family.value==='new')handlers.createHousehold(play,+size.value)
      else void start(play,{...premade[+family.value]!,emptyPlot:+size.value})
    }}))
  }

  const renderNew = () => {
    const premade = api.premadeHouseholds();
    setChildren(view,
      h('div', { class: 'menu-head' }, back('main'), h('h2', { text: 'Start a new game' })),
      h('div', { class: 'menu-choices' },
        rowButton({icon:'build',title:t('Tom tomt','Empty plot'),subtitle:t('Välj familj och tomtstorlek. Börja direkt i byggläget.','Pick a family and plot size. Start in Build mode.'),onClick:()=>emptyHome(premade)}),
        rowButton({icon:'map',title:t('Grunda en stad','Found a town'),tag:'6.0',subtitle:t('Välj landskap, familj och spelläge.','Choose a landscape, family and play mode.'),onClick:()=>foundTown(premade)}),
        rowButton({ icon:'map',title:'Family neighbourhood',tag:'3.0',subtitle:'Build homes for three generations of the Ek family. Start with nine plots and host your first neighbourhood party.',onClick:()=>{
          const d=premade.find(d=>d.name==='Ek');if(d)void start('create',{...d,scenario:'neighbourhood'});
        }}),
        rowButton({ icon: 'review', title: 'Guided Start', subtitle: 'A ready-made household in a furnished home, a comfortable budget and a short tutorial.', onClick: () => { void start('guided', premade[0]); } }),
        rowButton({ icon: 'person', title: 'Create a Household', subtitle: 'Design your own people in the creator, then move into the starter house.', onClick: () => { sh.sound('click'); handlers.createHousehold('create'); } }),
        rowButton({ icon: 'people', title: 'The Berg family', subtitle: 'Move in with Lo and his daughter Liv. Balance school, work and building a home on a budget.', onClick: () => { void start('create', premade.find(d => d.name === 'Berg')); } }),
        rowButton({ icon:'family',title:'Three generations',subtitle:'Play Maj, Alva and Nils Ek. Childhood and the teen years last three days each. Follow their goals in the green book.',onClick:()=>{
          const d=premade.find(d=>d.name==='Ek');if(d)void start('create',{...d,scenario:'generations'});
        }}),
        rowButton({ icon: 'build', title: 'Build Sandbox', subtitle: 'Unlimited funds for buying and building, with a ready-made or new household.', tag: 'Unlimited building funds', onClick: () => { sh.sound('click'); go('sandbox'); } })));
  };

  const renderSandbox = () => {
    const premade = api.premadeHouseholds();
    setChildren(view,
      h('div', { class: 'menu-head' }, back('new'), h('h2', { text: 'Build Sandbox' })),
      h('div', { class: 'sandbox-note' }, icon('build', 20), h('p', {}, h('strong', { text: 'Unlimited building funds. ' }), 'Buying furniture and changing finishes cost nothing. Wages and bills still apply.')),
      h('div', { class: 'menu-choices' },
        ...premade.map((d) => rowButton({
          icon: 'people', title: `${d.name} household`,
          subtitle: `${d.members.length} ${d.members.length === 1 ? 'person' : 'people'}: ${d.members.map((m) => m.firstName).join(', ')}`,
          onClick: () => { void start('sandbox', d); },
        })),
        rowButton({ icon: 'plus', title: 'Create a household', subtitle: 'Open the creator and move in with unlimited building funds.', onClick: () => { sh.sound('click'); handlers.createHousehold('sandbox'); } })),
      premade.length ? null : h('p', { class: 'muted-note', text: 'No ready-made households are available yet.' }));
  };

  const go = (v: View) => {
    showError(null);
    if (v === 'main') renderMain(); else if (v === 'new') renderNew(); else renderSandbox();
    view.dataset.view = v;
    sh.requestLayout();
  };

  go('main');
  return { el, card, destroy: () => { destroyed = true; el.remove(); } };
}
