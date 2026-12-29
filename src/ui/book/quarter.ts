import type { WorldState } from '../../core/types';
import { isGrownStage } from '../../core/lifeStages';
import { type District, canClear, districtOf } from '../../life/studio/district';
import { type Gathering, quarterStatus, reunionTiming } from '../../life/quarter';
import { EVENT_MAX_LEAD_DAYS } from '../../sim/tuning';
import { confirmDialog } from '../kit/components';
import { districtFiles } from './studio/districtFiles';
import { street } from './studio/street';
import { postcardButton } from './studio/postcard';
import { changeHome, visit } from './move';
import {
  type Book,
  type Page,
  box,
  btn,
  check,
  dateTime,
  field,
  grid,
  h,
  heading,
  icon,
  line,
  money,
  muted,
  panel,
  portrait,
  progress,
  row,
  select,
  small,
  strong,
  t,
  tag,
  tr,
  clock,
  toMinutes,
  time,
  dayName,
} from './kit';

const stateOf = new WeakMap<WorldState, string>();
type Status = ReturnType<typeof quarterStatus>;
function name(b: Book, id: string) {
  const p = b.s.people[id];
  return p?.firstName ?? b.s.journal!.kin.find((k) => k.id === id)?.name ?? '—';
}
function households(b: Book, d: District, data: Status) {
  const homes = box();
  if (!data.residents.length)
    homes.append(
      muted(
        t(
          'Här visas släktingar och grannar när de har flyttat in.',
          'Relatives and neighbours will appear here as they move in.',
        ),
      ),
    );
  for (const hh of data.residents) {
    const lot = b.s.lots[hh.homeLotId!]!;
    const yours = hh === b.home;
    homes.append(
      panel(
        heading(lot.name, 'home'),
        row(tag(lot.address), strong(hh.name)),
        row(...hh.memberIds.map((id) => row(portrait(b.s.people[id]!), strong(name(b, id))))),
        yours
          ? row(
              tag(t('Ditt hushåll', 'Your household')),
              btn(t('Fortsätt spela', 'Resume play'), b.close, 'play'),
            )
          : row(
              btn(t('Spela här', 'Play here'), () => changeHome(b, hh.id), 'swap'),
              btn(t('Besök', 'Visit'), () => visit(b, lot.id), 'car'),
            ),
      ),
    );
  }
  const book = panel(heading(t('Gästbok', 'Guestbook'), 'book'));
  const input = h('textarea', {
    class: 'text-input',
    attrs: { maxlength: 260, rows: 3 },
    placeholder: t('Vad vill du minnas?', 'What would you like to remember?'),
  });
  book.append(
    field(t('Hälsning från ', 'Message from ') + b.p.firstName, input),
    btn(
      t('Skriv i gästboken', 'Sign guestbook'),
      () => b.run({ kind: 'letter', personId: b.p.id, districtId: d.id, text: input.value }),
      'check',
      true,
    ),
  );
  for (const x of data.letters) {
    book.append(
      h(
        'article',
        { class: 'hb-letter' },
        row(
          strong(name(b, x.personId)),
          tag(dateTime(x.at)),
          b.home.memberIds.includes(x.personId) &&
            small(t('Ta bort hälsning', 'Remove message'), 'trash', async () => {
              if (
                await confirmDialog({
                  title: t('Ta bort hälsningen?', 'Remove this message?'),
                  text: x.text,
                  confirm: t('Ta bort', 'Remove'),
                  danger: true,
                })
              )
                b.run({ kind: 'removeLetter', id: x.id });
            }),
        ),
        line(x.text),
      ),
    );
  }
  return grid(
    box(
      book,
      row(
        btn(t('Släkthistoria', 'Family history'), () => b.go('history'), 'family'),
        btn(t('Album', 'Album'), () => b.go('album'), 'camera'),
      ),
    ),
    homes,
  );
}

function gathering(b: Book, d: District, data: Status) {
  const { s, home, api } = b;
  const meetings = panel(heading(t('Tidigare träffar', 'Past gatherings'), 'clock'));
  const previous = data.gatherings.filter((x) => x.status !== 'planned');
  const card = (x: Gathering) =>
    box(
      row(tag(dateTime(x.at)), strong(s.lots[x.lotId]?.name ?? '')),
      line(
        [x.host, ...(x.companions ?? []), ...(x.status === 'held' ? x.attended : x.guests)]
          .map((id) => name(b, id))
          .join(' · '),
      ),
      x.status === 'held'
        ? row(tag(t('Festen hölls', 'Gathering held')), x.rating && strong(tr(x.rating)))
        : x.status === 'cancelled'
          ? muted(t('Ingen träff', 'No gathering'))
          : null,
    );
  if (!previous.length)
    meetings.append(
      muted(
        t(
          'Genomförda träffar sparas här med deltagare och betyg.',
          'Past gatherings will show who came and how it went.',
        ),
      ),
    );
  for (const x of previous) meetings.append(card(x));
  const active = data.gatherings.find((x) => x.status === 'planned');
  const v = panel(heading(t('Kvartersfest', 'Neighbourhood party'), 'star'));
  if (active) {
    const event = s.homeEvents?.find((e) => e.id === active.eventId);
    v.append(
      card(active),
      line(
        event?.status === 'running'
          ? t(
              'Festen pågår. Prata med gästerna, skratta och ät tillsammans.',
              'The party is on. Talk to guests, share a laugh and eat together.',
            )
          : t(
              'Resan startar automatiskt. Fortsätt spela med värdens hushåll.',
              'The trip starts automatically. Keep playing the host household.',
            ),
      ),
      row(
        btn(t('Fortsätt spela', 'Resume play'), b.close, 'play', true),
        btn(t('Kalender', 'Calendar'), () => b.go('calendar'), 'clock'),
      ),
    );
  } else if (
    !data.goals.generations ||
    !data.publicPlaces.length ||
    !home.homeLotId ||
    !d.plots.includes(home.homeLotId)
  ) {
    v.append(
      line(
        t(
          'Bygg en mötesplats och låt två generationer bo i olika hem här. Spela sedan något av de hushållen.',
          'Build a public place and settle two generations in separate homes here. Then play one of those households.',
        ),
      ),
      btn(t('Visa kvarteret', 'View neighbourhood'), () => b.go('quarter', undefined, d.id), 'map'),
    );
  } else {
    const host = select(
      b.people.filter((p) => isGrownStage(p.lifeStage)).map((p) => [p.id, p.firstName]),
      b.p.id,
    );
    const venue = select(data.publicPlaces.map((l) => [l.id, l.name]));
    const days = Array.from(
      { length: EVENT_MAX_LEAD_DAYS + 1 },
      (_, i) =>
        [
          String(b.day + i),
          i === 0 ? t('I dag', 'Today') : i === 1 ? t('I morgon', 'Tomorrow') : dayName(b.day + i),
        ] as const,
    );
    const date = select(days, String(b.now % 1440 > 17 * 60 ? b.day + 1 : b.day));
    const at = clock(18 * 60);
    const guests = data.relativesElsewhere.map((p, i) => ({
      p,
      ...check(p.firstName + ' ' + p.lastName, i < 5),
    }));
    const req = () => ({
      type: 'celebration' as const,
      hostId: host.value,
      lotId: venue.value,
      guestIds: guests.filter((g) => g.el.checked).map((g) => g.p.id),
      startAt: Number(date.value) * 1440 + toMinutes(at),
    });
    const quote = box();
    const send = btn(
      t('Bjud in till fest', 'Send invitations'),
      () => {
        const { type, ...r } = req();
        b.run(
          { kind: 'reunion', districtId: d.id, ...r },
          t('Inbjudningarna är skickade.', 'Invitations sent.'),
        );
      },
      'people',
      true,
    );
    const findTime = (q: ReturnType<typeof req>) => {
      if (!q.guestIds.length || !q.hostId) return;
      const slots = days.flatMap(([day]) =>
        Array.from({ length: 25 }, (_, i) => Number(day) * 1440 + 8 * 60 + i * 30),
      );
      const after = Number.isFinite(q.startAt) ? q.startAt : b.now;
      return [...slots.filter((n) => n > after), ...slots.filter((n) => n <= after)].find((startAt) => {
        if (startAt < b.now || startAt > b.now + EVENT_MAX_LEAD_DAYS * 1440) return false;
        const slot = { ...q, startAt };
        return !reunionTiming(s, api.content, slot).conflict && !api.eventProblem?.(slot);
      });
    };
    const update = () => {
      const q = req(),
        def = api.content.events!.celebration!;
      const timing = Number.isInteger(q.startAt) ? reunionTiming(s, api.content, q) : null;
      const c = timing?.conflict;
      const why = c
        ? c.p.firstName +
          (c.work ? t(' jobbar ', ' works ') : t(' är i skolan ', ' is at school ')) +
          time(c.start) +
          '–' +
          time(c.end)
        : timing
          ? api.eventProblem?.(q)
          : 'Choose a time.';
      const price = (q.guestIds.length + home.memberIds.length) * def.cateringPerPerson;
      send.disabled = !!why;
      quote.replaceChildren(
        row(tag(def.minutes + ' min'), strong(money(s.settings.unlimitedFunds ? 0 : price))),
      );
      if (timing)
        quote.append(
          line(
            t('Avresa ', 'Leave at ') +
              time(timing.depart) +
              t(' · Slut ', ' · Ends at ') +
              time(timing.finish),
          ),
        );
      quote.append(
        muted(
          why
            ? tr(why)
            : t(
                'Lediga i hushållet följer med automatiskt. Fortsätt spela med värdens hushåll.',
                'Free household members come along. Keep playing the host household.',
              ),
        ),
      );
      if (!why) return;
      const next = findTime(q);
      if (next !== undefined)
        quote.append(
          btn(
            t('Välj ', 'Choose ') + dateTime(next),
            () => {
              date.value = String(Math.floor(next / 1440));
              at.value = time(next);
              update();
            },
            'clock',
          ),
        );
    };
    v.append(
      field(t('Värd', 'Host'), host),
      field(t('Mötesplats', 'Meeting place'), venue),
      row(field(t('Dag', 'Day'), date), field(t('Börjar', 'Start'), at)),
      strong(t('Släkt i andra hem', 'Family in other homes')),
      ...guests.map((g) => g.view),
      quote,
      send,
    );
    v.addEventListener('input', update);
    v.addEventListener('change', (event) => { if (event.target !== at) update(); });
    update();
  }
  return grid(v, meetings);
}

function square(b: Book, d: District, data: Status) {
  const placed = d.plots.filter(Boolean).length;
  const plot = (n: number) => b.go('district', undefined, d.id + ':' + Math.max(0, n) + ':map');
  const empty = () => {
    const next = d.plots.indexOf(null);
    if (next >= 0) {
      plot(next);
      return;
    }
    const unused = d.plots.findIndex((_, i) => canClear(b.s, d, i));
    if (unused < 0) {
      b.message(
        t(
          'Alla adresser används. Du kan skapa ett till kvarter under Hantera kvarter.',
          'Every address is in use. Create a new neighbourhood under Manage neighbourhoods.',
        ),
        true,
      );
      return;
    }
    plot(unused);
    b.message(
      t(
        'Kvarteret är fullt. Frigör en oanvänd tomt för att bygga nytt.',
        'The neighbourhood is full. Clear an unused plot to build again.',
      ),
    );
  };
  const missingHome = data.houses.find((l) => !data.residents.some((h) => h.homeLotId === l.id));
  const nextHome = () => (missingHome ? plot(d.plots.indexOf(missingHome.id)) : empty());
  const separate = () => {
    if (!missingHome) {
      empty();
      return;
    }
    if (!b.home.homeLotId || !d.plots.includes(b.home.homeLotId)) {
      nextHome();
      return;
    }
    b.go('move', b.p.id, missingHome.id);
  };
  const tiles = street(b, d, b.s, plot);
  const tally = Object.values(data.goals).filter(Boolean).length;
  const goals = panel(
    row(heading(t('Våra mål', 'Our goals'), 'star'), tag(tally + ' / 6')),
    progress(tally, 6),
  );
  const list: [keyof Status['goals'], string, () => void][] = [
    ['houses', t('Bygg två bostäder', 'Build two homes'), empty],
    ['publicPlace', t('Bygg en mötesplats', 'Build a public place'), empty],
    ['firstHome', t('Flytta in med familjen', 'Move in your family'), nextHome],
    [
      'generations',
      t('Bo i två hem över generationerna', 'Settle two generations in separate homes'),
      separate,
    ],
    [
      'gathering',
      t('Träffas på en kvartersfest', 'Meet at a neighbourhood party'),
      () => b.go('quarter', undefined, d.id + '/party'),
    ],
    [
      'story',
      t('Skriv en hälsning i gästboken', 'Sign the guestbook'),
      () => b.go('quarter', undefined, d.id + '/family'),
    ],
  ];
  for (const [id, title, go] of list)
    goals.append(data.goals[id] ? row(icon('check', 18), strong(title)) : btn(title, go, 'next'));
  const details = panel(heading(t('Adresser', 'Addresses'), 'pin'));
  d.plots.forEach((id, n) => {
    if (!id) return;
    const l = b.s.lots[id]!,
      resident = data.residents.find((h) => h.homeLotId === id);
    details.append(
      btn(
        n + 1 + ' · ' + l.name + (resident ? ' · ' + resident.name : ''),
        () => plot(n),
        l.kind === 'venue' ? 'map' : 'home',
      ),
    );
  });
  if (!placed)
    details.append(
      muted(
        t(
          'Varje siffra är en byggbar tomt. Välj ett färdigt hus eller använd en egen ritning.',
          'Each number is a plot. Choose a furnished house or use a design of your own.',
        ),
      ),
    );
  if (placed < 9)
    details.append(btn(t('Bygg på nästa tomt', 'Build on next plot'), empty, 'plus', placed === 0));
  const pin = b.s.journal!.pinnedDistrict === d.id;
  details.append(
    row(
      btn(t('Rita ett hus', 'Design a house'), () => b.go('plans'), 'build'),
      btn(t('Hantera kvarter', 'Manage neighbourhoods'), () => b.go('district', undefined, d.id), 'map'),
    ),
    btn(
      pin
        ? t('Öppna Vårt år först', 'Open Our year first')
        : t('Öppna kvarteret först', 'Open neighbourhood first'),
      () => b.run({ kind: 'pinDistrict', districtId: pin ? undefined : d.id }),
      'pin',
    ),
  );
  const intro = !placed
    ? t(
        'Tryck på en siffra och bygg ett hem. Ni betalar först vid inflyttning. Den gröna boken vid porträtten tar dig tillbaka hit.',
        'Tap a number and build a home. Pay when you move in. The green book by the portraits brings you back here.',
      )
    : !data.goals.firstHome
      ? t(
          'Välj en ledig bostad och flytta in med hushållet.',
          'Pick a vacant home and move in with your household.',
        )
      : !data.goals.generations
        ? t(
            'Låt en vuxen flytta till ett annat hus här. Barn kan följa med eller växa upp och flytta själva.',
            'Move an adult to another home here. Children can move with them or grow up and move later.',
          )
        : !data.goals.publicPlace
          ? t(
              'Bygg ett kafé, en park eller en annan mötesplats.',
              'Add a café, park or another public place.',
            )
          : !data.goals.gathering
            ? t(
                'Bjud in släkten till en fest på en av kvarterets mötesplatser.',
                'Invite relatives to meet at a public place in the neighbourhood.',
              )
            : !data.goals.story
              ? t('Skriv i gästboken under Släkt.', 'Sign the guestbook under Family.')
              : t(
                  'Alla sex mål är klara. Ta ett foto, dela kvarteret eller bygg vidare med nästa generation.',
                  'All six goals complete. Take a photo, share the neighbourhood or build with the next generation.',
                );
  return box(
    tiles,
    row(
      tag(placed + ' / 9 ' + t('tomter', 'plots')),
      strong(
        data.relatives.length +
          t(' familjehem', data.relatives.length === 1 ? ' family home' : ' family homes'),
      ),
      data.complete && tag('★ ★ ★'),
    ),
    data.complete && postcardButton(b, d, data.party, tiles),
    line(intro),
    grid(goals, details),
  );
}
export const quarter: Page = {
  id: 'quarter',
  icon: 'map',
  group: 'homes',
  title: () => t('Familjens kvarter', 'Family neighbourhood'),
  draw(b) {
    const { s, p } = b,
      j = s.journal!;
    const [id, part] = b.focus?.split('/') ?? [];
    const d =
      j.districts.find((x) => x.id === (id ?? stateOf.get(s) ?? j.pinnedDistrict)) ??
      districtOf(s, b.home.homeLotId) ??
      j.districts[0];
    if (!d)
      return box(
        panel(
          heading(t('Från första tomten', 'Start from scratch'), 'map'),
          line(
            t(
              'Bygg ett kvarter med dina egna hus. Hjälp släkten att flytta in och håll en fest när ni har blivit grannar.',
              'Build a neighbourhood with your own houses. Help relatives move in and hold a party once you are neighbours.',
            ),
          ),
          row(
            btn(t('Skapa kvarter', 'Create neighbourhood'), () => b.go('district'), 'plus', true),
            btn(t('Rita ett hus', 'Design a house'), () => b.go('plans'), 'build'),
          ),
        ),
        districtFiles(b),
      );
    stateOf.set(s, d.id);
    const data = quarterStatus(s, d, p.id);
    const bar = h('div', { class: 'hb-street-tabs' });
    const choose = select(
      j.districts.map((v) => [v.id, v.name]),
      d.id,
    );
    choose.onchange = () => b.go('quarter', undefined, choose.value);
    for (const [key, text] of [
      ['square', t('Karta', 'Map')],
      ['family', t('Släkt', 'Family')],
      ['party', t('Fest', 'Party')],
      ['files', t('Dela', 'Share')],
    ] as const) {
      const tab = btn(
        text,
        () => b.go('quarter', undefined, d.id + '/' + key),
        undefined,
        (part ?? 'square') === key,
      );
      tab.setAttribute('aria-pressed', String((part ?? 'square') === key));
      bar.append(tab);
    }
    return box(
      row(
        j.districts.length > 1 ? field(t('Kvarter', 'Neighbourhood'), choose) : heading(d.name, 'home'),
        small(t('Vårt år', 'Our year'), 'book', () => b.go('overview')),
        small(t('Familjealbum', 'Family album'), 'camera', () => b.go('album')),
      ),
      bar,
      part === 'family'
        ? households(b, d, data)
        : part === 'party'
          ? gathering(b, d, data)
          : part === 'files'
            ? districtFiles(b, d)
            : square(b, d, data),
    );
  },
};
