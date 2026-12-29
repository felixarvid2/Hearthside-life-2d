import { type Page, t, box, heading, line, btn, field, select, money, tr, tag, muted } from './kit';
import { client } from '../../life/square/design';
import { roomCode } from '../../life/cafe';
import { board } from './studio/board';
export const commissionPage: Page = {
  id: 'commission',
  icon: 'build',
  group: 'studio',
  title: () => t('Inredningsuppdrag', 'Interior commissions'),
  draw(b) {
    const data = client(b.s, b.api.content);
    if (!data)
      return box(
        muted(t('Besök en granne för att inreda.', 'Visit a neighbour to decorate.')),
        b.api.mode() === 'live' && btn(t('Välj kund', 'Choose client'), () => b.go('square', b.p.id, '0')),
      );
    const { lot, owner, rooms, items, child, budget, room } = data;
    const choices = rooms.filter((a) => !room || roomCode(a) === room);
    const target = select(choices.map((a) => [roomCode(a), roomCode(a) + ' · ' + a.tiles.length + ' m²']));
    const item = select(items.map((d) => [d.id, tr(d.name) + ' · ' + money(d.price)]));
    const rotation = select([0, 1, 2, 3].map((i) => [String(i), i * 90 + '°']));
    const point = line('–');
    let x = -1,
      z = -1;
    const plan = board(lot.width, lot.depth, (q) => {
      x = q.x;
      z = q.z;
      draw();
    });
    function draw() {
      const r = choices.find((a) => roomCode(a) === target.value);
      plan.clear();
      if (!r) return;
      plan.picture(b.api.content, lot, r.level);
      for (const a of r.tiles) plan.inset(a.x, a.z, 1, 1, '#43d2ba77');
      plan.lines();
      if (x >= 0) plan.ring(x, z, 1, 1, '#dd2626');
      point.textContent = x >= 0 ? x + ', ' + z : '–';
    }
    target.onchange = draw;
    draw();
    return box(
      heading(owner.name),
      line((child ? t('Barnrum', 'Children’s room') : t('Läshörna', 'Reading nook')) + ' · ' + money(budget)),
      muted(
        t(
          'Välj ett rum för dagen. Tryck på kartan och köp för kundens pengar. Visa sedan rummet i Livet vid torget.',
          'Pick one room today. Tap a tile and buy with client funds. Reveal it in Life on the square.',
        ),
      ),
      field(t('Rum', 'Room'), target),
      plan.el,
      point,
      field(t('Möbel', 'Furniture'), item),
      field(t('Vrid', 'Rotate'), rotation),
      btn(
        t('Köp åt kunden', 'Buy for client'),
        () =>
          b.run({
            kind: 'commission',
            x,
            z,
            item: item.value,
            rot: +rotation.value as 0 | 1 | 2 | 3,
            room: target.value,
          }),
        'build',
        true,
      ),
      b.api.mode() === 'live' && btn(t('Visa resultatet', 'Reveal'), () => b.go('square', b.p.id, '0')),
    );
  },
};
