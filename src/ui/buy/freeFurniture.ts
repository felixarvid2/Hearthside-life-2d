import type { GameAPI, PlacementState } from '../../game/api';
import { poseOf } from '../../world/free/pose';
import { guideFor } from '../../building/sketch';
import { t, h, btn, row, field } from '../book/kit';
import { gridOptions, numeric } from '../build/freeTools';
import { modal } from '../kit/components';

export function poseControls(api: GameAPI) {
  const controls = h('div', { class: 'pose-controls', attrs: { translate: 'no' } });
  const free = btn(
    t('Fritt', 'Free'),
    () => {
      const p = api.placement();
      if (!p) return;
      api.freePlacement?.(p.pose ? null : poseOf(p, api.content.objects[p.defId].footprint));
    },
    'move',
  );
  const measures = btn(
    t('Mått', 'Size'),
    () => {
      const p = api.placement();
      if (!p) return;
      const d = api.content.objects[p.defId],
        q = poseOf(p, d.footprint);
      const m = modal({ title: t('Mått & placering', 'Measurements') });
      m.el.classList.add('site-dialog', 'free-options');
      m.body.setAttribute('translate', 'no');
      const x = numeric(0, 96, q.x),
        z = numeric(0, 96, q.z),
        a = numeric(-360, 360, q.angle, 0.1);
      const w = numeric(0.25, 3, q.sx),
        depth = numeric(0.25, 3, q.sz),
        height = numeric(0.25, 3, q.sy),
        lift = numeric(0, 2.8, q.lift);
      const flip = h('input', { type: 'checkbox' });
      flip.checked = q.flip;
      if(d.stair){height.disabled=lift.disabled=true;w.min='0.7';depth.min='0.7'}
      const dims = h('strong');
      const size = () => {
        const span = [
          d.footprint.w * Number(w.value),
          d.footprint.d * Number(depth.value),
          d.height * Number(height.value),
        ];
        dims.textContent = span.map((v) => v.toFixed(2)).join(' × ') + ' m';
      };
      size();
      for (const n of [w, depth, height]) n.oninput = size;
      m.body.append(
        dims,
        row(field('X · m', x), field('Z · m', z)),
        row(field(t('Vinkel °', 'Angle °'), a), field(t('Lyft · m', 'Lift · m'), lift)),
        row(field(t('Bredd ×', 'Width ×'), w), field(t('Djup ×', 'Depth ×'), depth)),
        row(field(t('Höjd ×', 'Height ×'), height), field(t('Spegelvänd', 'Mirror'), flip)),
        btn(
          t('Visa', 'Preview'),
          () => {
            m.close();
            api.freePlacement?.({
              x: +x.value,
              z: +z.value,
              angle: +a.value,
              sx: +w.value,
              sz: +depth.value,
              sy: +height.value,
              lift: +lift.value,
              flip: flip.checked,
            });
          },
          'check',
          true,
        ),
      );
    },
    'settings',
  );
  const grid = btn(t('Ritnät', 'Grid'), () =>
    gridOptions(guideFor(api.state()!), () => {
      const p = api.placement();
      if (p) api.freePlacement?.(p.pose || poseOf(p, api.content.objects[p.defId].footprint));
    }),
  );
  const angle = h('input', {
      type: 'range',
      attrs: { min: 0, max: 359, step: 1 },
      ariaLabel: t('Vinkel', 'Angle'),
    }),
    degrees = h('output');
  const slider = h('label', { class: 'pose-degrees' }, angle, degrees);
  let frame = 0;
  angle.oninput = () => {
    degrees.textContent = angle.value + '°';
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const p = api.placement();
      if (p?.pose) api.freePlacement?.({ ...p.pose, angle: Number(angle.value) });
    });
  };
  controls.append(free, measures, grid, slider);
  return {
    controls,
    update(p: PlacementState) {
      controls.hidden = !api.freePlacement;
      slider.hidden = !p.pose;
      free.setAttribute('aria-pressed', String(!!p.pose));
      if (p.pose) {
        const a = +p.pose.angle.toFixed(1);
        angle.value = String(Math.round(a));
        degrees.textContent = a + '°';
      }
    },
  };
}
