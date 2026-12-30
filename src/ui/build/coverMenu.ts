import type { GameAPI } from '../../game/api';
import type { PointXZ as Point } from '../../core/types';
import { planExterior } from '../../building/exteriorPlans';
import { type CoverRoom, coverRequest } from '../../building/coverRoom';
import { roofArea } from '../../world/roofs';
import { measured, intersection } from '../../world/free/surfaces';
import { ridgeDirection, coveredBy, roofShape } from '../../world/free/canopy';
import { exteriorOf } from '../../content/exterior';
import { modal, toast } from '../kit/components';
import { field, btn, h, t, tr, money, select, row } from '../book/kit';
import { sketches } from '../../building/sketch';

const styles: Record<string, string> = {
  Gable: 'Sadeltak',
  Hip: 'Valmat tak',
  Flat: 'Platt tak',
  Shed: 'Pulpettak',
  Mansard: 'Mansardtak',
  Gambrel: 'Brutet sadeltak',
  Pyramid: 'Pyramidtak',
  'Dutch Gable': 'Halvvalmat tak',
  Saltbox: 'Osymmetriskt sadeltak',
  Butterfly: 'Fjärilstak',
  Clerestory: 'Lanternintak',
  'A-Frame': 'A-tak',
};
export function coverMenu(
  api: GameAPI,
  target: { at: Point } | { outline: Point[] },
  rings: Point[][],
  numeric: (min: number, max: number, value: number, step?: number) => HTMLInputElement,
  complete: () => void,
) {
  const s = api.state()!,
    db = api.content,
    level = api.view.level?.() ?? 0,
    lot = s.lots[s.activeLotId];
  const ex = exteriorOf(db),
    old =
      'at' in target
        ? Object.values(lot.roofs ?? {}).find((r) => r.level === level && coveredBy(r, target.at))
        : undefined;
  const edit =
    old &&
    Math.abs(roofArea(old) - measured([rings])) < 0.00005 &&
    Math.abs(measured(intersection([roofShape(old)], [rings])) - roofArea(old)) < 0.00005
      ? old.id
      : undefined;
  const pen = sketches.get(s);
  const m = modal({
    title: t('Tak efter konturen', 'Follow the outline'),
    onClose: () => {
      if (pen) delete pen.cover;
    },
  });
  m.el.classList.add('site-dialog', 'free-options', 'canopy-menu');
  m.body.setAttribute('translate', 'no');
  const style = select(
    Object.values(ex.roofStyles)
      .filter((o) => o.status === 'ready')
      .map((o) => [o.id, t(styles[o.name] ?? tr(o.name), o.name)]),
    old?.styleId ?? 'gable',
  );
  const material = select(
    Object.values(ex.roofFinishes)
      .filter((o) => o.status === 'ready')
      .map((o) => [o.id, tr(o.name)]),
    old?.finish.designId ?? 'clay-tile',
  );
  const color = select([], ''),
    slope = numeric(0, 89, old?.pitch ?? ex.roofStyles[style.value].pitch, 1);
  const angle = numeric(-360, 360, old?.bearing ?? ridgeDirection(rings), 0.1),
    eaves = numeric(0, 80, old?.eaves ?? 15, 1);
  const quote = h('strong');
  const build = btn(
    edit ? t('Ändra tak', 'Edit roof') : t('Bygg tak', 'Build roof'),
    () => send(),
    'roof',
    true,
  );
  const proposal = (): CoverRoom => ({
    kind: 'coverRoom',
    level,
    edit,
    ...target,
    bearing: +angle.value,
    eaves: +eaves.value,
    spec: {
      styleId: style.value,
      finish: { designId: material.value, paletteId: color.value },
      pitch: +slope.value,
    },
  });
  function send(remove?: string) {
    const r = api.manage({ ...proposal(), remove });
    if (!r.ok) {
      toast(tr(r.reason), 'warning');
      return;
    }
    m.close();
    api.view.setRoofsVisible?.(true);
    api.view.setCutaway?.('up');
    complete();
  }
  function draw() {
    const req = coverRequest(s, proposal());
    const result = req && planExterior(s, db, lot.id, s.activeHouseholdId, req);
    build.disabled = !result?.ok;
    if (pen) pen.cover = result?.diff.roofs.find((r) => r.after)?.after ?? undefined;
    quote.textContent = result?.ok
      ? result.measure.text + ' · ' + money(result.cost)
      : tr(result?.reasons[0] ?? 'Choose a roof outline.');
    const palette = ex.roofFinishes[material.value].palettes.find((q) => q.id === color.value);
    color.style.borderLeft = '12px solid ' + palette?.colors[0];
  }
  function colors() {
    const options = ex.roofFinishes[material.value].palettes;
    color.replaceChildren(...options.map((o) => h('option', { value: o.id, text: tr(o.name) })));
    if (old?.finish.designId === material.value) color.value = old.finish.paletteId;
    draw();
  }
  function limits() {
    const kind = ex.roofStyles[style.value];
    slope.min = String(kind.pitchMin);
    slope.max = String(kind.pitchMax);
    slope.disabled = kind.pitchMin === kind.pitchMax;
  }
  style.onchange = () => {
    limits();
    slope.value = String(ex.roofStyles[style.value].pitch);
    draw();
  };
  material.onchange = colors;
  color.onchange = draw;
  for (const n of [slope, angle, eaves]) n.addEventListener('change', draw);
  m.body.append(
    field(t('Modell', 'Style'), style),
    row(field(t('Material', 'Material'), material), field(t('Färg', 'Colour'), color)),
    row(field(t('Lutning °', 'Pitch °'), slope), field(t('Takfot · cm', 'Eaves · cm'), eaves)),
    row(
      field(t('Nockriktning °', 'Ridge °'), angle),
      btn(
        t('Vrid', 'Turn'),
        () => {
          angle.value = String((+angle.value + 90) % 360);
          draw();
        },
        'rotateRight',
      ),
    ),
    quote,
    row(build, old ? btn(t('Riv tak', 'Remove roof'), () => send(old.id), 'trash') : null),
  );
  limits();
  colors();
}
