import {
  type Page,
  box,
  panel,
  btn,
  row,
  t,
  tr,
  heading,
  tag,
  select,
  field,
  muted,
  grid,
  check,
  h,
} from './kit';
import { captureHouse } from '../../life/studio/district';
import { clearance } from '../../life/atelier';
import { historyButtons, miniature } from './studio/board';
import { exteriorOf } from '../../content/exterior';
export const atelier: Page = {
  id: 'atelier',
  group: 'studio',
  icon: 'window',
  title: () => t('Fasad och nycklar', 'Façade and keys'),
  draw(b) {
    const { s, api } = b,
      l = s.lots[s.activeLotId],
      db = api.content;
    const out = box(
      row(
        heading(l.name, 'build'),
        btn(t('Ritningar', 'Plans'), () => b.go('plans')),
        btn(t('Familjeföretag', 'Family business'), () => b.go('shops')),
      ),
    );
    out.append(historyButtons(b));
    if (Object.keys(l.walls).length)
      out.append(miniature(b, captureHouse(l, db, l.name), true, l.levels - 1, true));
    for (const window of [true, false]) {
      const list = Object.values(l.openings).filter(
        (o) => (db.openings[o.defId]?.kind === 'window') === window,
      );
      if (!list.length) continue;
      const obj = select(
        list.map((o) => {
          const [level, dir, x, z] = o.wallId.split(':');
          return [
            o.id,
            tr(db.openings[o.defId].name) + ' · ' + t('Plan ', 'Floor ') + (+level + 1) + ' · ' + x + ',' + z,
          ];
        }),
      );
      const edit = box();
      const draw = () => {
        const o = l.openings[obj.value];
        const guest = select(
          [
            ['', t('Ingen extranyckel', 'No spare key')],
            ...Object.values(s.people)
              .filter((x) => x.householdId !== b.home.id)
              .map((x) => [x.id, x.firstName + ' ' + x.lastName] as const),
          ],
          o.guestKey,
        );
        const options = window
          ? t(
              'Original|Smalt · högt|Brett · lågt|Butiksmarkis',
              'Default|Narrow · high|Wide · low|Shop awning',
            )
          : t(
              'Öppet för alla|Familj och gäster|Endast familj|Familj och personal',
              'Everyone|Family and guests|Family only|Family and staff',
            );
        const style = select(
          options.split('|').map((x, i) => [String(i), x]),
          String((window ? o.trim : o.access) ?? 0),
        );
        edit.replaceChildren(
          row(
            style,
            ...(window ? [] : [guest]),
            btn(
              t('Spara', 'Save'),
              () =>
                b.run({
                  kind: 'detail',
                  part: window ? 'window' : 'key',
                  id: o.id,
                  n: +style.value,
                  guest: window ? '' : guest.value,
                }),
              'check',
            ),
          ),
        );
      };
      obj.onchange = draw;
      draw();
      out.append(
        panel(
          heading(
            window
              ? t('Fönster och markiser', 'Windows and awnings')
              : t('Entréer och extranycklar', 'Doors and spare keys'),
            window ? 'window' : 'key',
          ),
          obj,
          edit,
        ),
      );
    }
    for (const r of Object.values(l.roofs || {})) {
      const def = exteriorOf(db).roofStyles[r.styleId];
      if (!def || def.pitchMax === def.pitchMin) continue;
      const angle = h('input', {
          type: 'range',
          value: String(r.pitch),
          attrs: { min: def.pitchMin, max: def.pitchMax, step: 1 },
        }),
        dormer = check(t('Takkupa', 'Dormer'), r.dormer);
      const attic=check(t('Begränsa gångytan','Limit headroom'),r.attic)
      const width=h('input',{type:'range',attrs:{min:1,max:6},value:String(r.dormerWidth||2)})
      const label = tag('');
      const update = () =>
        (label.textContent =
          angle.value +
          '° · ' +
          clearance({ ...r,dormerWidth:+width.value,pitch: +angle.value, dormer: dormer.el.checked }) +
          ' m² ' +
          t('med 1,8 m höjd', 'at 1.8 m height'));
      width.oninput=angle.oninput = dormer.el.onchange = update;
      update();
      out.append(
        panel(
          heading(t('Vind', 'Attic') + ' · ' + (r.level + 1), 'roof'),
          row(angle, label),row(field(t('Kupans bredd','Dormer width'),width),r.level>0&&attic.view),
          row(
            dormer.view,
            btn(t('Ändra tak', 'Set roof'), () =>
              b.run({ kind: 'detail', part: 'roof', id: r.id, n: +angle.value, dormer: dormer.el.checked,width:+width.value,attic:attic.el.checked }),
            ),
          ),
        ),
      );
    }
    return out;
  },
};
