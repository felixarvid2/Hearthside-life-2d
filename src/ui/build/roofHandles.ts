import type { GameAPI } from '../../game/api';
import type { Roof } from '../../core/types';
import { exteriorOf } from '../../content/exterior';
import { t } from '../book/text';
import { toast } from '../kit/components';

import { roofDraft } from '../../building/roofDraft';
export const editingRoof = new WeakSet<GameAPI>();
export function roofHandles(
  api: GameAPI,
  layer: HTMLElement,
  place: (el: HTMLElement, x: number, y: number, z: number) => boolean,
) {
  const host = document.createElement('div');
  host.className = 'bb-handles';
  layer.append(host);
  const buttons = new Map<string, HTMLButtonElement>();
  let drag: { roof: Roof; kind: 'pitch' | 'eaves'; x: number; y: number; id: number } | undefined;
  function clear() {
    if (drag) roofDraft.delete(drag.roof);
    drag = undefined;
  }
  function commit(roof: Roof, next: Roof) {
    if (next.pitch === roof.pitch && next.eaves === roof.eaves) return;
    const result = api.manage({ kind: 'roofEdit', id: roof.id, pitch: next.pitch, eaves: next.eaves || 0 });
    if (!result.ok) toast(result.reason, 'error');
  }
  function change(roof: Roof, kind: 'pitch' | 'eaves', delta: number) {
    const style = exteriorOf(api.content).roofStyles[roof.styleId];
    const [min, max] = kind === 'pitch' ? [style.pitchMin, style.pitchMax] : [0, 80];
    return { ...roof, [kind]: Math.min(max, Math.max(min, Math.round((roof[kind] || 0) + delta))) };
  }
  function make(roof: Roof, kind: 'pitch' | 'eaves') {
    const b = document.createElement('button');
    b.className = 'bb-handle';
    b.type = 'button';
    b.style.cssText =
      'font:bold 12px monospace;color:#4a2530;background:#ffe8b5;border:3px solid #783e2d;box-shadow:0 3px #442535;width:52px;height:44px;margin:-22px 0 0 -26px;border-radius:12px';
    b.title =
      kind === 'pitch'
        ? t('Dra uppåt för brantare tak', 'Drag up for a steeper roof')
        : t('Dra åt höger för längre takfot', 'Drag right to extend the eaves');
    b.onpointerdown = (e) => {
      if (drag || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      b.setPointerCapture(e.pointerId);
      drag = { roof, kind, x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    b.onpointermove = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      roofDraft.set(
        roof,
        change(roof, kind, kind === 'pitch' ? (drag.y - e.clientY) / 3 : (e.clientX - drag.x) / 1.5),
      );
      update();
    };
    b.onpointerup = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      e.stopPropagation();
      const next = roofDraft.get(roof);
      clear();
      if (next) commit(roof, next);
      update();
    };
    b.onlostpointercapture = b.onpointercancel = () => {
      if (drag?.roof === roof) {
        clear();
        update();
      }
    };
    b.onkeydown = (e) => {
      if (e.key === 'Escape') {
        clear();
        update();
        return;
      }
      if (!e.key.startsWith('Arrow')) return;
      e.preventDefault();
      e.stopPropagation();
      commit(
        roof,
        change(roof, kind, (['ArrowUp', 'ArrowRight'].includes(e.key) ? 1 : -1) * (e.shiftKey ? 5 : 1)),
      );
      update();
    };
    host.append(b);
    return b;
  }
  function update() {
    const s = api.state(),
      lot = s?.lots[s.activeLotId],
      level = api.view.level?.() || 0;
    const roofs =
      editingRoof.has(api) && api.mode() === 'build'
        ? Object.values(lot?.roofs || {}).filter((r) => r.level === level)
        : [];
    if (drag && !roofs.includes(drag.roof)) clear();
    const keep = new Set<string>();
    for (const roof of roofs) {
      const r = roofDraft.get(roof) || roof;
      const x = (r.x0 + r.x1) / 2,
        z = (r.z0 + r.z1) / 2,
        edge = (r.eaves || 0) / 100;
      const h =
        Math.min(r.x1 - r.x0 + edge * 2, r.z1 - r.z0 + edge * 2) * 0.5 * Math.tan((r.pitch * Math.PI) / 180);
      for (const kind of ['pitch', 'eaves'] as const) {
        if (kind === 'pitch' && r.styleId === 'flat') continue;
        const key = roof.id + kind;
        keep.add(key);
        let b = buttons.get(key);
        if (!b || b.dataset.values !== roof.pitch + ',' + roof.eaves) {
          b?.remove();
          b = make(roof, kind);
          buttons.set(key, b);
          b.dataset.values = roof.pitch + ',' + roof.eaves;
        }
        b.textContent = kind === 'pitch' ? '↕' + r.pitch + '°' : '↔' + (r.eaves || 0) + 'cm';
        b.setAttribute('aria-label', b.title + ' ' + b.textContent);
        const shown =
          kind === 'pitch'
            ? place(b, x, 2.1 + h, r.styleId === 'shed' ? r.z0 - edge : z)
            : place(b, r.x1 + edge, 2.1, r.z1 + edge);
        b.hidden = !shown && drag?.roof !== roof;
      }
    }
    for (const [key, b] of buttons)
      if (!keep.has(key)) {
        b.remove();
        buttons.delete(key);
      }
  }
  return {
    update,
    destroy() {
      clear();
      host.remove();
    },
  };
}
