import type { Lot, WorldState } from '../../../core/types';
import {
  canClear,
  captureHouse,
  districtLimit,
  districtOf,
  modelHome,
  previewPlot,
  type District,
  type PlotSource,
} from '../../../life/studio/district';
import { confirmDialog } from '../../kit/components';
import { levels } from '../../../life/studio/model';
import { VENUES, VENUE_TYPES, hoursText, isVenueType, venueInfo } from '../../../world/neighbourhood';
import {
  type Book,
  type Page,
  box,
  btn,
  field,
  grid,
  h,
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
} from '../kit';
import { changeHome, visit } from '../move';
import { miniature } from './board';
import { editPlan } from './plans';
import { stash } from './library';

const address = (b: Book, d: District, index: number) =>
  b.go('district', undefined, d.id + ':' + index + (b.focus?.endsWith(':map') ? ':map' : ''));
const selections = new WeakMap<WorldState, { id: string; index: number }>();
const prices = (lot: Lot) =>
  lot.rent !== undefined
    ? money(lot.rent) + t('/vecka', '/week')
    : lot.price !== undefined
      ? money(lot.price)
      : '';
const spot = (i: number) => t('Tomt ', 'Plot ') + (i + 1);
const label = (v: string) => (isVenueType(v) ? tr(VENUES[v].label) : '');

function newDistrict(b: Book, d?: District) {
  const name = textInput(d?.name ?? t('Lönntorget', 'Maple Square'));
  const submit = btn(
    d ? t('Byt namn', 'Rename') : t('Skapa kvarter', 'Create neighbourhood'),
    () => {
      const all = b.s.journal!.districts;
      if (b.run({ kind: 'district', name: name.value, id: d?.id }, undefined, false)) {
        b.go('district', undefined, d?.id ?? all.at(-1)!.id);
      }
    },
    d ? 'check' : 'plus',
    !d,
  );
  return row(field(t('Kvarterets namn', 'Neighbourhood name'), name), submit);
}
function empty(b: Book, d: District, i: number) {
  const { s, api } = b,
    db = api.content;
  const plans = s.journal!.designs.filter((a) => a.kind === 'house');
  const homes = new Map(plans.map((a) => [a.id, a]));
  const choices: (readonly [string, string])[] = plans.map((a) => [
    a.id,
    a.name + ' · ' + a.width + '×' + a.depth,
  ]);
  const small = t('Lilla torpet', 'Little cottage'),
    large = t('Villan med pool', 'Villa with pool');
  choices.push(['cottage', small], ['villa', large], ...VENUE_TYPES.map((v) => [v, label(v)] as const));
  const picked = select(choices);
  const preview = box(),
    info = box();
  const name = textInput('', 42);
  const tenure = select([
    ['rent', t('Hyr ut', 'For rent')],
    ['sale', t('Sälj', 'For sale')],
  ]);
  const confirm = btn(
    t('Bygg på tomten', 'Build on this plot'),
    () => {
      if (
        b.run(
          { kind: 'develop', districtId: d.id, index: i, name: name.value, source: source() },
          undefined,
          false,
        )
      ) {
        address(b, d, i);
        b.message(t('Adressen finns nu på kartan.', 'The address is now on the map.'));
      }
    },
    'build',
    true,
  );
  function source(): PlotSource {
    const v = picked.value;
    if (isVenueType(v)) return { venue: v };
    const plan = homes.get(v) ?? modelHome(s, db, v === 'villa' ? large : small, v === 'villa');
    return { plan, tenure: tenure.value === 'sale' ? 'sale' : 'rent' };
  }
  function render(change = true) {
    const src = source();
    const title = 'plan' in src ? src.plan.name : label(src.venue);
    if (change) name.value = title;
    const proposal = previewPlot(s, db, title, src);
    confirm.disabled = !proposal.ok;
    preview.replaceChildren();
    info.replaceChildren();
    if ('plan' in src) info.append(field(t('Boendeform', 'Housing'), tenure));
    if (!proposal.ok) {
      preview.append(muted(tr(proposal.reason)));
    } else {
      const l = proposal.lot,
        v = venueInfo(l);
      const plan = 'plan' in src ? src.plan : captureHouse(l, db, title);
      preview.append(
        miniature(b, plan),
        row(tag(l.width + ' × ' + l.depth), strong(v ? hoursText(v) : prices(l))),
      );
      if ('plan' in src)
        info.append(
          muted(
            t(
              'Huset möbleras som på ritningen. Kostnaden betalas vid inflyttning.',
              'The house comes furnished as drawn. You pay when you move in.',
            ),
          ),
        );
      else
        info.append(
          muted(
            t(
              'Alla i staden kan besöka platsen under öppettiderna.',
              'Everyone in town can visit during opening hours.',
            ),
          ),
        );
    }
  }
  tenure.onchange = () => render(false);
  picked.onchange = () => render();
  render();
  return panel(
    heading(d.name + ' ' + (i + 1), 'pin'),
    field(t('Hus eller mötesplats', 'Home or public place'), picked),
    preview,
    field(t('Namn på kartan', 'Map label'), name),
    info,
    confirm,
  );
}

function filled(b: Book, d: District, i: number, lot: Lot) {
  const { s, api, home, p } = b,
    db = api.content;
  const occupants = Object.values(s.households).find((x) => x.homeLotId === lot.id);
  const plan = captureHouse(lot, db, lot.name),
    v = venueInfo(lot);
  const isHome = lot.id === home.homeLotId;
  const root = panel(
    heading(lot.name, v ? 'map' : 'home'),
    row(tag(lot.address), strong(v ? hoursText(v) : prices(lot))),
    miniature(b, plan),
  );
  const map = () => {
    b.close();
    b.sh.openNeighbourhood({ lotId: lot.id });
  };
  const tools = row();
  if (occupants) root.append(line(occupants.memberIds.map((id) => s.people[id]?.firstName).join(' · ')));
  if (isHome) root.append(tag(t('Ditt hem', 'Your home')));
  if (!v && !occupants) {
    tools.append(
      btn(t('Flytta in med hushållet', 'Move household here'), map, 'home', true),
      btn(t('Flytta hemifrån hit', 'Move out to this home'), () => b.go('move', p.id, lot.id), 'box'),
    );
  } else {
    if (s.activeLotId !== lot.id) {
      if (isHome)
        tools.append(
          btn(
            t('Åk hem', 'Go home'),
            () => {
              if (b.result(api.goHome!(), undefined, false)) b.close();
            },
            'home',
            true,
          ),
        );
      else
        tools.append(btn(t('Besök med ', 'Visit with ') + p.firstName, () => visit(b, lot.id), 'car', true));
    }
    tools.append(btn(t('Visa på kartan', 'Open map'), map, 'map'));
    if (occupants && !isHome)
      tools.append(btn(t('Spela hushållet', 'Play household'), () => changeHome(b, occupants.id), 'people'));
  }
  root.append(tools);
  if (!v)
    root.append(
      row(
        btn(t('Spara som hus', 'Save as house'), () => stash(b, plan, 'plans'), 'save'),
        btn(t('Rita om en kopia', 'Edit a copy'), () => editPlan(b, plan), 'build'),
      ),
    );
  const destination = select(
    d.plots.flatMap((id, n) =>
      n === i ? [] : [[String(n), spot(n) + (id ? ' · ' + s.lots[id]!.name : '')] as const],
    ),
  );
  root.append(
    h(
      'details',
      {},
      h('summary', { text: t('Byt plats i kvarteret', 'Rearrange plots') }),
      muted(
        t(
          'Husen byter adress. All inredning och alla boende följer med.',
          'The homes trade addresses, keeping all furniture and residents.',
        ),
      ),
      field(t('Ny tomt', 'New plot'), destination),
      btn(
        t('Byt plats', 'Swap plots'),
        () => {
          if (
            b.run(
              { kind: 'swapPlots', districtId: d.id, index: i, destination: Number(destination.value) },
              undefined,
              false,
            )
          )
            address(b, d, Number(destination.value));
        },
        'rotateRight',
      ),
    ),
  );
  if (!isHome && !occupants) {
    if (canClear(s, d, i))
      root.append(
        btn(
          t('Frigör tomt', 'Clear plot'),
          async () => {
            const yes = await confirmDialog({
              title: t('Frigör ', 'Clear ') + lot.address + '?',
              text:
                lot.name +
                t(
                  ' och allt som finns på tomten tas bort. Ritningar i ditt bibliotek finns kvar.',
                  ' and its contents will be removed. Designs already in your library are kept.',
                ),
              confirm: t('Ta bort byggnaden', 'Remove building'),
              danger: true,
            });
            if (!yes) return;
            if (b.run({ kind: 'clearPlot', districtId: d.id, index: i, lotId: lot.id }, undefined, false)) {
              address(b, d, i);
              b.message(t('Tomten är ledig igen.', 'The plot is available again.'));
            }
          },
          'trash',
        ),
      );
    else
      root.append(
        muted(
          t(
            'Adressen används eller finns i familjens historia och kan inte tas bort.',
            'This address is in use or part of the family history.',
          ),
        ),
      );
  }
  return root;
}

export const district: Page = {
  id: 'district',
  icon: 'map',
  group: 'studio',
  title: () => t('Egna kvarter', 'Neighbourhoods'),
  draw(b) {
    const { s, api, home } = b,
      ds = s.journal!.districts;
    const root = box();
    const homeLot = home.homeLotId && s.lots[home.homeLotId];
    const menu = row(btn(t('Rita ett hus', 'Design a house'), () => b.go('plans'), 'build'));
    if (homeLot)
      menu.append(
        btn(
          t('Spara mitt hus', 'Save my house'),
          () => stash(b, captureHouse(homeLot, api.content, homeLot.name), 'plans'),
          'save',
        ),
      );
    const previous = selections.get(s);
    const [id, index] = b.focus?.split(':') ?? [];
    const d = ds.find((x) => x.id === (id ?? previous?.id)) ?? districtOf(s, home.homeLotId) ?? ds[0];
    if (!d)
      return box(
        panel(
          heading(t('En ny gata', 'A new street'), 'map'),
          line(
            t(
              'Nio tomter väntar. Blanda egna ritningar och färdiga hem med parker, kaféer eller badhus.',
              'Nine plots are waiting. Combine your designs and furnished homes with parks, cafés or swimming pools.',
            ),
          ),
          newDistrict(b),
        ),
        menu,
      );
    menu.append(
      btn(t('Familjens kvarter', 'Family neighbourhood'), () => b.go('quarter', undefined, d.id), 'family'),
    );
    const i = Number(index ?? (d.id === previous?.id ? previous.index : 0));
    const chosen = Number.isInteger(i) && i >= 0 && i < d.plots.length ? i : 0;
    // A map pin opens one address directly, even on a short phone screen.
    if (index !== undefined && b.focus?.endsWith(':map')) {
      selections.set(s, { id: d.id, index: chosen });
      const lid = d.plots[chosen];
      const back = () => b.go('quarter', undefined, d.id);
      return box(
        row(btn(t('Karta', 'Map'), back, 'map'), tag(d.name + ' · ' + spot(chosen))),
        lid ? filled(b, d, chosen, s.lots[lid]!) : empty(b, d, chosen),
        row(
          btn(t('Familjens kvarter', 'Family neighbourhood'), back, 'family'),
          btn(t('Alla tomter', 'All plots'), () => b.go('district', undefined, d.id), 'list'),
        ),
      );
    }
    const choose = select(
      ds.map((x) => [x.id, x.name]),
      d.id,
    );
    choose.onchange = () => b.go('district', undefined, choose.value);
    const options = h(
      'details',
      {},
      h('summary', { text: t('Hantera kvarter', 'Manage neighbourhoods') }),
      newDistrict(b, d),
    );
    if (ds.length < districtLimit) options.append(newDistrict(b));
    const pins = h('div', { class: 'hb-plots', role: 'group', ariaLabel: d.name });
    const detail = box();
    const show = (n: number, scroll: boolean) => {
      selections.set(s, { id: d.id, index: n });
      const lid = d.plots[n];
      const part = lid ? filled(b, d, n, s.lots[lid]!) : empty(b, d, n);
      detail.replaceChildren(part);
      Array.from(pins.children).forEach((el, k) => el.setAttribute('aria-pressed', String(n === k)));
      if (scroll && detail.offsetTop > pins.offsetTop + pins.offsetHeight - 10)
        detail.scrollIntoView({ block: 'start' });
    };
    d.plots.forEach((lid, n) => {
      const l = lid && s.lots[lid];
      const name = l ? l.name : spot(n);
      const pin = h('button', {
        type: 'button',
        class: ['hb-plot', !!l && 'is-filled', !!l && l.id === home.homeLotId && 'is-home'],
        ariaLabel: l ? spot(n) + ' · ' + name : name,
      });
      if (l) {
        const a = captureHouse(l, api.content, name);
        pin.append(miniature(b, a, false, levels(a) - 1, true));
      } else pin.append(h('span', { text: '＋', class: 'hb-ground' }));
      pin.append(h('span', { text: name, class: 'hb-address' }));
      pin.onclick = () => show(n, true);
      pins.append(pin);
    });
    show(chosen, false);
    const left = panel(
      ds.length > 1 ? field(t('Kvarter', 'Neighbourhood'), choose) : heading(d.name, 'map'),
      pins,
      muted(
        t('Välj en tomt för att bygga, besöka eller flytta in.', 'Pick a plot to build, visit or move in.'),
      ),
      menu,
      options,
    );
    root.append(grid(left, detail));
    return root;
  },
};
