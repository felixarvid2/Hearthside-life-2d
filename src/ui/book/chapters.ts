import { bench } from '../../../pixel/summer';
import {
  type Book,
  type Page,
  h,
  t,
  tr,
  box,
  row,
  panel,
  btn,
  tag,
  field,
  check,
  portrait,
  heading,
  muted,
  select,
  numberInput,
  textInput,
  clock,
  time,
  toMinutes,
  dateTime,
  dayName,
  personOptions,
  strong,
} from './kit';
import type { Person, Rot, TilePos } from '../../core/types';
import { type Choice, point, local } from '../../life/chapter';
import { adult } from '../../life/kinship';
import { blankWeek, young } from '../../life/week';
import {
  blankShop,
  fee,
  woods,
  basic,
  components,
  seriesFile,
  readSeries,
  fitting,
  type Plan,
} from '../../life/workshop';
import { blankCamp, sailing, windy } from '../../life/tallskar';
import { writeJson, readButton } from './studio/files';
import { rotatedSize } from '../../core/geometry';
import { buildNavGrid, isFree } from '../../world/navgrid';
const names = (sv: string, en: string) => t(sv, en).split('|');
const options = (a: string[], n = 0) =>
  select(
    a.map((x, i) => [String(i), x]),
    String(n),
  );
function choose(a: string[], values: number[]) {
  const choices = a.map((x, i) => check(x, values.includes(i)));
  return {
    view: row(...choices.map((x) => x.view)),
    get: () => choices.flatMap((x, i) => (x.el.checked ? [i] : [])),
  };
}
function party(people: Person[]) {
  const checks = people.map((p) => check(p.firstName, true));
  return {
    view: row(
      ...checks.map((x, i) => {
        x.view.prepend(portrait(people[i]));
        return x.view;
      }),
    ),
    get: () => people.flatMap((q, i) => (checks[i].el.checked ? [q.id] : [])),
  };
}
function fold(name: string, open: boolean, ...nodes: HTMLElement[]) {
  const el = h('details', { class: 'village-fold' }, h('summary', {}, name), box(...nodes));
  el.open = open;
  return el;
}
const days = (d: number[]) =>
  choose(
    Array.from({ length: 7 }, (_, i) => dayName(i).slice(0, 2)),
    d,
  );
function commands(b: Book, page: Choice['page']) {
  const send = (action: string, data: Partial<Choice> = {}, close = false) => {
    const ok = b.run({ kind: 'chapter', page, personId: b.p.id, action, ...data }, undefined, !close);
    if (ok && close) b.close();
    return ok;
  };
  const button = (
    label: string,
    action: string,
    extra = (): Partial<Choice> => ({}),
    close = false,
    icon?: string,
  ) => btn(label, () => send(action, extra(), close), icon, close);
  return { send, button };
}
export const weekPage: Page = {
  id: 'week',
  title: () => t('Familjeveckan', 'Family week'),
  icon: 'family',
  group: 'family',
  draw(b) {
    const { s, home, people } = b,
      w = s.journal!.chapters.weeks[home.id] || blankWeek(b.day),
      { button } = commands(b, 'week');
    const family = party(people.filter((p) => p.lifeStage !== 'baby')),
      kids = people.filter(young),
      adults = people.filter(adult);
    const lead = select(personOptions(adults), b.p.id),
      child = select(personOptions(kids), b.focus || b.p.id),
      friend = select(
        personOptions(Object.values(s.people).filter((p) => young(p) && local(s, p))),
        kids.find((p) => p.id !== child.value)?.id,
      );
    const helper = select(
      personOptions(Object.values(s.people).filter((p) => adult(p) && p.householdId !== home.id)),
    );
    const weekdays = days([0, 1, 2, 3, 4]),
      morning = clock(420),
      evening = clock(1170),
      ritual = choose(
        names('Bad|Pyjamas|Saga|Nattlampa', 'Bath|Pajamas|Story|Night light'),
        [0, 1, 2, 3].filter((i) => (w.mask || 15) & (1 << i)),
      );
    const data = () => ({ other: lead.value, id: child.value, ids: family.get() });
    const bagNames = names('Gosedjur|Läxor|Ombyte', 'Teddy|Homework|Clothes'),
      bags = ['toy', 'work', 'clothes'],
      items = choose(bagNames, [0, 1, 2]),
      bag = () => ({ id: child.value, ids: items.get().map((i) => bags[i]) });
    const skills = names('Smörgås|Väska|Bädda', 'Sandwich|Bag|Make bed'),
      progress = box();
    function update() {
      const a = w.bag[child.value],
        key = [child.value, friend.value].sort().join(':');
      progress.replaceChildren(
        row(...skills.map((x, i) => tag(x + ' ' + (w.skills[child.value]?.[i] || 0) + '/2'))),
      );
      if (a)
        progress.append(
          muted(
            [a.contents, a.left]
              .map(
                (xs, i) =>
                  (i ? t('Kvar i gästrummet', 'In guest room') : t('I väskan', 'Packed')) +
                  ' · ' +
                  (xs.map((x) => bagNames[bags.indexOf(x)]).join(', ') || '—'),
              )
              .join(' / '),
          ),
        );
      if (w.turns[key]) progress.append(tag(t('På tur', 'Next') + ' · ' + s.people[w.turns[key]]?.firstName));
    }
    child.onchange = friend.onchange = update;
    update();
    const root = box(
      panel(
        heading(
          w.complete
            ? t('Familjeveckan klar!', 'Family week complete!')
            : t('Dag ', 'Day ') + Math.min(7, b.day - w.day + 1) + '/7',
          'family',
        ),
        row(
          ...names('Schemakrock|Sov över|Visa smörgåsen dag 7', 'Changed shifts|Sleepover|Demo on day 7').map(
            (x, i) => tag(([w.clash, w.overnight, w.final][i] ? '✓ ' : '○ ') + x),
          ),
        ),
        family.view,
        field(t('Ansvarig', 'Lead'), lead),
        button(
          t('Gemensam frukost', 'Breakfast together'),
          'breakfast',
          () => ({ ...data(), personId: lead.value || b.p.id }),
          true,
          'hunger',
        ),
      ),
    );
    if (kids.length)
      root.append(
        panel(
          field(t('Barn', 'Child'), child),
          progress,
          schoolPanel(b, child),
          fold(
            t('Lär mig', 'Teach me'),
            false,
            muted(
              t(
                'Öva två gånger tillsammans. Sedan kan barnet själv.',
                'Practice twice together, then go solo.',
              ),
            ),
            row(...skills.map((x, n) => button(x, 'learn', () => ({ ...data(), n }), true))),
          ),
          fold(
            t('Be om hjälp', 'Ask for help'),
            false,
            row(
              ...names('Hög hylla|Jacka|Tung kasse', 'High shelf|Jacket|Heavy bag').map((x, n) =>
                button(x, 'help', () => ({ ...data(), n }), true),
              ),
            ),
          ),
          fold(
            t('Lek tillsammans', 'Play together'),
            false,
            field(t('Kompis', 'Friend'), friend),
            row(
              ...names(
                'Min tur|Byt|Vänta|Hämta vuxen|Bygg ihop',
                'My turn|Swap|Wait|Get help|Build together',
              ).map((x, n) => button(x, 'toy', () => ({ id: child.value, other: friend.value, n }), true)),
            ),
          ),
          fold(
            t('Två hem', 'Two homes'),
            false,
            field(t('Annan vuxen', 'Another adult'), helper),
            muted(
              t(
                'Hämtning hos en granne inkluderar övernattning och ger rätt till omsorg.',
                'Pickup by a neighbour includes a stay and grants care permissions.',
              ),
            ),
            row(
              button(t('Hämtas av ansvarig', 'Lead collects'), 'pickup', data),
              button(t('Byt hämtare', 'Change pickup'), 'pickup', () => ({ ...data(), other: helper.value })),
              button(t('Boka natt', 'Book night'), 'stay', () => ({ ...data(), other: helper.value })),
            ),
            muted(w.pickup ? dateTime(w.pickup.at) + ' · ' + s.people[w.pickup.helper]?.firstName : ''),
            items.view,
            row(
              button(t('Packa', 'Pack'), 'pack', bag, true),
              button(t('Lämna markerat', 'Leave selected'), 'unpack', bag, true),
              button(t('Hämta kvarlämnat', 'Collect left items'), 'collect', bag, true),
            ),
            btn(
              t('Besök gästrummet', 'Visit guest room'),
              () => {
                const dest = s.households[s.people[helper.value]?.householdId]?.homeLotId;
                if (dest && b.result(b.api.travel!([b.p.id], dest), undefined, false)) b.close();
              },
              'map',
            ),
          ),
          fold(
            t('Kvällsrutin', 'Bedtime'),
            b.focus === 'night' || !!w.night,
            ritual.view,
            w.night
              ? row(
                  button(t('Ta över', 'Take over'), 'takeover', data, true),
                  button(t('Avbryt', 'Cancel'), 'stopNight'),
                )
              : button(
                  t('Börja kvällen', 'Start bedtime'),
                  'night',
                  () => ({ ...data(), n: ritual.get().reduce((a, i) => a + (1 << i), 0) }),
                  true,
                  'book',
                ),
          ),
        ),
      );
    root.append(
      panel(
        fold(
          t('Våra vanor', 'Our routines'),
          false,
          muted(t('Gör rutinen en gång innan du sparar den.', 'Complete the routine once before saving it.')),
          weekdays.view,
          ...[morning, evening].map((el, i) =>
            row(
              el,
              button(
                i ? t('Spara kväll', 'Save evening') : t('Spara morgon', 'Save morning'),
                'saveRule',
                () => ({ ...data(), id: i ? 'night' : 'breakfast', days: weekdays.get(), n: toMinutes(el) }),
              ),
            ),
          ),
          ...w.rules.map((r, n) =>
            row(
              strong(time(r.at) + ' · ' + s.people[r.lead]?.firstName),
              button(r.paused ? t('Fortsätt', 'Resume') : t('Paus', 'Pause'), 'pause', () => ({ n })),
              button(t('Hoppa över', 'Skip'), 'skip', () => ({ n })),
              button(t('Byt ansvarig', 'Reassign'), 'assign', () => ({ ...data(), n })),
            ),
          ),
        ),
      ),
    );
    return root;
  },
};
function chart(b: Book, initial: TilePos, paint: (g: CanvasRenderingContext2D, q: TilePos) => string) {
  const lot = b.s.lots[b.s.activeLotId],
    nav = buildNavGrid(lot, b.api.content, 0);
  const canvas = h('canvas', {
    attrs: { width: lot.width * 8, height: lot.depth * 8 },
    style: {
      width: '100%',
      maxWidth: '320px',
      alignSelf: 'center',
      imageRendering: 'pixelated',
      cursor: 'crosshair',
    },
  });
  const g = canvas.getContext('2d')!,
    x = numberInput(initial.x, 0, lot.width - 1),
    z = numberInput(initial.z, 0, lot.depth - 1),
    status = muted('');
  const get = () => point(+x.value, +z.value);
  const draw = () => {
    g.setTransform(8, 0, 0, 8, 0, 0);
    for (let i = 0; i < lot.width; i++)
      for (let j = 0; j < lot.depth; j++) {
        g.fillStyle = isFree(nav, i, j) ? ((i + j) % 2 ? '#b4cb77' : '#a9c46d') : '#7b5541';
        g.fillRect(i, j, 1, 1);
      }
    g.lineWidth = 0.2;
    g.strokeStyle = '#533746';
    for (const w of Object.values(lot.walls)) {
      g.beginPath();
      g.moveTo(w.x, w.z);
      g.lineTo(w.x + Number(w.dir === 'h'), w.z + Number(w.dir === 'v'));
      g.stroke();
    }
    status.textContent = paint(g, get());
    g.strokeStyle = '#fff9de';
    g.strokeRect(+x.value, +z.value, 1, 1);
  };
  canvas.onclick = (e) => {
    const r = canvas.getBoundingClientRect();
    x.value = String(Math.floor(((e.clientX - r.left) * lot.width) / r.width));
    z.value = String(Math.floor(((e.clientY - r.top) * lot.depth) / r.height));
    draw();
  };
  x.oninput = z.oninput = draw;
  draw();
  return { view: box(canvas, row(field('X', x), field('Z', z)), status), get, draw };
}

import { nookEditor } from './nook';
import { isSeat } from '../../life/modules';
export const shopPage: Page = {
  id: 'wood',
  title: () => t('Snickeriet', 'Workshop'),
  icon: 'build',
  group: 'studio',
  draw(b) {
    const { s, home } = b,
      w = s.journal!.chapters.shops[home.id] || blankShop(),
      lot = s.lots[s.activeLotId],
      { send, button } = commands(b, 'shop');
    const focus = w.placed.find((x) => x.ids.includes(b.focus || '')),
      a = w.order;
    const initial = focus?.plan || w.work?.plan || a?.plan || w.library.at(-1) || basic;
    const types = names(
      'Bänk|Kökshörna|Bäddsoffa|Klaffbord|Hylla',
      'Bench|Dining nook|Sofa bed|Drop leaf|Shelf',
    );
    const name = textInput(initial.name, 30),
      kind = options(types, initial.kind),
      legs = options(names('Raka|Svarvade|Block', 'Straight|Turned|Block'), initial.legs),
      wood = options(names('Ek|Valnöt|Björk', 'Oak|Walnut|Birch'), initial.wood);
    const drawer = options(names('Ingen låda|Låg|Mellan|Hög', 'No drawer|Low|Medium|High'), initial.drawer);
    const cushion = check(t('Dyna', 'Cushion'), initial.cushion),
      back = check(t('Rygg', 'Back'), initial.back),
      motif = check(t('Blomma', 'Flower'), initial.motif),
      extend = check(t('Utfälld', 'Extended'));
    const seats = h('input', {
        type: 'range',
        attrs: { min: 1, max: 3, step: 1 },
        value: String(initial.seats),
      }),
      color = h('input', { type: 'color', value: initial.color }),
      trim = h('input', { type: 'color', value: initial.trim });
    const partsEditor = nookEditor(initial.layout, () => {
      target.value = 'plan';
      preview();
    });
    const plan = (): Plan => ({
      name: name.value,
      kind: +kind.value,
      legs: +legs.value,
      wood: +wood.value,
      seats: +kind.value === 1 ? partsEditor.layout().filter(isSeat).length : +seats.value,
      ...(+kind.value === 1 ? { layout: partsEditor.layout() } : {}),
      drawer:
        +kind.value === 1 && !partsEditor.layout().some((m) => m.part === 'bench' || m.part === 'corner')
          ? 0
          : +drawer.value,
      cushion: cushion.el.checked,
      back: back.el.checked,
      motif: motif.el.checked,
      color: color.value,
      trim: trim.value,
    });
    const paint = () => ({ plan: plan() });
    const finishes = Object.values(lot.walls).flatMap((y) => [y.sideA, y.sideB]);
    const palette = [
      ...new Set(
        finishes
          .map(
            (f) =>
              f.tint ||
              b.api.content.wallDesigns[f.designId]?.palettes.find((q) => q.id === f.paletteId)?.colors[0],
          )
          .filter(Boolean),
      ),
    ];
    const sample = h('canvas', {
      attrs: { width: 194, height: 128 },
      style: {
        imageRendering: 'pixelated',
        width: '100%',
        maxWidth: '340px',
        alignSelf: 'center',
        borderRadius: '8px',
      },
    });
    const price = tag(''),
      rotate = options(['0°', '90°', '180°', '270°']),
      stock = options(w.stock.map((x) => x.plan.name)),
      rotation = () => +rotate.value as Rot;
    const target = select(
      [
        ['plan', t('Ritning', 'Plan')],
        ...w.stock.map((x, i) => [String(i), x.plan.name] as [string, string]),
      ],
      (a && a.lot === lot.id) || !w.stock.length ? 'plan' : '0',
    );
    const current = focus?.plan.kind === 1 && !focus.customer && !focus.restored ? focus : undefined;
    const base = current?.ids.map((id) => lot.objects[id]).filter(Boolean);
    const origin = base?.length
      ? point(Math.min(...base.map((o) => o.x)), Math.min(...base.map((o) => o.z)), base[0].level)
      : undefined;
    if (base?.length) rotate.value = String((base[0].rot - (current?.plan.layout?.[0]?.r || 0) + 4) % 4);
    if (current) target.value = 'plan';
    const map = chart(b, origin || a?.measured || point(2, 2), (g, q) => {
      const selected = target.value === 'plan' ? plan() : w.stock[+target.value].plan;
      const result = fitting(
        s,
        b.api.content,
        lot,
        selected,
        q,
        rotation(),
        target.value === 'plan' && extend.el.checked,
        target.value === 'plan' ? current?.ids : undefined,
      );
      g.fillStyle = result.ok ? '#147661' : '#d94c37';
      for (const obj of components(
        b.api.content,
        selected,
        rotation(),
        target.value === 'plan' && extend.el.checked,
      )) {
        const { w, d } = rotatedSize(b.api.content.objects[obj.defId].footprint, obj.rot);
        g.fillRect(q.x + obj.x, q.z + obj.z, w, d);
      }
      return result.ok
        ? t('Fri väg', 'Clear path') + ' ✓ ' + result.seats.length + '/' + result.seats.length
        : tr(result.reason) + ' (' + result.at.x + ', ' + result.at.z + ')';
    });
    function preview() {
      const g = sample.getContext('2d')!,
        v = plan(),
        r = rotation();
      drawer.disabled = v.kind === 1 && !v.layout?.some((m) => m.part === 'bench' || m.part === 'corner');
      partsEditor.view.style.display = v.kind === 1 ? 'flex' : 'none';
      seats.style.display = v.kind === 0 ? '' : 'none';
      extend.view.style.display = [2, 3].includes(v.kind) ? '' : 'none';
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.imageSmoothingEnabled = false;
      g.fillStyle = '#ffedbe';
      g.fillRect(0, 0, 194, 128);
      const parts = components(b.api.content, v, r, extend.el.checked)
        .map((o, i) => {
          const size = rotatedSize(b.api.content.objects[o.defId].footprint, o.rot);
          const x = o.x + size.w / 2,
            z = o.z + size.d / 2;
          return { ...o, part: v.layout?.[i].part, u: (x - z) * 24, v: (x + z) * 12 };
        })
        .sort((a, b) => a.v - b.v);
      price.textContent = v.seats + ' · $' + fee(v);
      if (!parts.length) {
        map.draw();
        return;
      }
      const left = Math.min(...parts.map((q) => q.u)),
        right = Math.max(...parts.map((q) => q.u)),
        mid = (left + right) / 2;
      const scale = Math.min(1, 190 / (right - left + 86), 122 / (parts.at(-1)!.v - parts[0].v + 76));
      g.translate(97, 64);
      g.scale(scale, scale);
      g.translate(-97, -64);
      for (const o of parts) {
        const img =
          v.kind < 2 && o.part !== 'chair' && /chair|bench/.test(o.defId)
            ? bench({ ...v, corner: o.part === 'corner' }, o.rot)
            : b.api.thumbnails.sample?.(o.defId, o.rot, {
                body: v.cushion ? v.color : woods[v.wood],
                detail: v.cushion ? woods[v.wood] : v.color,
              });
        const x = 97 + o.u - mid,
          y = 79 + o.v - (parts.at(-1)!.v + parts[0].v) / 2;
        if (img) g.drawImage(img.c, x + img.dx, y + img.dy);
        if (o.part && o.part !== 'bench' && o.part !== 'corner') continue;
        g.fillStyle = v.trim;
        g.fillRect(x - 8, y - 9, 16, 2);
        if (v.drawer) {
          g.fillStyle = woods[v.wood];
          g.fillRect(x - 6, y - 5 - v.drawer * 2, 12, 5);
          g.fillStyle = '#543321';
          g.fillRect(x - 1, y - 4 - v.drawer * 2, 3, 2);
        }
        if (v.motif) {
          g.fillStyle = v.trim;
          g.fillRect(x - 1, y - 20, 3, 7);
          g.fillRect(x - 3, y - 18, 7, 3);
        }
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      map.draw();
    }
    const editor = panel(
      sample,
      row(price, extend.view),
      muted(
        t(
          'Dra för att ändra antal platser. Tryck på ett tapetprov för att låna färgen.',
          'Drag to change the seat count. Tap a wallpaper swatch to sample its colour.',
        ),
      ),
      field(t('Namn', 'Name'), name),
      row(kind, seats),
      partsEditor.view,
      row(wood, legs, drawer),
      row(cushion.view, back.view, motif.view),
      row(
        field(t('Tyg', 'Fabric'), color),
        field(t('Kant', 'Trim'), trim),
        ...palette.slice(0, 6).map((c) =>
          h('button', {
            title: t('Från tapeten', 'From wallpaper'),
            style: {
              background: c,
              width: '34px',
              height: '34px',
              border: '2px solid #865033',
              borderRadius: '6px',
            },
            onClick: () => {
              color.value = c!;
              preview();
            },
          }),
        ),
      ),
      row(
        button(t('Spara ritning', 'Save plan'), 'library', paint),
        button(t('Köp material', 'Buy materials'), 'start', paint, false, 'build'),
      ),
    );
    editor.oninput = () => {
      target.value = 'plan';
      preview();
    };
    target.onchange = rotate.onchange = preview;
    preview();
    const root = box(
      row(
        tag(t('Lager ', 'Stock ') + w.stock.length),
        tag(t('Sålda ', 'Sold ') + w.sold),
        tag(w.corner ? '✓ ' + types[1] : types[1]),
      ),
    );
    if (w.work)
      root.append(
        panel(
          heading(w.work.plan.name + ' · ' + (w.step + 1) + '/4'),
          row(
            button(
              names('Såga|Montera|Dekorera|Slutför', 'Saw|Assemble|Decorate|Finish')[w.step],
              'work',
              paint,
              true,
              'build',
            ),
            button(t('Pausa', 'Pause'), 'pause'),
          ),
        ),
      );
    const items = w.placed
      .filter((x) => x.lot === lot.id && x.ids.some((id) => lot.objects[id]))
      .sort((x) => (x === focus ? -1 : 1));
    for (const x of items) {
      const id = x === focus ? b.focus! : x.ids[0],
        pick = () => ({ id });
      root.append(
        panel(
          fold(
            x.plan.name + ' · ' + (s.people[x.maker]?.firstName || '') + (x.display ? ' ★' : ''),
            x === focus,
            row(
              [0, 1, 2].includes(x.plan.kind) &&
                !x.extended &&
                button(t('Provsitt', 'Try seats'), 'try', pick, true),
              ...([2, 3].includes(x.plan.kind)
                ? [button(x.extended ? t('Fäll ihop', 'Fold') : t('Fäll ut', 'Extend'), 'fold', pick, true)]
                : []),
              ...(x.plan.drawer && !x.customer
                ? [
                    button(
                      x.open ? t('Stäng låda', 'Close drawer') : t('Öppna låda', 'Open drawer'),
                      'drawer',
                      pick,
                      true,
                    ),
                    ...(x.open
                      ? [
                          button(
                            x.stored ? t('Ta fiskespö', 'Take rod') : t('Lägg fiskespö', 'Store rod'),
                            'store',
                            pick,
                          ),
                        ]
                      : []),
                  ]
                : []),
            ),
            row(
              ...(x.customer
                ? [button(t('Låt kunden prova', 'Customer trial'), 'inspect', pick, true)]
                : [
                    [0, 1, 2].includes(x.plan.kind) &&
                      button(t('Visning på/av', 'Toggle display'), 'display', pick),
                    !x.restored && button(t('Till lager', 'Return to stock'), 'undo', pick),
                  ]),
            ),
          ),
        ),
      );
    }
    if (b.focus && lot.objects[b.focus])
      root.append(
        panel(
          fold(
            t('Laga med valen nedan', 'Repair with design below'),
            false,
            row(
              ...names('Ben|Tyg|Låda|Motiv|Slipa repor', 'Legs|Fabric|Drawer|Motif|Sand scratches').map(
                (x, n) => button(x, 'repair', () => ({ n, id: b.focus, ...paint() })),
              ),
            ),
          ),
        ),
      );
    const quote = numberInput(a?.quote || fee(a?.plan || basic) * 2, 1, 9999);
    root.append(
      panel(
        fold(
          t('Möbelbutik', 'Furniture store'),
          !!a || !!w.show,
          row(
            button(w.open ? t('Stäng', 'Close') : t('Öppna butik', 'Open shop'), 'shop'),
            w.show &&
              (local(s, s.people[w.show]) ||
                s.schedule.some((e) => e.kind === 'visitArrive' && e.personId === w.show))
              ? button(
                  t('Provsitt och beställ', 'Try and order') + ' · ' + s.people[w.show]?.firstName,
                  'order',
                  undefined,
                  true,
                )
              : button(t('Bjud in kund', 'Invite customer'), 'invite', undefined, true),
          ),
          ...(a
            ? [
                strong(a.plan.name + ' · ' + a.plan.seats + ' · ' + a.plan.color),
                row(
                  button(t('Besök kund', 'Visit client'), 'visit', undefined, true),
                  button(t('Mät markerad yta', 'Measure selection'), 'measure', () => ({
                    point: map.get(),
                    rot: rotation(),
                  })),
                ),
                row(
                  quote,
                  button(t('Ge pris', 'Quote'), 'quote', () => ({ n: +quote.value })),
                ),
                row(
                  stock,
                  button(t('Leverera', 'Deliver'), 'deliver', () => ({ n: +stock.value })),
                  button(t('Godkänn genom provsittning', 'Customer trial'), 'inspect', undefined, true),
                ),
              ]
            : w.sold
              ? [button(t('Återbesök', 'Revisit'), 'visit', undefined, true)]
              : [
                  muted(
                    t(
                      'Ställ ut en sittmöbel hemma och bjud in en kund.',
                      'Display a seat at home and invite a customer.',
                    ),
                  ),
                ]),
          btn(
            t('Åk hem', 'Go home'),
            () => {
              if (b.result(b.api.goHome!(), undefined, false)) b.close();
            },
            'home',
          ),
        ),
      ),
      panel(
        heading(t('Placering', 'Placement'), 'map'),
        row(target, rotate),
        map.view,
        current &&
          btn(
            t('Bygg om på markerad plats', 'Refit at selection'),
            () =>
              send('rebuild', { id: current.ids[0], rot: rotation(), plan: plan(), point: map.get() }, true),
            'build',
            true,
          ),
        btn(
          t('Ställ ut från lager', 'Place from stock'),
          () => {
            if (target.value !== 'plan')
              send('place', { n: +target.value, point: map.get(), rot: rotation() }, true);
            else b.message(t('Bygg möbeln först.', 'Build the furniture first.'), true);
          },
          'build',
          true,
        ),
      ),
      panel(
        fold(
          t('Möbelserier', 'Furniture sets') + ' · ' + w.library.length,
          false,
          row(
            ...w.library.map((v, i) =>
              btn(v.name + ' ' + (i + 1), () => {
                name.value = v.name;
                kind.value = String(v.kind);
                partsEditor.load(v.layout);
                target.value = 'plan';
                legs.value = String(v.legs);
                wood.value = String(v.wood);
                seats.value = String(v.seats);
                drawer.value = String(v.drawer);
                color.value = v.color;
                trim.value = v.trim;
                motif.el.checked = v.motif;
                back.el.checked = v.back;
                cushion.el.checked = v.cushion;
                preview();
                editor.scrollIntoView();
              }),
            ),
          ),
          row(
            btn(
              t('Exportera serie', 'Export set'),
              () => writeJson(b, 'Hearthside.json', seriesFile(w.library)),
              'export',
            ),
            readButton(b, t('Importera', 'Import'), 65536, (text) =>
              send('import', { plans: readSeries(text) }),
            ),
          ),
        ),
      ),
      editor,
    );
    if (current) root.insertBefore(editor, root.children[1]);
    else if (!a && !w.stock.length && !focus) root.insertBefore(editor, root.children[w.work ? 2 : 1]);
    return root;
  },
};

export const campPage: Page = {
  id: 'camp',
  title: () => t('Sommar på Tallskär', 'Summer at Tallskär'),
  icon: 'map',
  group: 'day',
  draw(b) {
    const { s, home, people } = b,
      k = s.journal!.chapters.camps[home.id] || blankCamp(),
      trip = k.trip,
      { button } = commands(b, 'camp');
    const group = party(people.filter((p) => !trip || trip.people.includes(p.id))),
      partyData = () => ({ ids: group.get() });
    const root = box(
      panel(
        heading(
          'Tallskär · ' + (windy(s) ? t('Hård vind', 'Strong wind') : t('Lugnt vatten', 'Calm water')),
          'sun',
        ),
        row(
          tag(t('Besök ', 'Visits ') + k.visits),
          tag(t('Stammisar ', 'Regulars ') + k.regulars.length),
          tag(
            k.week
              ? '✓ 7/7'
              : trip
                ? Math.min(7, 1 + Math.max(0, Math.floor((b.now - trip.start) / 1440))) + '/7'
                : '09:00 · 14:00 · 18:00',
          ),
        ),
        group.view,
      ),
    );
    if (!trip) {
      root.append(
        panel(
          heading(t('Nästa båt via Lindö', 'Next ferry via Lindö'), 'map'),
          strong(dateTime(sailing(b.now))),
          muted(
            t(
              'Samla resenärerna hemma. Tält finns att låna gratis.',
              'Gather at home. Tents are free to borrow.',
            ),
          ),
          button(t('Boka överfart', 'Book crossing'), 'book', partyData, true, 'map'),
        ),
      );
      return root;
    }
    if(k.paddle?.data && s.passages?.[k.paddle.occurrence]) {
      const paddlers=s.passages[k.paddle.occurrence].people;
      const title=k.paddle.data.turning?t('Tillbaka till bryggan','Returning to the pier'):
        k.paddle.data.course==='tour'?t('Guidad paddling','Guided tour'):
        k.paddle.data.course==='shelter'?t('Skyddade viken','Sheltered bay'):t('Runt udden','Around the headland');
      root.append(panel(heading(title,'map'),
        row(...paddlers.map(id=>portrait(s.people[id])),tag(t('I land ','Ashore ')+dateTime(k.paddle.at))),
        row(btn(t('Följ kanoten','Follow the canoe'),()=>{b.close();b.api.view.focusPerson(paddlers[0]);},'center'),
          !k.paddle.data.turning && button(t('Vänd tillbaka','Turn back'),'cancel',undefined,true,'undo'))));
      return root;
    }
    root.append(
      row(
        button(
          trip.phase === 'wait' ? t('Avboka', 'Cancel') : t('Hemresa', 'Go home'),
          'home',
          undefined,
          true,
          'home',
        ),
        tag('Lindö · ' + dateTime(trip.start)),
      ),
    );
    if (trip.phase !== 'stay') return root;
    const places = options(
        k.sites.map((q, i) => '#' + (i + 1) + ' · ' + q.x + ', ' + q.z),
        trip.site,
      ),
      site = () => ({ ...partyData(), n: +places.value });
    const act = (sv: string, en: string, action: string, n = 0) =>
      button(t(sv, en), action, () => ({ ...partyData(), n }), true);
    const price = numberInput(k.price, 1, 250),
      weekdays = days(k.days),
      guide = select(personOptions(people.filter(adult)), k.guide);
    const part = options(names('Tältplats|Stig|Brygga|Servicehus', 'Pitch|Path|Jetty|Service hut'));
    const map = chart(b, k.sites[trip.site], (g, q) => {
      g.fillStyle = '#57b9c9';
      g.fillRect(23, 18, 9, 10);
      g.fillStyle = '#e7c493';
      for (const a of k.paths) g.fillRect(a.x, a.z, 1, 1);
      for (const [i, v] of [...k.sites, k.pier, k.kitchen].entries()) {
        g.fillStyle =
          i >= k.sites.length
            ? '#8a4524'
            : i === trip.site
              ? '#1f626a'
              : k.guests.some((g) => g.site === i)
                ? '#b75531'
                : '#fff2bc';
        g.fillRect(v.x - 0.5, v.z - 0.5, 2, 2);
      }
      return t('Välj en ruta på kartan.', 'Choose a tile on the map.');
    });
    places.onchange = () => {
      const v = k.sites[+places.value];
      const [x, z] = map.view.querySelectorAll('input');
      x.value = String(v.x);
      z.value = String(v.z);
      map.draw();
    };
    root.append(
      panel(
        heading(t('Tältläger', 'Campsite'), 'home'),
        row(places, button(t('Provgå', 'Test route'), 'test', site, true)),
        trip.tent
          ? row(
              trip.bags
                ? act('Sov 7 h 40 min', 'Sleep 7 h 40 min', 'sleep')
                : act('Rulla ut sovsäckar', 'Roll out bags', 'bags'),
              button(trip.light ? t('Släck', 'Lights off') : t('Ficklampa', 'Flashlight'), 'light'),
              act('Packa ihop', 'Pack tent', 'pack'),
            )
          : row(
              button(
                k.owned ? t('Res tält', 'Pitch tent') : t('Låna och res', 'Borrow and pitch'),
                'pitch',
                site,
                true,
              ),
              !k.owned && button(t('Köp tält $120', 'Buy tent $120'), 'buy'),
            ),
        row(
          act('Skogsstig', 'Forest trail', 'walk'),
          act('Badvik', 'Cove', 'beach'),
          act('Avslutningskväll', 'Farewell party', 'party'),
        ),
      ),
      panel(
        fold(
          t('Strand och kanot', 'Beach and canoe'),
          false,
          row(
            act('Sandslott', 'Sandcastle', 'castle'),
            act('Vada', 'Wade', 'wade'),
            act('Simlektion', 'Swim lesson', 'swim'),
          ),
          muted(
            t('Simkunniga', 'Swimmers') + ' · ' + k.swims.map((id) => s.people[id]?.firstName).join(', '),
          ),
          row(
            act('Paddla $15', 'Paddle $15', 'paddle'),
            act('I lä $15', 'Sheltered $15', 'paddle', 1),
            button(t('Avbryt tur', 'Cancel tour'), 'cancel'),
          ),
        ),
        fold(
          t('Regnskydd och mat', 'Shelter and meals'),
          false,
          row(
            act('Spänn upp presenning', 'Pitch tarp', 'tarp'),
            act('Torka kläder', 'Dry clothes', 'dry'),
            act('Ät under tak', 'Dine under cover', 'meal'),
          ),
        ),
      ),
      panel(
        fold(
          t('Bygg camping', 'Build campsite'),
          false,
          map.view,
          row(
            part,
            button(t('Bygg här', 'Build here'), 'build', () => ({ n: +part.value, point: map.get() })),
          ),
          btn(t('Möblera', 'Furnish'), () => b.go('wood'), 'build'),
        ),
      ),
      panel(
        fold(
          t('Campingföretag', 'Campsite business') + ' · ' + k.guests.length,
          false,
          field(t('Pris per natt', 'Nightly rate'), price),
          weekdays.view,
          row(
            button(k.open ? t('Spara', 'Save') : t('Öppna', 'Open'), 'open', () => ({
              days: weekdays.get(),
              n: +price.value,
            })),
            button(t('Stäng', 'Close'), 'close'),
            button(t('Ta emot gäster', 'Book guests'), 'invite', undefined, true),
          ),
          ...k.guests.map((g) =>
            muted(
              '#' +
                (g.site + 1) +
                ' · ' +
                g.people.map((id) => s.people[id]?.firstName).join(', ') +
                ' · ' +
                dateTime(g.arrival) +
                ' – ' +
                dateTime(g.end) +
                ' · $' +
                g.fee +
                (g.tent ? ' ✓' : ''),
            ),
          ),
          ...k.regulars.map((r) =>
            muted(
              s.households[r.family]?.name + ' · #' + (r.site + 1) + ' · ' + t('Dag ', 'Day ') + (r.next + 1),
            ),
          ),
        ),
      ),
      panel(
        fold(
          t('Guidefirma', 'Tour company') + ' · ' + k.tours,
          false,
          row(
            button(
              k.company ? t('Stäng firma', 'Close company') : t('Starta firma', 'Start company'),
              'company',
            ),
            guide,
            button(t('Anlita', 'Hire'), 'hire', () => ({ other: guide.value })),
          ),
          row(
            button((k.rental ? '✓ ' : '') + t('Kanotuthyrning', 'Canoe rental'), 'rental'),
            button((k.bread ? '✓ ' : '') + t('Bageri', 'Bakery'), 'bread'),
          ),
          row(
            act('Naturvandring', 'Nature walk', 'tour'),
            act('Paddeltur', 'Canoe tour', 'tour', 1),
            button(t('Avboka', 'Cancel'), 'cancel'),
          ),
        ),
      ),
    );
    return root;
  },
};
function schoolPanel(b: Book, child: HTMLSelectElement) {
  const { button } = commands(b, 'week');
  const ch = b.s.journal!.chapters;
  const mode = options(
    names('Till fots|Skolbuss|Cykel', 'Walk|School bus|Bike'),
    ch.schoolModes[child.value] || 0,
  );
  child.addEventListener('change', () => (mode.value = String(ch.schoolModes[child.value] || 0)));
  return fold(
    t('Skolvägen', 'School route'),
    false,
    field(t('Färdsätt', 'Travel by'), mode),
    row(
      button(t('Spara skolväg', 'Save route'), 'schoolMode', () => ({ id: child.value, n: +mode.value })),
      button(t('Besök skolan', 'Visit school'), 'visitSchool', undefined, true, 'map'),
      btn(
        t('Åk hem', 'Go home'),
        () => {
          if (b.result(b.api.goHome!(), undefined, false)) b.close();
        },
        'home',
      ),
    ),
  );
}
