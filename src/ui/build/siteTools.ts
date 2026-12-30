import {stepTools} from './stepTools';
import {freeTools} from './freeTools';
import {curvePanel} from './curvePanel'
import type { Panel } from '../kit/components';
import { confirmDialog, modal, toast } from '../kit/components';
import { box, row, field, btn, select, h, t, tr, textInput, money, line, muted, heading } from '../book/kit';
import type { Shell } from '../hud/shell';
import { openBook } from '../book/book';
import { captureHouse, modelHome, upperFloor } from '../../life/studio/district';
import { propose, findSite } from '../../life/studio/build';
import { rotatePlan } from '../../life/studio/draw';
import { routeTo } from '../../life/studio/storeys';
import { type Blueprint, type XY, costs } from '../../life/studio/model';
import { edgeKey } from '../../core/ids';
import { siteInput } from './siteInput';
import { landPrices } from '../../world/lots';

export function siteTools(sh: Shell, p: Panel, stop: () => void, room: () => void) {
  const { api } = sh,
    db = api.content;
  const bar = h('div', { class: 'site-bar', attrs: { translate: 'no' } });
  const action = h('div', { class: 'site-action', attrs: { translate: 'no' } });
  p.body.prepend(bar, action);
  const world = () => api.state()!;
  const lot = () => world().lots[world().activeLotId]!;
  const owner = () => world().households[world().activeHouseholdId]!;
  const project = () => Object.values(world().lots).find((l) => l.buildSiteFor === owner().id);
  const level = () => api.view.level?.() || 0;
  const isSite = () => lot().buildSiteFor === owner().id;
  const modalFor = (title: string) => {
    const m = modal({ title });
    m.el.classList.add('site-dialog');
    m.body.setAttribute('translate', 'no');
    return m;
  };
  function switchSite(size: number, name?: string) {
    const r = api.editSite!(size, name);
    if (!r.ok) {
      toast(tr(r.reason), 'error');
      return;
    }
    stop();
    refresh();
    room();
  }
  function pickSite() {
    if (isSite()) {
      const m = modalFor(lot().name);
      const id = lot().id;
      const price = api.movePreview?.(id);
      const preview = price?.ok
        ? t('Markpris ', 'Land ') +
          money(price.cost) +
          ' · ' +
          t('Försäljning ', 'Sale ') +
          money(price.proceeds)
        : tr(price?.reason || '');
      const move = btn(
        t('Flytta in', 'Move in'),
        async () => {
          if (!price?.ok) return;
          const owns = world().lots[owner().homeLotId!].ownerHouseholdId === owner().id;
          const msg = owns
            ? t('Nuvarande hem säljs med möblerna.', 'Your current home will be sold furnished.')
            : t(
                'Du säger upp hyresbostaden och lämnar möblerna.',
                'You will leave your rental and its furnishings.',
              );
          if (
            !(await confirmDialog({
              title: t('Flytta hela hushållet?', 'Move the whole household?'),
              text: msg + ' ' + preview,
              confirm: t('Bekräfta flytt', 'Confirm move'),
            }))
          )
            return;
          m.close();
          api.setMode('live');
          const result = api.moveHousehold!(id);
          if (!result.ok) toast(tr(result.reason), 'error');
          else if (api.speed() === 0) api.setSpeed(1);
        },
        'home',
        true,
      );
      move.disabled = !price?.ok;
      m.body.append(
        box(
          line(
            t(
              'Bygget finns kvar när du går hem. Fortsätt via Bygg → Min tomt.',
              'Return to this build at any time via Build → My plot.',
            ),
          ),
          btn(
            t('Tillbaka till hemmet', 'Back to home'),
            () => {
              m.close();
              switchSite(0);
            },
            'back',
          ),
          muted(preview),
          move,
        ),
      );
      return;
    }
    if (lot().id !== owner().homeLotId) {
      toast(tr('Go home before building.'), 'warning');
      return;
    }
    const l = project();
    if (l) {
      switchSite(l.width);
      return;
    }
    const m = modalFor(t('Tom tomt', 'Empty plot'));
    const name = textInput(t('Solbacken', 'Sunny Hill'), 40);
    const size = select(
      Object.entries(landPrices).map(
        ([v, n]) => [v, v + ' × ' + v + ' · ' + money(world().settings.unlimitedFunds ? 0 : n)] as const,
      ),
    );
    m.body.append(
      box(
        field(t('Namn', 'Name'), name),
        field(t('Storlek och markpris', 'Size and land price'), size),
        line(
          t(
            'Ditt hem står kvar. Du betalar för det du bygger direkt och för marken först när du flyttar in.',
            'Keep your current home. Pay for construction as you build and for land when you move in.',
          ),
        ),
        muted(
          t(
            'En byggtomt per hushåll. Storleken är fast. Byte av tomt tömmer ångrahistoriken.',
            'One fixed-size project per household. Switching plots clears undo history.',
          ),
        ),
      ),
    );
    m.footer.append(
      btn(
        t('Börja bygga', 'Start building'),
        () => {
          if (!name.value.trim()) {
            name.focus();
            return;
          }
          m.close();
          switchSite(+size.value, name.value);
        },
        'build',
        true,
      ),
    );
  }
  function designs() {
    const m = modalFor(t('Ritningar', 'Designs'));
    const deck = box();
    const floorPlan=()=> {
      const plan=captureHouse(lot(),db,t('Kopia av våning ','Floor copy ')+(level()+1))
      const only=<T extends {level:number}>(items:T[])=>items.filter(x=>x.level===level()).map(x=>({...x,level:0}))
      delete plan.basement
      delete plan.flights
      if(plan.platforms)plan.platforms=only(plan.platforms)
      if(plan.terrainHeights)plan.terrainHeights=only(plan.terrainHeights)
      if(plan.strokes)plan.strokes=only(plan.strokes)
      if(plan.patches)plan.patches=only(plan.patches)
      plan.cells=only(plan.cells)
      plan.walls=only(plan.walls)
      plan.openings=only(plan.openings)
      plan.objects=only(plan.objects).filter(o=>!db.objects[o.defId].stair)
      plan.pools=[];plan.roofs=[];plan.fences=[]
      return plan
    }
    const copyAbove=async(furnish:boolean)=>{
      const source=level()
      const a=upperFloor(lot(),db,source,furnish),at={x:0,z:0}
      if(source>=4||source===3&&lot().basement||!a.cells.length&&!a.patches?.some(q=>q.finish)){
        toast(t('Välj ett plan med en ledig våning ovanför.','Choose a storey with room above.'),'error');return
      }
      const result=propose(world(),db,a,at)
      if(!result.ok){toast(tr(result.reason),'error');return}
      if(!await confirmDialog({title:t('Kopiera till våningen ovanför?','Copy to the floor above?'),text:a.cells.length+' m² · '+money(result.cost),confirm:t('Bygg','Build')}))return
      const r=api.manage({kind:'construct',plan:a,at})
      if(!r.ok){toast(tr(r.reason),'error');return}
      m.close();api.view.setLevel?.(source+1)
    }
    const list = () => [
      ...world().journal!.designs,
      modelHome(world(), db, t('Lilla torpet', 'Little cottage'), false),
      modelHome(world(), db, t('Villan med pool', 'Villa with pool'), true),
    ];
    let plans = list();
    const choose = select(plans.map((a, i) => [String(i), a.name] as const));
    const detail = muted('');
    const show = () => {
      const a = plans[+choose.value];
      detail.textContent =
        a.width + ' × ' + a.depth + ' · ' + money(world().settings.unlimitedFunds ? 0 : costs(db, a).total);
    };
    choose.onchange = show;
    show();
    const name = textInput(lot().name, 42);
    const studio = (label: string, page: string, glyph: string) =>
      btn(
        label,
        () => {
          m.close();
          openBook(sh, page);
        },
        glyph,
      );
    deck.append(
      field(t('Hus och rum', 'Houses and rooms'), choose),
      detail,
      btn(
        t('Placera i spelvärlden', 'Place in world'),
        () => {
          m.close();
          start(plans[+choose.value]);
        },
        'build',
        true,
      ),
      btn(t('Kopiera våningen som enplanshus','Copy storey as single-floor house'),()=>{
        const a=floorPlan()
        if(!a.cells.length&&!a.patches?.some(q=>q.finish)){toast(t('Bygg ett golv först.','Build a floor first.'),'error');return}
        const r=api.manage({kind:'shelve',plan:a})
        if(!r.ok){toast(tr(r.reason),'error');return}
        plans=list()
        choose.replaceChildren(...plans.map((a,i)=>h('option',{value:String(i),text:a.name})))
        choose.value='0';show()
        toast(t('Våningen finns i biblioteket utan trappor eller tak.','Saved without stairs or roofs.'),'success')
      },'save'),
      heading(t('Våningen ovanför','Floor above'),'build'),
      muted(t('Placera en trappa på det här planet först. Kopian hamnar rakt ovanför med plats för trappan.','Place stairs on this floor first. The copy aligns with the floor below, leaving the stairwell open.')),
      row(btn(t('Kopiera stomme','Copy structure'),()=>copyAbove(false)),btn(t('Med möbler','Include furniture'),()=>copyAbove(true))),
      heading(t('Spara bygget', 'Save this build'), 'save'),
      field(t('Husets namn', 'House name'), name),
      btn(
        t('Spara huset', 'Save house'),
        () => {
          const result = api.manage({ kind: 'shelve', plan: captureHouse(lot(), db, name.value) });
          if (!result.ok) {
            toast(tr(result.reason), 'error');
            return;
          }
          plans = list();
          choose.replaceChildren(...plans.map((a, i) => h('option', { value: String(i), text: a.name })));
          choose.value = '0';
          show();
          toast(t('Huset sparades i biblioteket.', 'House saved to the library.'), 'success');
        },
        'save',
      ),
      heading(t('Byggateljé', 'Design studio'), 'build'),
      row(
        btn(t('Form & detaljer','Shapes & details'),()=>{m.close();curvePanel(sh)},'build',true),
        studio(t('Inredningsuppdrag','Interior commissions'),'commission','build'),
        studio(t('Planritningar', 'Floor plans'), 'plans', 'home'),
        studio(t('Rum', 'Rooms'), 'library', 'box'),
        studio(t('Uterum', 'Outdoors'), 'outdoors', 'leaf'),
        studio(t('Material', 'Materials'), 'materials', 'roller'),
        studio(t('Etapper', 'Stages'), 'renovate', 'clock'),
        studio(t('Dela', 'Share'), 'share', 'share'),
      ),
    );
    m.body.append(deck);
  }
  let plan: Blueprint | undefined,
    at: XY | undefined,
    active = false,
    pinned = false;
  const status = h('div', { role: 'status' });
  const done = btn(t('Klar', 'Done'), cancel, 'close');
  const apply = btn(t('Bygg', 'Build'), confirm, 'check', true);
  const rotate = btn(
    t('Vrid', 'Rotate'),
    () => {
      if (!plan) return;
      const old = plan;
      plan = rotatePlan(db, old);
      if (at)
        at = {
          x: at.x + Math.floor(old.width / 2) - Math.floor(plan.width / 2),
          z: at.z + Math.floor(old.depth / 2) - Math.floor(plan.depth / 2),
        };
      draw();
    },
    'rotateRight',
  );
  function draw() {
    if (!active) return;
    const green: import('../../building/buildPlans').BuildHighlight = {
      level: level(),
      newWalls: [],
      removedWalls: [],
      existingWalls: [],
      openingEdges: [],
      removedOpeningEdges: [],
      blocked: [],
      tiles: [],
    };
    if (!at) {
      status.textContent = t('Tryck på en ruta på tomten.', 'Tap a tile on the lot.');
      apply.disabled = true;
      api.sitePreview?.(null, true);
      return;
    }
    if (plan) {
      const result = propose(world(), db, plan, at);
      const ok = result.ok && (world().settings.unlimitedFunds || result.cost <= owner().funds);
      apply.disabled = !ok;
      status.textContent =
        plan.name +
        ' · ' +
        (!result.ok ? tr(result.reason) : !ok ? tr('Not enough household funds.') : money(result.cost));
      const offset = { ...at };
      const edge = (q: { x: number; z: number; dir: 'h' | 'v' }) =>
        edgeKey(level(), q.dir, q.x + offset.x, q.z + offset.z);
      green.newWalls = plan.walls.filter((q) => q.level === level()).map(edge);
      green.openingEdges = plan.openings.filter((q) => q.level === level()).map(edge);
      green.tiles = plan.cells
        .filter((q) => q.level === level())
        .map((q) => ({ x: q.x + offset.x, z: q.z + offset.z }));
      if (result.ok)
        green.furnishings = Object.values(result.lot.objects).filter(
          (o) => o.level === level() && !lot().objects[o.id],
        );
      api.sitePreview?.(green, ok);
    } else {
      const path = routeTo(lot(), db, { ...at, level: level() });
      green.tiles = path?.filter((q) => q.level === level()) || [at];
      status.textContent = path
        ? t('Fri väg från entrén', 'Clear path from the entrance') + ' · ' + (path.length - 1)
        : tr('No clear path.');
      api.sitePreview?.(green, !!path);
    }
  }
  const grading=stepTools(sh,action,p.el,()=>{cancel();stop()});
  const free=freeTools(sh,action,p.el,()=>{cancel();stop()});
  function start(a?: Blueprint, point?: XY) {
    grading.close();free.close();
    stop();
    if (a) api.view.setLevel?.(0);
    plan = a;
    at = point;
    active = true;
    pinned = !!point;
    if (a && !point) {
      const center = {
        x: Math.floor((lot().width - a.width) / 2),
        z: Math.floor((lot().depth - a.depth) / 2),
      };
      at = propose(world(), db, a, center).ok ? center : (findSite(world(), db, a) ?? center);
    }
    action.replaceChildren(status, row(...(a ? [rotate, apply] : []), done));
    p.el.classList.add('site-active', 'bb-auto');
    p.body.scrollTop = 0;
    draw();
  }
  function pick(x: number, y: number, hover = false) {
    if (!active) return false;
    if (hover && pinned) return true;
    const point = api.view.groundPoint(x, y);
    if (!point) return true;
    if (!hover) pinned = true;
    const next = {
      x: Math.floor(point.x) - Math.floor((plan?.width || 1) / 2),
      z: Math.floor(point.z) - Math.floor((plan?.depth || 1) / 2),
    };
    if (at?.x !== next.x || at.z !== next.z) {
      at = next;
      draw();
    }
    return true;
  }
  function confirm() {
    if (!plan || !at || apply.disabled) return;
    const result = api.manage({ kind: 'construct', plan, at });
    if (!result.ok) {
      toast(tr(result.reason), 'error');
      draw();
      return;
    }
    cancel();
    sh.sound('confirm');
  }
  function cancel() {
    if(grading.close()||free.close())return true;
    if (!active) return false;
    active = false;
    plan = undefined;
    at = undefined;
    api.sitePreview?.(null, true);
    p.el.classList.remove('site-active', 'bb-auto');
    return true;
  }
  function refresh() {
    const title = project() ? t('Min tomt', 'My plot') : t('Tom tomt', 'Empty plot');
    bar.replaceChildren(
      btn(title, pickSite, 'home', isSite()),
      btn(t('Ritningar', 'Designs'), designs, 'book'),
      btn(t('Möblera', 'Furnish'), () => api.setMode('buy'), 'buy'),
      btn(t('Gångväg', 'Path'), () => start(), 'steps'),
      btn(t('Nivåer','Levels'),grading.start,'stairs'),
      btn(t('Fribygge','Free build'),free.start,'freeArc',true),
    );
  }
  siteInput.set(api, {start,pick:(...a)=>grading.pick(...a)||free.pick(...a)||pick(...a),cancel,confirm:()=>grading.active()?grading.confirm():free.active()?free.confirm():confirm(),active:()=>active||free.active()||grading.active(),drawing:()=>free.draw()||grading.draw(),gesture:(...a)=>grading.gesture(...a)||free.gesture(...a)});
  const off = api.onChange((what) => {
    if(grading.active()&&what==='camera')grading.render(true);
    if(free.active()&&what==='camera')free.render(true);
    if (active && (what === 'camera' || what === 'undo' || what === 'state')) draw();
  });
  return {
    refresh,
    cancel,
    destroy() {
      off();
      grading.close();free.close();siteInput.delete(api);
    },
  };
}
