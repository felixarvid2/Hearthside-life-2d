import type { View } from '../../life/square/model';
import { companion } from '../../sim/animals/body';
import { trick } from '../../life/agility';
import { type Book, panel, h, tag, btn, row, field, select, t, tr, muted } from './kit';

export function board(b: Book, v: View) {
  const { s } = b;
  const all = h('div', { class: 'sq-agility' });
  for (const [i, pet] of (s.journal?.years[b.home.id]?.pets || []).entries()) {
    const get = (name: string) => v.actions.find((a) => a.key === name + i);
    const run = (key: string, value = '') =>
      b.run({ kind: 'square', step: 18, key: key + i, personId: b.p.id, value });
    const a = companion(s, b.home.id, i),
      course = a?.course;
    const follow = () => {
      b.close();
      b.api.view.focusPerson(course?.host ?? b.p.id);
    };
    const available = get('obstacle')?.options ?? [],
      ids = course?.stops ?? get('removeObstacle')?.options?.map(([id]) => id) ?? [];
    const places = Object.values(s.lots);
    const heading = row(
      tag(pet.name),
      tag((course ? course.i + '/' : '') + ids.length + ' ' + t('hinder', 'obstacles')),
    );
    const stops = panel(heading);
    const stage = (id: string) => {
      const lot = places.find((l) => l.objects[id]);
      const o = lot?.objects[id];
      if (!lot || !o) return muted('—');
      const name = tr(b.api.content.objects[o.defId].name);
      const act = [t('Sitt', 'Sit'), t('Hoppa', 'Jump'), t('Slalom', 'Weave')][trick(o)];
      return h(
        'div',
        { class: 'sq-obstacle' },
        h('img', { attrs: { src: b.api.thumbnails.furniture(o.defId), alt: '' } }),
        h(
          'div',
          {},
          h('b', { text: act + ' · ' + name }),
          h('small', { text: lot.name + ' · ' + o.x + ',' + o.z }),
        ),
      );
    };
    for (const [index, id] of ids.entries()) {
      const line = h(
        'div',
        { class: 'sq-stage' + (course?.i === index ? ' next' : '') },
        h('b', { text: course && course.i > index ? '✓' : String(index + 1) }),
        stage(id),
      );
      if (!course) {
        const up = btn('↑', () => run('earlierObstacle', id));
        up.disabled = index === 0;
        up.setAttribute('aria-label', t('Flytta upp hinder ', 'Move obstacle up ') + (index + 1));
        const remove = btn('×', () => run('removeObstacle', id));
        remove.setAttribute('aria-label', t('Ta bort hinder ', 'Remove obstacle ') + (index + 1));
        line.append(up, remove);
      }
      stops.append(line);
    }
    if (course) {
      const abort = btn(t('Avbryt och gå hem', 'Cancel and go home'), () => run('endRound'));
      abort.disabled = !!course.cancelled;
      stops.append(row(btn(t('Följ', 'Follow'), follow, 'camera'), abort));
    } else {
      const offer = places.filter((l) => available.some((q) => l.objects[q[0]]));
      if (offer.length) {
        const site = select(
          offer.map((l) => [l.id, l.name]),
          offer.find((l) => l.objects[ids.at(-1) ?? ''])?.id ?? v.lot.id,
        );
        const choose = h('div', { class: 'sq-stage-picker' });
        const redraw = () => {
          const list = available.map(([id]) => s.lots[site.value]?.objects[id]).filter(Boolean);
          const control = select(
            list.map((o) => [o.id, tr(b.api.content.objects[o.defId].name) + ' · ' + o.x + ',' + o.z]),
          );
          const example = h('div', {});
          const show = () => example.replaceChildren(stage(control.value));
          control.onchange = show;
          show();
          choose.replaceChildren(
            control,
            example,
            btn(t('Lägg till hinder', 'Add obstacle'), () => run('obstacle', control.value)),
          );
        };
        site.onchange = redraw;
        redraw();
        stops.append(field(t('Plats', 'Place'), site), choose);
      }
      const race = btn(
        t('Starta banan', 'Start course'),
        () => {
          if (run('agility')) follow();
        },
        'play',
        true,
      );
      race.disabled = !get('agility') || !!get('agility')?.why;
      if (ids.length < 2) stops.append(muted(t('Välj minst två hinder.', 'Pick at least two obstacles.')));
      const why=get('agility')?.why
      if(why==='♥')stops.append(muted(t('Ge djuret omvårdnad först.','Care for your animal first.')))
      if(why==='…')stops.append(muted(t('Tränaren och djuret måste vara lediga på samma tomt.','The handler and pet must be free on the same lot.')))
      stops.append(race);
    }
    all.append(stops);
  }
  return all;
}
