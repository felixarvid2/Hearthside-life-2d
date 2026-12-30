import type { Shell } from '../hud/shell';
import { t, tr, money, btn, h, field, select, row } from '../book/kit';
import { modal, toast } from '../kit/components';
import type { FinishRef, Platform, Flight, Steps } from '../../core/types';
import { contains, dist, mix, point, toGrid, near, type Point } from '../../world/free/math';
import { staircase, runFor, stepCount } from '../../world/free/steps';
import { computeRooms, roomAtPoint } from '../../world/rooms';
import { roomOutlines } from '../../world/roomTracker';
import { planSteps, type StepEdit } from '../../building/steps';
import { guideFor, sketches, type Sketch } from '../../building/sketch';
import { numeric, gridOptions } from './freeTools';

const labels = {
  platform: ['Halvplan', 'Platform', 'freeRoom'],
  whole: ['Helt rum', 'Room', 'home'],
  flight: ['Trappa', 'Stairs', 'stairs'],
  edit: ['Ändra', 'Edit', 'move'],
  erase: ['Riv', 'Erase', 'trash'],
};
type Mode = keyof typeof labels;
export function stepTools(sh: Shell, root: HTMLElement, panel: HTMLElement, begin: () => void) {
  const { api } = sh,
    db = api.content,
    s = () => api.state()!,
    level = () => api.view.level?.() ?? 0,
    lot = () => s().lots[s().activeLotId];
  const controls = h('div', { class: 'free-ribbon grade-ribbon' }),
    choices = h('div', { class: 'free-extra' });
  const options = h('div', { class: 'free-extra' }),
    info = h('div', { class: 'free-status', role: 'status' });
  const undo = btn(
      '',
      () => {
        api.undo();
        clear();
      },
      'undo',
    ),
    redo = btn(
      '',
      () => {
        api.redo();
        clear();
      },
      'redo',
    );
  undo.setAttribute('aria-label', t('Ångra', 'Undo'));
  redo.setAttribute('aria-label', t('Gör om', 'Redo'));
  const apply = btn(t('Bygg', 'Build'), confirm, 'check', true);
  const footer = row(undo, redo, btn(t('Rensa', 'Clear'), clear), apply, btn(t('Klar', 'Done'), close));
  footer.classList.add('free-actions');
  let active = false,
    mode: Mode = 'platform',
    height = 0.72,
    width = 1.1,
    style: Steps['style'] = 'oak',
    rail = true,
    run = 0;
  let points: Point[] = [],
    holes: Point[][] = [],
    lips: Point[] = [],
    setting = -1,
    target: Platform | Flight | undefined,
    edit: StepEdit | undefined;
  let drag = -1,
    world: ReturnType<typeof s> | undefined,
    floor = 0;
  let finish: FinishRef = { designId: 'oak-planks', paletteId: 'natural-oak' };
  const flight = () => mode === 'flight' || (target && 'from' in target);
  const lv = () => target?.level ?? level();
  const put = (x: number, y: number) => {
    const g = guideFor(s()),
      p = api.view.groundPoint(x, y) ?? point(0, 0);
    return g.pitch
      ? toGrid(p, g.pitch, g.angle, g.origin)
      : point(Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100);
  };
  function clear() {
    points = [];
    holes = [];
    lips = [];
    setting = -1;
    target = undefined;
    edit = undefined;
    drag = -1;
    run = 0;
    render();
  }
  function choose(k: Mode) {
    mode = k;
    controls.replaceChildren(
      ...(Object.keys(labels) as Mode[]).map((id) => {
        const [sv, en, icon] = labels[id];
        const b = btn(t(sv, en), () => choose(id), icon, id === mode);
        b.dataset.grade = id;
        b.setAttribute('aria-pressed', String(id === mode));
        return b;
      }),
    );
    clear();
  }
  function start() {
    begin();
    active = true;
    world = s();
    floor = level();
    panel.classList.add('site-active', 'bb-auto', 'free-active');
    root.classList.add('free-tools');
    root.replaceChildren(controls, choices, options, info, footer);
    root.parentElement!.scrollTop = 0;
    choose('platform');
  }
  function close() {
    if (!active) return false;
    active = false;
    if (world) sketches.delete(world);
    panel.classList.remove('site-active', 'bb-auto', 'free-active');
    root.classList.remove('free-tools');
    root.replaceChildren();
    return true;
  }
  function load(p: Point) {
    const onRun = (g: Steps) => contains([staircase(g).shape], p);
    target =
      lot().flights?.find((q) => (q.level === level() || q.level + 1 === level()) && onRun(q)) ??
      lot().platforms?.find((q) => q.level === level() && (contains(q.rings, p) || q.stairs.some(onRun)));
    if (!target) {
      clear();
      return;
    }
    const q = 'from' in target ? target : target.stairs[0];
    width = q.width;
    style = q.style;
    rail = q.rail;
    if ('from' in target) {
      points = [q.from, q.to];
      holes = [];
      lips = [];
    } else {
      height = target.height;
      finish = target.finish;
      points = target.rings[0].slice();
      holes = target.rings.slice(1);
      lips = target.stairs.map((g) => g.to);
      run = dist(q.from, q.to) > runFor(height, q.style) + 0.01 ? dist(q.from, q.to) : 0;
    }
  }
  function whole(p: Point) {
    const room = roomAtPoint(computeRooms(lot(), level()), p);
    if (!room || room.outdoor) {
      toast(t('Välj insidan av ett rum.', 'Pick the inside of a room.'), 'warning');
      return;
    }
    const loops =
      room.rings ?? roomOutlines(room.tiles).map((r) => (near(r[0], r.at(-1)!) ? r.slice(0, -1) : r));
    points = loops[0].slice();
    holes = loops.slice(1);
    lips = [p];
    setting = 0;
  }
  function tap(p: Point) {
    if (setting >= 0) {
      lips[setting] = p;
      setting = -1;
    } else if (mode === 'edit' || mode === 'erase') load(p);
    else if (mode === 'whole') whole(p);
    else if (mode === 'flight') {
      points = points.length === 1 ? [points[0], p] : [p];
    } else if (points.length >= 3 && dist(points[0], p) < 0.24) setting = 0;
    else if (!points.length || !near(points.at(-1)!, p)) points.push(p);
  }
  function pick(x: number, y: number, hover = false) {
    if (!active) return false;
    if (!hover) {
      tap(put(x, y));
      render();
    }
    return true;
  }
  function gesture(k: 'start' | 'drag' | 'end', x: number, y: number, stopped = false) {
    if (!active) return false;
    const p = put(x, y);
    if (k === 'start') {
      drag = points.findIndex((q) => dist(q, p) < 0.36);
      if (setting >= 0) drag = -2 - setting;
      if (drag === -1) {
        if (mode === 'platform') {
          points.push(p);
          drag = points.length - 1;
        } else if (mode === 'flight') {
          points = [p, p];
          drag = 1;
        } else tap(p);
      }
    } else if (!stopped) {
      if (drag <= -2) lips[-2 - drag] = p;
      else if (drag >= 0) points[drag] = p;
    }
    if (k === 'end') {
      if (drag <= -2) setting = -1;
      drag = -1;
    }
    render(k !== 'end');
    return true;
  }
  function draft(): StepEdit | undefined {
    const core = { kind: 'steps' as const, level: lv(), width, rail, style, id: target?.id };
    if (mode === 'erase')
      return target ? { kind: 'steps', op: 'erase', level: lv(), id: target.id } : undefined;
    if (flight())
      return points.length === 2 ? { ...core, op: 'flight', from: points[0], to: points[1] } : undefined;
    if (points.length < 3) return;
    return {
      ...core,
      op: 'platform',
      rings: [points, ...holes],
      height,
      landing: lips[0] ?? mix(points[0], points[1], 0.5),
      run,
      extra: lips.slice(1),
      finish,
    };
  }
  function settings() {
    const m = modal({ title: t('Trappa och höjd', 'Staircase and height') });
    m.el.classList.add('site-dialog', 'free-options');
    m.body.setAttribute('translate', 'no');
    const up = numeric(-1.6, 1.6, height, 0.01),
      w = numeric(0.7, 4, width, 0.05),
      length = numeric(0, 32, run, 0.01);
    const railing = h('input', { type: 'checkbox' });
    railing.checked = rail;
    if (!flight())
      m.body.append(
        row(
          field(t('Höjd i meter', 'Height in metres'), up),
          field(t('Längd · 0 = auto', 'Run · 0 = auto'), length),
        ),
      );
    const options = Object.values(db.floorDesigns)
      .filter((v) => v.status === 'ready')
      .flatMap((v) => v.palettes.map((q) => [v.id + '|' + q.id, tr(v.name) + ' · ' + tr(q.name)] as const));
    const design = select(options, finish.designId + '|' + finish.paletteId);
    m.body.append(
      row(field(t('Bredd i meter', 'Width in metres'), w), field(t('Räcke', 'Handrail'), railing)),
    );
    if (!flight()) m.body.append(field(t('Golv', 'Floor'), design));
    m.body.append(
      btn(
        t('Visa', 'Preview'),
        () => {
          height = +up.value;
          width = +w.value;
          run = +length.value;
          rail = railing.checked;
          const [designId, paletteId] = design.value.split('|');
          finish = { designId, paletteId };
          m.close();
          render();
        },
        'check',
        true,
      ),
    );
  }
  function confirm() {
    if (!edit || apply.disabled) return;
    const r = api.manage(edit);
    if (!r.ok) {
      toast(tr(r.reason), 'warning');
      return;
    }
    sh.sound('confirm');
    clear();
  }
  function render(fast = false) {
    if (!active) return;
    if (world !== s() || floor !== level()) {
      if (world) sketches.delete(world);
      world = s();
      floor = level();
      clear();
      return;
    }
    edit = draft();
    const result = edit && planSteps(s(), db, edit);
    const runOnly = flight(),
      finished = points.length >= 3 && !runOnly;
    const paths = points.slice(1).map((q, i) => [points[i], q]);
    if (finished) paths.push([points.at(-1)!, points[0]]);
    const candidate = result?.ok ? result.candidate : undefined;
    const pen: Sketch = {
      guide: guideFor(s()),
      level: level(),
      paths,
      handles: mode === 'erase' ? [] : points,
      ok: !result || result.ok,
      fill: finished ? [points, ...holes] : undefined,
      mark: lips[0],
      active: drag,
      closed: finished,
      preview: candidate,
    };
    sketches.set(s(), pen);
    const rise = runOnly ? 3 : height;
    info.textContent =
      setting >= 0
        ? t(
            'Tryck på kanten där trappan ska möta golvet.',
            'Tap the edge where the stairs should meet the floor.',
          )
        : !result
          ? mode === 'edit' || mode === 'erase'
            ? t('Tryck på en trappa eller ett halvplan.', 'Tap stairs or a platform.')
            : runOnly
              ? t('Dra från botten till toppen. Minst ', 'Drag from bottom to top. At least ') +
                runFor(3, style) +
                ' m'
              : mode === 'whole'
                ? t('Tryck i rummet, sedan vid trappans kant.', 'Tap the room and then the landing edge.')
                : t('Markera tre eller fler hörn.', 'Choose three or more corners.')
          : !result.ok
            ? tr(result.reason)
            : (mode === 'erase'
                ? ''
                : (style === 'ramp' ? t('Ramp', 'Ramp') : stepCount(rise) + ' ' + t('steg', 'steps')) +
                  ' · ' +
                  (runOnly ? dist(points[0], points[1]) : Math.max(run, runFor(height, style))).toFixed(2) +
                  ' m · ') +
              (result.cost < 0 ? '+' : '') +
              money(Math.abs(result.cost));
    info.classList.toggle('is-error', !!result && !result.ok && setting < 0);
    apply.disabled = !result?.ok;
    undo.disabled = !api.canUndo();
    redo.disabled = !api.canRedo();
    if (fast) return;
    apply.querySelector('.btn-label')!.textContent =
      mode === 'erase' ? t('Riv', 'Erase') : mode === 'edit' ? t('Spara', 'Save') : t('Bygg', 'Build');
    const mat = select(
      [
        ['oak', t('Trä', 'Wood')],
        ['stone', t('Sten', 'Stone')],
        ['ramp', t('Ramp', 'Ramp')],
      ],
      style,
    );
    mat.setAttribute('aria-label', t('Utförande', 'Material'));
    mat.onchange = () => {
      style = mat.value as Steps['style'];
      render();
    };
    const b = btn(t('Ritnät', 'Grid'), () => gridOptions(guideFor(s()), render));
    const dims = btn(
      runOnly ? width.toFixed(2) + ' m' : (height > 0 ? '+' : '') + height.toFixed(2) + ' m',
      settings,
      'settings',
    );
    choices.replaceChildren(...(mode === 'erase' ? [] : [b, mat, dims]));
    const row: HTMLElement[] = [];
    if (!runOnly && mode !== 'erase') {
      row.push(
        btn(t('Sänk', 'Lower'), () => {
          height = Math.round(height * 100 - 18) / 100;
          if (Math.abs(height) < 0.1) height = -0.18;
          height = Math.max(-1.6, height);
          render();
        }),
      );
      row.push(
        btn(t('Höj', 'Raise'), () => {
          height = Math.round(height * 100 + 18) / 100;
          if (Math.abs(height) < 0.1) height = 0.18;
          height = Math.min(1.6, height);
          render();
        }),
      );
      if (finished) {
        row.push(
          btn(
            t('Sätt steg', 'Set stairs'),
            () => {
              setting = setting === 0 ? -1 : 0;
              render();
            },
            'stairs',
            setting === 0,
          ),
        );
        row.push(
          btn('+', () => {
            if (!lips.length) lips = [mix(points[0], points[1], 0.5)];
            setting = lips.length;
            render();
          }),
        );
        if (lips.length > 1)
          row.push(
            btn('−', () => {
              lips.pop();
              setting = -1;
              render();
            }),
          );
      }
    } else if (runOnly && points.length === 2)
      row.push(
        btn(
          t('Vänd', 'Reverse'),
          () => {
            points.reverse();
            render();
          },
          'rotateRight',
        ),
      );
    if (mode === 'platform' && points.length)
      row.push(
        btn(t('Bakåt', 'Back'), () => {
          points.pop();
          render();
        }),
      );
    options.replaceChildren(...row);
  }
  return {
    start,
    pick,
    close,
    confirm,
    render,
    gesture,
    active: () => active,
    draw: () => active && mode !== 'erase',
  };
}
