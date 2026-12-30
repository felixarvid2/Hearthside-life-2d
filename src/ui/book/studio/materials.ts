import { displayArea } from '../../../world/rooms';
import { allRooms, captureRoom, copy } from '../../../life/studio/model';
import { type Paint, type Scheme, furnishings, tinted } from '../../../life/studio/palettes';
import { confirmDialog } from '../../kit/components';
import {
  type Page,
  btn,
  grid,
  h,
  field,
  box,
  heading,
  line,
  money,
  muted,
  panel,
  row,
  select,
  strong,
  t,
  tag,
  textInput,
  tr,
  check,
} from '../kit';
import { miniature, historyButtons } from './board';

export function sampleSchemes(): Scheme[] {
  return [
    {
      name: t('Havsglas', 'Sea glass'),
      wall: '#bbe6d2',
      floor: '#e9bc86',
      body: '#34877e',
      detail: '#ecb663',
      wallPattern: 'panel',
      floorPattern: 'wood',
    },
    {
      name: t('Nypon', 'Rosehip'),
      wall: '#fdcfad',
      floor: '#c6866a',
      body: '#b33e58',
      detail: '#fbd580',
      wallPattern: 'stripe',
      floorPattern: 'tile',
    },
    {
      name: t('Blå timmen', 'Blue hour'),
      wall: '#97a9d8',
      floor: '#75627e',
      body: '#493b6c',
      detail: '#ffd392',
      wallPattern: 'plain',
      floorPattern: 'wood',
    },
    {
      name: t('Skogstorp', 'Forest cottage'),
      wall: '#c78160',
      floor: '#f1d6a5',
      body: '#527449',
      detail: '#dabc68',
      wallPattern: 'brick',
      floorPattern: 'wood',
    },
  ];
}
export function bands(a: Scheme) {
  return h(
    'span',
    { class: 'hb-bands', attrs: { 'aria-hidden': 'true' } },
    ...[a.wall, a.floor, a.body, a.detail].map((color) => h('i', { style: { backgroundColor: color } })),
  );
}
export const materials: Page = {
  id: 'materials',
  icon: 'eyedropper',
  group: 'studio',
  title: () => t('Egna material', 'Custom materials'),
  draw(b) {
    const { s, api, home } = b,
      db = api.content,
      lot = s.lots[s.activeLotId]!,
      rooms = allRooms(lot);
    const saved = s.journal!.palettes,
      samples = sampleSchemes();
    const schemes = [...saved, ...samples];
    const chosen = schemes.find((a) => 'id' in a && a.id === b.focus) ?? schemes[0]!;
    const controls = h('div', { class: 'hb-dyes' });
    const palette = select(
      schemes.map((p, i) => [String(i), (i < saved.length ? '★ ' : '') + p.name]),
      String(schemes.indexOf(chosen)),
    );
    const fields = ['wall', 'floor', 'body', 'detail'] as const;
    const dyes = fields.map((k) => h('input', { type: 'color', value: chosen[k] }));
    const labels = [t('Vägg', 'Wall'), t('Golv', 'Floor'), t('Möbel', 'Body'), t('Detalj', 'Trim')];
    dyes.forEach((v, i) => controls.append(field(labels[i]!, v)));
    const wall = select(
      [
        ['plain', t('Slät', 'Plain')],
        ['stripe', t('Ränder', 'Stripes')],
        ['panel', t('Panel', 'Panels')],
        ['brick', t('Tegel', 'Brick')],
      ],
      chosen.wallPattern,
    );
    const floor = select(
      [
        ['wood', t('Plank', 'Planks')],
        ['tile', t('Klinker', 'Tile')],
        ['plain', t('Slätt', 'Plain')],
      ],
      chosen.floorPattern,
    );
    const name = textInput(chosen.name, 36);
    const scheme = (): Scheme => ({
      name: name.value,
      wall: dyes[0]!.value,
      floor: dyes[1]!.value,
      body: dyes[2]!.value,
      detail: dyes[3]!.value,
      wallPattern: wall.value as Scheme['wallPattern'],
      floorPattern: floor.value as Scheme['floorPattern'],
    });
    const save = btn(
      t('Spara palett', 'Save palette'),
      () => {
        if (b.run({ kind: 'savePalette', scheme: scheme() }, undefined, false)) {
          b.go('materials', undefined, s.journal!.palettes[0]!.id);
          b.message(t('Paletten är sparad', 'Palette saved'));
        }
      },
      'save',
    );
    const remove = btn(
      t('Ta bort', 'Remove'),
      async () => {
        const existing = saved[Number(palette.value)];
        if (
          existing &&
          (await confirmDialog({
            title: t('Ta bort paletten?', 'Remove this palette?'),
            text: existing.name,
            confirm: t('Ta bort', 'Remove'),
          }))
        )
          b.run({ kind: 'removePalette', id: existing.id });
      },
      'trash',
    );
    const picker = select(
      rooms.map((r, i) => [
        String(i),
        t('Rum ', 'Room ') +
          (i + 1) +
          ' · ' +
          t('plan ', 'floor ') +
          (r.level + 1) +
          ' · ' +
          displayArea(r) +
          t(' rutor', ' tiles'),
      ]),
    );
    const walls = check(t('Väggar', 'Walls'), true),
      floors = check(t('Golv', 'Floors'), true),
      pieces = check(t('Möbler', 'Furniture'), true);
    const preview = box(),
      summary = box(),
      list = h('div', { class: 'hb-pickitems' });
    const pieceList = h(
      'details',
      {},
      h('summary', { text: t('Välj enskilda möbler', 'Choose individual items') }),
      list,
    );
    const apply = btn(
      t('Måla rummet', 'Paint room'),
      () => {
        if (b.run(action(), t('Rummet är målat', 'Room painted'), false)) {
          history.replaceChildren(historyButtons(b));
          refresh();
        }
      },
      'eyedropper',
      true,
    );
    const history = box(historyButtons(b));
    let ids: { id: string; input: HTMLInputElement }[] = [];
    const room = () => rooms[Number(picker.value)]!;
    const action = (): Paint => ({
      kind: 'paintRoom',
      roomId: room().id,
      level: room().level,
      scheme: scheme(),
      objects: ids.filter((x) => x.input.checked).map((x) => x.id),
      walls: walls.el.checked,
      floors: floors.el.checked,
    });
    function refresh() {
      remove.hidden = Number(palette.value) >= saved.length;
      if (!room()) return;
      const a = action();
      const result = tinted(s, db, a);
      apply.disabled = true;
      if (!result.ok) {
        summary.replaceChildren(muted(tr(result.reason)));
        return;
      }
      const { cost, objects, floors, walls, lot } = result;
      preview.replaceChildren(miniature(b, captureRoom(lot, db, room(), a.scheme.name)));
      const total = walls + floors + objects;
      summary.replaceChildren(
        row(
          tag(objects + t(' möbler', ' items')),
          tag(walls + floors + t(' ytor', ' surfaces')),
          strong(money(cost)),
        ),
        muted(
          !total
            ? t('Inga ändringar valda.', 'No changes selected.')
            : cost > home.funds && cost
              ? t('Det saknas ', 'You need another ') + money(cost - home.funds)
              : t('Kvar ', 'Remaining ') + money(home.funds - cost),
        ),
      );
      apply.disabled = !total || (!!cost && cost > home.funds);
    }
    function chooseRoom() {
      list.replaceChildren();
      ids = [];
      if (room()) {
        for (const o of furnishings(lot, db, room())) {
          const x = check(tr(db.objects[o.defId]!.name), pieces.el.checked);
          const thumb = h('img', {
            class: 'hb-thing',
            attrs: { src: api.thumbnails.furniture(o.defId), alt: '' },
          });
          x.view.insertBefore(thumb, x.el.nextSibling);
          list.append(x.view);
          x.el.onchange = () => {
            pieces.el.checked = ids.every((k) => k.input.checked);
            pieces.el.indeterminate = !pieces.el.checked && ids.some((k) => k.input.checked);
            refresh();
          };
          ids.push({ id: o.id, input: x.el });
        }
      }
      refresh();
    }
    pieces.el.onchange = () => {
      for (const x of ids) x.input.checked = pieces.el.checked;
      refresh();
    };
    picker.onchange = chooseRoom;
    palette.onchange = () => {
      const p = schemes[Number(palette.value)]!;
      fields.forEach((k, i) => (dyes[i]!.value = p[k]));
      wall.value = p.wallPattern;
      floor.value = p.floorPattern;
      name.value = p.name;
      refresh();
    };
    for (const el of [wall, floor, walls.el, floors.el, name, ...dyes]) el.onchange = refresh;
    chooseRoom();
    const editor = panel(
      heading(t('Färg och mönster', 'Colour and pattern'), 'eyedropper'),
      field(t('Palett', 'Palette'), palette),
      controls,
      row(field(t('Väggmönster', 'Wall pattern'), wall), field(t('Golvtyp', 'Floor pattern'), floor)),
      field(t('Namn', 'Name'), name),
      row(save, remove),
    );
    const sample = rooms.length
      ? panel(
          field(t('Prova i', 'Preview in'), picker),
          preview,
          row(walls.view, floors.view, pieces.view),
          pieceList,
          summary,
          apply,
          history,
        )
      : panel(
          line(
            t('Bygg ett rum eller välj ett sparat rum att placera.', 'Build a room or place a saved room.'),
          ),
          btn(t('Rumsbibliotek', 'Room library'), () => b.go('library'), 'build'),
        );
    return box(
      grid(editor, sample),
      muted(
        t(
          'Att färga möbler är gratis. Du betalar för de golvrutor och väggsidor som ändras.',
          'Changing furniture colours is free. Pay only for changed floor tiles and wall sides.',
        ),
      ),
    );
  },
};
