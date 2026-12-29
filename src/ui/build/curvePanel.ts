import { levelReach } from '../../world/structure';
import { isFree } from '../../world/navgrid';
import { computeRooms } from '../../world/rooms';
import { type Shell } from '../hud/shell';
import { modal, toast } from '../kit/components';
import { t, tr, h, box, row, field, btn, select, check, muted, heading, money } from '../book/kit';
import { decorative, linePlan, type WallShape } from '../../building/curves';
import { segment } from '../../world/chamfer';
export function curvePanel(sh: Shell) {
  const { api } = sh,
    s = api.state()!,
    lot = s.lots[s.activeLotId],
    level = api.view.level?.() || 0;
  const m = modal({ title: t('Form & detaljer', 'Shapes & details') });
  m.body.setAttribute('translate', 'no');
  const map = h('canvas', {});
  map.width = (lot.width + 2) * 20;
  map.height = (lot.depth + 2) * 20;
  map.style.cssText =
    'display:block;width:100%;max-width:440px;margin:auto;border:2px solid #995a3a;border-radius:8px;touch-action:manipulation;cursor:crosshair';
  const range = (min: number, max: number, value = 0) =>
    h('input', { type: 'range', attrs: { min, max, step: 1 }, value: String(value) });
  const bend = range(-6, 6),
    info = muted(''),
    a: WallShape = { kind: 'curve', level, ends: [], bend: 0 };
  const apply = btn(
    t('Bygg väggen', 'Build wall'),
    () => {
      const r = api.manage(a);
      if (r.ok) {
        m.close();
      } else info.textContent = tr(r.reason);
    },
    'build',
    true,
  );
  const reach = levelReach(lot, api.content),
    grid = reach.grids[level];
  const rooms = computeRooms(lot, level).filter((r) => !r.outdoor);
  const area = rooms.reduce((sum, r) => sum + r.tiles.length, 0);
  const blocked = rooms
    .flatMap((r) => r.tiles)
    .filter((p) => grid && isFree(grid, p.x, p.z) && !reach.masks[level]?.[p.z * lot.width + p.x]);
  m.body.append(
    box(
      heading(t('Kontrollera våningen', 'Check this floor')),
      muted(
        rooms.length +
          ' ' +
          t('rum', 'rooms') +
          ' · ' +
          area +
          ' m² · ' +
          blocked.length +
          ' ' +
          t('onåbara rutor i rött', 'unreachable tiles in red'),
      ),
    ),
  );
  function draw() {
    const g = map.getContext('2d')!;
    g.setTransform(20, 0, 0, 20, 20, 20);
    g.fillStyle = '#cee090';
    g.fillRect(-1, -1, lot.width + 2, lot.depth + 2);
    for (let x = 0; x <= lot.width; x++)
      for (let y = 0; y <= lot.depth; y++) {
        if (lot.floors[level + ':' + x + ':' + y]) {
          g.fillStyle = '#ffebca';
          g.fillRect(x, y, 1, 1);
        }
        const height = lot.elevations?.[level + ':' + x + ':' + y];
        if (height) {
          g.fillStyle = height < 0 ? '#37759577' : '#a5692d66';
          g.fillRect(x, y, 1, 1);
        }
        if (lot.basement?.x === x && lot.basement?.z === y) {
          g.fillStyle = '#444739';
          g.fillRect(x, y, 1, 1);
        }
        g.fillStyle = '#958467';
        g.fillRect(x - 0.07, y - 0.07, 0.14, 0.14);
      }
    const stroke = (x: number, y: number, u: number, v: number, color: string, width = 0.18) => {
      g.beginPath();
      g.strokeStyle = color;
      g.lineWidth = width;
      g.moveTo(x, y);
      g.lineTo(u, v);
      g.stroke();
    };
    for (const w of Object.values(lot.walls))
      if (w.level === level) {
        const [f, l] = segment(w);
        stroke(f[0], f[1], l[0], l[1], '#763c28');
      }
    for (const o of Object.values(lot.objects))
      if (o.level === level) {
        g.fillStyle = '#a4674899';
        const f = api.content.objects[o.defId].footprint;
        g.fillRect(o.x, o.z, o.rot % 2 ? f.d : f.w, o.rot % 2 ? f.w : f.d);
      }
    for (const p of blocked) {
      g.fillStyle = '#cc271f97';
      g.fillRect(p.x, p.z, 1, 1);
    }
    a.bend = +bend.value;
    const result = a.ends.length === 4 ? linePlan(s, api.content, a) : null;
    apply.disabled = !result?.plan.ok;
    if (result)
      for (const [x, y, u, v] of result.path)
        stroke(x, y, u, v, result.plan.ok ? '#147853' : '#c33426', 0.32);
    for (let i = 0; i < a.ends.length; i += 2) {
      g.fillStyle = '#bb5729';
      g.fillRect(a.ends[i] - 0.33, a.ends[i + 1] - 0.33, 0.66, 0.66);
    }
    info.textContent =
      a.ends.length < 4
        ? t('Tryck på två hörn. Justera böjningen.', 'Tap two corners. Adjust the curve.')
        : result?.plan.ok
          ? money(result.plan.cost) + ' · ' + result.keys.length + ' ' + t('väggdelar', 'wall sections')
          : tr(result?.plan.reasons[0] || t('Välj en fri väg', 'Choose a clear path'));
  }
  map.onclick = (e) => {
    const r = map.getBoundingClientRect();
    if (a.ends.length === 4) a.ends = [];
    a.ends.push(
      Math.max(0, Math.min(lot.width, Math.round(((e.clientX - r.left) * map.width) / r.width / 20) - 1)),
      Math.max(0, Math.min(lot.depth, Math.round(((e.clientY - r.top) * map.height) / r.height / 20) - 1)),
    );
    draw();
  };
  bend.oninput = draw;
  draw();
  m.body.append(
    box(
      map,
      field(t('Böjning', 'Curve'), bend),
      info,
      row(
        apply,
        btn(t('Rensa', 'Reset'), () => {
          a.ends = [];
          bend.value = '0';
          draw();
        }),
      ),
      muted(
        t(
          'Gångvägar och pris följer rutorna längs väggen. Sätt dörrar på raka delar.',
          'Paths and cost follow grid edges along the wall. Place doors on straight sections.',
        ),
      ),
    ),
  );
  if (rooms.length) {
    const code = (r: (typeof rooms)[number]) => [level, r.tiles[0].x, r.tiles[0].z, r.tiles.length].join('.');
    const chosen = s.journal?.arc.designs[lot.id]?.choice.study;
    const study = select(
      rooms.map((r) => [
        String(r.id),
        (code(r) === chosen ? '★ ' : '') +
          '#' +
          r.id +
          ' · ' +
          r.tiles.length +
          ' m² · ' +
          r.tiles[0].x +
          ',' +
          r.tiles[0].z,
      ]),
    );
    m.body.append(
      box(
        heading(t('Arbetsrum', 'Study')),
        muted(
          t(
            '20 % mer erfarenhet för studier och skapande här. Välj samma rum igen för att ta bort bonusen.',
            '20% extra study and creative experience here. Select again to remove.',
          ),
        ),
        study,
        btn(t('Välj arbetsrum', 'Set study'), () => {
          const r = api.manage({ kind: 'roomUse', room: +study.value, level });
          if (r.ok) m.close();
          else toast(tr(r.reason), 'error');
        }),
      ),
    );
  }
  const terrain = (tool: 'dig' | 'hatch' | 'raise' | 'lower' | 'flatten') => {
    const r = api.manage({ kind: 'landscape', tool, level, ends: a.ends });
    if (!r.ok) {
      info.textContent = tr(r.reason);
      toast(tr(r.reason), 'error');
      return;
    }
    if (tool === 'dig' || tool === 'hatch') api.view.setLevel?.(4);
    m.close();
  };
  m.body.append(
    box(
      heading(t('Höjd och källare', 'Height and cellar')),
      muted(
        t(
          'Markera två motsatta hörn på kartan. Ett steg är 30 cm och kostar $1 per ruta. Fyra steg ger ett halvplan.',
          'Pick opposite corners on the map. One 30 cm step costs $1 per tile. Four steps make a split level.',
        ),
      ),
      row(
        btn(t('Sänk', 'Lower'), () => terrain('lower')),
        btn(t('Höj', 'Raise'), () => terrain('raise')),
        btn(t('Plana ut', 'Flatten'), () => terrain('flatten')),
      ),
      ...(level === 0
        ? [
            muted(
              t(
                'Gräv under ett nåbart golv. Trappa $250 och $12.50 per ny ruta.',
                'Dig under a reachable floor. Stairs $250 and $12.50 per new tile.',
              ),
            ),
            btn(t('Gräv källare', 'Dig cellar'), () => terrain('dig')),
            ...(lot.basement
              ? [btn(t('Flytta källartrappan', 'Move cellar stairs'), () => terrain('hatch'))]
              : []),
          ]
        : []),
    ),
  );
  for (const o of Object.values(lot.objects))
    if (o.level === level && (o.defId === 'bed-single-pine' || o.foldedBed))
      m.body.append(
        btn(
          (o.foldedBed ? t('Fäll ut sängen', 'Unfold bed') : t('Fäll upp sängen', 'Fold bed')) +
            ' · ' +
            o.x +
            ',' +
            o.z,
          () => {
            const r = api.manage({ kind: 'fold', id: o.id });
            if (r.ok) m.close();
            else toast(tr(r.reason), 'error');
          },
        ),
      );
  const items = Object.values(lot.objects).filter(
    (o) => o.level === level && decorative(o.defId, api.content.objects[o.defId].category),
  );
  if (items.length) {
    const sel = select(
      items.map((o) => [o.id, tr(api.content.objects[o.defId].name) + ' ' + o.x + ',' + o.z]),
    );
    const edits = box();
    const edit = () => {
      const o = lot.objects[sel.value],
        d = o.trim;
      const dx = range(-45, 45, d?.dx),
        dz = range(-45, 45, d?.dz),
        lift = range(0, 120, d?.lift),
        size = range(60, 140, d?.size ?? 100),
        flip = check(t('Spegelvänd', 'Mirror'), !!d?.flip);
      const rug = o.defId.includes('rug'),
        pattern = (d?.pattern || '0'.repeat(36)).split('');
      const ink = h('input', { type: 'color', value: d?.ink || '#ffebbf' });
      const motif = h('div', {});
      motif.style.cssText =
        'display:grid;grid-template-columns:repeat(6,1fr);gap:2px;max-width:210px;margin:auto';
      if (rug) {
        const squares = pattern.map((_, i) => {
          const cell = h('button', { type: 'button', ariaLabel: String(i + 1) });
          cell.style.cssText = 'aspect-ratio:1;border:1px solid #783e2d;border-radius:4px';
          cell.onclick = () => {
            pattern[i] = pattern[i] === '0' ? '1' : '0';
            drawPattern();
          };
          motif.append(cell);
          return cell;
        });
        function drawPattern() {
          squares.forEach((e, i) => {
            e.style.background = pattern[i] === '0' ? '#9c5035' : ink.value;
            e.setAttribute('aria-pressed', String(pattern[i] === '1'));
          });
        }
        ink.oninput = drawPattern;
        drawPattern();
      }
      edits.replaceChildren(
        field('X · cm', dx),
        field('Z · cm', dz),
        field(t('Höjd · cm', 'Height · cm'), lift),
        field(t('Storlek · %', 'Size · %'), size),
        flip.view,
        btn(
          t('Anpassa', 'Apply'),
          () => {
            const r = api.manage({
              kind: 'adjust',
              id: o.id,
              dx: +dx.value,
              dz: +dz.value,
              lift: +lift.value,
              size: +size.value,
              flip: flip.el.checked,
              ...(rug ? { pattern: pattern.join(''), ink: ink.value } : {}),
            });
            if (r.ok) m.close();
            else toast(tr(r.reason), 'error');
          },
          'check',
          true,
        ),
      );
      if (rug) edits.prepend(field(t('Väv ett mönster', 'Weave a pattern'), ink), motif);
    };
    sel.onchange = edit;
    edit();
    m.body.append(box(heading(t('Dekorationer', 'Decorations')), sel, edits));
  }
}
