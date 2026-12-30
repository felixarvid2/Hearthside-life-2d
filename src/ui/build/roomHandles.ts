import type { GameAPI } from '../../game/api';
import type { Room } from '../../world/rooms';
import { type ArrangeRoom, roomQuote, transformMap } from '../../building/roomTransform';
import { type Guide, type Sketch, sketches } from '../../building/sketch';
import { add, bounds, sub, point, near, clamp, dist, rotate, type Point } from '../../world/free/math';
import { t, tr, money, btn, h, field, row } from '../book/kit';
import { modal } from '../kit/components';

type GridPoint = (p: Point, lock?: boolean) => Point;
const round2 = (a: number) => Math.round(a * 100) / 100;
export function roomHandles(
  api: GameAPI,
  selected: Room,
  from: Point,
  copy: boolean,
  gridPoint: GridPoint,
  numeric: (min: number, max: number, value: number, step?: number) => HTMLInputElement,
  redraw: () => void,
) {
  const room = selected.rings!,
    b = bounds(room[0]);
  const session: ArrangeRoom = {
    kind: 'arrangeRoom',
    copy,
    level: selected.level,
    from,
    at: from,
    sx: 1,
    sz: 1,
    angle: 0,
    mirror: false,
    furnished: true,
    scaleContents: false,
  };
  let ready = false;
  const right = b.x1 - from.x > from.x - b.x0 ? b.x1 : b.x0,
    far = b.z1 - from.z > from.z - b.z0 ? b.z1 : b.z0;
  const handles = () => {
    const { map } = transformMap(session);
    return [map(point(right, from.z)), map(point(from.x, far)), map(point(right, far))];
  };
  let down: Point | undefined,
    handle = -1,
    original = { ...session };
  function gesture(k: 'start' | 'drag' | 'end', p: Point, x: number, y: number, interrupted: boolean) {
    if (k === 'start') {
      original = { ...session };
      down = p;
      handle = -1;
      let best = 22;
      for (const [i, t] of handles().entries()) {
        const at = api.view.worldToScreen(t.x, 0, t.z),
          d = Math.hypot(x - at.x, y - at.y);
        if (d < best) {
          best = d;
          handle = i;
        }
      }
      return;
    }
    if (!down) return;
    if (interrupted) Object.assign(session, original);
    else if (handle < 0) session.at = gridPoint(add(original.at, sub(p, down)), false);
    else if (handle === 2) {
      const initial = sub(down, original.at),
        now = sub(p, original.at);
      const degrees =
        original.angle + ((Math.atan2(initial.z, initial.x) - Math.atan2(now.z, now.x)) * 180) / Math.PI;
      session.angle = round2((degrees + 720) % 360);
    } else {
      const d = rotate(sub(p, down), (-original.angle * Math.PI) / 180);
      if (handle === 0)
        session.sx = round2(
          clamp(original.sx + (d.x / (right - from.x)) * (original.mirror ? -1 : 1), 0.2, 5),
        );
      else session.sz = round2(clamp(original.sz + d.z / (far - from.z), 0.2, 5));
    }
    if (k === 'end') {
      handle = -1;
      down = undefined;
    }
  }
  function options() {
    const m = modal({ title: t('Placera rum', 'Place room') });
    m.el.classList.add('site-dialog', 'free-options');
    m.body.setAttribute('translate', 'no');
    const x = numeric(0, 96, session.at.x),
      z = numeric(0, 96, session.at.z),
      angle = numeric(-360, 360, session.angle, 0.1);
    const w = b.x1 - b.x0,
      d = b.z1 - b.z0,
      width = numeric(0.2 * w, 5 * w, w * session.sx),
      depth = numeric(0.2 * d, 5 * d, d * session.sz);
    const toggle = (v: boolean) => {
      const a = h('input', { type: 'checkbox' });
      a.checked = v;
      return a;
    };
    const mirror = toggle(session.mirror),
      scale = toggle(session.scaleContents),
      furnish = toggle(session.furnished);
    m.body.append(
      row(field('X · m', x), field('Z · m', z)),
      row(field(t('Bredd · m', 'Width · m'), width), field(t('Djup · m', 'Depth · m'), depth)),
      row(field(t('Vinkel °', 'Angle °'), angle), field(t('Spegelvänd', 'Mirror'), mirror)),
      row(
        field(t('Ändra även storleken på möbler och öppningar', 'Scale furniture and openings too'), scale),
      ),
    );
    if (copy) m.body.append(row(field(t('Kopiera med möbler', 'Include furniture'), furnish)));
    m.body.append(
      btn(
        t('Visa', 'Preview'),
        () => {
          session.at = point(+x.value, +z.value);
          session.angle = +angle.value;
          session.sx =
            width.value === String(+(w * session.sx).toFixed(3))
              ? session.sx
              : clamp(+width.value / w, 0.2, 5);
          session.sz =
            depth.value === String(+(d * session.sz).toFixed(3))
              ? session.sz
              : clamp(+depth.value / d, 0.2, 5);
          session.scaleContents = scale.checked;
          session.furnished = furnish.checked;
          session.mirror = mirror.checked;
          m.close();
          redraw();
        },
        'check',
        true,
      ),
    );
  }
  const orient = btn(
    '0°',
    () => {
      session.angle = (session.angle + 90) % 360;
      redraw();
    },
    'rotateRight',
  );
  const mirror = btn(t('Vänd', 'Mirror'), () => {
    session.mirror = !session.mirror;
    redraw();
  });
  const measure = btn(t('Mått', 'Size'), options, 'settings');
  let current: Sketch | undefined;
  function render(
    fast: boolean,
    guide: Guide,
    info: HTMLElement,
    extras: HTMLElement,
    grid: HTMLElement,
    commit: HTMLButtonElement,
  ) {
    const s = api.state()!,
      level = session.level;
    if (fast && !down && current) {
      current.guide = guide;
      sketches.set(s, current);
      return;
    }
    const { region } = transformMap(session),
      fill = region(room);
    const still =
      near(session.from, session.at) &&
      !session.mirror &&
      session.angle === 0 &&
      session.sz === 1 &&
      session.sx === 1;
    const result = down || still ? null : roomQuote(s, api.content, session);
    const valid = result?.ok ?? true;
    const pen: Sketch = {
      guide,
      level,
      paths: [],
      handles: handles(),
      ok: valid,
      fill,
      mark: session.at,
      arrange: true,
      closed: true,
      active: handle,
    };
    if (result?.ok) pen.ghost = result.objects;
    current = pen;
    sketches.set(s, pen);
    const value = (n: number) => String(round2(n));
    const label = result?.ok
      ? value(result.area) + ' m² · ' + money(result.cost)
      : value((b.x1 - b.x0) * session.sx) + ' × ' + value((b.z1 - b.z0) * session.sz) + ' m';
    info.textContent = still
      ? t(
          'Dra rummet eller tryck på en plats. Gult handtag vrider.',
          'Drag or tap a location. Turn with the gold handle.',
        )
      : result && !result.ok
        ? tr(result.reason)
        : label + ' · ' + value(session.angle) + '°';
    info.classList.toggle('is-error', !valid);
    ready = !!result?.ok;
    commit.disabled = !ready;
    if (!fast) {
      commit.querySelector('.btn-label')!.textContent = copy ? t('Kopiera', 'Copy') : t('Flytta', 'Move');
      orient.title = t('Vrid 90°', 'Turn 90°');
      orient.setAttribute('aria-label', orient.title);
      orient.querySelector('.btn-label')!.textContent = value(session.angle) + '°';
      mirror.setAttribute('aria-pressed', String(session.mirror));
      extras.replaceChildren(grid, orient, mirror, measure);
    }
  }
  return {
    gesture,
    render,
    tap(p: Point) {
      session.at = gridPoint(p, false);
      redraw();
    },
    action: () => (ready ? { ...session } : undefined),
  };
}
