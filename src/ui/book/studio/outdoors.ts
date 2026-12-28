import type { Page } from '../kit';
import { btn, box, heading, line, muted, panel, row, t, tag, tr } from '../kit';
import { pad } from './plans';
import { historyButtons } from './board';

export const outdoors: Page = {
  id: 'outdoors',
  icon: 'sun',
  group: 'studio',
  title: () => t('Uterum', 'Outdoor living'),
  draw(b) {
    const lot = b.s.lots[b.s.activeLotId]!,
      pools = Object.values(lot.pools ?? {}).reverse();
    const swim = panel(heading(b.p.firstName + ' · ' + lot.name, 'sun'));
    if (!pools.length)
      swim.append(
        muted(t('Rita en pool och bygg den här för att simma.', 'Draw and build a pool here to swim.')),
      );
    for (const p of pools) {
      const choices = b.api.options(b.p.id, { kind: 'floor', tile: { x: p.x0, z: p.z0 }, level: 0 });
      const buttons = row(
        tag(
          t('Pool ', 'Pool ') +
            (pools.length - pools.indexOf(p)) +
            ' · ' +
            (p.x1 - p.x0 + 1) +
            ' × ' +
            (p.z1 - p.z0 + 1),
        ),
      );
      for (const id of ['swimInPool', 'relaxInPool']) {
        const opt = choices.find((o) => o.interactionId === id);
        if (!opt) continue;
        const item = btn(
          id === 'swimInPool' ? t('Simma', 'Swim') : t('Flyt', 'Float'),
          () => {
            if (b.result(b.api.queue(b.p.id, opt), undefined, false)) {
              b.api.select(b.p.id);
              b.close();
            }
          },
          'sun',
          id === 'swimInPool',
        );
        item.disabled = !opt.enabled;
        if (opt.reason) item.title = tr(opt.reason);
        buttons.append(item);
      }
      const play = choices.find((o) => o.interactionId === 'swimInPool');
      if (!play?.enabled)
        buttons.append(
          muted(
            play?.reason
              ? tr(play.reason)
              : t('Välj någon som kan simma här.', 'Choose someone who can swim here.'),
          ),
        );
      swim.append(buttons);
    }
    return box(
      (b.api.canUndo() || b.api.canRedo()) && historyButtons(b),
      swim,
      row(btn(t('Sparade hus och uteplatser', 'Saved houses and patios'), () => b.go('plans'), 'book')),
      muted(
        t(
          'Samma ritbord som i Planritningar. Bygg uteplatsen för sig eller rita vidare på ditt hus.',
          'The same drawing grid as Floor plans. Build the patio separately or add it to your house.',
        ),
      ),
      pad(b, undefined, true),
    );
  },
};
