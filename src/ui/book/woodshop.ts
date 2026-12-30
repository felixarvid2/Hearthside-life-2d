import { type View } from '../../life/square/model';
import {
  type Book,
  row,
  box,
  tag,
  field,
  h,
  btn,
  select,
  t,
  tr,
  textInput,
  numberInput,
  panel,
  heading,
  muted,
  small,
  check,
  money,
} from './kit';
import {
  frames,
  type Frame,
  type Shape,
  type Part,
  dimensions,
  starting,
  extra,
  measures,
  workModels,
  partFits,
  joinery,
} from '../../world/woodshop';
import { type Pack, packs } from '../../life/square/studio';
import { sculpt } from '../../../pixel/miniatures';
import './woodshop.css';

type Choice = [string, string];
const l = (pairs: Choice[]) => pairs.map(([sv, en], i) => [String(i), t(sv, en)] as Choice);
function preview(b: Book, frame: Frame, shape: Shape, r: number) {
  const def = b.api.content.objects[frame];
  const c = sculpt(def, undefined, r, 0, undefined, undefined, { joinery: { frame, shape } }, {})?.c;
  if (c) {
    c.className = 'wood-model';
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', tr(def.name));
  }
  return c;
}
export function furnitureSwatch(b: Book, a: Pack) {
  if (a.type !== 'furniture' || !a.shape) return box();
  const image = preview(b, a.base as Frame, a.shape, 0);
  const stage = box(image);
  stage.classList.add('wood-preview');
  return stage;
}
export function workshop(b: Book, v: View, install: (a: Pack) => boolean) {
  const db = b.api.content,
    stock = box(),
    info = box();
  const people = select([
    ['all', t('Alla åldrar', 'All ages')],
    ['teen', t('Från tonår', 'Teen and up')],
    ['adult', t('Vuxna', 'Adults')],
  ]);
  const frame = select(frames.map((f) => [f, tr(db.objects[f].name)]));
  const price = numberInput(170, 40, 2000),
    revision = numberInput(1, 1, 999);
  const name = textInput(t('Min möbel', 'My furniture'), 36),
    author = textInput('', 32),
    tags = textInput('', 32);
  const license = select([
    ['use', t('Eget bruk', 'Own use')],
    ['remix', t('Får ändras', 'Remix')],
    ['credit', t('Ange skapare', 'Credit required')],
  ]);
  const model = () => frame.value as Frame;
  let shape = starting(model()),
    r = 0;
  const stage = box(),
    tools = box(),
    additions = box(),
    parts = box();
  const display = () => {
    const img = preview(b, model(), shape, r);
    if (!img) return;
    stage.replaceChildren(img);
    const def = db.objects[model()],
      slot = def.slots.filter((q) => q.kind === 'sit' || q.kind === 'sleep');
    const measure = slot[0]?.height || def.surfaceHeight;
    info.replaceChildren(
      tag(shape.width + ' × ' + shape.depth + ' cm'),
      tag(def.footprint.w + ' × ' + def.footprint.d + ' ' + t('rutor', 'tiles')),
    );
    if (measure)
      info.append(tag((slot.length ? slot.length + ' × ' : '') + Math.round(measure * 100) + ' cm'));
  };
  const turn = (d: number) => {
    r = (r + 4 + d) % 4;
    display();
  };
  const top = row(
    small(t('Vänster', 'Left'), 'rotateLeft', () => turn(-1)),
    stage,
    small(t('Höger', 'Right'), 'rotateRight', () => turn(1)),
  );
  top.classList.add('wood-preview');
  function pointer(label: string, n: number, min: number, max: number, write: (n: number) => boolean | void) {
    const value = h('output', { text: String(n) });
    const input = h('input', { type: 'range', attrs: { min, max, step: 1, 'aria-label': label } });
    input.value = String(n);
    input.oninput = () => {
      if (write(+input.value) === false) {
        input.value = value.textContent || String(n);
        return;
      }
      value.textContent = input.value;
      display();
    };
    return h('label', { class: 'wood-pointer' }, h('span', { text: label }), input, value);
  }
  const warning = muted('');
  const types = l([
    ['Kloss', 'Block'],
    ['Cylinder', 'Cylinder'],
    ['Kudde', 'Cushion'],
    ['Kon', 'Cone'],
    ['Kryss', 'Cross'],
  ]);
  const creation = select(types);
  let index = 0;
  function components() {
    const a = shape.blocks;
    const add = btn(
      t('Lägg till del', 'Add part'),
      () => {
        index = a.length;
        a.push(extra(model(), +creation.value));
        display();
        components();
      },
      'plus',
    );
    add.dataset.wood = 'add';
    add.disabled = a.length >= 20;
    additions.replaceChildren(row(creation, add));
    parts.replaceChildren();
    const c = a[index];
    if (!c) return;
    const pick = select(
      a.map((q, i) => [String(i), i + 1 + ' · ' + types[q[0]][1]]),
      String(index),
    );
    pick.onchange = () => {
      index = +pick.value;
      components();
    };
    const remove = small(t('Ta bort del', 'Delete part'), 'trash', () => {
      a.splice(index, 1);
      index = Math.max(0, index - 1);
      display();
      components();
    });
    const duplicate = small(t('Kopiera del', 'Duplicate part'), 'copy', () => {
      a.push([...c]);
      index = a.length - 1;
      display();
      components();
    });
    duplicate.disabled = add.disabled;
    const tint = select(
      colourLabels.map((s, i) => [String(i), s]),
      String(c[7]),
    );
    tint.onchange = () => {
      c[7] = +tint.value;
      display();
    };
    const { w, d } = dimensions(model());
    parts.append(row(pick, duplicate, remove), field(t('Färg på delen', 'Part color'), tint));
    const labels = [
      t('Sidled', 'Across'),
      t('Djup', 'Depth'),
      t('Höjd över golv', 'Above floor'),
      t('Bredd', 'Width'),
      t('Längd', 'Length'),
      t('Höjd', 'Height'),
    ];
    for (let i = 0; i < 6; i++)
      parts.append(
        pointer(
          labels[i],
          c[i + 1],
          [-50 * w, -50 * d, 0, 3, 3, 3][i],
          [50 * w, 50 * d, 233, 100 * w, 100 * d, 180][i],
          (n) => {
            const next = [...c] as Part;
            next[i + 1] = n;
            if (!partFits(model(), next)) {
              warning.textContent = t(
                'Lämna plats för figuren och håll delen inom möbeln.',
                'Leave room for the person and keep the part inside the furniture.',
              );
              return false;
            }
            warning.textContent = '';
            c[i + 1] = n;
          },
        ),
      );
  }
  const colourLabels = [t('Stomme', 'Frame'), t('Yta', 'Surface'), t('Kant', 'Trim')];
  const details = (title: string, content: HTMLElement) =>
    h('details', {}, h('summary', { text: title }), content);
  const extras = details(t('Bygg med egna delar', 'Build with custom parts'), box(additions, warning, parts));
  function paint() {
    const kind = workModels[model()];
    const palette = row();
    for (const [i, key] of (['primary', 'accent', 'trim'] as const).entries()) {
      const colour = h('input', { type: 'color', value: shape[key] });
      colour.oninput = () => {
        shape[key] = colour.value;
        display();
      };
      palette.append(field(colourLabels[i], colour));
    }
    const knobs = box();
    const options = (key: 'legs' | 'arms' | 'back' | 'top', title: string, items: Choice[]) => {
      const f = select(l(items), String(shape[key]));
      f.dataset.shape = key;
      f.onchange = () => {
        shape[key] = +f.value;
        display();
      };
      knobs.append(field(title, f));
    };
    options('legs', t('Underrede', 'Base'), [
      ['Raka ben', 'Straight legs'],
      ['Gavlar', 'Trestles'],
      ['Pelare', 'Pedestal'],
      ['Kryss', 'Crossed legs'],
      ['Skåp', 'Cabinet'],
    ]);
    if (kind === 'seat' || kind === 'bed') {
      options('back', kind === 'bed' ? t('Huvudgavel', 'Headboard') : t('Ryggstöd', 'Back'), [
        ['Inget', 'None'],
        ['Panel', 'Panel'],
        ['Pinnar', 'Spindles'],
        ['Spjälor', 'Rails'],
        ['Kryss', 'Cross'],
        ['Stoppning', 'Tufted'],
        ['Båge', 'Arch'],
      ]);
      options('arms', kind === 'seat' ? t('Armstöd', 'Armrests') : t('Fotgavel', 'Footboard'), [
        ['Inga', 'None'],
        ['Låga', 'Low'],
        ['Höga', 'High'],
      ]);
      options(
        'top',
        t('Yta', 'Surface'),
        kind === 'bed'
          ? [
              ['Enfärgad', 'Plain'],
              ['Breda ränder', 'Wide stripes'],
              ['Smala ränder', 'Fine stripes'],
              ['Kantband', 'Borders'],
              ['Lapptyg', 'Patchwork'],
            ]
          : [
              ['Hel sits', 'Single pad'],
              ['Rund dyna', 'Round cushion'],
              ['Ribbor', 'Slats'],
              ['Två dynor', 'Split cushions'],
              ['Trä', 'Wood'],
            ],
      );
    } else if (kind === 'bookcase') {
      options('arms', t('Skåprader', 'Cupboards'), [
        ['Inga', 'None'],
        ['En', 'One'],
        ['Två', 'Two'],
      ]);
      options('back', t('Baksida', 'Back panel'), [
        ['Öppen', 'Open'],
        ['Hel', 'Closed'],
      ]);
    } else {
      options('top', t('Bordsskiva', 'Top'), [
        ['Rak', 'Plain'],
        ['Rund', 'Round'],
        ['Åttkant', 'Octagon'],
        ['Plank', 'Planks'],
        ['Ram', 'Border'],
      ]);
      options('arms', t('Lådor', 'Drawers'), [
        ['Inga', 'None'],
        ['En', 'One'],
        ['Två', 'Two'],
      ]);
    }
    const bounds = measures(model());
    const lengths = box();
    const range = (key: keyof typeof bounds, label: string) =>
      lengths.append(
        pointer(label, shape[key], bounds[key][0], bounds[key][1], (n) => {
          shape[key] = n;
        }),
      );
    range('width', t('Bredd', 'Width'));
    range('depth', t('Djup', 'Depth'));
    if (!['table', 'desk'].includes(kind)) range('height', t('Höjd', 'Height'));
    range('thick', t('Tjocklek', 'Thickness'));
    range('inset', t('Indrag', 'Inset'));
    if (kind === 'bookcase' || kind === 'seat' || kind === 'bed')
      range('shelves', kind === 'bookcase' ? t('Hyllor', 'Shelves') : t('Spjälor', 'Slats'));
    tools.replaceChildren(palette, knobs, details(t('Mått i cm', 'Measurements in cm'), lengths), extras);
    components();
    display();
  }
  const saved = packs(b.s.journal!.square.books[b.home.id]).filter((q) => q.a.shape);
  const old = select([
    ['', t('Nytt utkast', 'New design')],
    ...saved.map(({ k, a }) => [k, a.name + ' · v' + a.revision] as Choice),
  ]);
  old.onchange = () => {
    const a = saved.find((q) => q.k === old.value)?.a;
    if (a?.shape) {
      name.value = a.name;
      frame.value = a.base!;
      price.value = String(a.cost);
      author.value = a.author;
      tags.value = a.tag;
      revision.value = String((a.revision ?? 1) + 1);
      people.value = a.scope!;
      license.value = a.license!;
      shape = JSON.parse(JSON.stringify(a.shape));
    } else {
      name.value = t('Min möbel', 'My furniture');
      revision.value = '1';
      shape = starting(model());
    }
    index = 0;
    paint();
  };
  frame.onchange = () => {
    shape = starting(model());
    index = 0;
    paint();
  };
  const make = btn(
    t('Spara möbelritning', 'Save furniture plan'),
    () => {
      const a: Pack = {
        format: 'hearthside-addon',
        version: 1,
        type: 'furniture',
        shape,
        base: frame.value,
        revision: +revision.value,
        scope: people.value,
        level: 0,
        cost: +price.value,
        license: license.value,
        name: name.value.trim(),
        author: author.value.trim(),
        tag: tags.value.trim(),
        pattern: '',
      };
      install(a);
    },
    'save',
    true,
  );
  make.dataset.wood = 'save';
  const header = row();
  for (const { object: o } of b.home.inventory) {
    const art = joinery(o);
    if (!art) continue;
    const view = preview(b, art.frame, art.shape, 0);
    if (!view) continue;
    const set = btn(
      art.name,
      () => {
        const i = b.home.inventory.findIndex((v) => v.object.id === o.id);
        if (i < 0) return;
        b.close();
        b.api.setMode('buy');
        const r = b.api.startPlaceFromInventory(i);
        if (!r.ok) b.message(tr(r.reason), true);
      },
      'move',
    );
    set.dataset.furniture = o.id;
    set.disabled = b.home.homeLotId !== b.s.activeLotId;
    stock.append(row(view, set));
  }
  stock.classList.add('wood-stock');
  for (const { k, a } of saved) {
    const action = v.actions.find((o) => o.key === 'craft.' + k);
    if (!action) continue;
    const produce = btn(
      a.name + ' · ' + money(100 * a.cost!),
      () => b.run({ kind: 'square', step: 45, key: 'craft.' + k, personId: b.p.id }),
      'plus',
    );
    produce.disabled = !!action.why || b.home.funds < a.cost! * 100;
    produce.dataset.craft = k;
    header.append(produce);
  }
  const out = panel(
    heading(t('Möbelverkstad', 'Furniture workshop'), 'build'),
    stock,
    header,
    saved.length ? old : undefined,
    field(t('Grundform', 'Base'), frame),
    top,
    info,
    tools,
    field(t('Möbelnamn', 'Furniture name'), name),
    field('$ 40–2000', price),
    field(t('Målgrupp', 'Audience'), people),
    details(
      t('Skapare och delning', 'Creator and sharing'),
      box(
        field(t('Namn', 'Name'), author),
        field(t('Taggar', 'Tags'), tags),
        field(t('Version', 'Version'), revision),
        license,
      ),
    ),
    make,
  );
  out.classList.add('woodshop');
  paint();
  return out;
}
