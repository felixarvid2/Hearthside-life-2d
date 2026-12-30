import {performances} from './performances'
import {localOrGuest} from '../../sim/city/residents';
import {
  h,
  t,
  btn,
  box,
  panel,
  row,
  field,
  tag,
  heading,
  muted,
  select,
  check,
  portrait,
  personOptions,
  dayName,
  dateTime,
  time,
  type Book,
  type Page,
} from './kit';
import { here } from '../../life/evening';
import { marketDay, publicPlace, together, type VillageAction } from '../../life/village';
import { camera } from './station';
import { drawSample, agePose } from '../../../pixel/quarter';
import { ages } from '../../../pixel/gestures';
import names from './sceneNames.json';
const sections = [
  'Slå dig ner|Från hand till hand|De första åren|Efter skolan|Sju sätt att vänta|Provrummet|Hjälpas åt hemma|Verkstaden|Överraskningen|Ett år till|Gatan|Stammisar|Väder|Djurliv|Skolvägen|Butiker|Resor|Grannar|Gemensamma projekt|Kvartersdagen',
  'Take a seat|Hand to hand|First years|After school|Waiting|Fitting room|Helping at home|Workshop|Surprise|Birthday|The street|Regulars|Weather|Wildlife|School run|Shops|Travel|Neighbours|Community projects|Street fair',
];
const en =
  'Find a seat|Pull out a chair|Sit down|Dinner|Leave the table|Bakery counter|Warm cup|Present|Pass the bread|House key|Rattle|Peekaboo|Crawl|First steps|Bedtime|Coming home|Pencil case|Maths|Get help|Finished|Waiting|Hallway|Reunion|Greeting|Long wait|Pick clothes|Get dressed|Coat|Mirror|Shoes|Clear table|Prepare|Wash|Dry|Final touches|Sketch|Assemble|Paint|Test|Wrap|Plan|Decorate|Hide|Lookout|Surprise|Cake|Candles|Blow|Open present|Family photo|06:00|08:00|12:00|17:00|22:00|Park|Café|Library|Pier|Club|Sun|Clouds|Rain|Snow|Clearing|Bird feeder|Flowers|Shore|Tree|Dusk|School run|School ends|Park|Club|Home time|Opening|Delivery|Window|Rush hour|Closing|Bike path|Quay|Boarding|Crossing|Arrival|Welcome|Tool|Moving day|Encounter|Apology|Proposal|Prepare|Build|Care|Harvest|08:00|11:00|14:00|18:00|21:00'.split(
    '|',
  );
const translated = (sv: string, en: string) => t(sv, en).split('|');
const opts = (labels: string[]) => labels.map((n, i) => [String(i), n] as const);
const choose = (sv: string, en: string, n: number) => select(opts(translated(sv, en)), String(n));
function act(b: Book, action: string, extra: Partial<VillageAction> = {}, close = false) {
  const ok = b.run({ kind: 'village', personId: b.p.id, action, ...extra }, undefined, !close);
  if (ok && close) b.close();
  return ok;
}
function fold(label: string, ...items: HTMLElement[]) {
  return h('details', { class: 'village-fold' }, h('summary', { text: label }), box(...items));
}
const title = () => t('Kvartersliv', 'Neighbourhood life');
const motions = () => t('Rörelser', 'Movements');
export const viewer: Page = {
  id: 'viewer',
  group: 'family',
  icon: 'camera',
  title: motions,
  draw(b) {
    const { api, p } = b;
    const group = select(
      opts(
        translated(sections[0], sections[1]).map(
          (v, i) => Math.floor((i + 131) / 10) + '.' + ((i + 1) % 10) + ' · ' + v,
        ),
      ),
    );
    group.setAttribute('aria-label', t('Tema', 'Theme'));
    const age = select(
      ages.map((a, i) => [
        a,
        translated(
          'Bebis|Småbarn|Barn|Tonåring|Ung vuxen|Vuxen|Äldre',
          'Baby|Toddler|Child|Teen|Young adult|Adult|Elder',
        )[i],
      ]),
      p.lifeStage,
    );
    const situations = h('select', { class: 'text-input' }),
      variants = row(),
      canvas = h('canvas', { class: 'scene15', attrs: { width: 154, height: 80, 'aria-label': motions() } });
    situations.setAttribute('aria-label', t('Situation', 'Situation'));
    const count = tag(''),
      caption = heading(''),
      still = api.settings().reducedMotion;
    let scene = 0,
      index = 0,
      back = false,
      paused = still,
      at = 0,
      last = 0;
    function paint() {
      drawSample(canvas, p, age.value, scene, index, at, back, paused && at === 0);
    }
    function frame(now: number) {
      if (!canvas.isConnected) return;
      if (!out.hidden && now - last > 60) {
        if (!paused) at += Math.min(0.2, (now - last) / 1000);
        last = now;
        paint();
      }
      requestAnimationFrame(frame);
    }
    function show(n: number, i: number) {
      scene = (n + 100) % 100;
      index = i;
      at = 0;
      group.value = String(Math.floor(scene / 5));
      const start = +group.value * 5;
      situations.replaceChildren(
        ...names
          .slice(start, start + 5)
          .map((v, j) => h('option', { value: String(j + start), text: t(v, en[start + j]) })),
      );
      situations.value = String(scene);
      count.textContent = scene * 4 + index + 1 + ' / 400';
      caption.textContent = names[scene] === en[scene] ? names[scene] : t(names[scene], en[scene]);
      variants.replaceChildren(
        ...[0, 1, 2, 3].map((k) => btn(String(k + 1), () => show(scene, k), undefined, k === index)),
      );
      paint();
    }
    group.onchange = () => show(+group.value * 5, 0);
    situations.onchange = () => show(+situations.value, 0);
    age.onchange = () => {
      if (b.focus === 'age' || (scene >= 20 && scene < 25)) {
        const [n, i] = agePose(age.value, true);
        show(n, i);
      } else paint();
    };
    const toggle = btn(paused ? t('Spela', 'Play') : t('Paus', 'Pause'), () => {
      paused = !paused;
      toggle.textContent = paused ? t('Spela', 'Play') : t('Paus', 'Pause');
    });
    const run = (delta: number) => {
      const k = (scene * 4 + index + delta + 400) % 400;
      show(Math.floor(k / 4), k % 4);
    };
    const out = box(
      panel(
        row(caption, count),
        canvas,
        row(
          btn('◀', () => run(-1)),
          toggle,
          btn(t('Vänd', 'Turn'), () => {
            back = !back;
            paint();
          }),
          btn('▶', () => run(1)),
        ),
        variants,
        field(t('Tema', 'Theme'), group),
        field(t('Situation', 'Situation'), situations),
        field(t('Visa ålder', 'Preview age'), age),
        row(
          btn(t('Vänta', 'Wait'), () => {
            const [n, i] = agePose(age.value, false);
            show(n, i);
          }),
          btn(t('Hälsa', 'Greet'), () => {
            const [n, i] = agePose(age.value, true);
            show(n, i);
          }),
        ),
        muted(
          t(
            'Testa posen i spelvyn i 15 spelminuter. Personen behåller sin ålder.',
            'Test a pose in the live view for 15 game minutes. Your character keeps their age.',
          ),
        ),
        btn(
          t('Prova i spelvyn', 'Preview in live view'),
          () => act(b, 'scene', { n: scene, variant: index }, true),
          'star',
          true,
        ),
        btn(title(), () => b.go('village')),
      ),
    );
    if (b.focus === 'age') {
      const [n, i] = agePose(age.value, true);
      show(n, i);
    } else show(0, 0);
    requestAnimationFrame(frame);
    return performances(b,out);
  },
};
export const village: Page = {
  id: 'village',
  group: 'day',
  icon: 'social',
  title,
  draw(b) {
    const { s, p, now, home } = b,
      j = s.journal!,
      v = j.village,
      l = s.lots[s.activeLotId],
      market = marketDay(s);
    const fair = v.fair,
      places = Object.values(s.lots).filter(publicPlace);
    const people = Object.values(s.people),
      others = people.filter((q) => q !== p && !['baby', 'toddler'].includes(q.lifeStage));
    const road = Object.values(s.passages ?? {})
      .filter(r => r.start <= now && now < r.end && r.people.length)
      .sort((a,b) => a.end - b.end)
      .flatMap(r => r.people.filter(id=>s.people[id]).map(id=>({
        id, to: r.to, end: r.end, service: r.ticket?.line
      })));
    const zone = (id: string) =>
      s.lots[id]?.name ||
      (
        {
          home: t('Hem', 'Home'),
          work: t('Jobbet', 'Work'),
          school: t('Skolan', 'School'),
          errand: t('Ärende', 'Errand'),
        } as Record<string, string>
      )[id] ||
      '–';
    const name = (id: string) => s.people[id]?.firstName || '–';
    const go = (id: string) =>
      btn(t('Res dit', 'Go there'), () => {
        const r = b.api.travel?.([p.id], id);
        if (r && b.result(r, undefined, false)) b.close();
      });
    const info = panel(
      heading(l.name, 'home'),
      row(
        tag(time(now)),
        tag(market ? t('Kvartersdag', 'Street fair') : dayName(b.day)),
        btn(motions(), () => b.go('viewer'), 'camera', true),
      ),
    );
    const out = box(info);
    if (b.focus && s.people[b.focus] && s.people[b.focus] !== p) {
      const person = s.people[b.focus],
        r = road.find((t) => t.id === person.id);
      if (r)
        out.append(
          panel(
            row(
              portrait(person),
              tag(person.firstName + ' → ' + zone(r.to)),
              !!s.lots[r.to]?.venueType && go(r.to),
            ),
          ),
        );
    }
    const o = v.offers[home.id];
    if (o && o.until > now && s.people[o.guest])
      out.append(
        panel(
          heading(name(o.guest) + ' · ' + time(o.until), 'social'),
          muted(
            translated(
              'Kan jag hälsa på?|Kan jag låna en skruvmejsel?|Ska vi ses en stund?',
              'Can I visit?|May I borrow a screwdriver?|Can we meet today?',
            )[o.kind],
          ),
          row(
            btn(t('Ja', 'Yes'), () => act(b, 'yes', {}, true)),
            btn(t('Nej tack', 'No thanks'), () => act(b, 'no')),
          ),
        ),
      );
    if (v.loans[p.id])
      out.append(
        panel(
          row(
            tag('🛠 ' + name(v.loans[p.id])),
            btn(t('Ta tillbaka verktyg', 'Collect tool'), () => act(b, 'returnTool')),
          ),
        ),
      );
    const local = others.filter((q) => here(q, l.id)),
      who = select(personOptions(local), b.focus);
    const activities = translated(
      'Ge min modell|Diska ihop|Läxhjälp|Bygg ihop|Bli sams|Räck över kopp|Tittut|Slå in paket|Skicka bröd',
      'Give my model|Wash up|Study|Build together|Make peace|Pass cup|Peekaboo|Wrap gift|Pass bread',
    );
    const which = select(
      together.map((a, i) => [a, activities[i]]),
      'passCup',
    );
    if (local.length)
      out.append(
        panel(
          heading(t('Tillsammans', 'Together'), 'family'),
          row(who, which),
          btn(
            t('Gör tillsammans', 'Do together'),
            () => act(b, which.value, { id: who.value }, true),
            'social',
            true,
          ),
        ),
      );
    const party = v.parties[home.id];
    const grow = check(t('Byt åldersgrupp när ljusen släcks', 'Age up at candle time'));
    const guests = others
      .filter((q) => q.householdId !== home.id)
      .map((q) => ({ q, ...check(q.firstName + ' ' + q.lastName) }));
    const celebrate = panel(heading(t('Födelsedagskalas', 'Birthday party'), 'star'));
    if (party && party.end > now) {
      celebrate.append(
        tag(name(party.who) + ' · ' + time(party.end)),
        muted(
          translated(
            'Planering|Dekorera|Göm er|Håll utkik|Överraskning|Tårtan kommer|Tänd ljusen|Blås ut|Presenter|Familjefoto',
            'Plan|Decorate|Hide|Watch|Surprise|Cake|Light candles|Blow|Presents|Photo',
          )[Math.floor((now - party.at) / 10)],
        ),
        btn(t('Avsluta kalaset', 'End party'), () => act(b, 'cancel')),
      );
    } else {
      celebrate.append(
        muted(
          t(
            '100 min · Familjen på plats är med. Bjud in högst 12 lediga grannar.',
            '100 min · Family on site joins in. Invite up to 12 free neighbours.',
          ),
        ),
        fold(t('Gäster', 'Guests'), ...guests.map((g) => g.view)),
      );
      if (s.settings.aging !== 'off' && p.lifeStage !== 'elder') celebrate.append(grow.view);
      celebrate.append(
        btn(
          t('Fira ', 'Celebrate ') + p.firstName,
          () =>
            act(
              b,
              'birthday',
              {
                flag: grow.el.checked,
                ids: guests
                  .filter((g) => g.el.checked)
                  .map((g) => g.q.id)
                  .slice(0, 12),
              },
              true,
            ),
          'star',
          true,
        ),
      );
    }
    out.append(celebrate);
    if (party && party.end > now) out.append(camera(b));
    const street = panel(heading(t('På gatan', 'On the street'), 'map'));
    const m = v.regulars;
    if (m.day === b.day && m.people.length && now % 1440 < 810)
      street.append(
        row(tag('♟ ' + m.people.map(name).join(' + ') + ' · ' + zone(m.lot) + ' · ' + m.moves + (m.lastMove?' · '+m.lastMove:'')), go(m.lot)),
      );
    const guestsHere = others.filter((q) => q.householdId !== home.id && localOrGuest(s,q) && q.location.lotId!==s.activeLotId);
    const invite = select(personOptions(guestsHere), b.focus);
    if (guestsHere.length)
      street.append(
        row(
          invite,
          btn(t('Bjud hem', 'Invite'), () => act(b, 'ask', { id: invite.value }, true)),
        ),
      );
    for (const r of road)
      street.append(
        row(
          portrait(s.people[r.id]),
          tag([name(r.id),r.service,'→',zone(r.to),time(r.end)].filter(Boolean).join(' ')),
          btn(t('Följ','Follow'), () => {b.close(); b.api.view.focusPerson(r.id);},'center'),
          s.lots[r.to]?.venueType && go(r.to),
        ),
      );
    const fav = Object.entries(v.favorites)
      .filter(([id, f]) => f.count > 1 && s.people[id])
      .slice(0, 12)
      .map(([id, f]) => row(tag(name(id) + ' · ' + zone(f.lot) + ' × ' + f.count), go(f.lot)));
    if (fav.length) street.append(fold(t('Stammisar', 'Regulars'), ...fav));
    out.append(street);
    const fairPage = panel(
      heading(t('Kvartersdagen', 'Street fair'), 'star'),
      muted(
        t(
          'Lördagar 08:00–22:00. Välj plats på en offentlig tomt. Anmäl en butik för att sälja ur lagret.',
          'Saturdays 08:00–22:00. Choose a public lot on site. Register a store to sell from stock.',
        ),
      ),
    );
    if (fair.lot) {
      fairPage.append(
        row(tag(zone(fair.lot) + ' · ' + dateTime(fair.day * 1440 + 480)), go(fair.lot)),
        tag(t('Besökare ', 'Visitors ') + fair.people.length + t(' · Sålt ', ' · Sold ') + fair.sold),
      );
      const shops = j.trades[home.id]?.shops || [];
      shops.forEach((shop, n) => {
        if ([0, 1, 2, 3, 11].includes(shop.type))
          fairPage.append(
            btn(
              (fair.shops.includes(shop.branch?.key || '') ? '✓ ' : '+ ') + shop.name + ' · ' + shop.stock,
              () => act(b, 'stall', { n }),
            ),
          );
      });
    }
    if (publicPlace(l) || (!places.length && l.id === home.homeLotId))
      fairPage.append(
        row(
          btn(t('Välj plats', 'Set location'), () => act(b, 'market')),
          btn(t('Ordna extra marknad', 'Host extra fair'), () => act(b, 'market', { flag: true })),
        ),
      );
    else if (places.length) {
      const where = select(places.map((x) => [x.id, x.name]));
      fairPage.append(
        row(
          where,
          btn(t('Besök plats', 'Visit venue'), () => {
            const r = b.api.travel?.([p.id], where.value);
            if (r && b.result(r, undefined, false)) b.close();
          }),
        ),
      );
    }
    out.append(fairPage);
    const park = panel(heading(t('Gröna platser', 'Green spaces'), 'home'));
    const nature = choose(
      'Ta bort|Vid entrén|Lugn plats',
      'Remove|By entrance|Quiet spot',
      v.feeders[l.id] || 0,
    );
    if (publicPlace(l) || l.id === home.homeLotId)
      park.append(
        row(
          nature,
          btn(t('Fågelbord', 'Bird feeder'), () => act(b, 'feeders', { n: +nature.value })),
          btn(
            v.flowers[l.id] ? t('Ta bort blommor', 'Remove flowers') : t('Plantera blommor', 'Plant flowers'),
            () => act(b, 'flowers', { n: v.flowers[l.id] ? 0 : 1 }),
          ),
        ),
      );
    const build = v.garden[l.id],
      kind = choose('Odling|Bänk|Lekplats', 'Garden|Bench|Playground', build?.type || 0);
    if (publicPlace(l))
      park.append(
        build
          ? row(
              tag(kind.selectedOptions[0].text + ' · ' + build.step + '/5'),
              build.step===5&&!build.object&&btn(t('Placera ut','Place project'),()=>act(b,'install')),
              build.step < 5 && btn(t('Hjälp till', 'Contribute'), () => act(b, 'contribute', {}, true)),
            )
          : row(
              kind,
              btn(t('Starta projekt', 'Start project'), () => act(b, 'build', { n: +kind.value })),
            ),
      );
    const school = select(
      [['', t('Gå hem direkt', 'Go straight home')], ...places.map((x) => [x.id, x.name] as const)],
      v.school,
    );
    const until = select(
      [960, 1020, 1080, 1140, 1200].map((n) => [String(n), time(n)]),
      String(v.curfew),
    );
    park.append(
      field(t('Efter skolan · grannbarn', 'After school · local pupils'), school),
      row(
        until,
        btn(t('Spara hemgång', 'Save curfew'), () => act(b, 'school', { id: school.value, n: +until.value })),
      ),
    );
    out.append(park);
    if (!party || party.end <= now) out.append(camera(b));
    const crowd = choose('Av|Lugnt|Livligt', 'Off|Quiet|Busy', v.crowd),
      visits = choose('Av|Ibland|Dagligen', 'Off|Sometimes|Daily', v.visits);
    crowd.onchange = () => act(b, 'crowd', { n: +crowd.value });
    visits.onchange = () => act(b, 'visits', { n: +visits.value });
    out.append(
      panel(
        row(field(t('Folkliv', 'Street activity'), crowd), field(t('Förfrågningar', 'Requests'), visits)),
        fold(t('Hänt i kvarteret', 'Local news'), ...v.history.map(muted)),
      ),
    );
    return out;
  },
};
