import {coverMenu} from './coverMenu';
import { gridRuns } from '../../building/roomShell';
import { roomHandles } from './roomHandles';
import { selectRoom } from '../../building/roomTransform';
import type { Shell } from '../hud/shell';
import { t, tr, money, btn, h, field, select, row } from '../book/kit';
import { modal, toast } from '../kit/components';
import type { Stroke, FinishRef, PointXZ as Point } from '../../core/types';
import { roomArea } from '../../world/rooms';
import {
  add,
  along,
  clamp,
  closest,
  dist,
  flatten,
  left,
  lengthOf,
  mix,
  mul,
  near,
  point,
  rotate,
  sub,
  toGrid,
  unit,
} from '../../world/free/math';
import { estimate, snapPoint, type FreeBuild } from '../../building/freeBuild';
import { guideFor, sketches, type Guide, type Sketch } from '../../building/sketch';

export const numeric = (min: number, max: number, value: number, step = 0.01) => {
  const el = h('input', {
    type: 'number',
    class: 'text-input',
    value: String(+value.toFixed(3)),
    attrs: { min, max, step, inputmode: 'decimal' },
  });
  el.onchange = () => {
    el.value = String(clamp(Number(el.value) || 0, min, max));
  };
  return el;
};

export function gridOptions(guide: Guide, change: () => void, align?: () => void) {
  const m = modal({ title: t('Ritnät', 'Drawing grid') });
  m.el.classList.add('site-dialog', 'free-options');
  m.body.setAttribute('translate', 'no');
  const pitch = numeric(0, 5, guide.pitch, 0.01),
    angle = numeric(-360, 360, guide.angle, 1);
  const x = numeric(-64, 64, guide.origin.x),
    z = numeric(-64, 64, guide.origin.z);
  m.body.append(
    row(
      ...[0, 0.1, 0.25, 0.5, 1].map((n) =>
        btn(
          n ? n + ' m' : t('Fritt', 'Free'),
          () => {
            pitch.value = String(n);
          },
          undefined,
          guide.pitch === n,
        ),
      ),
    ),
    row(field(t('Steg i meter', 'Step in metres'), pitch), field(t('Vinkel °', 'Angle °'), angle)),
    row(field(t('Origo X', 'Origin X'), x), field(t('Origo Z', 'Origin Z'), z)),
  );
  if (align)
    m.body.append(
      btn(
        t('Följ vald vägg', 'Align to selected wall'),
        () => {
          align();
          m.close();
          change();
        },
        'wall',
      ),
    );
  m.body.append(
    btn(
      t('Använd', 'Apply'),
      () => {
        guide.pitch = +pitch.value;
        guide.angle = +angle.value;
        guide.origin = point(+x.value, +z.value);
        m.close();
        change();
      },
      'check',
      true,
    ),
  );
}

const labels = {
  line: ['Rak', 'Line', 'wall'],
  curve: ['Båge', 'Arc', 'freeArc'],
  wave: ['S-kurva', 'S-curve', 'freeWave'],
  room: ['Rum', 'Room', 'freeRoom'],
  oval: ['Oval', 'Oval', 'freeOval'],
  edit: ['Ändra', 'Edit', 'move'],
  door: ['Dörr', 'Door', 'door'],
  window: ['Fönster', 'Window', 'window'],
  floor: ['Golv', 'Floor', 'floor'],
  slab: ['Platta', 'Slab', 'freeRoom'],
  coat: ['Måla', 'Paint', 'brush'],
  remove: ['Riv', 'Erase', 'trash'],
};
type Tool = keyof typeof labels;
function shape(tool: Tool, a: Point, b: Point) {
  const n = left(sub(b, a));
  if (tool === 'curve') return [a, add(mix(a, b, 0.5), mul(n, 0.42)), b];
  if (tool === 'wave') return [a, add(mix(a, b, 0.33), mul(n, 0.53)), add(mix(a, b, 0.67), mul(n, -0.53)), b];
  return [a, b];
}
export function ovalPaths(a: Point, b: Point, angle: number) {
  const r = (angle * Math.PI) / 180,
    delta = rotate(sub(b, a), -r),
    m = mix(a, b, 0.5);
  const at = (x: number, z: number) => add(m, rotate(point((x * delta.x) / 2, (z * delta.z) / 2), r));
  const k = 0.5522847498307936;
  return [
    [at(1, 0), at(1, k), at(k, 1), at(0, 1)],
    [at(0, 1), at(-k, 1), at(-1, k), at(-1, 0)],
    [at(-1, 0), at(-1, -k), at(-k, -1), at(0, -1)],
    [at(0, -1), at(k, -1), at(1, -k), at(1, 0)],
  ];
}
function numberValue(n: number) {
  return Number(n.toFixed(2)).toLocaleString(t('sv-SE', 'en-GB'));
}

export function freeTools(sh: Shell, root: HTMLElement, panel: HTMLElement, begin: () => void) {
  const api = sh.api,
    db = api.content,
    s = () => api.state()!,
    lot = () => s().lots[s().activeLotId],
    level = () => api.view.level?.() ?? 0;
  const guide = () => guideFor(s());
  const info = h('div', { class: 'free-status', role: 'status' }),
    tools = h('div', { class: 'free-ribbon' }),
    extras = h('div', { class: 'free-extra' });
  const commit = btn(t('Bygg', 'Build'), confirm, 'check', true),
    grid = btn(
      t('Fritt', 'Free'),
      () => gridOptions(guide(), render, selected ? align : undefined),
      'settings',
    );
  const details = btn(t('Mått', 'Size'), dimensions, 'settings');
  const reset = btn(
    t('Rensa', 'Clear'),
    () => {
      clear();
      render();
    },
    'close',
  );
  const undo = btn(
      '',
      () => {
        api.undo();
        clear();
        render();
      },
      'undo',
    ),
    redo = btn(
      '',
      () => {
        api.redo();
        clear();
        render();
      },
      'redo',
    );
  const done = btn(t('Klar', 'Done'), close);
  for (const [b, name] of [
    [undo, t('Ångra', 'Undo')],
    [redo, t('Gör om', 'Redo')],
  ] as const) {
    b.title = name;
    b.setAttribute('aria-label', name);
  }
  const footer = row(undo, redo, reset, commit, done);
  footer.classList.add('free-actions');
  let active = false,
    tool: Tool = 'line',
    points: Point[] = [],
    tentative: Point | undefined,
    selected: Stroke | undefined,
    part: string | undefined;
  let snapped = true,
    weld = true,
    follow = false,
    height = 2.8,
    at = 0,
    flip = false,
    access = 0,
    width = 1,
    skin: 'a' | 'b' | 'both' = 'both',
    angle = 0;
  let drag = -1,
    original: Point[] = [],
    dragOrigin: Point | undefined,
    levelAt = 0,
    focus: Point | undefined;
  let roomTool: ReturnType<typeof roomHandles> | undefined;
  let pending: FreeBuild | undefined, world: ReturnType<typeof s> | undefined;
  const definitions = (kind: string) =>
    Object.values(db.openings).filter((o) => o.kind === kind && o.status === 'ready');
  let type = definitions('door')[0]?.id;
  const palette = (kind: 'wall' | 'floor') =>
    Object.values(kind === 'wall' ? db.wallDesigns : db.floorDesigns).filter((o) => o.status === 'ready');
  const initial = (kind: 'wall' | 'floor'): FinishRef => ({
    designId: palette(kind)[0].id,
    paletteId: palette(kind)[0].palettes[0].id,
  });
  let paint = initial('wall'),
    floor = initial('floor');
  let cut = false;
  const polygon = () => tool === 'room' || tool === 'slab';
  const making = () => ['line', 'curve', 'wave', 'room', 'slab', 'oval'].includes(tool);
  const placing = () => tool === 'door' || tool === 'window';
  const input = (x: number, y: number) => {
    const p = api.view.groundPoint(x, y) ?? point(0, 0);
    return point(clamp(p.x, 0, lot().width), clamp(p.z, 0, lot().depth));
  };
  const gridPoint = (q: Point, lock = true, skip?: string) => {
    const { pitch, angle, origin } = guide();
    let p = toGrid(q, pitch, angle, origin);
    // Keep centimetre precision when the guide is off. Points constrained to a
    // rotated guide and wall projections must not be rounded independently.
    if (!pitch) p = point(Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100);
    if (lock && snapped) p = snapPoint(lot(), level(), p, 0.19, skip);
    return p;
  };
  function align() {
    if (!selected) return;
    const path = flatten(selected.points),
      v = along(path, at);
    const q = guide();
    q.angle = (Math.atan2(-v.dir.z, v.dir.x) * 180) / Math.PI;
    q.origin = selected.points[0];
    q.pitch = q.pitch || 0.25;
  }
  function choose(k: Tool) {
    if (!active) return;
    tool = k;
    clear();
    if (placing()) {
      type = definitions(tool)[0].id;
      width = db.openings[type].width;
    }
    tools.replaceChildren(
      ...(Object.keys(labels) as Tool[]).map((id) => {
        const [sv, en, glyph] = labels[id];
        const b = btn(t(sv, en), () => choose(id), glyph, k === id);
        b.dataset.tool = id;
        b.setAttribute('aria-pressed', String(k === id));
        return b;
      }),
    );
    tools
      .querySelector<HTMLElement>('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    render();
  }
  function start() {
    begin();
    active = true;
    world = s();
    levelAt = level();
    panel.classList.add('site-active', 'bb-auto', 'free-active');
    root.classList.add('free-tools');
    root.replaceChildren(tools, extras, info, footer);
    root.parentElement!.scrollTop = 0;
    choose('line');
  }
  function close() {
    if (!active) return false;
    active = false;
    if (world) sketches.delete(world);
    panel.classList.remove('site-active', 'bb-auto', 'free-active');
    root.classList.remove('free-tools');
    root.replaceChildren();
    clear();
    return true;
  }
  function clear() {
    roomTool = undefined;
    points = [];
    focus = undefined;
    selected = undefined;
    part = undefined;
    tentative = undefined;
    drag = -1;
    pending = undefined;
    original = [];
    dragOrigin = undefined;
    at = 0;
  }
  function find(x: number, y: number) {
    const p = input(x, y);
    const pick = api.view.pick(x, y);
    let best = Infinity,
      wall: Stroke | undefined;
    const legacy = gridRuns(lot(), level(), db);
    const all = [...Object.values(lot().strokes ?? {}).map((w) => ({ w, keys: [w.id] })), ...legacy];
    for (const { w, keys } of all) {
      if (w.level !== level()) continue;
      const d = closest(flatten(w.points), p).distance;
      const merit = d < 0.33 ? d : pick.kind === 'wall' && keys.includes(pick.wallId) ? 0.34 : d;
      if (merit < best && merit < (tool === 'edit' ? 0.57 : 0.92)) {
        best = merit;
        wall = w;
      }
    }
    if (!wall) return;
    // If the player taps the face, intersect the screen x with the projected
    // centreline. A tap near the floor is already a good 2-D projection.
    const path = flatten(wall.points);
    let hit = closest(path, p);
    if (hit.distance > 0.36) {
      let score = Infinity;
      for (const e of path) {
        const a = api.view.worldToScreen(e.a.x, 0, e.a.z),
          b = api.view.worldToScreen(e.b.x, 0, e.b.z);
        const t = clamp((x - a.x) / (b.x - a.x || 0.001)),
          u = a.x + t * (b.x - a.x),
          v = a.y + t * (b.y - a.y);
        const merit = Math.abs(x - u) + Math.max(0, y - v) + Math.abs(y - v) * 0.01;
        if (merit < score) {
          score = merit;
          hit = closest(path, mix(e.a, e.b, t));
        }
      }
    }
    const opening = wall.insets.find((o) => Math.abs(o.at - hit.at) <= o.width / 2);
    return { wall, hit, opening };
  }
  function selectAt(x: number, y: number, keep = false) {
    const el = find(x, y);
    if (!el) return false;
    const { wall, hit, opening } = el;
    selected = wall;
    points = wall.points.map((q) => ({ ...q }));
    height = wall.height;
    if (!keep) {
      part = undefined;
      if (opening && (tool === 'remove' || db.openings[opening.defId].kind === tool)) {
        part = opening.id;
        type = opening.defId;
        flip = opening.flip;
        access = opening.access ?? 0;
        width = opening.width;
      }
    }
    at = opening && part === opening.id && !keep ? opening.at : hit.at;
    if (placing()) at = clamp(at, width / 2, lengthOf(flatten(wall.points)) - width / 2);
    focus = hit.p;
    return true;
  }
  function handle(x: number, y: number) {
    if (!making() && tool !== 'edit') return -1;
    let best = 19,
      which = -1;
    for (const [i, p] of points.entries()) {
      const q = api.view.worldToScreen(p.x, 0, p.z),
        d = Math.hypot(q.x - x, q.y - y);
      if (d < best) {
        best = d;
        which = i;
      }
    }
    return which;
  }
  function pick(x: number, y: number, hover = false) {
    if (!active) return false;
    if (hover) {
      if (drag < 0 && making() && points.length && (points.length === 1 || polygon())) {
        tentative = gridPoint(input(x, y));
        render(true);
      }
      return true;
    }
    tentative = undefined;
    const p = input(x, y);
    if (roomTool) {
      roomTool.tap(p);
      return true;
    }
    if (making()) {
      const q = gridPoint(p);
      if (polygon()) {
        if (points.length >= 3 && dist(q, points[0]) < 0.24) {
          confirm();
          return true;
        }
        if (!points.length || !near(q, points.at(-1)!)) points.push(q);
      } else points = points.length === 1 ? shape(tool, points[0], q) : [q];
    } else if (tool === 'floor') focus = p;
    else if (!selectAt(x, y)) {
      clear();
      focus = p;
    }
    render();
    return true;
  }
  function gesture(k: 'start' | 'drag' | 'end', x: number, y: number, interrupted = false) {
    if (!active) return false;
    const p = input(x, y);
    tentative = undefined;
    if (roomTool) {
      roomTool.gesture(k, p, x, y, interrupted);
      render(k !== 'end');
      return true;
    }
    if (k === 'start') {
      drag = handle(x, y);
      dragOrigin = p;
      if (drag < 0) {
        if (making()) {
          if (polygon()) {
            points.push(gridPoint(p));
            drag = points.length - 1;
          } else {
            points = shape(tool, gridPoint(p), gridPoint(p));
            drag = points.length - 1;
          }
        } else if (tool === 'floor') {
          focus = p;
          drag = -2;
        } else if (selectAt(x, y)) {
          drag = tool === 'edit' ? -3 : -2;
        }
      }
      original = points.map((q) => ({ ...q }));
      return true;
    }
    if (!interrupted) {
      if (drag >= 0) {
        const fixed = drag === 0 || drag === points.length - 1 || polygon();
        const q = gridPoint(p, fixed, selected?.id);
        if (original.length >= 2 && near(original[0], original.at(-1)!) && !polygon())
          points = shape(tool, original[0], q);
        else points[drag] = q;
      } else if (drag === -3 && dragOrigin) {
        const delta = sub(gridPoint(p, false), gridPoint(dragOrigin, false));
        points = original.map((q) => add(q, delta));
      } else if (drag === -2) {
        if (tool === 'floor') focus = p;
        else if (selected) {
          const path = flatten(points);
          at = clamp(closest(path, p).at, width / 2, lengthOf(path) - width / 2);
        }
      }
    }
    if (k === 'end') {
      drag = -1;
      dragOrigin = undefined;
    }
    render(k !== 'end');
    return true;
  }
  function draft(): FreeBuild | undefined {
    const a = { kind: 'freeBuild' as const, level: level() };
    if (making()) {
      if (points.length < (polygon() ? 3 : 2)) return;
      if (tool === 'slab') return { ...a, op: 'slab', points, finish: cut ? undefined : floor };
      const paths = polygon()
        ? points.map((q, i) => [q, points[(i + 1) % points.length]])
        : tool === 'oval'
          ? ovalPaths(points[0], points[1], guide().angle)
          : [points];
      return { ...a, op: 'draw', paths, height, finish: paint };
    }
    if (tool === 'floor') return focus ? { ...a, op: 'floor', at: focus, finish: floor } : undefined;
    if (!selected) return;
    const id = selected.id;
    if (tool === 'edit') return { ...a, op: 'reshape', points, id, height, weld };
    if (tool === 'remove') return { ...a, op: 'remove', id, opening: part };
    if (tool === 'coat') return { ...a, op: 'coat', id, side: skin, finish: paint };
    return { ...a, op: 'inset', id, defId: type, width, at, flip, access, opening: part };
  }

  function paintDialog() {
    const isFloor = tool === 'floor' || tool === 'slab',
      list = palette(isFloor ? 'floor' : 'wall');
    const m = modal({ title: t('Material', 'Materials') });
    m.el.classList.add('site-dialog', 'free-options');
    m.body.setAttribute('translate', 'no');
    const f = isFloor ? floor : paint;
    const display = h('div', { class: 'free-materials' }),
      label = h('strong');
    let result = { ...f };
    const pattern = select(
      [
        ['', t('Original', 'Original')],
        ['wood', t('Trä', 'Wood')],
        ['tile', t('Kakel', 'Tile')],
        ['brick', t('Tegel', 'Brick')],
        ['panel', t('Panel', 'Panel')],
        ['stripe', t('Rand', 'Stripe')],
        ['plain', t('Slät', 'Plain')],
      ],
      f.pattern,
    );
    const swatch = h('input', { type: 'color', value: f.tint ?? '#d49a71' });
    const apply = () => {
      for (const item of display.querySelectorAll<HTMLButtonElement>('button'))
        item.setAttribute(
          'aria-pressed',
          String(item.dataset.key === result.designId + '-' + result.paletteId),
        );
      const d = list.find((v) => v.id === result.designId)!;
      label.textContent = tr(d.name) + ' · ' + money(d.price) + (isFloor ? ' / m²' : ' / m');
    };
    for (const d of list)
      for (const pal of d.palettes) {
        const b = h('button', {
          type: 'button',
          title: tr(d.name) + ' · ' + tr(pal.name),
          ariaLabel: tr(d.name) + ' · ' + tr(pal.name),
        });
        b.dataset.key = d.id + '-' + pal.id;
        b.style.backgroundImage =
          'linear-gradient(135deg,' + pal.colors[0] + ' 50%,' + (pal.colors[1] || pal.colors[0]) + ' 50%)';
        b.onclick = () => {
          result = { designId: d.id, paletteId: pal.id };
          swatch.value = pal.colors[0];
          apply();
        };
        display.append(b);
      }
    swatch.oninput = () => {
      result.tint = swatch.value as FinishRef['tint'];
    };
    apply();
    m.body.append(
      label,
      display,
      row(field(t('Mönster', 'Pattern'), pattern), field(t('Egen färg', 'Tint'), swatch)),
      btn(
        t('Välj', 'Choose'),
        () => {
          if (pattern.value) result.pattern = pattern.value as FinishRef['pattern'];
          else delete result.pattern;
          if (isFloor) floor = result;
          else paint = result;
          m.close();
          render();
        },
        'check',
        true,
      ),
    );
  }
  function dimensions() {
    const m = modal({ title: t('Mått & placering', 'Measurements') });
    m.el.classList.add('site-dialog', 'free-options');
    m.body.setAttribute('translate', 'no');
    const hgt = numeric(0.9, 4, height, 0.1),
      toggle = h('input', { type: 'checkbox' }),
      w = numWidth(),
      offset = numeric(0, 200, at),
      link = h('input', { type: 'checkbox' }),
      keep = h('input', { type: 'checkbox' });
    toggle.checked = snapped;
    link.checked = weld;
    keep.checked = follow;
    const policy = select(
      [
        ['0', t('Alla', 'Everyone')],
        ['1', t('Hushåll och gäster', 'Household & guests')],
        ['2', t('Hushåll', 'Household')],
        ['3', t('Hushåll och personal', 'Household & staff')],
      ],
      String(access),
    );
    if (placing()) {
      m.body.append(
        row(field(t('Bredd i m', 'Width in m'), w), field(t('Läge i m', 'Position in m'), offset)),
      );
      if (tool === 'door') m.body.append(field(t('Tillträde', 'Access'), policy));
    } else {
      if (tool === 'slab') m.body.append(field(t('Fäst vid vägg', 'Snap to wall'), toggle));
      else
        m.body.append(
          row(field(t('Höjd i m', 'Height in m'), hgt), field(t('Fäst vid vägg', 'Snap to wall'), toggle)),
        );
      if (tool === 'edit') m.body.append(field(t('Flytta anslutningar', 'Move joined walls'), link));
      if (making() && !polygon() && tool !== 'oval')
        m.body.append(field(t('Fortsätt från änden', 'Continue from end'), keep));
    }
    const inputs = points.map((q, i) => {
      const x = numeric(-96, 96, q.x),
        z = numeric(-96, 96, q.z);
      const label =
        i === 0
          ? t('Start', 'Start')
          : i === points.length - 1
            ? t('Slut', 'End')
            : t('Punkt ', 'Point ') + (i + 1);
      if (!placing()) m.body.append(row(field(label + ' · X', x), field('Z', z)));
      return { x, z };
    });
    m.body.append(
      btn(
        t('Visa', 'Preview'),
        () => {
          if (placing()) {
            width = +w.value;
            at = +offset.value;
            access = Number(policy.value);
          } else {
            height = +hgt.value;
            snapped = toggle.checked;
            weld = link.checked;
            follow = keep.checked;
            points = inputs.map(({ x, z }, i) =>
              point(
                +x.value === +points[i].x.toFixed(3) ? points[i].x : +x.value,
                +z.value === +points[i].z.toFixed(3) ? points[i].z : +z.value,
              ),
            );
          }
          m.close();
          render();
        },
        'check',
        true,
      ),
    );
  }
  function numWidth() {
    return numeric(tool === 'door' ? 0.55 : 0.25, 6, width);
  }
  function send(a: FreeBuild) {
    const end = points.at(-1),
      result = api.manage(a);
    if (!result.ok) {
      toast(tr(result.reason), 'warning');
      return;
    }
    clear();
    if (end && follow && a.op === 'draw' && !polygon() && tool !== 'oval') points = [end];
    sh.sound('confirm');
    render();
  }
  function confirm() {
    if (roomTool) {
      const a = roomTool.action();
      if (!a) return;
      const result = api.manage(a);
      if (!result.ok) {
        toast(tr(result.reason), 'warning');
        return;
      }
      clear();
      render();
      sh.sound('confirm');
      return;
    }
    if (pending && !commit.disabled) send(pending);
  }
  function render(fast = false) {
    if (!active) return;
    if (levelAt !== level() || s() !== world) {
      if (world) sketches.delete(world);
      levelAt = level();
      world = s();
      clear();
    }
    if (roomTool) {
      undo.disabled = !api.canUndo();
      redo.disabled = !api.canRedo();
      roomTool.render(fast, guide(), info, extras, grid, commit);
      return;
    }
    const next = (pending = draft());
    const result = next && estimate(s(), db, next);
    const paths =
      next?.op === 'draw'
        ? [...next.paths]
        : next?.op === 'slab'
          ? points.map((p, i) => [p, points[(i + 1) % points.length]])
          : polygon()
            ? points.slice(1).map((p, i) => [points[i], p])
            : points.length > 1
              ? [points]
              : [];
    if (tentative && points.length) paths.push(shape(tool, points.at(-1)!, tentative));
    const ok = result?.ok ?? true;
    const pen: Sketch = {
      guide: guide(),
      level: level(),
      paths,
      handles: making() || tool === 'edit' ? points : [],
      ok,
      active: drag,
      closed: polygon(),
      mark: tentative,
    };
    if (next?.op === 'slab') pen.fill = [points];
    if (next?.op === 'draw' && (polygon() || tool === 'oval'))
      pen.fill = [next.paths.flatMap((path) => flatten(path).map((e) => e.a))];
    if (selected && placing()) {
      const line = flatten(selected.points);
      pen.inset = {
        a: along(line, at - width / 2).p,
        b: along(line, at + width / 2).p,
        flip,
        door: tool === 'door',
      };
      pen.mark = along(line, at).p;
    } else if (selected && tool === 'edit') pen.mark = focus;
    if (next?.op === 'floor') {
      const r = selectRoom(lot(), level(), next.at)?.room;
      if (!r?.outdoor) pen.fill = r?.rings;
      pen.mark = next.at;
    }
    sketches.set(s(), pen);
    const text = !result
      ? tool === 'slab'
        ? t('Rita golv eller skär ut ett hål i plattan.', 'Outline a floor or cut a hole in a slab.')
        : polygon()
          ? t(
              'Markera minst tre hörn. Tryck på första hörnet för att sluta rummet.',
              'Pick three or more corners. Tap the first to close the room.',
            )
          : making()
            ? t('Dra på marken eller tryck på två punkter.', 'Drag on the ground or tap two points.')
            : tool === 'floor'
              ? t('Tryck inuti ett slutet rum.', 'Tap inside a closed room.')
              : tool === 'edit'
                ? t('Välj en vägg eller tryck i ett rum.', 'Pick a wall or tap inside a room.')
                : t('Tryck på en vägg.', 'Tap a wall.')
      : result.ok
        ? [
            result.area
              ? numberValue(result.area) + ' m²'
              : placing()
                ? numberValue(width) + ' m'
                : numberValue(result.metres) + ' m',
            result.cost < 0 ? '+' + money(-result.cost) : money(result.cost),
            tool === 'remove'
              ? part
                ? t('Öppning', 'Opening')
                : t('Vägg', 'Wall')
              : tool === 'curve' || tool === 'wave'
                ? t('Dra i gult handtag', 'Drag the gold handle')
                : '',
          ]
            .filter(Boolean)
            .join(' · ')
        : tr(result.reason);
    if (info.textContent !== text) info.textContent = text;
    info.classList.toggle('is-error', !ok);
    commit.disabled = !result?.ok;
    undo.disabled = !api.canUndo();
    redo.disabled = !api.canRedo();
    if (fast) return;
    commit.querySelector('.btn-label')!.textContent =
      tool === 'remove' || (tool === 'slab' && cut)
        ? t('Riv', 'Erase')
        : tool === 'edit'
          ? t('Spara', 'Save')
          : tool === 'floor' || tool === 'coat'
            ? t('Måla', 'Paint')
            : t('Bygg', 'Build');
    grid.title = t('Ritnät', 'Drawing grid');
    grid.setAttribute('aria-label', grid.title);
    grid.querySelector('.btn-label')!.textContent = guide().pitch
      ? numberValue(guide().pitch) + ' m'
      : t('Fritt', 'Free');
    const bar: HTMLElement[] = [grid];
    if(tool==='slab'&&points.length>=3&&!cut)bar.push(btn(t('Tak','Roof'),()=>coverMenu(api,{outline:points},[points],numeric,()=>{clear();render()})));
    if (focus && (tool === 'floor' || (tool === 'edit' && !selected))) {
      const from = focus,
        found = selectRoom(lot(), level(), from);
      if (found) {
        const startRoom = (copy: boolean) => {
          roomTool = roomHandles(api, found.room, from, copy, gridPoint, numeric, () => render());
          render();
        };
        bar.push(
          btn(t('Flytta rum', 'Move room'), () => startRoom(false)),
          btn(t('Kopiera', 'Copy'), () => startRoom(true)),
          btn(t('Tak','Roof'),()=>coverMenu(api,{at:from},found.room.rings!,numeric,()=>{clear();render()})),
        );
        if (tool === 'edit') info.textContent = numberValue(roomArea(found.room)) + ' m²';
      }
    }
    if (placing()) {
      const selectType = select(
        definitions(tool).map((d) => [d.id, tr(d.name)]),
        type,
      );
      selectType.setAttribute('aria-label', t('Modell', 'Model'));
      selectType.onchange = () => {
        type = selectType.value;
        width = db.openings[type].width;
        render();
      };
      bar.push(selectType, details);
      if (tool === 'door')
        bar.push(
          btn(
            t('Vänd', 'Flip'),
            () => {
              flip = !flip;
              render();
            },
            undefined,
            flip,
          ),
        );
    } else {
      if (tool === 'slab')
        bar.push(
          btn(
            cut ? t('Ta bort', 'Cut') : t('Lägg', 'Lay'),
            () => {
              cut = !cut;
              render();
            },
            undefined,
            cut,
          ),
        );
      if (tool !== 'remove' && !(cut && tool === 'slab'))
        bar.push(btn(t('Material', 'Material'), paintDialog));
      if (tool === 'coat')
        bar.push(
          btn({ a: 'A', b: 'B', both: t('Båda', 'Both') }[skin], () => {
            skin = skin === 'both' ? 'a' : skin === 'a' ? 'b' : 'both';
            render();
          }),
        );
      if (making() || tool === 'edit') bar.push(details);
      if (tool === 'edit' && selected) {
        const w = selected;
        bar.push(
          btn(t('Dela', 'Split'), () =>
            send({ kind: 'freeBuild', level: level(), op: 'divide', id: w.id, at }),
          ),
        );
        bar.push(
          btn(t('Böj', 'Bend'), () => {
            points = shape(
              points.length === 2 ? 'curve' : points.length === 3 ? 'wave' : 'line',
              points[0],
              points.at(-1)!,
            );
            render();
          }),
        );
      }
      if (polygon() && points.length)
        bar.push(
          btn(t('Tillbaka', 'Back'), () => {
            points.pop();
            render();
          }),
        );
    }
    extras.replaceChildren(...bar);
  }
  return {
    start,
    close,
    render,
    gesture,
    pick,
    confirm,
    active: () => active,
    draw: () => active && (!!roomTool || making() || tool === 'edit' || placing()),
  };
}
