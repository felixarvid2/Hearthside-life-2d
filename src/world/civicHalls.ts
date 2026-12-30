import type { Rot } from '../core/types';
import type { HousePlan } from './housekit';

type Strip = [number, number, number, number];
const surface = (design: string, palette = 0) => ({ design, palette });
const open = (dir: 'h' | 'v', x: number, z: number, defId: string, flip = false) => ({
  dir,
  x,
  z,
  defId,
  flip,
});
const lane = (x0: number, z0: number, x1: number, z1: number, design: string, palette = 0) => ({
  x0,
  z0,
  x1,
  z1,
  finish: surface(design, palette),
});

// Both public halls have an accessible street entrance, a central WC and
// two paths to either wing. Preserve the addresses of historic display
// cases and stations because ongoing activities can refer to these tiles.
export function civicHall(arts: boolean): HousePlan {
  const furniture: HousePlan['furniture'] = [];
  const put = (defId: string, x: number, z: number, rot: Rot = 0) => {
    furniture.push({ defId, x, z, rot });
  };
  const lines: Strip[] = [
    [3, 3, 21, 3],
    [3, 3, 3, 20],
    [21, 3, 21, 20],
    [3, 20, 21, 20],
    [10, 3, 10, 7],
    [13, 3, 13, 7],
    [10, 7, 13, 7],
  ];
  const openings = [
    open('h', 11, 7, 'door-panel'),
    open('h', 11, 20, 'door-french', true),
    open('h', 12, 20, 'door-french', true),
    open('h', 11, 3, 'window-high'),
    ...[4, 8, 15, 19].flatMap((x) => [open('h', x, 3, 'window-tall'), open('h', x, 20, 'window-tall')]),
    ...[5, 8, 12, 16, 18].flatMap((z) => [
      open('v', 3, z, 'window-georgian'),
      open('v', 21, z, 'window-georgian'),
    ]),
  ];
  const rooms = [
    {
      name: 'Entré',
      probe: { x: 12, z: 17 },
      wall: surface(arts ? 'beadboard-wainscot' : 'brick-classic', arts ? 2 : 1),
      floor: surface(arts ? 'marble-slabs' : 'oak-strip', arts ? 0 : 3),
    },
    { name: 'WC', probe: { x: 11, z: 5 }, wall: surface('subway-tile'), floor: surface('penny-round-tile') },
  ];
  const floorAreas = [
    lane(9, 20, 14, 22, 'slate-flagstones', 1),
    lane(11, 17, 12, 23, 'stone-pavers'),
    lane(11, 13, 12, 19, arts ? 'parquet-chevron' : 'checker-tile', 2),
    lane(4, 17, 8, 18, 'herringbone-parquet', 1),
    lane(15, 17, 19, 18, 'herringbone-parquet', 1),
  ];
  put('toilet-basic', 10, 3);
  put('toilet-basic', 12, 3);
  put('bathroom-sink', 10, 5, 3);
  put('plant-potted', 12, 6);
  for (const x of [3, 20]) {
    put('lamp-floor-brass', x, 3);
    put('lamp-floor-brass', x, 10);
    put('lamp-floor-brass', x, 19);
    put('plant-potted', x, 14);
  }
  for (const x of [5, 17]) {
    if (x === 5 || !arts) put('bench-slat-mid-century', x, 17, 2);
    put('garden-lamp-post', x, 21);
    put('bench-garden-iron', x, 22);
  }
  for (const x of [9, 14]) put('plant-potted', x, 20);
  if (arts) {
    lines.push([3, 9, 10, 9], [13, 9, 21, 9], [10, 7, 10, 9], [13, 7, 13, 9]);
    openings.push(
      open('h', 7, 9, 'door-french'),
      open('h', 16, 9, 'door-french'),
      open('v', 10, 7, 'door-glazed', true),
      open('v', 13, 7, 'door-glazed'),
    );
    rooms.push(
      {
        name: 'Natur',
        probe: { x: 5, z: 6 },
        wall: surface('two-tone-dado', 2),
        floor: surface('parquet-hungarian-point'),
      },
      {
        name: 'Scenkonst',
        probe: { x: 15, z: 5 },
        wall: surface('damask-classic', 1),
        floor: surface('parquet-basketweave'),
      },
    );
    for (const [x, z] of [
      [6, 5],
      [14, 5],
      [17, 5],
      [6, 14],
      [12, 10],
    ]) {
      put('table-coffee', x, z);
      floorAreas.push(
        lane(x - 1, z - 1, x + 1, z + 1, 'terrazzo-venetian', 2),
        lane(x, z, x, z, 'slate-flagstones', 1),
      );
    }
    for (const x of [6, 17]) put('picture-portrait-gilt', x, 3);
    for (const x of [9, 14]) put('sculpture-marble-bust', x, 17);
    for (const x of [3, 19]) {
      put('cabinet-display-glass', x === 3 ? 3 : 20, 9);
      put('bookcase-glazed-library', x, 13);
    }
    put('picture-gallery-trio', 3, 6, 1);
    put('picture-landscape', 20, 13, 3);
    put('fridge-standard', 20, 17, 3);
    put('table-bistro-round', 17, 17);
    put('chair-steel-bistro', 16, 17, 1);
    put('chair-steel-bistro', 18, 17, 3);
    put('bench-low-cushion', 8, 12, 1);
    put('bench-low-cushion', 15, 13, 1);
  } else {
    for (const x of [4, 6, 8]) put('square-bowling', x, 5);
    put('square-dj', 14, 5);
    put('square-stage', 17, 5);
    put('square-studio', 12, 10);
    put('square-wall', 17, 10);
    put('picture-gallery-trio', 16, 3);
    for (const x of [14, 16, 18]) put('bench-slat-mid-century', x, 8, 2);
    for (const x of [4, 7]) put('sofa-tweed', x, 12, 2);
    put('fridge-standard', 4, 14);
    put('table-dining-oak', 6, 15);
    put('chair-steel-bistro', 6, 14);
    put('chair-steel-bistro', 6, 16, 2);
    put('table-bistro-round', 17, 14);
    put('chair-steel-bistro', 17, 13);
    put('chair-steel-bistro', 17, 15, 2);
    floorAreas.push(lane(13, 4, 19, 7, 'carpet-plush', 2), lane(4, 4, 8, 10, 'oak-planks', 0));
  }
  return {
    rooms,
    openings,
    furniture,
    floorAreas,
    exterior: surface(arts ? 'limewash-plaster' : 'brick-classic', 2),
    walls: lines.map(([x, z, a, b]) => [
      { x, z },
      { x: a, z: b },
    ]),
    path: { to: { x: 12, z: 20 }, finish: surface('stone-pavers') },
  };
}
