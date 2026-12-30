import {stageName} from '../hud/familyModel'
import {mailbox} from '../hud/mailbox';
import {localOrGuest} from '../../sim/city/residents';
import { displayArea } from '../../world/rooms';
import {available,arrived} from '../../life/cafePeople';
import { fullName as role } from '../../core/state';
import { followPupil } from './schoolDay';
import { CROP_BY_ID } from '../../world/gardenGrowth';
import { capture } from './album';
import {
  type Book,
  type Page,
  h,
  box,
  row,
  grid,
  panel,
  btn,
  check,
  field,
  numberInput,
  textInput,
  select,
  personOptions,
  portrait,
  line,
  muted,
  heading,
  tag,
  time,
  money,
  t,
  tr,
} from './kit';
import {
  profile,
  household,
  phase,
  dayPart,
  peer,
  pairFor,
  kin,
  like,
  subtotal,
  type ArcAction,
} from '../../life/arc';
import {
  perks,
  freePoints,
  kitchen,
  teaching,
  openNow,
  subjects as lessonSkills,
  onShift,
  publicVenue,cafeRooms,
  roomCode,
  meets,
} from '../../life/cafe';
import { emotion, both, insights } from '../../life/arcLife';
import { isAdult, mutualRomance } from '../../core/relations';
import { commitmentOf } from '../../sim/relationships';

import { trade } from '../../life/enterprise';
import { recipes } from '../../life/home';
import { year } from '../../life/year';
import type { Person } from '../../core/types';
const sw = (s: string) => {
  const [sv, en] = s.split('|');
  return t(sv, en || sv);
};
const opts = (labels: string[]) => labels.map((v, i) => [String(i), sw(v)] as const);
const pages = ['together', 'feelings', 'beginnings', 'heart', 'pantry', 'class', 'cafe', 'details24'];
const icons = ['family', 'star', 'person', 'heart', 'hunger', 'book', 'money', 'edit'];
const titles = [
  'Tillsammans|Together',
  'Min dag|My day',
  'Uppväxt|Growing up',
  'Relationer|Relationships',
  'Skafferi|Pantry',
  'Skolliv|School life',
  'Eget kafé|My café',
  'Min stil|My style',
];
const dates: Record<string, string> = {
  note: 'Ge ett brev|Give a note',
  movie: 'Filmkväll|Movie night',
  stroll: 'Promenad|Take a walk',
  steady: 'Fråga chans|Go steady',
  fika: 'Fika ihop|Café date',
  hands: 'Hålla handen|Hold hands',
  embrace: 'Kram|Hug',
  peck: 'En puss|A kiss',
  dance: 'Baldans|Prom dance',
};
const topics = [
  'Skratta ihop|Laugh together',
  'Smid planer|Make plans',
  'Ge stöd|Offer support',
  'Prata om hemmet|Talk about home',
  'Prata om utflykten|Discuss the outing',
];
const hobbies = ['Läsa|Read', 'Skissa|Sketch', 'Umgås|Socialize', 'Motionera|Exercise'];
const feelings: Record<string, string> = {
  joy: 'Glad|Joyful',
  sad: 'Ledsen|Sad',
  focus: 'Fokuserad|Focused',
  tired: 'Trött|Tired',
  lonely: 'Ensam|Lonely',
};
const traits = [
  'Uppförande|Manners',
  'Ansvar|Responsibility',
  'Empati|Empathy',
  'Lösa konflikter|Resolve conflict',
  'Känslokontroll|Self-control',
];
const equipment = ['Paj|Pie', 'Glass|Ice cream', 'Våfflor|Waffles', 'Pizza|Pizza', 'Fruktdryck|Fruit juice'];
const subjects = ['Matte|Math', 'Språk|Language', 'Bild|Art'];
function draw(b: Book, i: number) {
  const { s, p, home, people, now } = b,
    arc = s.journal!.arc,
    me = profile(s, p),
    z = me.score,
    hs = household(s),
    lot = s.lots[s.activeLotId],
    all = Object.values(s.people).filter((x) => x !== p);
  const run = (action: string, data: Partial<ArcAction> = {}, close = false) => {
    const yes = b.run({ kind: 'arc', personId: p.id, action, ...data }, undefined, !close);
    if (yes && close) {
      b.close();
      if (!b.api.speed()) b.api.setSpeed(1);
    }
    return yes;
  };
  const act = (label: string, action: string, d: Partial<ArcAction> = {}, go = false) =>
    btn(sw(label), () => run(action, d, go), undefined, go);
  const group = box();
  const tabs = h(
    'div',
    { class: 'arc-tabs' },
    ...pages.map((id, j) =>
      btn(
        sw(
          [
            'Grupp|Group',
            'Min dag|Day',
            'Barn|Kids',
            'Band|Bonds',
            'Mat|Food',
            'Skola|School',
            'Kafé|Café',
            'Stil|Style',
          ][j],
        ),
        () => b.go(id),
        icons[j],
        i === j,
      ),
    ),
  );
  if(!b.live)group.append(tabs);
  const choose = (list: Person[], id = pages[i]) => {
    const sel = select(personOptions(list), b.focus);
    sel.onchange = () => b.go(id, p.id, sel.value);
    if (list.length) group.append(field(sw('Välj person|Choose person'), sel));
    return list.find((x) => x.id === sel.value);
  };
  const show = (a: Person) => row(portrait(a, s), heading(role(a)), tag(tr(stageName(a.lifeStage))));
  const teen = p.lifeStage === 'teen';
  if (i === 0) {
    const picks = people
      .filter((u) => u !== p && u.lifeStage !== 'baby')
      .map((u) => ({ u, ...check(u.firstName, true) }));
    const ids = () => picks.filter((v) => v.el.checked).map((v) => v.u.id);
    const helper = select([
      ['', sw('Automatiskt|Automatic')],
      ...personOptions(picks.map((x) => x.u).filter((u) => isAdult(u) || u.lifeStage === 'teen')),
    ]);
    const relative = select(
      [
        ['', sw('Bara hushållet|Household only')],
        ...personOptions(all.filter((u) => u.isNpc && u.lifeStage !== 'baby' && u.householdId !== home.id)),
      ],
      hs.choice.sundayGuest,
    );
    const food = select(recipes(b.api.content, p, b.s).map((r) => [r.id, tr(r.name)]));
    const screens = select(
      Object.values(lot.objects)
        .filter((o) => b.api.content.objects[o.defId]?.interactions.includes('watchTv'))
        .map((o) => [o.id, tr(b.api.content.objects[o.defId].name) + ' · ' + o.x + ', ' + o.z]),
    );
    const groupAct = (label: string, v: string) =>
      btn(sw(label), () => run('group', { value: v, ids: ids() }, true));
    group.append(
      panel(
        heading(sw('Med ' + p.firstName + '|With ' + p.firstName), 'family'),
        row(...picks.map((a) => a.view)),
        field(sw('Recept|Recipe'), food),
        field(sw('Hjälpkock|Sous-chef'), helper),
        grid(
          btn(
            sw('Laga ihop|Cook together'),
            () => run('meal', { ids: ids(), value: food.value, other: helper.value || undefined }, true),
            'hunger',
            true,
          ),
          btn(sw('Ta varsin portion|Take a plate'), () => run('takePlate', { ids: ids() }, true)),
          btn(sw('Samlas här|Gather here'), () => run('gather', { ids: ids() }, true)),
          groupAct('TV-kväll|Watch TV', 'watchTv'),
          groupAct('Träna|Work out', 'workOut'),
          groupAct('Läs|Read', 'readBook'),
          groupAct('Läggdags|Bedtime', 'sleep'),
        ),
        !!screens.options.length &&
          box(
            field(sw('Träningsskärm|Workout screen'), screens),
            btn(sw('Träna till tv · 30 min|TV workout · 30 min'), () =>
              run('exerciseTV', { ids: ids(), value: screens.value }, true),
            ),
          ),
      ),
    );
    group.append(
      panel(
        heading(sw('Söndagsmiddag|Sunday dinner')),
        field(sw('Gäst|Guest'), relative),
        btn(sw('Spara gäst|Save guest'), () =>
          run('joinDinner', { other: relative.value || hs.choice.sundayGuest, value: relative.value }),
        ),
        hs.choice.sundayGuest && s.people[hs.choice.sundayGuest]
          ? line(
              s.people[hs.choice.sundayGuest].firstName +
                (hs.score.guestAt >= now ? ' · ' + time(hs.score.guestAt) : ''),
            )
          : null,
        hs.choice.weekly
          ? line(
              (s.people[hs.choice.weekly]?.firstName || '–') +
                ' · ' +
                tr(b.api.content.recipes[hs.choice.recipe]?.name || '') +
                ' · 17:00',
            )
          : null,
        btn(
          sw(hs.choice.weekly ? 'Ställ in middagen|Cancel dinner' : 'Varje söndag 17:00|Every Sunday 17:00'),
          () => run('sunday', { value: food.value, ids: ids() }),
        ),
        muted(
          sw(
            'Välj kock, recept och sällskap ovan. Om kocken är borta görs ett nytt försök fram till 19:00.|Choose cook, recipe and guests above. If the cook is away we retry until 19:00.',
          ),
        ),
      ),
    );
    const beds = Object.values(lot.objects).filter((o) =>
      b.api.content.objects[o.defId].interactions.includes('sleep'),
    );
    const bed = select(
      beds.map((o) => [o.id, tr(b.api.content.objects[o.defId].name) + ' · ' + o.x + ',' + o.z]),
      me.choice['bed.' + lot.id],
    );
    group.append(
      panel(
        heading(sw('Min sovplats|My bed')),
        beds.length ? field(sw('Säng|Bed'), bed) : null,
        row(
          ...['Vänster|Left', 'Höger|Right'].map((l, n) =>
            btn(
              (me.choice['bed.' + lot.id] === bed.value && z['side.' + lot.id] === n ? '✓ ' : '') + sw(l),
              () => run('bed', { n, value: bed.value }),
            ),
          ),
        ),
        row(
          act('Läs i sängen|Bedtime reading', 'rest', {}, true),
          act('Kaffe $2|Coffee $2', 'coffee', {}, true),
        ),
      ),
    );
    for (const u of people.filter((u) => u.queue.length)) {
      group.append(
        panel(
          heading(u.firstName),
          ...u.queue.map((a) =>
            row(
              line(tr(b.api.content.interactions[a.interactionId]?.name || a.interactionId)),
              btn('×', () => {
                b.api.cancel(u.id, a.id);
                b.refresh();
              }),
            ),
          ),
        ),
      );
    }
    for (const u of all.filter((u) => both(s, p, u)))
      group.append(
        panel(
          show(u),
          z['time.' + u.id] !== undefined
            ? muted(sw(topics[z['heard.' + u.id]]) + ' · ' + time(z['time.' + u.id]))
            : null,
          row(
            ...topics.map((l, n) =>
              (n === 3 && lot.id !== home.homeLotId) || (n === 4 && !lot.venueType)
                ? null
                : act(l, 'topic', { n, other: u.id }, true),
            ),
          ),
        ),
      );
  }
  if (i === 1) {
    const em = emotion(s, p),
      wish = z.wish || 0;
    if (z.fear)
      group.append(
        panel(
          heading(sw('Rädd att få nej|Fear of rejection')),
          line(
            sw(
              'Öva på att umgås i egen takt. Steg kvar · |Practise socializing at your pace. Steps left · ',
            ) + z.worry,
          ),
        ),
      );
    if (p.lifeStage === 'adult' && ((p.stageDays || 0) > 0 || z.renew)) {
      if (z.renew)
        group.append(
          panel(
            heading(sw('En ny riktning|A new direction')),
            line(sw(hobbies[z.renew - 1]) + ' · ' + z.renewCount + '/5'),
            muted(
              z.reinvented
                ? sw('20 % extra erfarenhet resten av livet.|20% extra experience for life.')
                : z.renewUntil < now
                  ? sw('Veckan är slut.|The week is over.')
                  : sw('Dagar kvar |Days left ') + Math.ceil((z.renewUntil - now) / 1440),
            ),
          ),
        );
      else if (dayPart(s, p) >= 0.5)
        group.append(
          panel(
            heading(sw('Mitt i livet|Midlife')),
            muted(
              sw(
                'Välj en aktivitet. Gör den fem gånger på en vecka för en bestående bonus.|Pick a pursuit and practise five times in a week for a permanent bonus.',
              ),
            ),
            grid(...hobbies.map((l, n) => act(l, 'renew', { n }))),
          ),
        );
    }
    if (
      z.lifestyle !== undefined &&
      z['habit' + z.lifestyle] >= 4 &&
      z.xp > (z.lastChange || 0) + 3 &&
      (teen || isAdult(p)) &&
      !p.traits.includes(insights[z.lifestyle])
    ) {
      const next = b.api.content.traits[insights[z.lifestyle]];
      group.append(
        panel(
          heading(sw('Självinsikt|Self-discovery') + ' · ' + tr(next.name)),
          muted(sw('Välj ett drag att ersätta med det nya.|Pick a trait to replace.')),
          row(...p.traits.map((value) => act(tr(b.api.content.traits[value].name), 'reflect', { value }))),
        ),
      );
    }
    if (z.lifestyle !== undefined)
      group.append(tag(sw('Livsstil · |Lifestyle · ') + sw(hobbies[z.lifestyle] || '')));
    group.append(
      panel(
        show(p),
        row(...(em.length ? em : ['calm']).map((k) => tag(sw(feelings[k] || 'Lugn|Calm')))),
        ...em.map((k) =>
          muted(
            k === 'tired'
              ? sw('Energi |Energy ') + Math.round(p.needs.energy)
              : k === 'lonely'
                ? sw('Umgänge |Social ') + Math.round(p.needs.social)
                : sw(me.choice[k] || feelings[k]) + ' → ' + time(z[k]),
          ),
        ),
        !!z.worrySchool &&
          line(
            sw('Skoloro · ta en extra lektion|School worries · attend extra class') + ' × ' + z.worrySchool,
          ),
        line(sw('Önskan · |Wish · ') + sw(hobbies[wish])),
        grid(...hobbies.map((l, n) => act(sw(l) + ' · ' + (z['habit' + n] || 0), 'growth', { n }, true))),
        muted(sw('Tre uppfyllda önskningar ger en talang.|Three fulfilled wishes unlock a talent.')),
        tag((z.points || 0) + ' ★'),
        tag(sw('Personlig utveckling |Personal growth ') + (1 + Math.floor((z.xp || 0) / 4))),
        !!z.ambition &&
          line(
            sw('Livsmål · extra erfarenhet |Life goals · bonus XP ') + Math.min(15, 3 * z.ambition) + ' %',
          ),
        row(
          ...['Logik|Logic', 'Konst|Art', 'Samtal|Conversation', 'Motion|Fitness'].map((l, n) =>
            act((z['talent' + n] ? '✓ ' : '') + sw(l), 'reward', { n }),
          ),
        ),
      ),
    );
    const funds = h('input', {
      type: 'number',
      attrs: { min: '0', max: '999999' },
      value: String(Math.floor(home.funds / 100)),
    });
    group.append(
      panel(
        heading(sw('Berättelser vid frukost|Breakfast stories')),
        now < 1440 &&
          isAdult(p) &&
          !hs.score.startBudget &&
          !s.settings.unlimitedFunds &&
          box(
            field(sw('Startsumma · kan ändras en gång första dagen|Starting funds · once on day one'), funds),
            btn(sw('Sätt hushållets saldo|Set household balance'), () =>
              run('budget', { value: funds.value }),
            ),
          ),
        hs.score.story
          ? muted(
              hs.score.nextStory
                ? sw('Till frukost · |For breakfast · ') + sw(hobbies[hs.score.nextStory - 1])
                : sw(
                    'När alla sover kan du välja nästa morgons aktivitet.|When everyone sleeps, choose a morning pursuit.',
                  ),
            )
          : null,
        row(
          ...['Av|Off', 'Personligt|Personal', 'Alla|Everyone'].map((l, n) =>
            act(((hs.score.story || 0) === n ? '✓ ' : '') + sw(l), 'story', { n }),
          ),
        ),
        hs.score.story ? row(...hobbies.map((l, n) => act(l, 'morning', { n }))) : null,
      ),
    );
  }
  if (i === 2) {
    const y = year(s);
    if (isAdult(p)) {
      const names = textInput('', 50);
      group.append(
        panel(
          heading(sw('Familjeplanering|Family plans')),
          y.expected
            ? line(
                sw('Trimester |Trimester ') +
                  Math.min(3, Math.max(1, 4 - Math.ceil((y.expected.due - now) / 1440))) +
                  ' · ' +
                  [y.expected.name, hs.choice.more].filter(Boolean).join(', '),
              )
            : box(
                field(sw('Ett till tre namn med kommatecken|One to three names separated by commas'), names),
                row(
                  btn(sw('Försök och testa|Try and test'), () => run('expect', { value: names.value })),
                  btn(sw('Medicinsk hjälp|Medical help'), () => run('expect', { value: names.value, n: 1 })),
                ),
                me.choice.test === 'negative' ? muted(sw('Negativt test|Negative test')) : null,
              ),
        ),
      );
      if (people.some((u) => u.lifeStage === 'toddler')) {
        const kids = all.filter((u) => u.householdId !== home.id && u.lifeStage === 'toddler' && u.isNpc);
        group.append(
          panel(
            heading(sw('Lekträff för småbarn|Toddler playdate')),
            kids.length
              ? row(
                  ...kids.map((k) =>
                    act(sw('Bjud in |Invite ') + k.firstName, 'playdate', { other: k.id }, true),
                  ),
                )
              : muted(sw('Inga småbarn i grannskapet ännu.|No nearby toddlers yet.')),
          ),
        );
      }
      for (const u of [
        ...people,
        ...all.filter((a) => a.householdId !== home.id && kin(s, p, a) && both(s, p, a)),
      ].filter((u) => !isAdult(u))) {
        const kid = profile(s, u),
          stage = phase(s, u);
        if (kid.choice.dilemma)
          group.append(
            panel(
              heading(u.firstName + ' · ' + time(kid.score.respondBy)),
              line(
                sw(
                  'En klasskamrat blev utan grupp. Vad ska jag göra?|A classmate has no group. What should I do?',
                ),
              ),
              grid(
                ...[
                  'Fråga läraren|Ask a teacher',
                  'Bjud in|Invite them',
                  'Byt grupper|Reorganize groups',
                ].map((l, n) => act(l, 'resolve', { n, other: u.id })),
              ),
            ),
          );
        if (u.lifeStage === 'baby') {
          const colors = h('input', { type: 'color', value: kid.choice.onesie || '#75b2b2' });
          group.append(
            panel(
              heading(u.firstName + ' · ' + sw(stage === 'newborn' ? 'Nyfödd|Newborn' : 'Spädbarn|Infant')),
              field(sw('Sparkdräkt|Onesie'), colors),
              btn(sw('Byt färg|Change colour'), () =>
                run('nursery', { n: 1, other: u.id, value: colors.value }),
              ),
              row(
                ...['curious', 'calm', 'social'].map((value, k) =>
                  act(
                    (kid.choice.temper === value ? '✓ ' : '') +
                      sw(['Nyfiken|Curious', 'Lugn|Calm', 'Social|Social'][k]),
                    'nursery',
                    { n: 2, other: u.id, value },
                  ),
                ),
              ),
              act(
                kid.score.gate ? 'Ta bort barngrind|Remove baby gate' : 'Sätt upp barngrind|Fit baby gate',
                'nursery',
                { other: u.id, n: 0 },
              ),
              muted(
                sw(
                  'Grinden håller barnet i samma rum som den vuxna under krypträningen.|A gate keeps the baby in the same room as the supervising adult during floor time.',
                ),
              ),
            ),
          );
          group.append(
            row(
              tag(sw('Omsorg |Care ') + Math.min(4, kid.score.care || 0) + '/4'),
              kid.score.care >= 4 &&
                act(sw('Krypträna med |Floor time with ') + u.firstName, 'crawl', { other: u.id }, true),
            ),
          );
        }
        if (u.lifeStage !== 'baby') {
          const plans = ['Läsa|Read', 'Leka|Play', 'Rita|Draw'];
          group.append(
            panel(
              heading(sw('Löften till |Promises to ') + u.firstName),
              line(
                sw('Hållna |Kept ') +
                  (z['kept.' + u.id] || 0) +
                  ' · ' +
                  sw('Brutna |Broken ') +
                  (z['missed.' + u.id] || 0),
              ),
              me.choice.promised === u.id
                ? act(
                    sw(plans[z.plan]) + ' · ' + sw('klart före |finish by ') + time(z.until),
                    'fulfil',
                    { other: u.id },
                    true,
                  )
                : !me.choice.promised
                  ? box(
                      muted(
                        sw('Lova en stund ihop inom sex timmar.|Promise time together within six hours.'),
                      ),
                      row(...plans.map((l, n) => act(l, 'promise', { other: u.id, n }))),
                    )
                  : null,
            ),
          );
        }
        group.append(
          panel(
            show(u),
            line(
              sw(
                (
                  {
                    newborn: 'Nyfödd|Newborn',
                    infant: 'Spädbarn|Infant',
                    preteen: 'Mellanåldern|Preteen',
                  } as Record<string, string>
                )[stage] || 'Vägledning|Guidance',
              ),
            ),
            grid(
              ...traits.map((l, n) =>
                act(sw(l) + ' · ' + (kid.score['value' + n] || 0), 'guide', { other: u.id, n }, true),
              ),
            ),
            u.parentIds?.includes(commitmentOf(s, p.id)?.otherId || '') && !u.parentIds.includes(p.id)
              ? act('Adoptera bonusbarn|Adopt stepchild', 'adoptStep', { other: u.id })
              : null,
          ),
        );
      }
    } else {
      const f = textInput(me.choice.friend || '', 20);
      group.append(
        panel(
          show(p),
          p.lifeStage === 'child' &&
            box(
              heading(
                sw(
                  phase(s, p) === 'preteen'
                    ? 'På väg mot tonåren|Preteen years'
                    : 'Barndomsmål|Childhood goals',
                ),
              ),
              muted(
                sw(
                  'Öva tre gånger för att få en talang vid nästa födelsedag. Äldre barn kan även göra ett eget projekt.|Practise three times for a talent on your birthday. Preteens can also finish a project.',
                ),
              ),
              ...['Klura|Puzzles', 'Måla|Painting', 'Rörelse|Movement', 'Berätta|Storytelling'].map((l, n) =>
                row(
                  act(sw(l) + ' ' + Math.min(z['growth' + n] || 0, 3) + '/3', 'childGoal', { n }, true),
                  phase(s, p) === 'preteen' &&
                    z['growth' + n] >= 3 &&
                    (z['project' + n]
                      ? tag('★')
                      : act('Projekt|Project', 'childGoal', { n, value: 'project' }, true)),
                ),
              ),
            ),
          field(sw('Fantasivän|Imaginary friend'), f),
          btn(sw('Spara|Save'), () => run('imaginary', { value: f.value })),
          !!me.choice.friend &&
            p.lifeStage === 'child' &&
            box(
              heading(me.choice.friend + ' · ' + Math.min(z.friendship || 0, 3) + '/3'),
              grid(
                ...['Lek|Play', 'Rita|Draw', 'Dansa|Dance'].map((l, n) => act(l, 'playFriend', { n }, true)),
              ),
            ),
          row(...traits.map((l, n) => tag(sw(l) + ' ' + (z['value' + n] || 0)))),
        ),
      );
      for (const u of all.filter((u) => ['child', 'teen', 'toddler'].includes(u.lifeStage) && both(s, p, u)))
        group.append(act(sw('Lek med |Play with ') + u.firstName, 'playmate', { other: u.id }, true));
    }
  }
  if (i === 3) {
    if (teen) {
      group.append(
        panel(
          row(
            act('Lär känna en klasskamrat|Meet a classmate', 'meetPeer'),
            act(
              arc.disabled
                ? 'Aktivera tonårskärlek|Enable teen romance'
                : 'Stäng av i världen|Disable in world',
              'toggleLove',
            ),
            act(z.optout ? 'Öppen för kärlek|Allow romance' : 'Bara vänskap|Friends only', 'optout'),
          ),
          act(
            lot.id === hs.choice.hall ? 'Hem från balen|Return home' : 'Res till balsalen|Go to the ballroom',
            'hall',
            { ids: people.filter((u) => u.lifeStage === 'teen').map((u) => u.id) },
            true,
          ),
          !!me.choice.prom && act('Efterfest · 40 min|Afterparty · 40 min', 'afterparty', {}, true),
          act('Gå ensam på bal|Go to prom solo', 'prom', {}, true),
          me.choice.prom ? tag('♬ ' + me.choice.prom) : null,
        ),
      );
      if (me.choice.promId)
        group.append(
          btn(
            sw('Spara balbild|Save prom picture'),
            () => {
              const other = s.people[me.choice.promId];
              const image = capture(other && other !== p ? [p, other] : [p], true);
              if (image)
                b.run({
                  kind: 'photo',
                  personId: p.id,
                  sourceId: 'now',
                  caption: sw('Skolbal|Prom') + ' · ' + me.choice.prom,
                  image,
                });
            },
            'camera',
          ),
        );
      const q = choose(
        all
          .filter((u) => u.lifeStage === 'teen')
          .sort((a, d) => Number(peer(s, p, d)) - Number(peer(s, p, a))),
      );
      if (q) {
        const other = q.id,
          x = pairFor(s, p.id, other),
          mine = x?.interest.includes(p.id);
        const card = panel(
          show(q),
          localOrGuest(s,q) && q.location.lotId!==s.activeLotId &&
            act('Bjud hem om 30 min|Invite in 30 min', 'inviteFriend', { other }, true),
          act('Bal som vänner|Prom as friends', 'friends', { other }, true),
        );
        if (peer(s, p, q)) {
          if (both(s, p, q))
            card.append(
              row(
                ...topics.map((l, n) =>
                  (n === 3 && lot.id !== home.homeLotId) || (n === 4 && !lot.venueType)
                    ? null
                    : act(l, 'topic', { n, other }, true),
                ),
              ),
            );
          card.append(
            line(
              sw(
                x?.together
                  ? 'Tillsammans|Going steady'
                  : mine
                    ? 'Hemlig förälskelse|Private crush'
                    : 'Vänner|Friends',
              ),
            ),
          );
          if (x?.ask)
            card.append(
              heading(sw(dates[x.verb] || 'Fråga|Invitation')),
              x.ask === p.id
                ? row(tag(sw('Väntar på svar|Awaiting answer')), act('Ångra|Withdraw', 'withdraw', { other }))
                : row(act('Ja|Yes', 'yes', { other }, true), act('Nej tack|No thanks', 'decline', { other })),
            );
          else if (x?.no)
            card.append(
              muted(sw('Vi ger varandra utrymme.|Give each other space.')),
              x.no === p.id
                ? act('Öppna för en ny fråga|Allow a new invitation', 'reopen', { other })
                : row(),
            );
          else {
            if (!x?.together)
              card.append(
                act(mine ? 'Släpp förälskelsen|Let go' : 'Jag gillar dig|Have a crush', 'crush', { other }),
              );
            if (mine || x?.together)
              card.append(
                grid(
                  ...Object.entries(dates)
                    .filter(([id]) =>
                      x?.together
                        ? id !== 'steady'
                        : ['steady', 'fika', 'movie', 'stroll', 'note'].includes(id),
                    )
                    .map(([id, l]) => act(l, id, { other }, q.isNpc && q.householdId !== home.id)),
                ),
              );
          }
          if (x?.together) card.append(act('Gör slut|Break up', 'split', { other }));
          card.append(
            muted(
              sw(
                'Träffas på samma tomt för en dejt. Varje fråga behöver ett eget ja.|Meet on the same lot for a date. Each invitation needs its own yes.',
              ),
            ),
          );
        } else card.append(muted(sw('Vänskap|Friendship')));
        group.append(card);
      } else group.append(muted(sw('Här visas andra tonåringar.|Other teens appear here.')));
    } else if (isAdult(p)) {
      group.append(
        panel(
          heading(sw('Min profil|My profile')),
          grid(
            ...[
              'Inga flirtar|No flirting',
              'Inga pussar|No kisses',
              'Ingen svartsjuka|No jealousy',
              'Gillar parken|Likes parks',
            ].map((l, n) => act((z['bound' + n] ? '✓ ' : '') + sw(l), 'bound', { n })),
          ),
        ),
      );
      const q = choose(
        all.filter((u) => mutualRomance(p, u) && !kin(s, p, u)).sort((a, d) => like(s, p, d) - like(s, p, a)),
      );
      if (q) {
        const name = textInput(me.choice.wedding || '', 45),
          order = select(
            opts(['Tal först|Speeches first', 'Tårta först|Cake first', 'Dans först|Dance first']),
            String(z.order || 0),
          );
        group.append(
          panel(
            show(q),
            tag('♥ ' + (z['couple.' + q.id] || 0)),
            row(
              ...['Fika|Coffee', 'Park|Park', 'Biljard|Pool'].map((l, n) =>
                act(l, 'adultDate', { other: q.id, n }, true),
              ),
            ),
            muted(sw('Möt personen på samma tomt för att börja.|Meet on the same lot to begin.')),
          ),
        );
        if (q.householdId === p.householdId || q.isNpc) {
          const places = select(
            Object.values(s.lots)
              .filter(
                (o) =>
                  ['park', 'cafe', 'arts', 'gym', 'market', 'library'].includes(o.venueType || '') &&
                  o.id !== s.activeLotId,
              )
              .map((o) => [o.id, o.name]),
          );
          const second = select([
            ['', sw('Ingen fortsättning|End date here')],
            ...Array.from(places.options, (o) => [o.value, o.text] as const),
          ]);
          if (places.options.length)
            group.append(
              panel(
                field(sw('Nästa stopp|Next stop'), places),
                q.householdId === p.householdId && field(sw('Därefter|Then'), second),
                muted(sw('Start 06:00–22:00|Start 06:00–22:00')),
                btn(sw('Res på dejt|Travel together'), () =>
                  run(
                    'tripDate',
                    { other: q.id, value: places.value, ids: second.value ? [second.value] : [] },
                    true,
                  ),
                ),
              ),
            );
        }
        if (commitmentOf(s, p.id)?.otherId === q.id)
          group.append(
            panel(
              heading(sw('Hur har vi det?|How are we doing?')),
              row(
                tag(p.firstName + ' ♥ ' + (z['couple.' + q.id] || 0)),
                tag(q.firstName + ' ♥ ' + (arc.people[q.id]?.score['couple.' + p.id] || 0)),
              ),
              me.choice['dynamic.' + q.id]
                ? line(
                    sw(me.choice['dynamic.' + q.id] === 'close' ? 'Nära|Close' : 'Självständiga|Independent'),
                  )
                : null,
              act('Prata om oss|Discuss relationship', 'discuss', { other: q.id }, true),
              muted(
                sw(
                  'Föreslå en gemensam aktivitet. Välj samma för att enas.|Propose an activity. Pick the same to agree.',
                ),
              ),
              grid(
                ...['Fika|Coffee', 'Parken|Park', 'Kultur|Culture'].map((l, n) =>
                  act(
                    (z['agreement.' + q.id] === n + 1
                      ? '✓ '
                      : arc.people[q.id]?.choice.proposal === p.id && arc.people[q.id].score.request === n
                        ? '♥ '
                        : me.choice.proposal === q.id && z.request === n
                          ? '… '
                          : '') + sw(l),
                    'agree',
                    { other: q.id, n },
                  ),
                ),
              ),
            ),
            panel(
              muted(
                sw(
                  'Boka vigseln via telefonen. Festen följer den sparade ordningen. Hembakat serveras först.|Book the ceremony by phone. The reception follows your saved order and serves home baking first.',
                ),
              ),
              field(sw('Festmeny|Party menu'), name),
              grid(
                ...['Högtid|Formal', 'Vardag|Casual', 'Sport|Sports'].map((l, n) =>
                  act(((z.dress || 0) === n ? '✓ ' : '') + sw(l), 'formal', { n }),
                ),
              ),
              order,
              btn(sw('Spara festplan|Save party plan'), () =>
                run('weddingPlan', { n: +order.value, value: name.value }),
              ),
              act('Provmiddag|Rehearsal dinner', 'adultDate', { other: q.id, n: 3 }, true),
            ),
          );
      }
    } else group.append(muted(sw('Välj en tonåring eller vuxen.|Choose a teen or adult.')));
  }
  if (i === 4) {
    const st = trade(s),
      name = textInput(hs.choice.stand || '', 30);
    group.append(
      panel(
        heading(sw('Skörden|Harvest')),
        row(
          tag(st.produce + ' ' + sw('råvaror|produce')),
          act(st.keep ? '✓ Spara skörd|✓ Keep harvest' : 'Sälj direkt|Sell harvest', 'pantry'),
          act(hs.score.fresh ? '✓ Råvarukrav|✓ Require produce' : 'Kräv råvaror|Require produce', 'fresh'),
        ),
        muted(
          sw(
            'En råvara per vanlig rätt. Två till fyra portioner för försäljning.|One unit per ordinary dish. Two for four portions to sell.',
          ),
        ),
        row(act('Köp fyra $12|Buy four $12', 'groceries'), act('Sälj en $2.50|Sell one $2.50', 'sell')),
        btn(sw('Beställ med posten|Order by mail'),()=>{b.close();mailbox(b.sh,p,home.homeLotId!)},'letter'),
      ),
    );
    const crops = Object.values(CROP_BY_ID).filter((x) => hs.score['crop.' + x.id] > 0);
    if (crops.length)
      group.append(
        panel(
          heading(sw('Använd först|Use first')),
          row(
            ...crops.map((c) =>
              act(
                (hs.choice.ingredient === c.id ? '✓ ' : '') +
                  tr(c.name) +
                  ' × ' +
                  hs.score['crop.' + c.id] +
                  ' · ' +
                  ([1, 2, 3]
                    .filter((q) => hs.score['grade.' + c.id + '.' + q])
                    .map((q) => hs.score['grade.' + c.id + '.' + q] + '×' + q + '★')
                    .join(' ') || Math.round(hs.score['quality.' + c.id] / hs.score['crop.' + c.id]) + '★'),
                'ingredient',
                { value: c.id },
              ),
            ),
          ),
        ),
      );
    const methods = ['Gödsla|Fertilize', 'Ympa|Graft', 'Jätteskörd|Giant crop'];
    for (const o of Object.values(lot.objects)) {
      const g = o.garden;
      if (!g?.crop || g.growth >= g.need) continue;
      const mode = hs.score['garden.' + o.id];
      group.append(
        panel(
          heading(
            tr(CROP_BY_ID[g.crop].name) +
              ' · ' +
              o.x +
              ',' +
              o.z +
              ' · ' +
              Math.round((100 * g.growth) / g.need) +
              '%',
          ),
          mode
            ? tag(sw(methods[mode - 1]))
            : row(
                ...methods.map((l, n) =>
                  n !== 1 || o.defId === 'garden-fruit-tree'
                    ? act(l, 'nurture', { n, value: o.id }, true)
                    : null,
                ),
              ),
          muted(
            sw(
              'En råvara per behandling. Vattna jätteskörden innan du plockar.|One ingredient per treatment. Water a giant crop before picking.',
            ),
          ),
        ),
      );
    }
    group.append(
      panel(
        heading(sw('Köksverkstad|Kitchen workshop')),
        row(
          ...equipment.map((label, n) =>
            n && !hs.score['tool' + (n - 1)]
              ? act('+ ' + sw(label) + ' $60', 'machine', { n: n - 1 })
              : act(label, 'bake', { n }, true),
          ),
        ),
        ...equipment.slice(1).map((label, n) => {
          if (!hs.score['tool' + n]) return null;
          const station = select(
            Object.values(lot.objects)
              .filter((o) => o.defId === 'counter-basic')
              .map((o) => [o.id, tr(b.api.content.objects[o.defId].name) + ' · ' + o.x + ', ' + o.z]),
            hs.choice['station' + n],
          );
          return box(
            field(sw(label), station),
            btn(sw('Placera på bänk|Place on counter'), () => run('station', { n, value: station.value })),
          );
        }),
        ...(hs.batches || []).map((x, n) =>
          box(
            act(
              x.reserved
                ? '✓ Reserverad för bröllop|✓ Reserved for wedding'
                : 'Reservera för bröllop|Reserve for wedding',
              'reserveCake',
              { n },
            ),
            line(
              x.left +
                ' × ' +
                sw(equipment[x.flavour]) +
                (x.crop && CROP_BY_ID[x.crop] ? ' · ' + tr(CROP_BY_ID[x.crop].name) : '') +
                ' · ' +
                Math.ceil((x.expires - now) / 60) +
                ' h',
            ),
          ),
        ),
        field(sw('Matstånd|Food stall'), name),
        row(
          btn(sw('Spara namn|Save name'), () => run('standName', { value: name.value })),
          act('Sälj en portion|Sell one serving', 'stand'),
          btn(sw('Öppna kafé|Open café'), () => b.go('cafe')),
        ),
      ),
    );
    for (const item of Object.values(s.items))
      if (item.kind === 'meal' && item.lotId === home.homeLotId)
        group.append(
          panel(
            line(tr(b.api.content.recipes[item.recipeId]?.name || 'Meal') + ' × ' + item.portions),
            item.stored
              ? act('Ta fram|Take out', 'unpack', { value: item.id })
              : hs.score['cold.' + item.id]
                ? tag(sw('Kyld|Chilled'))
                : act('Kyl +24 h|Chill +24 h', 'cool', { value: item.id }),
          ),
        );
  }
  if (i === 5) {
    if (hs.choice.club && p.school)
      group.append(
        panel(
          heading(hs.choice.club),
          line(sw('Klädkombinationer |Outfits ') + (z.looks || 0)),
          muted(
            sw(
              'Träffas en gång per dag med en annan elev på tomten.|Meet once a day with another pupil on this lot.',
            ),
          ),
          row(
            ...all
              .filter((u) => u.school && both(s, p, u))
              .map((u) => act(sw('Träffa |Meet ') + u.firstName, 'meeting', { other: u.id }, true)),
          ),
        ),
      );
    const members = [p, ...all]
      .filter((u) => u.school)
      .map((u) => ({ u, ...check(role(u), hs.choice.roster?.split(',').includes(u.id)) }));
    const rule = select(
        opts(['Alla elever|All pupils', 'Tonåringar|Teens', 'Betyg ≥ 25|Grade ≥ 25']),
        String(hs.score.clubRule || 0),
      ),
      style = select(opts(['Vardag|Casual', 'Sport|Sports', 'Fest|Party']), String(hs.score.clubStyle || 0));
    const club = textInput(hs.choice.club || '', 20);
    if (p.school) {
      group.append(
        panel(
          act('Lär känna en klasskamrat|Meet a classmate', 'meetPeer'),
          me.choice.peer && s.people[me.choice.peer]
            ? act(
                sw('Bjud hem |Invite ') + s.people[me.choice.peer].firstName,
                'inviteFriend',
                { other: me.choice.peer },
                true,
              )
            : null,
        ),
      );
      const benefits = [
        'Kortare lektioner|Shorter classes',
        'Energilunch|Energy lunch',
        'Dubbla vänskapspoäng på rast|Double recess friendship',
      ];
      if (Math.max(z.grade0 || 0, z.grade1 || 0, z.grade2 || 0) >= 3)
        group.append(
          panel(
            heading(sw('Skolförmån|School perk')),
            z.benefit === undefined
              ? row(...benefits.map((l, n) => act(l, 'benefit', { n })))
              : tag(sw(benefits[z.benefit])),
          ),
        );
      const week = ['Mån|Mon', 'Tis|Tue', 'Ons|Wed', 'Tor|Thu', 'Fre|Fri'].map((l, j) => ({
        l,
        control: select(opts(subjects), me.choice.week?.[j] ?? String(z.subject || 0)),
      }));
      const locker = textInput(me.choice.locker || '', 22),
        there = p.location.kind === 'offlot' && p.location.place === 'school';
      const classmates = all.filter(
        (u) => u.school && u.location.kind === 'offlot' && u.location.place === 'school',
      );
      const lunch = select(personOptions(classmates));
      if (there)
        group.append(
          btn(sw('Styr eleven i skolan|Control pupil at school'), () => followPupil(b), 'map', true),
        );
      group.append(
        panel(
          heading(there ? sw('Skoldagen|School day') : sw('Min skola|My school')),
          field(sw('Skåpskylt|Locker name'), locker),
          btn(sw('Spara|Save'), () => run('locker', { value: locker.value })),
          grid(
            ...['🌿', '⭐', '🏀', '🎨', '🎵'].map((l, n) =>
              act((z.paint === n ? '✓ ' : '') + l, 'paintLocker', { n }),
            ),
          ),
          line(sw('Välj fördjupning|Choose focus')),
          row(
            ...subjects.map((l, n) =>
              act(((z.subject || 0) === n ? '★ ' : '') + sw(l) + ' ' + (z['grade' + n] || 0), 'subject', {
                n,
              }),
            ),
          ),
          there
            ? box(
                z.lesson > now ? tag(sw('Nästa pass |Next period ') + time(z.lesson)) : null,
                lunch,
                grid(
                  ...subjects
                    .concat(['Lunch', 'Rast|Recess'])
                    .map((l, n) => btn(sw(l), () => run('lesson', { n, other: lunch.value }, true))),
                ),
              )
            : muted(
                sw(
                  'Välj lektioner, rast och lunch när eleven är i skolan.|Choose classes, break and lunch during school hours.',
                ),
              ),
          row(
            act('Extra lektion|Extra class', 'lesson', { n: 5 }, true),
            teen && (z.diploma ? tag(sw('Student|Graduate')) : act('Ta studenten|Graduate', 'graduate')),
          ),
          line(sw('Frånvaro |Absence ') + (z.absence || 0)),
          z.absence >= 3 && act('Boka stödsamtal|School support meeting', 'supportVisit', {}, true),
          !!z.diploma &&
            !z.assembly &&
            act('Fira med familjen|Graduation ceremony', 'assembly', { ids: people.map((u) => u.id) }, true),
          heading(sw('Veckoschema|Weekly schedule')),
          grid(...week.map((o) => field(sw(o.l), o.control))),
          btn(sw('Spara schema|Save timetable'), () =>
            run('timetable', { value: week.map((o) => o.control.value).join('') }),
          ),
        ),
      );
    }
    if (isAdult(p)) {
      const course = trade(s).courses[p.id];
      group.append(
        panel(
          heading(sw('Universitet|University')),
          tag((course?.credits || 0) + '/6'),
          row(
            ...subjects.map((l, n) =>
              course && course.track !== n
                ? null
                : act(sw(l) + (!course && z.diploma && z['grade' + n] >= 3 ? ' +$180' : ''), 'course', { n }),
            ),
          ),
          course && !course.housing
            ? btn(sw('Hyr studentrum $45|Rent dorm room $45'), () =>
                b.run({ kind: 'trade', personId: p.id, action: 'housing' }),
              )
            : null,
          course?.housing
            ? act(
                hs.choice.dorm === lot.id
                  ? 'Res hem|Go home'
                  : 'Res till studenthemmet|Travel to student housing',
                'dorm',
                {},
                true,
              )
            : null,
          course && course.credits >= 3 && !(z.exam >= course.credits)
            ? act('Skriv tentamen · 60 min|Sit exam · 60 min', 'exam', {}, true)
            : null,
          course &&
            box(
              heading(sw('Terminsarbete|Term work')),
              row(
                z.work0
                  ? tag(sw('✓ Inlämning|✓ Assignment'))
                  : act('Inlämning · 40 min|Assignment · 40 min', 'assignment', { n: 0 }, true),
                z.work1
                  ? tag(sw('✓ Presentation|✓ Presentation'))
                  : act('Presentation · 40 min|Presentation · 40 min', 'assignment', { n: 1 }, true),
              ),
              !!z.degree && tag(sw('Examen · +35 yrkesstart|Degree · +35 career start')),
              course.credits >= 3 &&
                !(z.exam >= course.credits) &&
                box(
                  line(sw('Boka tentamen|Book exam')),
                  row(...['09:00', '14:00', '18:00'].map((l, n) => act(l, 'planExam', { n }))),
                  !!z.examAt &&
                    btn(sw('Visa i kalendern|View calendar') + ' · ' + time(z.examAt), () =>
                      b.go('calendar'),
                    ),
                ),
              heading(sw('Studentförening|Student society')),
              hs.choice.roommate &&
                line(sw('Rumskamrat · |Roommate · ') + (s.people[hs.choice.roommate]?.firstName || '–')),
              grid(
                ...['Konst|Art', 'Schack|Chess', 'Kör|Choir'].map((l, n) =>
                  act((z.society === n ? '★ ' : '') + l, 'campus', { n }, true),
                ),
              ),
            ),
          btn(sw('Studentrum och studiestöd|Housing and grants'), () => b.go('shifts')),
        ),
      );
    }
    group.append(
      panel(
        field(sw('Klubbnamn|Club name'), club),
        row(
          ...['Stil|Fashion', 'Spel|Games', 'Musik|Music'].map((l, n) =>
            btn(((hs.score.club || 0) === n ? '✓ ' : '') + sw(l), () =>
              run('club', { value: club.value, n }),
            ),
          ),
        ),
        tag((hs.score.clubXP || 0) + ' ★'),
        !!hs.choice.club &&
          box(
            heading(sw('Träff 17:00 · minst två|Meet at 17:00 · two or more')),
            grid(rule, style),
            grid(...members.map((o) => o.view)),
            btn(sw('Spara medlemslista|Save roster'), () =>
              run('clubRule', {
                n: +rule.value,
                value: style.value,
                ids: members.filter((o) => o.el.checked).map((o) => o.u.id),
              }),
            ),
            muted(
              sw(
                'Vid fem poäng får deltagarna fokus i två timmar.|At five points members gain two hours of focus.',
              ),
            ),
          ),
        teen &&
          !!hs.choice.club &&
          hs.score.club === 0 &&
          act('Sälj dagens stil|Sell today’s look', 'outfit'),
        btn(sw('Fritidsgrupp|After school'), () => b.go('afterSchool')),
      ),
    );
  }
  if (i === 6) {
    const list = arc.cafes[home.id] || [],
      n = Number(b.focus) || 0,
      v = list[n];
    const name = textInput('', 32);
    group.append(
      panel(
        row(...list.map((x, j) => btn(x.name, () => b.go('cafe', p.id, String(j)), undefined, n === j))),
        field(sw('Namn på ny lokal|New venue'), name),
        btn(
          sw('Starta för $75|Start for $75'),
          () => {
            const j = list.length;
            if (run('biz.new', { value: name.value })) b.go('cafe', p.id, String(j));
          },
          'money',
          true,
        ),
      ),
    );
    if (v) {
      const onSite = lot.id === (v.lot || home.homeLotId);
      const hourOptions = Array.from(
        { length: 25 },
        (_, hour) => [String(hour), String(hour).padStart(2, '0') + ':00'] as const,
      );
      const start = select(hourOptions.slice(0, 24), String(v.opens ?? 0)),
        end = select(hourOptions, String(v.closes ?? 24));
      const automatic = check(
        sw('Automatiska besök och betalning efter 90 min|Automatic visits and checkout after 90 min'),
        v.auto,
      );
      group.append(
        panel(
          heading(s.lots[v.lot || home.homeLotId!]?.name || v.name, 'money'),
          row(
            tag(openNow(v, now) ? sw('Öppet|Open') : sw('Stängt|Closed')),
            v.independent && tag(sw('Kassa |Till ') + money(v.ledger || 0)),
          ),
          !v.lot && onSite && act('Köp egen lokal · $3 500|Buy premises · $3,500', 'biz.buy', { n }),
          (!onSite || v.lot) &&
            act(onSite ? 'Res hem|Go home' : 'Till lokalen|Visit business', 'biz.go', { n }, true),
          onSite &&
            act(
              v.independent ? 'För över saldot|Transfer balance' : 'Öppna separat kassa|Open separate till',
              'biz.bank',
              { n },
            ),
          onSite && grid(field(sw('Öppnar|Opens'), start), field(sw('Stänger|Closes'), end)),
          onSite && automatic.view,
          onSite &&
            btn(sw('Spara öppettider|Save hours'), () =>
              run('biz.hours', {
                n,
                value: [start.value, end.value, Number(automatic.el.checked)].join(','),
              }),
            ),
        ),
      );
      if (!onSite) return group;
      const activity = select(
        [
          ['cafe', sw('Kafé|Café')],
          ['pool', sw('Biljardkafé|Pool café')],
          ['class', sw('Kurs|Lessons')],
          ['shop', sw('Butik|Shop')],
          ['cafe+class', sw('Kafé och kurs|Café and lessons')],
          ['pool+class', sw('Biljard och kurs|Pool and lessons')],
          ['pool+cafe+class', sw('Biljardkafé och kurs|Pool café and lessons')],
        ],
        v.activity,
      );
      const audience = select(
        [
          ['all', sw('Alla|Everyone')],
          ['teen', sw('Tonåringar|Teens')],
          ['adult', sw('Vuxna|Adults')],
        ],
        v.audience,
      );
      const entry = numberInput(v.entry, 0, 200),
        rate = numberInput(v.rate, 0, 200);
      const others = all.filter(
        (u) =>
          u.householdId !== home.id &&
          !list.some((x) => x.staff.includes(u.id) || x.tabs.some((t) => t.guest === u.id)),
      );
      const eligible=others.filter(u=>meets(v,u)&&available(s,u)&&(s.households[u.householdId]?.funds??0)>=v.entry*100)
      const guest = select(personOptions(eligible)),
        hire = select(personOptions(others.filter(isAdult)));
      const ready = publicVenue(s, v);
      const rooms=cafeRooms(lot).filter(r=>!r.outdoor)
      const floorName=(level:number)=>lot.basement&&level===4?sw('Källare B1|Basement B1'):sw('Våning |Floor ')+(level+1)
      const floors=Array.from(new Set([0,...rooms.map(r=>r.level),...Object.values(lot.objects).filter(o=>o.defId==='billiard-table').map(o=>o.level)])).sort((a,b)=>a-b)
      const destination=select([['',sw('Automatiskt|Automatic')],...floors.map(level=>[String(level),floorName(level)] as const)])
      function locate(id:string,staff=false){
        const loc=s.people[id]?.location
        if(loc?.kind!=='lot'||loc.lotId!==lot.id)return
        return btn(sw(staff?'Visa personal · |Show staff · ':'Visa gäst · |Show guest · ')+floorName(loc.level),()=>{
          b.close()
          b.api.view.setLevel?.(loc.level)
          b.api.view.focusPerson(id)
        },'person')
      }
      const menu = equipment.map((label, k) => check(sw(label), !v.menu?.length || v.menu.includes(k)));
      group.append(
        panel(
          heading(v.name, 'money'),
          v.manager&&s.people[v.manager]&&tag(sw('Ansvarig · |Manager · ')+role(s.people[v.manager])),
          !eligible.length &&
            muted(
              sw(
                'Ingen ledig granne matchar alla val. Prova att ta bort ett villkor.|No available neighbour matches all filters. Try removing a condition.',
              ),
            ),
          row(
            tag(money(v.total)),
            tag(v.closed ? (v.stars / v.closed).toFixed(1) + ' ★' : '— ★'),
            tag((hs.score.pies || 0) + ' × ' + sw('portioner|portions')),
          ),
          grid(
            field(sw('Aktivitet|Activity'), activity),
            field(sw('Målgrupp|Audience'), audience),
            field(sw('Inträde $|Entry $'), entry),
            field(sw('Per timme $|Hourly $'), rate),
          ),
          btn(sw('Spara priser och regler|Save rates and rules'), () =>
            run('biz.settings', {
              n,
              value: [activity.value, audience.value, entry.value, rate.value].join(','),
            }),
          ),
          muted(sw('Högsta pris just nu $|Current maximum $') + Math.min(200, 50 + v.stars)),
        ),
      );
      if (kitchen(v))
        group.append(
          panel(
            heading(sw('Dagens meny|Today’s menu')),
            ...menu.map((m) => m.view),
            muted(
              sw(
                'Gästerna väljer bland färdiga portioner. Tomt val visar allt.|Guests choose from prepared dishes. Clear all to offer everything.',
              ),
            ),
            btn(sw('Spara meny|Save menu'), () =>
              run('biz.menu', { n, value: menu.flatMap((m, k) => (m.el.checked ? [k] : [])).join(',') }),
            ),
          ),
        );
      const skills = lessonSkills
        .filter((k) => b.api.content.skills[k])
        .map((k) => [k, tr(b.api.content.skills[k].name)] as const);
      const subject = select(skills, v.subject),
        trait = select(
          [
            ['', sw('Alla|All')],
            ...Array.from(
              new Set(others.flatMap((o) => o.traits)),
              (k) => [k, tr(b.api.content.traits[k]?.name || k)] as const,
            ),
          ],
          v.trait,
        ),
        interest = select([['', sw('Alla|All')], ...skills], v.interest);
      const items = select(
        [
          ['', sw('Ingen vara|No item')],
          ...Object.values(lot.objects)
            .filter((o) => !o.supportId && !b.api.content.objects[o.defId]?.stair && b.api.content.objects[o.defId])
            .map(
              (o) =>
                [
                  o.id,
                  floorName(o.level)+' · '+tr(b.api.content.objects[o.defId].name) +
                    ' · ' +
                    o.x +
                    ', ' +
                    o.z +
                    ' · ' +
                    money(Math.round(b.api.content.objects[o.defId].price * 1.25)),
                ] as const,
            ),
        ],
        v.forSale,
      );
      group.append(
        panel(
          heading(sw('Kundval och kurser|Customers and courses')),
          grid(field(sw('Egenskap|Trait'), trait), field(sw('Färdighet|Skill'), interest)),
          field(sw('Kursämne|Lesson subject'), subject),
          btn(sw('Spara kundval|Save customer rules'), () =>
            run('biz.filters', { n, value: [subject.value, trait.value, interest.value].join(',') }),
          ),
          v.stock
            ? row(
                act(
                  sw('Fyll på |Restock ') +
                    tr(b.api.content.objects[v.stock.defId]?.name || '') +
                    ' · ' +
                    money(b.api.content.objects[v.stock.defId]?.price || 0),
                  'biz.restock',
                  { n },
                ),
                act('Avsluta|Cancel', 'biz.list', { n }),
              )
            : box(
                field(sw('Vara på golvet|Display item'), items),
                btn(sw('Spara skyltning|Set display'), () => run('biz.list', { n, value: items.value })),
              ),
          ...[v.match,...(v.moreMatches||[])].map(m=>m&&line('🎱 '+m.players.map((id,j)=>(s.people[id]?.firstName||'')+' '+m.score[j]+(m.winner===id?' ★':'')).join(' – '))),
        ),
      );
      const access: Record<string, string> = {
        staff: 'Personal|Staff',
        open: 'Kunder|Public',
        private: 'Privat|Private',
      };
      group.append(
        panel(
          heading(sw('Rum och våningar|Rooms and floors')),
          grid(
            ...rooms
              .map((r) =>
                act(
                  floorName(r.level)+' · #' +
                    r.id +
                    ' · ' +
                    displayArea(r) +
                    ' m² · ' +
                    sw(access[v.rooms[roomCode(r)]] || access.open),
                  'biz.zone',
                  { n, value: roomCode(r) },
                ),
              ),
          ),
          !ready &&
            muted(
              sw(
                'Öppna ett kundrum. Biljard kräver ett biljardbord i kundzonen.|Open a customer room. Pool requires a billiard table in the public zone.',
              ),
            ),
        ),
      );
      group.append(
        panel(
          heading(sw('Gästlistan|Guest list')),
          floors.length>1&&field(sw('Våning för nya gäster|Floor for new guests'),destination),
          ...others
            .filter((u) => meets(v, u) && arc.people[u.id]?.score['review.price.' + home.id + '.' + n] >= 3)
            .map((u) =>
              act(
                sw('Bjud tillbaka |Invite back ') + u.firstName + sw(' med sällskap| with company'),
                'biz.return',
                { n, other: u.id,value:destination.value },
              ),
            ),
          guest.options.length
            ? field(sw('Ny gäst|New guest'), guest)
            : muted(sw('Inga lediga grannar i målgruppen.|No available neighbours match the audience.')),
          row(
            btn(sw('Checka in|Check in'), () => run('biz.in', { n, other: guest.value,value:destination.value }), 'person', true),
            btn(sw('Baka|Bake'), () => b.go('pantry')),
          ),
          muted(
            sw(
              'Stäng boken för att låta tiden gå. Öppna igen för att ta betalt efter minst 5 minuter.|Close the book to resume time. Collect payment after at least 5 minutes.',
            ),
          ),
        ),
      );
      for (const tab of v.tabs)
        group.append(
          panel(
            heading(role(s.people[tab.guest])),
            floors.length>1&&tab.paused===undefined&&locate(tab.guest),
            floors.length>1&&tab.walk?.length&&tag(sw('Mål · |Destination · ')+floorName(tab.walk.at(-1)?.level??0)),
            tag(sw(tab.paused!==undefined?'Pausad|Paused':!arrived(s.people[tab.guest],tab.walk)?'På väg|On the way':s.people[tab.guest].anim.id==='eat'?'Äter|Eating':s.people[tab.guest].cafeVisit?.seatObj?'Vid bordet|Seated':'På plats|Arrived')),
            tab.table &&
              lot.objects[tab.table] &&
              tag(sw('Bord |Table ') + lot.objects[tab.table].x + ', ' + lot.objects[tab.table].z),
            tab.requested !== undefined &&
              tag((tab.servedAt !== undefined ? '✓ ' : '') + sw(equipment[tab.requested])),
            tab.welcomed && tag(sw('Välkomnad|Welcomed')),
            tab.choice &&
              tab.choice === v.forSale &&
              !tab.purchased &&
              act('Sälj vald vara|Sell chosen item', 'biz.sell', { n, other: tab.guest }),
            row(tag(time(tab.start)), tag(money(subtotal(tab, now))), tag('× ' + tab.served)),
            row(
              act(
                tab.paused === undefined ? 'Pausa besök|Pause visit' : 'Återinträde|Re-enter',
                'biz.pause',
                { n, other: tab.guest },
              ),
              tab.paused === undefined &&
                kitchen(v) &&
                teaching(v) &&
                !tab.teacher && tab.lesson === undefined &&
                act('Undervisa $0,50/min|Teach $0.50/min', 'biz.teach', { n, other: tab.guest }),
              tab.paused === undefined &&
                v.activity !== 'shop' &&
                (tab.teacher && tab.lesson===undefined
                  ? act('Avboka lektion|Cancel lesson', 'biz.stop', { n, other: tab.guest })
                  :tab.lesson !== undefined
                  ? act('Avsluta lektion|End lesson', 'biz.stop', { n, other: tab.guest })
                  : act(!kitchen(v) ? 'Undervisa $0.50/min|Teach $0.50/min' : 'Servera|Serve', 'biz.serve', {
                      n,
                      other: tab.guest,
                    })),
              act('Ta betalt|Settle', 'biz.out', { n, other: tab.guest }),
            ),
          ),
        );
      group.append(
        panel(
          heading(sw('Personal|Staff')),
          muted(
            sw(
              '$7.20 per gästtimme och anställd. Köket använder två råvaror för fyra portioner. Rast efter fem uppgifter.|$7.20 per visitor hour per worker. Kitchen uses two ingredients for four servings. Break after five tasks.',
            ),
          ),
          hire,
          btn(sw('Anställ|Hire'), () => run('biz.staff', { n, other: hire.value })),
          row(
            ...v.staff.map((other) =>
              act('− ' + (s.people[other]?.firstName || other), 'biz.staff', { n, other }),
            ),
          ),
          ...v.staff
            .filter((id) => s.people[id])
            .map((other) => {
              const u = s.people[other],
                state = profile(s, u).score;
              const position = select(
                opts(['Servering|Service', 'Kök|Kitchen', 'Disk|Dishes', 'Värd|Host']),
                String(state.position || 0),
              );
              const backup = select(
                [
                  ['-1', sw('Ingen extra roll|No second role')],
                  ...opts(['Servering|Service', 'Kök|Kitchen', 'Disk|Dishes', 'Värd|Host']),
                ],
                String(state.backup ?? -1),
              );
              const shift = select(
                opts(['Hela dygnet|All day', '06:00–14:00', '14:00–22:00', '22:00–06:00']),
                String(state.shift || 0),
              );
              return box(
                line(
                  u.firstName +
                    ' · ' +
                    sw(
                      state.breakUntil > now
                        ? 'Rast|Break'
                        : onShift(s, other)
                          ? 'I tjänst|Working'
                          : 'Ledig|Off duty',
                    ),
                ),
                floors.length>1&&locate(u.id,true),
                grid(position, shift),
                backup,
                btn(sw('Spara pass|Save shift'), () =>
                  run('biz.shift', {
                    n,
                    other,
                    value: position.value + ',' + shift.value + ',' + backup.value,
                  }),
                ),
              );
            }),
          line(
            sw('Anseende |Renown ') + v.stars + sw(' · Lediga poäng | · Available points ') + freePoints(v),
          ),
          muted(
            sw(
              'Var tionde stjärna ger en poäng. Välj bättre relationer, mättare gäster eller högre pris per portion.|Every ten stars earn one point. Improve relationships, serve more filling food or charge more per plate.',
            ),
          ),
          row(
            ...['Vänskap|Friendship', 'Service', 'Premium'].map((l, j) =>
              act(sw(l) + ' ' + perks(v)[j] + '/3', 'biz.perk', { value: String(j + 1), n }),
            ),
          ),
          ...v.receipts.map(line),
        ),
      );
    }
  }
  if (i === 7) {
    const height = h('input', {
        type: 'range',
        attrs: { min: 0, max: 12, step: 1 },
        value: String((z.height || 0) + 6),
      }),
      nick = textInput(me.choice.nick || '', 20),
      middle = textInput(p.middleName || '', 25),
      order = check(sw('Efternamn först|Family name first'), p.surnameFirst);
    group.append(
      panel(
        show(p),
        field(sw('Längd|Height'), height),
        field(sw('Smeknamn|Nickname'), nick),
        field(sw('Mellannamn|Middle name'), middle),
        order.view,
        btn(
          sw('Spara|Save'),
          () => {
            if (run('names', { value: middle.value, n: Number(order.el.checked) }))
              run('look', { n: +height.value, value: nick.value });
          },
          'person',
          true,
        ),
      ),
    );
    for (const [n, name] of [
      'Hår|Hair',
      'Höger öga|Right eye',
      'Vänster strumpa|Left sock',
      'Höger strumpa|Right sock',
      'Vänster öga|Left eye',
    ].entries()) {
      const picker = h('input', {
        type: 'color',
        value: [
          p.appearance.hair.color,
          me.choice.eye || p.appearance.face.eyeColor,
          me.choice.sock || '#409887',
          p.appearance.rightSock || '#409887',
          p.appearance.face.eyeColor,
        ][n],
      });
      group.append(
        row(
          field(sw(name), picker),
          btn(sw('Välj färg|Set colour'), () => run('tone', { n, value: picker.value })),
        ),
      );
    }
    group.append(
      row(
        ...[
          'Fräknar|Freckles',
          'Glasögon|Glasses',
          'Medicinskt ID|Medical ID',
          'Stomipåse|Ostomy pouch',
          'Kroppsbehåring|Body hair',
        ].map((l, n) => act((z['style' + n] ? '✓ ' : '') + sw(l), 'style', { n })),
      ),
    );
  }
  return group;
}
export const arcPages: Page[] = pages.map((id, i) => ({
  id,
  group: [2, 3, 7].includes(i) ? 'family' : 'day',
  icon: icons[i],
  title: () => sw(titles[i]),
  draw: (b) => draw(b, i),
}));
