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
  peer,
  pairFor,
  kin,
  like,
  subtotal,
  type ArcAction,
} from '../../life/arc';
import { onShift, publicVenue, roomCode, meets } from '../../life/cafe';
import { emotion, both } from '../../life/arcLife';
import { isAdult, mutualRomance } from '../../core/relations';
import { commitmentOf } from '../../sim/relationships';
import { computeRooms } from '../../world/rooms';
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
  steady: 'Fråga chans|Go steady',
  fika: 'Fika ihop|Café date',
  hands: 'Hålla handen|Hold hands',
  embrace: 'Kram|Hug',
  peck: 'En puss|A kiss',
  dance: 'Baldans|Prom dance',
};
const topics = ['Skratta ihop|Laugh together', 'Smid planer|Make plans', 'Ge stöd|Offer support'];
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
const subjects = ['Matte|Math', 'Språk|Language', 'Bild|Art'];
const role = (p: Person) => p.firstName + ' ' + p.lastName;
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
  group.append(tabs);
  const choose = (list: Person[], id = pages[i]) => {
    const sel = select(personOptions(list), b.focus);
    sel.onchange = () => b.go(id, p.id, sel.value);
    if (list.length) group.append(field(sw('Välj person|Choose person'), sel));
    return list.find((x) => x.id === sel.value);
  };
  const show = (a: Person) => row(portrait(a), heading(role(a)), tag(tr(a.lifeStage)));
  const teen = p.lifeStage === 'teen';
  if (i === 0) {
    const picks = people
      .filter((u) => u !== p && u.lifeStage !== 'baby')
      .map((u) => ({ u, ...check(u.firstName, true) }));
    const ids = () => picks.filter((v) => v.el.checked).map((v) => v.u.id);
    const food = select(recipes(b.api.content, p).map((r) => [r.id, tr(r.name)]));
    const groupAct = (label: string, v: string) =>
      btn(sw(label), () => run('group', { value: v, ids: ids() }, true));
    group.append(
      panel(
        heading(sw('Med ' + p.firstName + '|With ' + p.firstName), 'family'),
        row(...picks.map((a) => a.view)),
        field(sw('Recept|Recipe'), food),
        grid(
          btn(
            sw('Laga ihop|Cook together'),
            () => run('meal', { ids: ids(), value: food.value }, true),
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
      ),
    );
    group.append(
      panel(
        heading(sw('Söndagsmiddag|Sunday dinner')),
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
    for (const u of all.filter((u) => both(s, p, u)))
      group.append(
        panel(
          show(u),
          z['time.' + u.id] !== undefined
            ? muted(sw(topics[z['heard.' + u.id]]) + ' · ' + time(z['time.' + u.id]))
            : null,
          row(...topics.map((l, n) => act(l, 'topic', { n, other: u.id }, true))),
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
    if (z.lifestyle !== undefined)
      group.append(tag(sw('Livsstil · |Lifestyle · ') + sw(hobbies[z.lifestyle] || '')));
    group.append(
      panel(
        show(p),
        row(...(em.length ? em : ['calm']).map((k) => tag(sw(feelings[k] || 'Lugn|Calm')))),
        line(sw('Önskan · |Wish · ') + sw(hobbies[wish])),
        grid(...hobbies.map((l, n) => act(sw(l) + ' · ' + (z['habit' + n] || 0), 'growth', { n }, true))),
        muted(sw('Tre uppfyllda önskningar ger en talang.|Three fulfilled wishes unlock a talent.')),
        tag((z.points || 0) + ' ★'),
        row(
          ...['Logik|Logic', 'Konst|Art', 'Samtal|Conversation'].map((l, n) =>
            act((z['talent' + n] ? '✓ ' : '') + sw(l), 'reward', { n }),
          ),
        ),
      ),
    );
    group.append(
      panel(
        heading(sw('Berättelser vid frukost|Breakfast stories')),
        row(
          ...['Av|Off', 'Personligt|Personal', 'Alla|Everyone'].map((l, n) =>
            act(((hs.score.story || 0) === n ? '✓ ' : '') + sw(l), 'story', { n }),
          ),
        ),
        hs.score.story ? row(...hobbies.slice(0, 3).map((l, n) => act(l, 'morning', { n }))) : null,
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
      for (const u of people.filter((u) => !isAdult(u))) {
        const kid = profile(s, u),
          stage = phase(s, u);
        if (u.lifeStage === 'baby')
          group.append(
            row(
              tag(sw('Omsorg |Care ') + Math.min(4, kid.score.care || 0) + '/4'),
              kid.score.care >= 4 &&
                act(sw('Krypträna med |Floor time with ') + u.firstName, 'crawl', { other: u.id }, true),
            ),
          );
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
          field(sw('Fantasivän|Imaginary friend'), f),
          btn(sw('Spara|Save'), () => run('imaginary', { value: f.value })),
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
          q.location.kind === 'offlot' &&
            act('Bjud hem om 30 min|Invite in 30 min', 'inviteFriend', { other }, true),
          act('Bal som vänner|Prom as friends', 'friends', { other }, true),
        );
        if (peer(s, p, q)) {
          if (both(s, p, q)) card.append(row(...topics.map((l, n) => act(l, 'topic', { n, other }, true))));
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
                    .filter(([id]) => (x?.together ? id !== 'steady' : ['steady', 'fika'].includes(id)))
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
        if (q.householdId === p.householdId) {
          const places = select(
            Object.values(s.lots)
              .filter(
                (o) =>
                  ['park', 'cafe', 'arts', 'gym', 'market', 'library'].includes(o.venueType || '') &&
                  o.id !== s.activeLotId,
              )
              .map((o) => [o.id, o.name]),
          );
          if (places.options.length)
            group.append(
              panel(
                field(sw('Nästa stopp|Next stop'), places),
                btn(sw('Res på dejt|Travel together'), () =>
                  run('tripDate', { other: q.id, value: places.value }, true),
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
            ),
            panel(
              muted(
                sw(
                  'Boka vigseln via telefonen. Festen följer den sparade ordningen. Hembakat serveras först.|Book the ceremony by phone. The reception follows your saved order and serves home baking first.',
                ),
              ),
              field(sw('Meny och kläder|Menu and outfits'), name),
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
                  Math.round(hs.score['quality.' + c.id] / hs.score['crop.' + c.id]) +
                  '★',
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
    const equipment = [
      'Paj|Pie',
      'Glass|Ice cream',
      'Våfflor|Waffles',
      'Pizza|Pizza',
      'Fruktdryck|Fruit juice',
    ];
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
        muted(
          sw(
            'Köp utrustning en gång per hushåll. Använd spisen för tillagning.|Buy tools once per household. Use your stove for preparation.',
          ),
        ),
        ...(hs.batches || []).map((x) =>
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
            hs.score['cold.' + item.id]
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
      const activity = select(
        [
          ['cafe', sw('Kafé|Café')],
          ['pool', sw('Biljardkafé|Pool café')],
          ['class', sw('Matkurs|Cooking lessons')],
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
      const guest = select(personOptions(others.filter((u) => meets(v, u)))),
        hire = select(personOptions(others.filter(isAdult)));
      const ready = publicVenue(s, v);
      group.append(
        panel(
          heading(v.name, 'money'),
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
      const access: Record<string, string> = {
        staff: 'Personal|Staff',
        open: 'Kunder|Public',
        private: 'Privat|Private',
      };
      group.append(
        panel(
          heading(sw('Rum på bottenplan|Ground floor')),
          grid(
            ...computeRooms(lot, 0)
              .filter((r) => !r.outdoor)
              .map((r) =>
                act(
                  '#' +
                    r.id +
                    ' · ' +
                    r.tiles.length +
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
          ...others
            .filter((u) => meets(v, u) && arc.people[u.id]?.score['review.price.' + home.id + '.' + n] >= 3)
            .map((u) =>
              act(
                sw('Bjud tillbaka |Invite back ') + u.firstName + sw(' med sällskap| with company'),
                'biz.return',
                { n, other: u.id },
              ),
            ),
          guest.options.length
            ? field(sw('Ny gäst|New guest'), guest)
            : muted(sw('Inga lediga grannar i målgruppen.|No available neighbours match the audience.')),
          row(
            btn(sw('Checka in|Check in'), () => run('biz.in', { n, other: guest.value }), 'person', true),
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
            row(tag(time(tab.start)), tag(money(subtotal(tab, now))), tag('× ' + tab.served)),
            row(
              act(
                tab.paused === undefined ? 'Pausa besök|Pause visit' : 'Återinträde|Re-enter',
                'biz.pause',
                { n, other: tab.guest },
              ),
              tab.paused === undefined &&
                (tab.lesson !== undefined
                  ? act('Avsluta lektion|End lesson', 'biz.stop', { n, other: tab.guest })
                  : act(
                      v.activity === 'class' ? 'Undervisa $0.50/min|Teach $0.50/min' : 'Servera|Serve',
                      'biz.serve',
                      { n, other: tab.guest },
                    )),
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
                opts(['Servering|Service', 'Kök|Kitchen', 'Disk|Dishes']),
                String(state.position || 0),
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
                row(position, shift),
                btn(sw('Spara pass|Save shift'), () =>
                  run('biz.shift', { n, other, value: position.value + ',' + shift.value }),
                ),
              );
            }),
          line(sw('Anseende |Renown ') + v.stars + '/10'),
          row(
            ...['Vänskap|Friendship', 'Service', 'Premium'].map((l, j) =>
              act((v.perk === j + 1 ? '✓ ' : '') + sw(l), 'biz.perk', { value: String(j + 1), n }),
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
      nick = textInput(me.choice.nick || '', 20);
    group.append(
      panel(
        show(p),
        field(sw('Längd|Height'), height),
        field(sw('Smeknamn|Nickname'), nick),
        btn(sw('Spara|Save'), () => run('look', { n: +height.value, value: nick.value }), 'person', true),
      ),
    );
    for (const [n, name] of ['Hår|Hair', 'Höger öga|Right eye', 'Vänster strumpa|Left sock'].entries()) {
      const picker = h('input', {
        type: 'color',
        value: [
          p.appearance.hair.color,
          me.choice.eye || p.appearance.face.eyeColor,
          me.choice.sock || '#409887',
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
        ...['Fräknar|Freckles', 'Glasögon|Glasses', 'Armband|Wristband'].map((l, n) =>
          act((z['style' + n] ? '✓ ' : '') + sw(l), 'style', { n }),
        ),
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
