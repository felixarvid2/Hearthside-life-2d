import {siteInput} from '../../build/siteInput'
import { exportDesign, shareLink } from './files';
import { schedule } from './renovate';
import { routes } from './routes';
import {
  allRooms,
  captureRoom,
  costs,
  type Blueprint,
  type Design,
  type XY,
} from '../../../life/studio/model';
import { propose, findSite } from '../../../life/studio/build';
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
  strong,
  t,
  tag,
  textInput,
  tr,
} from '../kit';
import { board, historyButtons, miniature } from './board';

export function estimate(b: Book, a: Blueprint) {
  const db = b.api.content,
    price = costs(db, a);
  const list = h('div', { class: 'hb-swatches' });
  for (const key of new Set(a.objects.map((x) => x.defId))) {
    const label = tr(db.objects[key]!.name);
    list.append(
      h('img', {
        title: label,
        attrs: { src: b.api.thumbnails.furniture(key), alt: label, loading: 'lazy' },
      }),
    );
  }
  const details = h(
    'details',
    {},
    h('summary', {
      text:
        a.objects.length +
        t(' möbler och föremål', ' furnishings') +
        ' · ' +
        a.openings.length +
        t(' dörrar och fönster', ' doors and windows'),
    }),
    muted(t('Väggar ', 'Walls ') + money(price.walls) + ' · ' + t('Golv ', 'Floor ') + money(price.floors)),
    muted(
      t('Dörrar och fönster ', 'Doors and windows ') +
        money(price.openings) +
        ' · ' +
        t('Inredning ', 'Furnishings ') +
        money(price.furniture),
    ),
    price.pools > 0 && muted(t('Pool ', 'Pool ') + money(price.pools)),
    price.roofs + price.fences > 0 &&
      muted(
        t('Tak ', 'Roof ') + money(price.roofs) + ' · ' + t('Räcken ', 'Railings ') + money(price.fences),
      ),
    list,
  );
  return box(
    row(
      tag(a.width + ' × ' + a.depth),
      tag(a.cells.length + t(' rutor', ' tiles')),
      strong(money(price.total)),
    ),
    details,
  );
}
export function stash(b: Book, a: Blueprint, page = 'library') {
  if (b.run({ kind: 'shelve', plan: a }, undefined, false)) {
    b.go(page, undefined, b.s.journal!.designs[0]!.id);
    b.message(t('Sparat i byggbiblioteket', 'Saved to your design library'));
  }
}
export function place(b: Book, a: Blueprint, page = 'library') {
  const { s, api, home } = b,
    db = api.content,
    lot = s.lots[s.activeLotId]!;
  if (lot.id !== home.homeLotId && lot.buildSiteFor!==home.id)
    return panel(
      line(t('Åk hem för att bygga.', 'Go home before building.')),
      btn(
        t('Åk hem', 'Go home'),
        () => {
          if (b.result(api.goHome!(), undefined, false)) b.close();
        },
        'home',
      ),
    );
  const limitX = lot.width - a.width,
    limitZ = lot.depth - a.depth;
  const cost = s.settings.unlimitedFunds ? 0 : costs(db, a).total;
  let at = findSite(s, db, a) ?? { x: 0, z: 0 };
  const x = numberInput(at.x + 1, 1, Math.max(1, limitX + 1)),
    z = numberInput(at.z + 1, 1, Math.max(1, limitZ + 1));
  const map = board(lot.width, lot.depth, (p) =>
    update({ x: p.x - Math.floor(a.width / 2), z: p.z - Math.floor(a.depth / 2) }),
  );
  const walk = box();
  const warning = h('p', { role: 'status' });
  const buy = btn(
    t('Bygg för ', 'Build for ') + money(cost),
    () => {
      if (b.run({ kind: 'construct', plan: a, at }, undefined, false)) {
        b.go(page);
        b.message(
          a.name +
            t(
              ' är byggt. Du kan ångra tills klockan går igen.',
              ' built. Undo is available until the clock runs again.',
            ),
        );
      }
    },
    'build',
    true,
  );
  function update(p: XY) {
    at = { x: Math.max(0, Math.min(limitX, p.x)), z: Math.max(0, Math.min(limitZ, p.z)) };
    x.value = String(at.x + 1);
    z.value = String(at.z + 1);
    const preview = propose(s, db, a, at);
    walk.replaceChildren(...(preview.ok ? [routes(b, a, { lot: preview.lot, at })] : []));
    const rich = cost <= home.funds || !cost;
    const good = preview.ok && rich;
    map.clear();
    map.picture(db, lot);
    map.lines();
    map.picture(db, a, 0, at);
    map.ring(at.x, at.z, a.width, a.depth, preview.ok ? '#14754f' : '#bd3729');
    buy.disabled = !good;
    warning.className = good ? 'hb-good' : 'hb-bad';
    warning.textContent = !preview.ok
      ? tr(preview.reason)
      : !rich
        ? t('Det saknas ', 'You need another ') + money(cost - home.funds)
        : t('Kvar efter bygget ', 'After building ') + money(home.funds - cost);
  }
  for (const i of [x, z])
    i.onchange = () =>
      update({ x: Math.round(Number(x.value) || 1) - 1, z: Math.round(Number(z.value) || 1) - 1 });
  update(at);
  const site = btn(
    t('Hitta plats', 'Find space'),
    () => {
      const at = findSite(s, db, a);
      if (at) update(at);
      else
        b.message(
          t('Ingen ledig plats hittades. Prova en annan tomt.', 'No clear spot found. Try another lot.'),
          true,
        );
    },
    'move',
  );
  return panel(
    heading(lot.name, 'home'),
    api.mode()==='build'&&btn(t('Placera i spelvärlden','Place in world'),()=>{
      b.close();siteInput.get(api)?.start(a,at)
    },'build',true),
    muted(
      t(
        'Tryck på kartan för att placera. Den gula pilen är tomtens ingång.',
        'Tap the map to position your design. The yellow arrow marks the lot entrance.',
      ),
    ),
    map.el,
    row(field(t('Kolumn', 'Column'), x), field(t('Rad', 'Row'), z)),
    row(site, tag(money(home.funds))),
    warning,
    walk,
    buy,
    schedule(b, a, () => at),
  );
}
export function removeDesign(b: Book, a: Design, page = 'library') {
  return btn(
    t('Ta bort', 'Remove'),
    async () => {
      if (
        await confirmDialog({
          title: t('Ta bort från biblioteket?', 'Remove from your library?'),
          text: a.name,
          confirm: t('Ta bort', 'Remove'),
          danger: true,
        })
      ) {
        if (b.run({ kind: 'discardDesign', id: a.id }, undefined, false)) b.go(page);
      }
    },
    'trash',
  );
}
function pickRoom(b: Book) {
  const { s, api } = b,
    db = api.content,
    lot = s.lots[s.activeLotId]!;
  const rooms = allRooms(lot);
  if (!rooms.length)
    return panel(
      muted(
        t(
          'Bygg ett rum med väggar och en dörr, eller välj ett sparat rum.',
          'Build a room with walls and a door, or choose a saved room.',
        ),
      ),
    );
  const name = (i: number) => t('Rum ', 'Room ') + (i + 1);
  const choices = rooms.map((r, i) => {
    const a = captureRoom(lot, db, r, name(i));
    const label = a.objects[0] ? tr(db.objects[a.objects[0].defId]!.name) : name(i);
    return [
      String(i),
      name(i) +
        ' · ' +
        t('plan ', 'floor ') +
        (r.level + 1) +
        ' · ' +
        a.width +
        '×' +
        a.depth +
        ' · ' +
        label,
    ] as const;
  });
  const index = select(choices);
  const detail = box();
  const refresh = () => {
    const i = Number(index.value),
      r = rooms[i]!;
    const a = captureRoom(lot, db, r, lot.name + ' · ' + name(i));
    const input = textInput(a.name.slice(0, 42), 42);
    detail.replaceChildren(
      miniature(b, a),
      estimate(b, a),
      field(t('Rummets namn', 'Room name'), input),
      btn(
        t('Spara möblerat rum', 'Save furnished room'),
        () => stash(b, { ...a, name: input.value }),
        'save',
        true,
      ),
    );
  };
  index.onchange = refresh;
  refresh();
  return panel(
    heading(lot.name, 'build'),
    field(t('Välj rum på tomten', 'Choose a room on this lot'), index),
    detail,
  );
}
export const library: Page = {
  id: 'library',
  icon: 'build',
  group: 'studio',
  title: () => t('Rumsbibliotek', 'Room library'),
  draw(b) {
    const saved = b.s.journal!.designs.filter((a) => a.kind === 'room');
    const a = saved.find((r) => b.focus === r.id);
    const total = t('Sparade rum', 'Saved rooms') + ' · ' + saved.length;
    const root = box(btn(t('Möbelserier','Furniture sets'),()=>b.go('wood'),'build'));
    if (b.api.canUndo() || b.api.canRedo()) root.append(historyButtons(b));
    if (a) {
      const destination = place(b, a);
      root.append(
        row(btn(total, () => b.go('library'), 'back')),
        grid(
          panel(
            heading(a.name, 'build'),
            miniature(b, a),
            estimate(b, a),
            row(
              btn(
                t('Välj plats', 'Pick a spot'),
                () => destination.scrollIntoView({ block: 'start' }),
                'down',
                true,
              ),
              exportDesign(b, a),
              removeDesign(b, a),
            ),
          ),
          destination,
        ),
      );
    } else {
      const shelf = panel(
        heading(total, 'book'),
        muted(
          t(
            'Dela ritningar mellan alla hushåll i den här världen. Möblerna i originalrummet står kvar.',
            'Share designs across all homes in this world. The original room stays intact.',
          ),
        ),
      );
      for (const a of saved)
        shelf.append(
          btn(
            a.name + ' · ' + a.width + '×' + a.depth + ' · ' + money(costs(b.api.content, a).total),
            () => b.go('library', undefined, a.id),
            'next',
          ),
        );
      if (saved.length) root.append(row(btn(total, () => shelf.scrollIntoView({ block: 'start' }), 'book')));
      shelf.append(shareLink(b));
      root.append(grid(pickRoom(b), shelf));
    }
    return root;
  },
};
