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
import { petSprite } from '../../../pixel/companions.js';
import { caller } from '../../life/callout';
import { passageFor } from '../../sim/city/connections';
import { boarding } from '../../sim/animals/tasks';
import { companion } from '../../sim/animals/body';
import { formatClock } from '../../core/clock';
import { type Pet, coats, type YearAction } from '../../life/year';
import { seasonDays } from '../../core/season';
import { commitmentOf } from '../../sim/relationships';
import { seasonFor } from '../../core/season';
const run = (b: Book, action: YearAction['action'], choice = 0, value = '', index = 0) =>
  b.run({ kind: 'year', personId: b.p.id, action, choice, value, index });
function petFace(b: Book, pet: Pet, index: number) {
  const c = h('canvas', { attrs: { width: '38', height: '36', 'aria-hidden': 'true' } });
  c.style.cssText =
    'width:58px;image-rendering:pixelated;background:#f3d9a1;border-radius:12px;box-shadow:inset 0 -3px #be8257';
  petSprite(
    c.getContext('2d')!,
    pet,
    18,
    31,
    0,
    b.day - pet.day,
    b.s.journal?.square.books[b.home.id]?.t['pet' + index],
  );
  return c;
}
function lookingAfter(b: Book, pet: Pet, index: number) {
  const a = companion(b.s, b.home.id, index);
  const r = a?.bound ? b.s.passages?.[a.bound] : undefined;
  const follow = (id: string) => {
    b.close();
    b.api.view.focusPerson(id);
  };
  const choose = (action: YearAction['action']) => {
    if (!run(b, action, 0, '', index)) return;
    if (action === 'walk' || action === 'turnBack') follow(r?.people[0] ?? b.p.id);
    else b.close();
  };
  if (a?.course) {
    const c = a.course;
    return row(
      tag('Agility · ' + c.i + '/' + c.stops.length),
      btn(t('Följ', 'Follow'), () => follow(c.host)),
      btn(t('Bana', 'Course'), () => b.go('square', b.p.id, '18')),
    );
  }
  const doctor = a && caller(b.s, a);
  if (doctor) {
    const journey = passageFor(b.s, doctor.id);
    return row(
      tag(t('Hembesök', 'Vet visit')),
      line(doctor.firstName + ' ' + doctor.lastName + (journey ? ' · ' + formatClock(journey.end) : '')),
      btn(t('Följ', 'Follow'), () => follow(doctor.id)),
      btn(t('Avboka', 'Cancel'), () => choose('cancelVet')),
    );
  }
  const visit = a && boarding(b.s, a);
  if (visit && !r)
    return row(
      tag(t('På kliniken', 'At the clinic')),
      line(b.s.lots[visit.site].name + ' · ' + formatClock(visit.until)),
      btn(t('Visa', 'View'), () => follow(visit.vet)),
    );
  if (r) {
    const outing = r.people.length === 2;
    const heading = outing && a?.goal && b.now < (r.start + r.end) / 2;
    return row(
      tag(outing ? t('Promenad', 'Walk') : t('På väg', 'Travelling')),
      line(
        (heading ? b.s.lots[a.goal!]?.name : b.s.lots[r.to]?.name) +
          ' · ' +
          t('Framme ', 'Arrival ') +
          formatClock(r.end),
      ),
      outing ? btn(t('Följ', 'Follow'), () => follow(r.people[0])) : undefined,
      heading ? btn(t('Vänd hem', 'Turn back'), () => choose('turnBack')) : undefined,
    );
  }
  const status: Record<string, string> = {
    eat: t('Äter', 'Eating'),
    play: t('Leker', 'Playing'),
    sleep: t('Sover', 'Sleeping'),
    follow: t('Följer efter', 'Following'),
    rest: t('Vilar', 'Resting'),
    agility: 'Agility',
    train: t('Tränar', 'Training'),
    wander: t('Utforskar', 'Exploring'),
    exam: t('Undersöks', 'Check-up'),
    wash: t('Tvättar sig', 'Grooming'),
    come: t('Kommer', 'Coming'),
  };
  return box(
    a
      ? row(
          tag(status[a.task] || t('Väntar', 'Waiting')),
          tag(t('Mättnad ', 'Fullness ') + Math.round(a.hunger)),
          tag(t('Energi ', 'Energy ') + Math.round(a.energy)),
          tag(t('Humör ', 'Mood ') + Math.round(a.mood)),
        )
      : undefined,
    a?.term
      ? muted(b.s.lots[a.lotId]?.name || '')
      : row(
          ...(pet.last > b.now
            ? [muted(t('Vilar i ', 'Resting for ') + Math.ceil(pet.last - b.now) + ' min')]
            : [
                btn(t('Lek', 'Play'), () => choose('play')),
                btn(t('Promenera', 'Walk'), () => choose('walk')),
                btn('Agility', () => b.go('square', b.p.id, '18')),
                btn(t('Träna', 'Train'), () => choose('train')),
              ]),
          btn(t('Kalla hit', 'Call over'), () => choose('come')),
          btn(t('Mata', 'Feed'), () => choose('eat')),
          btn(t('Borsta', 'Brush'), () => choose('wash')),
          btn(t('Hembesök · 25', 'Vet visit · 25'), () => choose('vet')),
        ),
  );
}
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
            petFace(b, pet, index),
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
              (pet.skill <= 10 ? '/10' : ''),
          ),
          lookingAfter(b, pet, index),
        ),
      ).sort((a,bx)=>{
         const which=(y?.pets||[]).findIndex((_,i)=>companion(b.s,b.home.id,i)?.id===b.target)
         if(which<0)return 0
         const name=y!.pets[which].name
         return Number(bx.querySelector('h3')?.textContent===name)-Number(a.querySelector('h3')?.textContent===name)
      }),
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
