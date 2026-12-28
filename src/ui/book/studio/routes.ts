import type { Book } from '../kit';
import { btn, box, h, line, muted, row, tag, t, tr } from '../kit';
import type { Blueprint, XY } from '../../../life/studio/model';
import type { Lot, TilePos } from '../../../core/types';
import { levels } from '../../../life/studio/model';
import { routeTo, walkPreview } from '../../../life/studio/storeys';
import { board } from './board';

/** A player can choose the destination on any floor. Use a staged, empty lot when no site is chosen yet. */
export function routes(b: Book, a: Blueprint, building?: { lot: Lot; at: XY }) {
  const wrap = h(
    'details',
    { class: 'hb-routes' },
    h('summary', { text: t('Prova gångvägar', 'Check walking routes') }),
  );
  const content = box();
  wrap.append(content);
  let goal: TilePos | undefined;
  let level = levels(a) - 1;
  function show() {
    const db = b.api.content;
    const check = building ? null : walkPreview(b.s, db, a);
    if (check && !check.ok) {
      content.replaceChildren(muted(tr(check.reason)));
      return;
    }
    const lot = building?.lot ?? (check?.ok ? check.lot : undefined);
    if (!lot) return;
    const at = building?.at ?? { x: 2, z: 2 };
    if (!goal) {
      const tiles = a.cells
        .filter((t) => t.level === level)
        .sort((a, b) => Number(!!b.balcony) - Number(!!a.balcony));
      for (const t of tiles.slice(0, 40)) {
        const tile = { x: t.x + at.x, z: t.z + at.z, level };
        if (routeTo(lot, db, tile)) {
          goal = tile;
          break;
        }
      }
    }
    const route = goal && routeTo(lot, db, goal);
    const step = row();
    const map = board(
      lot.width,
      lot.depth,
      (p) => {
        goal = { ...p, level };
        show();
      },
      t('Gångväg', 'Walking route'),
    );
    for (let i = 0; i < lot.levels; i++)
      step.append(
        btn(
          t('Plan ', 'Floor ') + (i + 1),
          () => {
            level = i;
            show();
          },
          undefined,
          level === i,
        ),
      );
    map.clear();
    map.picture(db, lot, level);
    map.lines();
    if (route) {
      for (let i = 0; i < route.length; i++) {
        const p = route[i]!,
          prev = route[i - 1];
        if (p.level !== level) continue;
        if (prev && prev.level === level) {
          map.path(prev.x + 0.5, prev.z + 0.5, p.x + 0.5, p.z + 0.5, '#fff5b9', 0.44);
          map.path(prev.x + 0.5, prev.z + 0.5, p.x + 0.5, p.z + 0.5, '#195570', 0.23);
        }
        map.inset(p.x, p.z, 1, 1, '#186171', 0.28);
        if (prev?.level !== level || route[i + 1]?.level !== level) map.ring(p.x, p.z, 1, 1, '#135067');
      }
    }
    if (goal?.level === level) map.ring(goal.x, goal.z, 1, 1, route ? '#194c3c' : '#ac2517');
    content.replaceChildren(
      muted(
        building
          ? t(
              'Från grinden på den valda tomten. Tryck på ett mål.',
              'From the gate on this lot. Tap a destination.',
            )
          : t(
              'På en tom provtomt. Tryck på en ruta och byt plan för att följa vägen.',
              'On an empty test site. Tap a tile, then switch storeys to follow the route.',
            ),
      ),
      step,
      map.el,
      route
        ? row(
            tag(t('Nåbar', 'Reachable')),
            tag(route.length - 1 + t(' steg', ' steps')),
            tag(t('Mål på plan ', 'Target on floor ') + (goal!.level + 1)),
          )
        : line(
            t(
              'Ingen gångväg. Pröva en fri ruta eller ändra ritningen.',
              'No route. Try a free tile or edit the plan.',
            ),
          ),
    );
  }
  wrap.ontoggle = () => {
    if (wrap.open) show();
  };
  return wrap;
}
