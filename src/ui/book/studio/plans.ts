import {bakery,kitchen,stationHouse} from '../../../life/atelier'
import { exportDesign, shareLink } from './files';
import { patio, pond, ladder, gardenPiece, poolGarden, type Deck } from '../../../life/studio/garden';
import { exteriorOf } from '../../../content/exterior';
import { balcony, staircase, cover, townhouse } from '../../../life/studio/storeys';
import { routes } from './routes';
import type { Rot, WorldState } from '../../../core/types';
import type { TileSide } from '../../../world/walls';
import type { Result } from '../../../game/api';
import { type Blueprint, type Design, type XY, copy, costs, levels } from '../../../life/studio/model';
import {
  alcove,chamfer,changeOpening,
  drawRoom,
  emptyPlan,
  erasePiece,
  furnish,
  joinPlan,
  rect,
  rotatePlan,
  translate,
  trim,
} from '../../../life/studio/draw';
import { rotatedSize } from '../../../core/geometry';
import { confirmDialog } from '../../kit/components';
import {
  type Page,
  type Book,
  btn,
  grid,
  h,
  field,
  box,
  heading,
  line,
  money,
  muted,
  numberInput,
  panel,
  row,
  select,
  small,
  strong,
  t,
  tag,
  textInput,
  tr,
} from '../kit';
import { board, historyButtons, miniature } from './board';
import { estimate, place, removeDesign, stash } from './library';

// Keep an unfinished drawing while switching between book pages. Only saved blueprints
// are written to the player's world and shared across homes.
const pads = new WeakMap<WorldState, Blueprint>();
type Mode =
  | 'alcove' | 'kitchen'
  | 'garden'
  | 'patio'
  | 'pool'
  | 'ladder'
  | 'stairs'
  | 'balcony'
  | 'roof'
  | 'chamfer' | 'porch' | 'attic'
  | 'room'
  | 'opening'
  | 'object'
  | 'erase'
  | 'insert';
const sides = () =>
  select([
    ['s', t('Söder', 'South')],
    ['n', t('Norr', 'North')],
    ['w', t('Väster', 'West')],
    ['e', t('Öster', 'East')],
  ]);
const names = (b: Book, a: Design[]) =>
  a.map((x) => [x.id, x.name + ' · ' + x.width + '×' + x.depth] as const);
export function pad(b: Book, source?: Blueprint, outside = false) {
  const { s, api, home } = b,
    db = api.content;
  let a = copy(source ?? pads.get(s) ?? emptyPlan(t('Mitt hus', 'My house')));
  let level = 0,
    mode: Mode = outside ? 'patio' : 'room',
    rot: Rot = 0,
    start: XY | undefined;
  const undo: Blueprint[] = [],
    redo: Blueprint[] = [];
  const store = () => {
    a.name = name.value;
    pads.set(s, copy(a));
  };
  if (outside && a.cells.length === 0) a.name = t('Min uteplats', 'My patio');
  const rooms = s.journal!.designs.filter((x) => x.kind === 'room');
  const palettes = s.journal!.palettes;
  const palette = select([['', t('Standard', 'Default')], ...palettes.map((p) => [p.id, p.name] as const)]);
  const scheme = () => palettes.find((q) => q.id === palette.value);
  const name = textInput(a.name, 42);
  name.oninput = store;
  const sizes = [8, 12, 16, 24, 32, 48];
  const size = select(
    sizes.map((v) => [String(v), v + ' × ' + v] as const),
    String(a.width),
  );
  const tools = select(
    [
      ['room', t('Rita rum', 'Draw room')],
      ['alcove',t('Flytta ut väggdel','Extend wall segment')],
      ['chamfer',t('Snedvägg i hörn','Diagonal corner')],
      ['porch',t('Veranda','Porch')],
      ['attic',t('Vind','Attic')],
      ['opening', t('Dörr och fönster', 'Doors and windows')],
      ['object', t('Möblera', 'Furniture')],
      ['erase', t('Ta bort möbel', 'Remove furniture')],
      ['insert', t('Infoga rum', 'Insert room')],
      ['kitchen',t('Hörnkök med köksö','Corner kitchen with island')],
      ['stairs', t('Trappa', 'Stairs')],
      ['balcony', t('Balkong', 'Balcony')],
      ['roof', t('Tak', 'Roof')],
      ['patio', t('Uteplats', 'Patio')],
      ['pool', t('Pool', 'Pool')],
      ['ladder', t('Flytta stege', 'Move ladder')],
      ['garden', t('Växter och belysning', 'Garden and lights')],
    ],
    mode,
  );
  const deck = select([
    ['wood', t('Trätrall', 'Timber deck')],
    ['stone', t('Stenplattor', 'Paving slabs')],
    ['brick', t('Marktegel', 'Red brick')],
    ['grass', t('Gräs', 'Grass')],
  ]);
  const water = select([
    ['azure-mosaic', t('Blå mosaik', 'Azure mosaic')],
    ['lagoon-tile', t('Lagun', 'Lagoon')],
    ['terracotta-tile', t('Terrakotta', 'Terracotta')],
  ]);
  const access = sides();
  const garden = select(
    [
      'plant-potted',
      'lamp-floor-paper',
      'lamp-floor-rattan',
      'lamp-floor-round',
      'bench-garden',
      'sun-lounger',
      'chair-dining-oak',
      'table-coffee',
    ].map((id) => [id, tr(db.objects[id]!.name) + ' · ' + money(db.objects[id]!.price)] as const),
  );
  const orient = select([
    ['0', t('Framåt ↓', 'Front ↓')],
    ['3', t('Vänster ←', 'Left ←')],
    ['2', t('Bakåt ↑', 'Back ↑')],
    ['1', t('Höger →', 'Right →')],
  ]);
  const examplePool = btn(
    t('Exempel med pool', 'Pool example'),
    async () => {
      if (
        a.cells.length &&
        !(await confirmDialog({
          title: t('Öppna exemplet?', 'Load the example?'),
          text: t('Den osparade ritningen ersätts.', 'The unsaved drawing will be replaced.'),
          confirm: t('Visa exemplet', 'Open example'),
        }))
      )
        return;
      name.value = t('Sommarkväll', 'Summer evening');
      level = 0;
      push(poolGarden(db, name.value));
    },
    'sun',
  );
  const storey = select([
    ['0', t('Plan 1', 'Floor 1')],
    ['1', t('Plan 2', 'Floor 2')],
    ['2', t('Plan 3', 'Floor 3')],
    ['3', t('Plan 4', 'Floor 4')],
    ['4', t('Plan 5', 'Floor 5')],
  ]);
  storey.onchange = () => {
    level = Number(storey.value);
    start = undefined;
    draw();
  };
  const flight = select(
    Object.values(db.objects)
      .filter((x) => x.stair && x.status === 'ready')
      .map(
        (o) =>
          [o.id, tr(o.name) + ' · ' + o.footprint.w + '×' + o.footprint.d + ' · ' + money(o.price)] as const,
      ),
    'stair-oak-open',
  );
  const direction = select([
    ['0', t('Uppåt ↑', 'Up ↑')],
    ['3', t('Åt höger →', 'Right →')],
    ['2', t('Nedåt ↓', 'Down ↓')],
    ['1', t('Åt vänster ←', 'Left ←')],
  ]);
  const roofType = select([
    ['gable', t('Sadeltak', 'Gable')],
    ['hip', t('Valmat tak', 'Hip')],
    ['flat', t('Platt tak', 'Flat')],
    ['shed', t('Pulpettak', 'Shed')],
  ]);
  const slope=select([['0',t('Standard','Default')],['-12',t('Flackt','Shallow')],['12',t('Brant','Steep')]])
  const roofMaterial = select(
    Object.values(exteriorOf(db).roofFinishes).map((q) => [q.id, tr(q.name)] as const),
    'cedar-shake',
  );
  const demo = btn(
    t('Exempelhus på två plan', 'Two-storey example'),
    async () => {
      if (
        a.cells.length &&
        !(await confirmDialog({
          title: t('Öppna exemplet?', 'Load the example?'),
          text: t('Den osparade ritningen ersätts.', 'The unsaved drawing will be replaced.'),
          confirm: t('Visa exemplet', 'Open example'),
        }))
      )
        return;
      name.value = t('Lilla tornet', 'Little tower');
      level = 1;
      push(townhouse(db, name.value, emptyPlan(name.value, 12)));
    },
    'home',
  );
  const definitions = Object.values(db.objects).filter(
    (x) => x.status === 'ready' && x.category !== 'stairs',
  );
  const type = select([
    ['all', t('Alla möbler', 'All furniture')],
    ...Array.from(new Set(definitions.map((x) => x.category))).map(
      (c) => [c, tr(c.charAt(0).toUpperCase() + c.slice(1))] as const,
    ),
  ]);
  const search = h('input', {
    type: 'search',
    class: 'text-input',
    placeholder: t('Sök möbel', 'Search furniture'),
    ariaLabel: t('Sök möbel', 'Search furniture'),
  });
  const piece = select([]);
  const art = row();
  const spin = btn(
    t('Vrid möbel', 'Turn object'),
    () => {
      rot = ((rot + 3) % 4) as Rot;
      showPiece();
    },
    'rotateRight',
  );
  function showPiece() {
    art.replaceChildren();
    const def = db.objects[piece.value];
    if (!def) return;
    const { w, d } = rotatedSize(def.footprint, rot);
    art.append(
      h('img', { class: 'hb-thing', attrs: { src: api.thumbnails.furniture(def.id), alt: '' } }),
      tag(w + '×' + d),
      tag(['↓', '→', '↑', '←'][rot]!),
      spin,
    );
  }
  function choosePiece(selected?: string) {
    const q = search.value.toLocaleLowerCase().trim();
    const list = definitions
      .filter(
        (d) =>
          (type.value === 'all' || d.category === type.value) &&
          (!q || (tr(d.name) + ' ' + d.name + ' ' + d.id).toLocaleLowerCase().includes(q)),
      )
      .sort((v, w) => v.price - w.price || v.name.localeCompare(w.name));
    piece.replaceChildren(
      ...list.map((o) => h('option', { value: o.id, text: tr(o.name) + ' · ' + money(o.price) })),
    );
    if (selected && list.some((x) => x.id === selected)) piece.value = selected;
    showPiece();
  }
  piece.onchange = showPiece;
  type.onchange = () => choosePiece();
  search.oninput = () => choosePiece();
  const op = select([
    ['door-panel', t('Dörr', 'Door')],
    ['window-sash', t('Fönster', 'Window')],
    ['door-glazed', t('Glasdörr', 'Glass door')],
    ['', t('Stäng öppning', 'Seal opening')],
  ]);
  const side = sides();
  const room = select(names(b, rooms));
  const hint = muted('');
  const options = box();
  const total = h('div', { class: 'hb-cost hb-row' });
  const chart = box(),
    preview = box(),
    notes = box();
  const miniCost = h('button', {
    class: 'hb-mini-cost',
    type: 'button',
    onClick: () => total.scrollIntoView({ block: 'start' }),
  });
  const x = numberInput(1, 1, a.width),
    z = numberInput(1, 1, a.depth);
  const status = h('p', { class: 'hb-muted', role: 'status' });
  const undoBtn = small(t('Ångra på ritning', 'Undo drawing'), 'undo', () => history(undo, redo));
  const redoBtn = small(t('Gör om på ritning', 'Redo drawing'), 'redo', () => history(redo, undo));
  const cancel = btn(
    t('Avbryt hörn', 'Cancel corner'),
    () => {
      start = undefined;
      draw();
    },
    'close',
  );
  const rotate = btn(
    t('Vrid ritning', 'Rotate plan'),
    () => {
      start = undefined;
      push(rotatePlan(db, a));
    },
    'rotateRight',
  );
  const blank = btn(
    t('Ny ritning', 'New drawing'),
    async () => {
      if (
        a.cells.length &&
        !(await confirmDialog({
          title: t('Börja på nytt?', 'Start over?'),
          text: t('Den osparade ritningen ersätts.', 'The unsaved drawing will be replaced.'),
          confirm: t('Ny ritning', 'New drawing'),
        }))
      )
        return;
      name.value = t('Mitt hus', 'My house');
      level = 0;
      push(emptyPlan(name.value, a.width));
    },
    'plus',
  );
  const sheet = btn(
    t('Välj byggplats', 'Choose building site'),
    () => {
      const p = trim(a);
      if (!p.name.trim()) {
        b.message(t('Ge huset ett namn.', 'Name your house.'), true);
        return;
      }
      const item = place(b, p, outside ? 'outdoors' : 'plans');
      notes.replaceChildren(item);
      item.scrollIntoView({ block: 'start' });
    },
    'build',
    true,
  );
  const save = btn(
    t('Spara ritning', 'Save plan'),
    () => {
      if (!a.name.trim()) {
        b.message(t('Ge huset ett namn.', 'Name your house.'), true);
        return;
      }
      stash(b, trim(a), 'plans');
    },
    'save',
  );
  function history(from: Blueprint[], to: Blueprint[]) {
    const prev = from.pop();
    if (!prev) return;
    to.push(a);
    a = prev;
    name.value = a.name;
    start = undefined;
    store();
    draw();
  }
  function push(next: Blueprint) {
    undo.push(a);
    if (undo.length > 48) undo.shift();
    redo.length = 0;
    a = next;
    start = undefined;
    b.message('');
    store();
    draw();
  }
  function action(p: XY) {
    x.value = String(p.x + 1);
    z.value = String(p.z + 1);
    if (p.x < 0 || p.z < 0 || p.x >= a.width || p.z >= a.depth) {
      b.message(t('Välj en ruta på ritningen.', 'Pick a tile on the grid.'), true);
      return;
    }
    const next = copy(a);
    let r: Result;
    switch (mode) {
      case 'alcove':
        if(!start){start=p;draw();return}
        r=alcove(next,start,p,level,scheme());break
      case 'kitchen':r=kitchen(db,next,p,level);break
      case 'chamfer':
        r=chamfer(next,p,level);break
      case 'porch':
      case 'attic':
        if(!start){start=p;draw();return}
        r=mode==='porch'?patio(next,start,p,'wood',scheme()):level>0?drawRoom(next,start,p,level,scheme()):{ok:false,reason:'Choose an upper floor.'}
        if(r.ok)r=cover(db,next,start,p,level,mode==='porch'?'shed':'gable',roofMaterial.value,Number(slope.value))
        break
      case 'garden':
        r = gardenPiece(db, next, p, garden.value, Number(orient.value) as Rot);
        break;
      case 'patio':
        if (!start) {
          start = p;
          draw();
          return;
        }
        r = patio(next, start, p, deck.value as Deck, scheme());
        break;
      case 'pool':
        if (!start) {
          start = p;
          draw();
          return;
        }
        r = pond(db, next, start, p, water.value, access.value as TileSide);
        break;
      case 'ladder':
        r = ladder(next, p);
        break;
      case 'stairs':
        r = staircase(db, next, p, level, Number(direction.value) as Rot, flight.value);
        break;
      case 'balcony':
        if (!start) {
          start = p;
          draw();
          return;
        }
        r = balcony(next, start, p, level, scheme());
        break;
      case 'roof':
        if (!start) {
          start = p;
          draw();
          return;
        }
        r = cover(db, next, start, p, level, roofType.value, roofMaterial.value, Number(slope.value));
        break;
      case 'room':
        if (!start) {
          start = p;
          draw();
          return;
        }
        r = drawRoom(next, start, p, level, scheme());
        break;
      case 'opening':
        r = changeOpening(next, p, level, side.value as TileSide, op.value);
        break;
      case 'object':
        r = furnish(db, next, p, level, piece.value, rot, scheme());
        break;
      case 'erase':
        r = erasePiece(db, next, p, level);
        break;
      case 'insert': {
        const insert = rooms.find((d) => d.id === room.value);
        if (!insert) {
          b.message(t('Spara ett rum i biblioteket först.', 'Save a room in the library first.'), true);
          return;
        }
        r = joinPlan(next, insert, p, level);
        break;
      }
    }
    if (!r.ok) {
      status.textContent = tr(r.reason);
      status.className = 'hb-bad';
      b.message(tr(r.reason), true);
      return;
    }
    push(next);
  }
  function tool() {
    mode = tools.value as Mode;
    start = undefined;
    options.replaceChildren();
    storey.disabled = ['garden','porch', 'patio', 'pool', 'ladder'].includes(mode);
    if (storey.disabled) level = 0;
    switch (mode) {
      case 'attic':case 'porch':
        options.append(field(t('Takmaterial','Roofing'),roofMaterial),field(t('Lutning','Slope'),slope))
        break
      case 'garden':
        options.append(field(t('Trädgård', 'Garden'), garden), field(t('Riktning', 'Direction'), orient));
        break;
      case 'patio':
        options.append(
          row(field(t('Underlag', 'Surface'), deck), field(t('Palett för trä', 'Timber palette'), palette)),
        );
        break;
      case 'pool':
        options.append(row(field(t('Vatten', 'Water'), water), field(t('Stege', 'Ladder'), access)));
        break;
      case 'stairs':
        options.append(
          field(t('Trappa', 'Stairs'), flight),
          field(t('Uppgång', 'Ascending direction'), direction),
        );
        break;
      case 'roof':
        options.append(
          row(field(t('Form', 'Shape'), roofType), field(t('Takmaterial', 'Roofing'), roofMaterial),field(t('Lutning','Slope'),slope)),
          btn(
            t('Ta bort tak på detta plan', 'Clear roofs on this floor'),
            () => push({ ...a, roofs: a.roofs?.filter((q) => q.level !== level) }),
            'trash',
          ),
        );
        break;
      case 'balcony':
      case 'room':
        options.append(field(t('Använd palett', 'Use palette'), palette));
        break;
      case 'opening':
        options.append(row(field(t('Öppning', 'Opening'), op), field(t('Väggsida', 'Wall side'), side)));
        break;
      case 'object':
        if (!piece.value) choosePiece('bed-single-pine');
        options.append(
          row(field(t('Kategori', 'Category'), type), field(t('Palett', 'Palette'), palette)),
          search,
          piece,
          art,
        );
        break;
      case 'insert':
        options.append(
          rooms.length
            ? field(t('Sparade rum', 'Saved rooms'), room)
            : btn(t('Till rumsbiblioteket', 'Open room library'), () => b.go('library'), 'book'),
        );
        break;
    }
    draw();
  }
  size.onchange = () => {
    const n = Number(size.value);
    if (a.cells.some((t) => t.x >= n || t.z >= n)) {
      b.message(t('Alla rum måste få plats.', 'All rooms must fit.'), true);
      size.value = String(a.width);
      return;
    }
    push({ ...a, width: n, depth: n });
  };
  tools.onchange = tool;
  function draw() {
    storey.value = String(level);
    size.value = String(a.width);
    hint.textContent =
      mode==='kitchen'?t('Välj kökets övre vänstra hörn på 5 × 4 lediga rutor.','Pick the top left corner of a free 5 × 4 area.'):
      mode === 'garden'
        ? t(
            'Tryck på en torr ruta. Månen i förhandsvisningen visar kvällsljuset.',
            'Tap a dry tile. Use the moon in the preview to see evening lighting.',
          )
        : mode === 'pool'
          ? t(
              'Välj två hörn för poolen, minst 2 × 3. Lämna fri plats vid stegen.',
              'Choose two pool corners, at least 2 × 3. Leave space by the ladder.',
            )
          : mode === 'patio'
            ? t(
                'Välj två hörn för uteplatsen. Pool och växter kan läggas till efteråt.',
                'Choose two corners for the patio. Add the pool and plants afterwards.',
              )
            : mode === 'ladder'
              ? t('Tryck på poolkanten för att flytta stegen.', 'Tap the pool edge to move the ladder.')
              : mode === 'stairs'
                ? t(
                    'Markera trappans översta vänstra ruta här på det nedre planet. Lämna en fri ruta i båda ändarna.',
                    'Pick the top left tile on the lower storey. Leave one free tile at each end.',
                  )
                : mode === 'balcony'
                  ? t(
                      'Markera två hörn intill rummet på ett övre plan. Räcken och dörr ingår.',
                      'Pick two corners beside an upstairs room. Railings and door included.',
                    )
                  : mode === 'roof'
                    ? t(
                        'Markera två hörn på översta planet. Ett överlappande tak ersätts.',
                        'Pick two corners on the top floor. Overlapping roofs are replaced.',
                      )
                    : mode === 'room'
                      ? start
                        ? t('Välj det motsatta hörnet.', 'Choose the opposite corner.')
                        : t(
                            'Tryck på två motsatta hörn för att rita ett rum.',
                            'Tap two opposite corners to draw a room.',
                          )
                      : mode === 'opening'
                        ? t(
                            'Tryck på rutan intill väggen. Gult är dörrar och blått är fönster.',
                            'Tap a tile next to the wall. Doors are gold and windows blue.',
                          )
                        : mode === 'erase'
                          ? t('Tryck på möbeln som ska tas bort.', 'Tap the item to remove.')
                          : t('Välj översta vänstra rutan.', 'Choose the top left tile.');
    if(mode==='chamfer')hint.textContent=t('Tryck på en hörnruta med två hela väggar. Tryck igen för rakt hörn.','Tap a corner tile with two solid walls. Tap again to straighten.')
    if(mode==='porch'||mode==='attic')hint.textContent=t('Tryck på två hörn. Välj ett övre plan för vind.','Pick opposite corners. Attics go on upper floors.')
    const m = board(a.width, a.depth, action, t('Ritbord', 'Drawing grid'));
    if(mode==='alcove'){
      hint.textContent=t('Dra över lediga rutor utanför en vägg utan fönster eller dörr.','Drag over free tiles outside a wall without doors or windows.')
      const tile=(e:PointerEvent)=>{const r=m.el.getBoundingClientRect();return {x:Math.floor((e.clientX-r.left)*a.width/r.width),z:Math.floor((e.clientY-r.top)*a.depth/r.height)}}
      m.el.style.touchAction='none'
      let from:XY|undefined
      m.el.onpointerdown=e=>{from=tile(e);m.el.setPointerCapture(e.pointerId)}
      m.el.onpointerup=e=>{
        const to=tile(e)
        if(!from||to.x===from.x&&to.z===from.z)return
        start=from;action(to);from=undefined
      }
    }
    m.clear();
    if (level > 0) {
      m.g.globalAlpha = 0.3;
      m.picture(db, a, level - 1);
      m.g.globalAlpha = 1;
    }
    m.picture(db, a, level);
    m.lines();
    if (start) m.ring(start.x, start.z, 1, 1, '#ed4d26');
    status.className = 'hb-muted';
    status.textContent = start
      ? t('Första hörnet · ', 'First corner · ') + (start.x + 1) + ', ' + (start.z + 1)
      : '';
    chart.replaceChildren(m.el);
    const p = trim(a),
      price = costs(db, p).total;
    total.replaceChildren(
      strong(t('Totalt ', 'Total ') + money(s.settings.unlimitedFunds ? 0 : price)),
      tag(t('Kassa ', 'Funds ') + money(home.funds)),
    );
    miniCost.textContent =
      t('Visa huset · ', 'Preview · ') + money(s.settings.unlimitedFunds ? 0 : price) + ' ↓';
    miniCost.hidden = !a.cells.length;
    if (a.cells.length)
      total.append(tag(p.width + ' × ' + p.depth), tag(a.cells.length + t(' rutor', ' tiles')));
    preview.replaceChildren(
      ...(a.cells.length
        ? [miniature(b, p, true, level, mode === 'roof'), estimate(b, p), routes(b, p)]
        : [
            line(
              t(
                'Rita ett rum för att se huset här. Om två rum delar en vägg får de en dörr mellan sig.',
                'Draw a room to see the house. Adjacent rooms share a wall with a door.',
              ),
            ),
          ]),
    );
    cancel.hidden = !start;
    undoBtn.disabled = !undo.length;
    redoBtn.disabled = !redo.length;
    save.disabled = rotate.disabled = sheet.disabled = !a.cells.length;
    notes.replaceChildren();
    x.max = String(a.width);
    z.max = String(a.depth);
  }
  const coords = h(
    'details',
    {},
    h('summary', { text: t('Ange ruta med siffror', 'Enter coordinates') }),
    row(field(t('Kolumn', 'Column'), x), field(t('Rad', 'Row'), z)),
    btn(
      t('Markera ruta', 'Pick tile'),
      () => action({ x: Math.floor(Number(x.value)) - 1, z: Math.floor(Number(z.value)) - 1 }),
      'check',
    ),
  );
  const drawing = panel(
    field(t('Verktyg', 'Tool'), tools),
    row(field(t('Våning', 'Storey'), storey), field(t('Rutnät', 'Grid'), size)),
    options,
    hint,
    miniCost,
    chart,
    status,
    row(undoBtn, redoBtn, rotate, cancel),
    coords,
  );
  const result = panel(
    field(outside ? t('Uterummets namn', 'Outdoor area name') : t('Husets namn', 'House name'), name),
    total,
    preview,
    row(save, sheet, blank),
    outside ? null : demo,
    !outside&&btn(t('Bageri med bostad','Bakery and home'),async()=>{
      if(a.cells.length&&!await confirmDialog({title:t('Öppna exemplet?','Load the example?'),text:t('Den osparade ritningen ersätts.','The unsaved drawing will be replaced.'),confirm:t('Visa exemplet','Open example')}))return
      name.value=t('Bageriet på hörnet','Corner bakery');level=0;push(bakery(db,name.value))
    },'pot'),
    !outside&&btn(t('Stationshuset','Station House'),async()=>{
      if(a.cells.length&&!await confirmDialog({title:t('Öppna exemplet?','Load the example?'),text:t('Den osparade ritningen ersätts.','The unsaved drawing will be replaced.'),confirm:t('Visa exemplet','Open example')}))return
      name.value=t('Stationshuset','Station House');level=0;push(stationHouse(db,name.value))
    },'train'),
    examplePool,
  );
  tool();
  return box(grid(drawing, result), notes);
}
export function editPlan(b: Book, a: Blueprint) {
  const d = trim(a),
    size = [8, 12, 16, 24, 32, 48].find((n) => n >= Math.max(d.width, d.depth))!;
  pads.set(b.s, translate({ ...d, kind: 'house' }, { x: 0, z: 0 }, size, size));
  b.go('plans');
}
export const plans: Page = {
  id: 'plans',
  group: 'studio',
  icon: 'build',
  title: () => t('Planritningar', 'Floor plans'),
  draw(b) {
    const saved = b.s.journal!.designs.filter((x) => x.kind === 'house');
    const current = saved.find((x) => x.id === b.focus);
    const root = box();
    if (b.api.canUndo() || b.api.canRedo()) root.append(historyButtons(b));
    if (current) {
      const site = place(b, current, 'plans');
      root.append(
        row(
          btn(t('Till ritbordet', 'Drawing grid'), () => b.go('plans'), 'back'),
          btn(t('Ändra en kopia', 'Edit a copy'), () => editPlan(b, current), 'build'),
        ),
        grid(
          panel(
            heading(current.name, 'home'),
            miniature(b, current),
            estimate(b, current),
            btn(t('Välj plats', 'Pick a spot'), () => site.scrollIntoView({ block: 'start' }), 'down'),
            exportDesign(b, current),
            removeDesign(b, current, 'plans'),
          ),
          site,
        ),
      );
    } else {
      if (saved.length) {
        const chosen = select(names(b, saved));
        root.append(
          row(
            field(t('Mina hus', 'My houses'), chosen),
            btn(t('Öppna hus', 'Open house'), () => b.go('plans', undefined, chosen.value), 'home'),
          ),
        );
      }
      root.append(pad(b), row(shareLink(b)));
    }
    return root;
  },
};
