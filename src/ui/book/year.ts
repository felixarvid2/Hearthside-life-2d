import {
  type Book,
  type Page,
  box,
  panel,
  btn,
  row,
  t,
  heading,
  line,
  tag,
  h,
  select,
  field,
  muted,
  portrait,
  grid,
} from './kit';
import { coats, type YearAction } from '../../life/year';
import { seasonDays } from '../../core/season';
import { commitmentOf } from '../../sim/relationships';
import { seasonFor } from '../../core/season';
const run = (b: Book, action: YearAction['action'], choice = 0, value = '', index = 0) =>
  b.run({ kind: 'year', personId: b.p.id, action, choice, value, index });
export const pets: Page = {
  id: 'pets',
  group: 'family',
  title: () => t('Husdjur', 'Pets'),
  icon: 'heart',
  draw(b) {
    const y = b.s.journal!.years[b.home.id],
      name = h('input', { class: 'text-input', attrs: { maxlength: '24', placeholder: t('Namn', 'Name') } });
    const kind = select([
      ['0', t('Katt', 'Cat')],
      ['1', t('Hund', 'Dog')],
    ]);
    const trait = select([
      ['0', t('Lugn', 'Calm')],
      ['2', t('Lekfull', 'Playful')],
    ]);
    let coat = 0;
    const colors = row(
      ...coats.map((c, i) => {
        const button = btn(i === 0 ? '✓' : '', () => {
          coat = i;
          Array.from(colors.children).forEach((el, k) => (el.textContent = k === i ? '✓' : ''));
        });
        button.style.background = c;
        button.style.minWidth = '40px';
        button.setAttribute('aria-label', t('Päls ', 'Coat ') + (i + 1));
        return button;
      }),
    );
    return box(
      ...(y?.pets ?? []).map((pet, index) =>
        panel(
          row(
            heading(pet.name),
            tag(pet.species === 'dog' ? t('Hund', 'Dog') : t('Katt', 'Cat')),
            tag(
              b.day - pet.day < 4
                ? t('Unge', 'Young')
                : b.day - pet.day > 56
                  ? t('Äldre', 'Senior')
                  : t('Vuxen', 'Adult'),
            ),
          ),
          line(
            '♥ ' +
              pet.bond +
              ' · ' +
              t('Hälsa ', 'Health ') +
              pet.health +
              ' · ' +
              t('Trick ', 'Tricks ') +
              pet.skill +
              '/10',
          ),
          pet.last > b.now
            ? muted(t('Vilar i ', 'Resting for ') + Math.ceil(pet.last - b.now) + ' min')
            : row(
                ...(['play', 'walk', 'train', 'vet'] as const).map((a, i) =>
                  btn(
                    [
                      t('Lek', 'Play'),
                      t('Promenera', 'Walk'),
                      t('Träna', 'Train'),
                      t('Veterinär · 25', 'Vet · 25'),
                    ][i],
                    () => run(b, a, 0, '', index),
                  ),
                ),
              ),
        ),
      ),
      panel(
        heading(t('En ny vän', 'New companion')),
        row(name, kind, trait),
        colors,
        btn(
          t('Adoptera · 85', 'Adopt · 85'),
          () => run(b, 'pet', coat, name.value, +kind.value + +trait.value),
          'heart',
          true,
        ),
      ),
    );
  },
};
export const familyYear: Page = {
  id: 'year',
  group: 'family',
  title: () => t('Familjeåret', 'Family year'),
  icon: 'calendar',
  draw(b) {
    const { s, p } = b,
      y = s.journal!.years[b.home.id],
      baby = y?.expected,
      partner = commitmentOf(s, p.id);
    const love = select(
      [
        ['0', t('Tid tillsammans', 'Time together')],
        ['1', t('Presenter', 'Gifts')],
        ['2', t('Närhet', 'Affection')],
      ],
      String(y?.love[p.id] ?? p.firstName.length % 3),
    );
    const date = select([
      ['0', t('Picknick', 'Picnic')],
      ['1', t('Middag', 'Dinner')],
      ['2', t('Dans', 'Dance')],
    ]);
    const name = h('input', {
      class: 'text-input',
      attrs: { placeholder: t('Barnets namn', 'Baby name'), maxlength: '24' },
    });
    const sex = select([
      ['0', t('Flicka', 'Girl')],
      ['1', t('Pojke', 'Boy')],
    ]);
    const entries = y?.entries ?? [],
      photos = s.journal!.album.filter((photo) => photo.householdId === b.home.id);
    const period = (minute: number) => 1 + Math.floor(minute / (1440 * seasonDays(s.settings) * 4));
    const years = [
      ...new Set([period(b.now), ...entries.map((e) => e.year), ...photos.map((e) => period(e.when))]),
    ].sort((a, b) => b - a);
    const party = {
      spring: t('Vårkalas', 'Spring party'),
      summer: t('Midsommar', 'Midsummer'),
      autumn: t('Skördefest', 'Harvest feast'),
      winter: t('Jul och snölek', 'Christmas and snow play'),
    }[seasonFor(b.now, s.settings)];
    return box(
      panel(
        row(
          heading(t('Årsbok', 'Yearbook')),
          btn(party + ' · 40', () => run(b, 'holiday'), 'star'),
          btn(t('Husdjur', 'Pets'), () => b.go('pets')),
          btn(t('Foto', 'Photo'), () => b.go('album')),
        ),
        ...years.map((n, i) => {
          const det = h(
            'details',
            {},
            h('summary', { text: t('År ', 'Year ') + n }),
            row(
              ...photos
                .filter((e) => period(e.when) === n)
                .map((e) =>
                  h('img', { class: 'hb-print', attrs: { src: e.image, alt: e.caption || e.memory } }),
                ),
            ),
            ...entries
              .filter((e) => e.year === n)
              .map((e) =>
                row(
                  s.people[e.who] ? portrait(s.people[e.who]) : null,
                  tag(t('Dag ', 'Day ') + (e.day + 1)),
                  line(t(e.sv, e.en)),
                ),
              ),
          );
          det.open = i === 0;
          return det;
        }),
      ),
      grid(
        panel(
          heading(t('Kärlek', 'Love')),
          field(t('Kärleksspråk', 'Love language'), love),
          btn(t('Spara', 'Save'), () => run(b, 'language', +love.value)),
          partner
            ? box(
                line('♥ ' + s.people[partner.otherId]?.firstName),
                date,
                row(
                  btn(t('Dejt', 'Date'), () => run(b, 'date', +date.value)),
                  btn(t('Försonas', 'Make up'), () => run(b, 'makeup', +date.value)),
                  partner.status === 'spouse'
                    ? btn(t('Bröllopsfest · 160', 'Reception · 160'), () => run(b, 'wedding', +date.value))
                    : null,
                ),
              )
            : muted(t('Bli ett par för att gå på dejt.', 'Become partners to go on dates.')),
        ),
        panel(
          heading(t('Småbarnsår', 'Early years')),
          baby
            ? line(baby.name + ' · ' + Math.ceil((baby.due - b.now) / 60) + ' h')
            : box(
                name,
                sex,
                btn(t('Planera barn · 3 dagar', 'Expect a baby · 3 days'), () =>
                  run(b, 'expect', +sex.value, name.value),
                ),
              ),
          (y?.leave[p.id] ?? 0) > b.now ? tag(t('Föräldraledig', 'Parental leave')) : null,
          ...b.people
            .filter((q) => ['baby', 'toddler'].includes(q.lifeStage))
            .map((q) =>
              btn(t('Barnvagnstur med ', 'Stroll with ') + q.firstName + (y?.pram ? '' : ' · 55'), () =>
                run(b, 'pram', 0, q.id),
              ),
            ),
          btn(t('Barnkammare', 'Nursery'), () => b.go('nursery')),
        ),
      ),
    );
  },
};
