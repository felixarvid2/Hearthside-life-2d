import {flatten,along,type Point} from '../../../world/free/math';
import {staircase,stepCount} from '../../../world/free/steps';
import {shapes} from '../../../world/free/pose';
import type { ContentDB } from '../../../content/types';
import type { FinishRef, Lot } from '../../../core/types';
import { parseTileKey } from '../../../core/ids';
import { rotatedSize } from '../../../core/geometry';
import {segment} from '../../../world/chamfer'
import { type Blueprint, type XY, edge, levels, holes, key } from '../../../life/studio/model';
import { type Book, btn, h, row, small, t, tag } from '../kit';
import './studio.css';

export function miniature(b: Book, a: Blueprint, withControls = true, first = 0, covered = false) {
  let angle = 0,
    level = Math.min(first, levels(a) - 1),
    roof = covered,
    night = false;
  const skip = holes(b.api.content, a);
  const clean = skip.size ? { ...a, cells: a.cells.filter((t) => !skip.has(key(t))) } : a;
  const frame = h('div', { class: 'hb-mini' });
  const draw = () => {
    const view = b.api.thumbnails.blueprint?.(clean, level, angle, roof, night);
    if (view) {
      view.setAttribute('role', 'img');
      view.setAttribute('aria-label', a.name + ' · ' + a.width + ' × ' + a.depth);
      frame.replaceChildren(view);
    }
    if (!withControls) return;
    const tools = row(
      small(t('Rotera vyn åt vänster', 'Rotate view left'), 'rotateLeft', () => {
        angle = (angle + 3) % 4;
        draw();
      }),
    );
    if (levels(a) > 1)
      tools.append(
        btn(
          t('Plan ', 'Floor ') + (level + 1),
          () => {
            level = (level + 1) % levels(a);
            draw();
          },
          'build',
        ),
      );
    if (a.roofs?.length)
      tools.append(
        small(t('Visa eller dölj tak', 'Toggle roof'), 'home', () => {
          roof = !roof;
          if (roof) level = Math.max(...a.roofs!.map((r) => r.level));
          draw();
        }),
      );
    if (a.cells.some((c) => c.patio) || a.objects.some((o) => o.defId.includes('lamp')))
      tools.append(
        small(t('Växla dag och kväll', 'Toggle day and evening'), night ? 'sun' : 'moon', () => {
          night = !night;
          draw();
        }),
      );
    tools.append(
      small(t('Rotera vyn åt höger', 'Rotate view right'), 'rotateRight', () => {
        angle = (angle + 1) % 4;
        draw();
      }),
    );
    frame.append(tools);
  };
  draw();
  return frame;
}
export function historyButtons(b: Book) {
  const undo = btn(
    t('Ångra', 'Undo'),
    () => {
      const name = b.api.undo();
      b.refresh();
      if (name) b.message(t('Ångrat · ', 'Undone · ') + name);
    },
    'undo',
  );
  const redo = btn(
    t('Gör om', 'Redo'),
    () => {
      const name = b.api.redo();
      b.refresh();
      if (name) b.message(t('Återställt · ', 'Restored · ') + name);
    },
    'redo',
  );
  undo.disabled = !b.api.canUndo();
  redo.disabled = !b.api.canRedo();
  return row(undo, redo);
}
export const cellColor = (db: ContentDB, f?: FinishRef) =>
  f?.tint ||
  (f && db.floorDesigns[f.designId]?.palettes.find((q) => q.id === f.paletteId)?.colors[0]) ||
  '#fff3cf';
export function board(
  width: number,
  depth: number,
  click?: (p: XY) => void,
  label = t('Tomtkarta', 'Lot map'),
) {
  const unit = Math.max(16, Math.floor(864 / Math.max(width, depth)));
  const el = h('canvas', {
    class: 'hb-board',
    attrs: { width: unit * width, height: unit * depth },
    ariaLabel: label,
    role: 'img',
  });
  const g = el.getContext('2d')!;
  g.scale(unit, unit);
  g.imageSmoothingEnabled = false;
  const inset = (x: number, z: number, w: number, d: number, c: string, pad = 0) => {
    g.fillStyle = c;
    g.fillRect(x + pad, z + pad, w - 2 * pad, d - 2 * pad);
  };
  const path = (x: number, z: number, x1: number, z1: number, c: string, stroke = 0.13) => {
    g.beginPath();
    g.moveTo(x, z);
    g.lineTo(x1, z1);
    g.strokeStyle = c;
    g.lineWidth = stroke;
    g.stroke();
  };
  const ring = (x: number, z: number, w: number, d: number, c: string) => {
    g.strokeStyle = c;
    g.lineWidth = 0.14;
    g.strokeRect(x + 0.07, z + 0.07, w - 0.14, d - 0.14);
  };
  const clear = () => {
    for (let i = 0; i < width; i++)
      for (let j = 0; j < depth; j++) inset(i, j, 1, 1, (i + j) % 2 ? '#b8d574' : '#c3dc82');
  };
  const lines = () => {
    for (let i = 1; i < width; i++) path(i, 0, i, depth, '#553c2940', 1 / unit);
    for (let i = 1; i < depth; i++) path(0, i, width, i, '#553c2940', 1 / unit);
  };
  function picture(db: ContentDB, plan: Blueprint | Lot, level = 0, at: XY = { x: 0, z: 0 }) {
    g.save();
    g.translate(at.x, at.z);
    const open = new Map<string, string>();
    if ('cells' in plan) {
      for (const q of plan.cells)
        if (q.level === level && q.finish) inset(q.x, q.z, 1, 1, cellColor(db, q.finish));
      for (const a of plan.openings) open.set(edge(a), a.defId);
    } else {
      for (const [k, f] of Object.entries(plan.floors)) {
        const q = parseTileKey(k);
        if (q.level === level) inset(q.x, q.z, 1, 1, cellColor(db, f));
      }
      for (const a of Object.values(plan.openings)) open.set(a.wallId, a.defId);
      if (!level) {
        const { x, z } = plan.entry;
        inset(x, z, 1, 1, '#fff6b0');
        path(x + 0.5, z + 1, x + 0.5, z + 0.18, '#407163', 0.2);
        path(x + 0.1, z + 0.7, x + 0.5, z + 0.14, '#407163');
        path(x + 0.5, z + 0.14, x + 0.9, z + 0.7, '#407163');
      }
    }
    if (!level)
      for (const p of Object.values(plan.pools ?? {})) {
        inset(p.x0, p.z0, p.x1 - p.x0 + 1, p.z1 - p.z0 + 1, '#227787');
        inset(
          p.x0,
          p.z0,
          p.x1 - p.x0 + 1,
          p.z1 - p.z0 + 1,
          p.styleId === 'lagoon-tile' ? '#50c0ac' : '#52c9cf',
          0.12,
        );
        for (const l of p.ladders) {
          const x = l.x + 0.5 + Number(l.side === 'e') * 0.5 - Number(l.side === 'w') * 0.5;
          const z = l.z + 0.5 + Number(l.side === 's') * 0.5 - Number(l.side === 'n') * 0.5;
          ring(x - 0.38, z - 0.38, 0.76, 0.76, '#fff6ca');
        }
      }
    const fill=(loops:Point[][],ink:string,border?:string)=>{
      g.beginPath();
      for(const ring of loops){ring.forEach((v,i)=>i?g.lineTo(v.x,v.z):g.moveTo(v.x,v.z));g.closePath()}
      g.fillStyle=ink;g.fill('evenodd');
      if(border){g.lineWidth=.075;g.strokeStyle=border;g.stroke()}
    };
    for(const q of plan.patches??[])if(q.level===level&&q.finish)fill(q.rings,cellColor(db,q.finish));
    const stair=(run:import('../../../core/types').Steps,rise:number)=>{
      const s=staircase(run);
      fill([s.shape],run.style==='stone'?'#9b9091':'#edb573','#673930');
      const n=run.style==='ramp'?1:stepCount(rise);
      for(let j=1;j<n;j++){
        const a=s.vertex(j/n,-1),b=s.vertex(j/n,1);
        path(a.x,a.z,b.x,b.z,'#7c4833',.055);
      }
      path(run.from.x,run.from.z,run.to.x,run.to.z,'#fff6c4',.095);
    };
    for(const a of plan.platforms??[])if(a.level===level){
      fill(a.rings,cellColor(db,a.finish),'#8f5441');
      for(const s of a.stairs)stair(s,a.height);
    }
    for(const a of plan.flights??[])if(a.level===level||a.level+1===level)stair(a,3);
    for (const o of Object.values(plan.objects)) {
      const def = db.objects[o.defId];
      if (o.level !== level || !def) continue;
      const { w, d } = rotatedSize(def.footprint, o.rot);
      const color =
        o.dyes?.body ??
        def.finishes[0]?.swatches.find((s) => s.id === o.finishes[def.finishes[0]!.id])?.color ??
        '#cc905e';
      if(o.pose||o.trim){for(const poly of shapes(o,def))fill([poly],color,'#76503b');continue;}
      inset(o.x, o.z, w, d, '#76503b', 0.09);
      inset(o.x, o.z, w, d, color, 0.18);
      if (def.layer === 'floor') inset(o.x, o.z, w, 0.38, '#ffffff97', 0.15);
    }
    for (const w of Object.values(plan.walls)) {
      if (w.level !== level) continue;
      const dx = Number(w.dir === 'h'),
        dz = 1 - dx;
      const op = open.get(edge(w));
      const [a,b]=segment(w);path(a[0],a[1],b[0],b[1],'#693e33',0.19);
      if (op)
        path(
          w.x + dx * 0.09,
          w.z + dz * 0.09,
          w.x + dx * 0.91,
          w.z + dz * 0.91,
          db.openings[op]?.kind === 'door' ? '#ffcc39' : '#60d1dd',
          0.22,
        );
    }
    for(const w of Object.values(plan.strokes??{})){
      if(w.level!==level)continue;
      const line=flatten(w.points);
      for(const {a,b} of line)path(a.x,a.z,b.x,b.z,'#693e33',.19);
      for(const o of w.insets)for(const e of line){
        const from=Math.max(e.start,o.at-o.width/2),to=Math.min(e.end,o.at+o.width/2);if(from>=to)continue;
        const a=along(line,from).p,b=along(line,to).p;
        path(a.x,a.z,b.x,b.z,db.openings[o.defId]?.kind==='door'?'#ffcc39':'#60d1dd',.22);
      }
    }
    for (const f of Object.values(plan.fences ?? {})) {
      if (f.level !== level) continue;
      path(f.x, f.z, f.x + Number(f.dir === 'h'), f.z + Number(f.dir === 'v'), '#467375', 0.2);
    }
    g.restore();
  }
  if (click) {
    el.style.cursor = 'crosshair';
    el.addEventListener('click', (e) => {
      const r = el.getBoundingClientRect();
      const p = {
        x: Math.floor((width * (e.clientX - r.left)) / r.width),
        z: Math.floor((depth * (e.clientY - r.top)) / r.height),
      };
      if (p.x >= 0 && p.x < width && p.z >= 0 && p.z < depth) click(p);
    });
  }
  return { el, clear, lines, inset, ring, path, picture, g };
}
