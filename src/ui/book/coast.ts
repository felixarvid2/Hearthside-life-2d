import {
  type Book,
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
  dateTime,
  h,
  portrait,
} from './kit';
import { days, persons } from './kinship';
import { fare, rent, jetty, type CoastAction } from '../../life/coast';
import { captureHouse } from '../../life/studio/district';
import { miniature } from './studio/board';
import { encodePhoto } from './album';
import { householdPhotos } from '../../life/album';
import { currentWeather } from '../../sim/weather';
import { findSite, propose } from '../../life/studio/build';
import { avatar } from '../../../pixel/figures';
import { currentOutfit } from '../../characters/outfits';
import { schoolDayOn } from '../../sim/school';
import { shiftOn } from '../../sim/careers';

function snapshot(b: Book) {
  const { s, home } = b,
    l = s.lots[s.activeLotId],
    k = s.journal!.coast;
  const c = h('canvas'),
    g = c.getContext('2d')!;
  c.width = 560;
  c.height = 340;
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#78cdc9';
  g.fillRect(0, 0, 560, 340);
  for (let i = 0; i < 320; i++) {
    g.fillStyle = i % 2 ? '#9ae3d9' : '#62bbbc';
    g.fillRect((i * 137) % 560, (i * i * 7) % 340, 8 + (i % 17), 2);
  }
  const image = b.api.thumbnails.blueprint?.(captureHouse(l, b.api.content, l.name), 0, 0, true, false);
  if (image) {
    const z = Math.min(540 / image.width, 260 / image.height);
    g.drawImage(image, (560 - image.width * z) / 2, 4, image.width * z, image.height * z);
  }
  for (let i = 0; i < 9; i++) {
    g.fillStyle = i % 2 ? '#bd7747' : '#ce9157';
    g.fillRect(12, 245 + i * 10, 536, 9);
  }
  const family = Object.values(s.people)
    .filter(
      (p) =>
        (k.festival > b.now && k.owners.includes(p.householdId)) ||
        (p.householdId === home.id && p.location.kind === 'lot' && p.location.lotId === l.id),
    )
    .slice(0, 12);
  const width = Math.min(84, 520 / Math.max(1, family.length));
  family.forEach((p, i) => {
    const dy = p.lifeStage === 'child' ? 0.78 : p.lifeStage === 'toddler' ? 0.6 : 1;
    g.drawImage(
      avatar(p.appearance, currentOutfit(p), 0, false, false, false, '', p.lifeStage),
      Math.round(280 + (i - family.length / 2) * width),
      Math.round(311 - width * dy * 1.4),
      width * dy,
      width * dy * 1.4,
    );
  });
  return c;
}

export const coast: Page = {
  id: 'coast',
  group: 'homes',
  icon: 'sun',
  title: () => t('Skärgården', 'Archipelago'),
  draw(b) {
    const { s, home, p, now, day } = b,
      k = s.journal!.coast,
      trip = k.trips[home.id],
      own = k.owners.includes(home.id),
      lot = s.lots[s.activeLotId],
      db = b.api.content;
    const run = (action: CoastAction['action'], opts: Partial<CoastAction> = {}) =>
      b.run({ kind: 'coast', action, personId: p.id, ...opts });
    const out = box(heading(t('Lindö · Skärgården', 'Lindö · Archipelago'), 'sun'));
    if (!k.lots.length)
      return box(
        out,
        panel(
          muted(
            t(
              'Lägg till två stugor och en färjeförbindelse i din stad.',
              'Add two cottages and a ferry route to your town.',
            ),
          ),
          btn(t('Öppna färjelinjen', 'Open ferry route'), () => run('create'), 'map', true),
        ),
      );
    const islands = k.lots.map((id) => s.lots[id]);
    if (trip)
      out.append(
        panel(
          row(
            tag(s.lots[trip.lot].name),
            tag('−' + trip.paid),
            ...trip.people.map((id) => portrait(s.people[id])),
          ),
          muted(dateTime(trip.start) + ' → ' + dateTime(trip.back)),
          muted(
            t(
              'Stäng boken och starta klockan för automatisk avgång.',
              'Close the book and resume time for automatic departures.',
            ),
          ),
          trip.aboard
            ? btn(t('Ta en tidigare färja hem', 'Take an earlier ferry home'), () => run('return'))
            : btn(t('Avboka och få tillbaka pengarna', 'Cancel and refund'), () => run('cancel')),
        ),
      );
    if (k.lots.includes(lot.id)) {
      const fish = k.fish[home.id],
        bait = select(
          t('Mask|Fluga|Drag', 'Worm|Fly|Lure')
            .split('|')
            .map((x, i) => [String(i), x]),
        ),
        pal = persons(b.people.filter((x) => x !== p));
      out.append(
        panel(
          row(
            heading(lot.name, 'leaf'),
            tag(tr(currentWeather(s))),
            tag(t('Fisk ', 'Fish ') + (fish?.count || 0)),
          ),
          muted(
            t(
              'Mask på morgonen, fluga i regn, drag efter lunch.',
              'Worms at dawn, flies in rain, lures after lunch.',
            ),
          ),
          row(
            bait,
            pal,
            btn(t('Fiska · 3', 'Fish · 3'), () => run('fish', { choice: +bait.value, target: pal.value })),
          ),
          fish && fish.next > now && muted(t('Nästa tur ', 'Next catch ') + dateTime(fish.next)),
          row(
            btn(t('Släpp tillbaka', 'Release'), () => run('release')),
            btn(t('Grilla tillsammans', 'Grill together'), () => run('grill')),
          ),
        ),
      );
      if (own && lot.id === k.lots[0]) {
        const fixes = panel(heading(t('Besiktning', 'Inspection'), 'build'));
        k.repairs.forEach((score, i) =>
          fixes.append(
            row(
              tag(t('Tak|Fönster|Inredning', 'Roof|Windows|Interior').split('|')[i] + ' · ' + score + '/3'),
              ...(!score
                ? t('Återbruk · 40|Laga · 85|Byt · 160', 'Reuse · 40|Repair · 85|Replace · 160')
                    .split('|')
                    .map((txt, j) => btn(txt, () => run('repair', { choice: j + 1, target: String(i) })))
                : [tag('✓')]),
            ),
          ),
        );
        if (!lot.pools?.[k.pier])
          for (const size of [3, 5]) {
            const plan = jetty(db, size),
              at = findSite(s, db, plan),
              test = at && propose(s, db, plan, at);
            fixes.append(
              row(
                btn(
                  (size === 3 ? t('Badbrygga', 'Jetty') : t('Brygga och båthus', 'Jetty and boathouse')) +
                    ' · ' +
                    (test?.ok ? test.cost / 100 : '—'),
                  () => run('pier', { choice: size }),
                  'pool',
                ),
              ),
            );
          }
        out.append(fixes);
      }
      const photo = snapshot(b);
      photo.style.cssText = 'width:100%;max-width:560px;height:auto;image-rendering:pixelated';
      const old = householdPhotos(s).filter((x) => x.caption.startsWith('Lindö · ' + lot.name));
      out.append(
        panel(
          row(
            btn(t('Fira midsommar · 75', 'Celebrate midsummer · 75'), () => run('party'), 'sun'),
            btn(
              t('Ta om fotot', 'Retake photo'),
              () =>
                b.run({
                  kind: 'photo',
                  personId: p.id,
                  sourceId: 'now',
                  image: encodePhoto(photo),
                  caption: 'Lindö · ' + lot.name + ' · ' + dateTime(now),
                }),
              'camera',
            ),
          ),
          photo,
          ...old.map((x) =>
            h(
              'details',
              {},
              h('summary', { text: x.caption }),
              h('img', { attrs: { src: x.image, alt: x.caption, width: '100%' } }),
            ),
          ),
        ),
      );
    }
    if (!trip) {
      const pick = select(
        islands.map((l, i) => [
          String(i),
          l.name +
            ' · ' +
            (i ? 4 : 2) +
            ' ' +
            t('bäddar', 'beds') +
            ' · ' +
            rent(k, home.id, i) +
            '/' +
            t('natt', 'night'),
        ]),
      );
      const date = days(b, now % 1440 >= 1080 ? 1 : 0),
        dep = select([
          ['540', '09:00'],
          ['840', '14:00'],
          ['1080', '18:00'],
        ]),
        ret = select(
          [
            ['960', '16:00'],
            ['1200', '20:00'],
          ],
          '1200',
        ),
        nights = select(
          Array.from({ length: 8 }, (_, i) => [String(i), String(i)] as const),
          '1',
        );
      const bikes = check(t('Cykel · 8/person', 'Bike · 8/person')),
        sitter = check(t('Djurvakt · 15/dag', 'Pet sitter · 15/day'));
      const guests = b.people.map((m) => check(m.firstName, true)),
        summary = box();
      const opts = () => ({
        start: +date.value * 1440 + +dep.value,
        back: (+date.value + +nights.value) * 1440 + +ret.value,
        choice: +pick.value,
        bikes: bikes.el.checked,
        sitter: sitter.el.checked,
        people: b.people.filter((_, i) => guests[i].el.checked).map((m) => m.id),
      });
      const form = panel(
        heading(t('Tur och retur', 'Round trip'), 'map'),
        pick,
        grid(
          field(t('Resdag', 'Travel day'), date),
          field(t('Avgång', 'Departure'), dep),
          field(t('Nätter', 'Nights'), nights),
          field(t('Hemfärja', 'Return ferry'), ret),
        ),
        row(...guests.map((g) => g.view)),
        row(bikes.view, sitter.view),
        summary,
        btn(t('Boka och sök ledigt', 'Book and take leave'), () => run('reserve', opts()), 'check', true),
      );
      const update = () => {
        const x = opts();
        summary.replaceChildren(
          row(
            tag(
              t('Totalt ', 'Total ') +
                fare(x.people.length, +nights.value, x.bikes, x.sitter, rent(k, home.id, x.choice)),
            ),
            tag(dateTime(x.back)),
          ),
        );
        for (const id of x.people) {
          const m = s.people[id];
          for (let d = +date.value; d <= +date.value + +nights.value; d++) {
            const school = schoolDayOn(db, m, d),
              work = shiftOn(db, m, d);
            if (school && school.end > x.start && school.start < x.back)
              summary.append(muted(m.firstName + t(' · skola ', ' · school ') + dateTime(school.start)));
            if (work && work.start < x.back)
              summary.append(muted(m.firstName + t(' · semester ', ' · leave ') + dateTime(work.start)));
          }
        }
      };
      form.onchange = update;
      update();
      out.append(form);
    }
    const place = islands[0],
      shares = select(
        Object.values(s.households)
          .filter((x) => x.homeLotId && !k.owners.includes(x.id))
          .map((x) => [x.id, x.name]),
      );
    out.append(
      panel(
        heading(place.name, 'home'),
        miniature(b, captureHouse(place, db, place.name), false),
        muted(t('Drift · 30/dag fördelat på ägarna', 'Upkeep · 30/day shared between owners')),
        ...k.owners.map((id) => tag(s.households[id].name)),
        ...Object.values(k.trips)
          .filter((x) => x.lot === place.id)
          .map((x) => muted(dateTime(x.start) + ' → ' + dateTime(x.back))),
        k.busy > now && muted(t('Uthyrd till ', 'Rented until ') + dateTime(k.busy)),
        !k.owners.length &&
          btn(t('Köp torpet · 2200', 'Buy the cottage · 2200'), () => run('buy'), 'home', true),
        own &&
          row(
            shares,
            btn(t('Dela', 'Share'), () => run('share', { target: shares.value })),
            btn(t('Överlåt min andel', 'Transfer my share'), () => run('give', { target: shares.value })),
          ),
      ),
    );
    return out;
  },
};
