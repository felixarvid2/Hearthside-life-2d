import { formatClock } from '../../core/clock';
import { showHours } from '../../world/city/calendar';
import { type Book, h, field, box, strong, muted, row, tag, t, icon, select } from './kit';
import type { View } from '../../life/square/model';
import { type Round, type Edition, jury, themes } from '../../life/square/festival';
import { programme, subject, liveNow } from '../../world/city/calendar';
import './paper.css';

function results(scores: Round[], active: string) {
  const table = h('ol', { class: 'show-board' });
  for (const [i, s] of scores.entries()) {
    const item = h('li', {}, strong(String(i + 1)), h('span', { text: s.name }), strong(s.score + '/100'));
    if (s.id === active) item.classList.add('identified');
    table.append(item);
  }
  return table;
}
export function localPaper(b: Book, v: View) {
  const { x, s, p, u, land, day } = v;
  const en = t('sv', 'en') === 'en' ? 1 : 0;
  const { theme, venue } = programme(s, day);
  const lead = box();
  const dayName = (d: number) => t('Dag ', 'Day ') + (d + 1);
  const past = x.editions || [];
  const issues: Edition[] = past.slice().reverse();
  if (!issues.length || issues[0].day !== day) issues.unshift({ day, headlines: [], venue: venue?.name });
  for (let i = 1; i <= 7; i++) {
    const k = day - i,
      edition = v.town.t['edition' + (k % 7)];
    if (k < 0 || !edition?.startsWith('D' + (k + 1) + ' · ') || issues.some((q) => q.day === k)) continue;
    issues.push({ day: k, headlines: [edition] });
  }
  const archive = h('details', { class: 'town-archive' });
  const summaries = select(
    issues.map((a) => [String(a.day), dayName(a.day) + ' · ' + subject(a.day)[en]] as const),
  );
  const news = box();
  const refresh = () => {
    const page = issues.find((z) => z.day === Number(summaries.value)) || issues[0];
    const theme = subject(page.day);
    news.replaceChildren(strong(theme[en] + ' · ' + (page.venue || dayName(page.day))));
    if (page.podium?.length)
      news.append(muted(t('Gårdagens prispall', 'Yesterday’s podium')), results(page.podium, p.id));
    if (page.headlines.length) for (const hline of page.headlines) news.append(h('p', { text: hline }));
    else news.append(muted(t('I dag möts vi på festivalen.', 'The festival runs today.')));
  };
  summaries.onchange = refresh;
  refresh();
  archive.append(
    h('summary', {}, icon('letter', 18), strong(t('Lokaltidning och arkiv', 'Local news and archive'))),
    field(t('Utgåva', 'Edition'), summaries),
    news,
  );
  if (b.target === 'press') archive.open = true;
  const { opening, closing } = showHours(day);
  const bill = h(
    'section',
    { class: 'show-bill' },
    row(icon('star', 18), strong(dayName(day) + ' · ' + formatClock(opening) + ' – ' + formatClock(closing))),
    h('h3', { text: theme[en] }),
    row(icon('pin', 17), strong(venue?.name || '–')),
    muted(t(theme[5], theme[6])),
  );
  bill.style.setProperty('--swatch', theme[7]);
  bill.style.setProperty('--ribbon', theme[8]);
  lead.append(bill);
  const next = h(
    'details',
    { class: 'town-archive' },
    h('summary', {}, icon('clock', 18), strong(t('Kommande festivaler', 'Upcoming festivals'))),
  );
  for (let i = 1; i <= 7; i++) {
    const a = programme(s, day + i);
    next.append(h('p', {}, strong(dayName(day + i) + ' · ' + a.theme[en]), muted(a.venue?.name || '')));
  }
  lead.append(
    row(
      tag(
        'FM · ' +
          ({
            Nyheter: t('Nyheter', 'Local news'),
            Kultur: t('Kultur', 'Culture'),
            Folk: t('Folkmusik', 'Folk'),
          }[land.t.radio || 'Folk'] || land.t.radio),
      ),
      tag('$75 · $40 · $15'),
    ),
  );
  if (u.n.tips === day + 1)
    lead.append(strong(t('Juryn gillar ', 'The jury favours ') + themes[jury(day)][en].toLowerCase()));
  else lead.append(muted(t('Lyssna på lokalradion för juryns tips.', 'Tune in to hear the jury’s tip.')));
  const podium = x.contestants?.filter((q) => Math.floor(q.registered / 1440) === day);
  if (podium?.length)
    lead.append(
      strong(liveNow(s) ? t('Ställning just nu', 'Current standings') : t('Slutresultat', 'Final standings')),
      results(podium, p.id),
    );
  lead.append(archive, next);
  return lead;
}
