import { careerTools } from '../hud/jobBoard';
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
  line,
  tag,
  h,
  select,
  field,
  muted,
  grid,
  textInput,
  numberInput,
  dateTime,
} from './kit';
import { shift, type TradeAction } from '../../life/enterprise';
const run = (b: Book, action: TradeAction['action'], choice = 0, value = '', index = 0) =>
  b.run({ kind: 'trade', personId: b.p.id, action, choice, value, index });
const list = (sv: string, en: string, chosen = 0) =>
  select(
    t(sv, en)
      .split('|')
      .map((x, i) => [String(i), x] as const),
    String(chosen),
  );
export const shifts: Page = {
  id: 'shifts',
  group: 'day',
  icon: 'briefcase',
  title: () => t('Följ med', 'Join shift'),
  draw(b) {
    const { s, p } = b,
      x = s.journal!.trades[b.home.id],
      job = shift(p),
      track = x?.shifts[p.id],
      course = x?.courses[p.id];
    const path = list('Natur|Samhälle|Estetik', 'Science|Social sciences|Arts', course?.track);
    path.disabled = !!course;
    const stage = job && job.key === track?.key ? track.step : 0;
    const lesson = job?.steps[stage]?.split('|');
    const career = p.career && b.api.content.careers[p.career.careerId];
    return box(
      career && (career.freelance || career.active)
        ? panel(
            heading(tr(career.name)),
            careerTools(b.sh, p, b.close, b.refresh),
            btn(t('Karriär', 'Career'), () => {
              b.close();
              b.sh.openPanel('person', { personId: p.id, tab: 'career' });
            }),
          )
        : panel(
            heading(
              job
                ? job.job === 'school'
                  ? t('Skola', 'School')
                  : tr(b.api.content.careers[job.job].name)
                : t('Arbete och skola', 'Work and school'),
            ),
            job
              ? box(
                  ...job.steps.map((name, i) =>
                    line(
                      (i < stage ? '✓ ' : i === stage ? '➤ ' : '○ ') +
                        name.split('|')[document.documentElement.lang === 'sv' ? 0 : 1],
                    ),
                  ),
                  lesson && (!track || track.last <= b.now)
                    ? row(
                        btn(t(lesson[0], lesson[1]), () => run(b, 'task'), 'star', true),
                        btn(
                          job.job === 'school'
                            ? t('Med klassen', 'With class')
                            : t('Med kollega', 'With colleague'),
                          () => run(b, 'task', 1),
                        ),
                        btn(
                          job.job === 'school'
                            ? t('Fråga läraren', 'Ask teacher')
                            : t('Fråga chefen', 'Ask manager'),
                          () => run(b, 'task', 2),
                        ),
                      )
                    : muted(
                        lesson
                          ? t('Nästa uppgift om ', 'Next task in ') + Math.ceil(track!.last - b.now) + ' min'
                          : t('Klart för idag', 'Finished for today'),
                      ),
                )
              : line(
                  t(
                    'Öppna sidan när personen är på jobbet eller i skolan. Annars sköts passet automatiskt.',
                    'Open this page at work or school to participate. Otherwise the shift runs automatically.',
                  ),
                ),
            !job &&
              btn(t('Karriär', 'Career'), () => {
                b.close();
                b.sh.openPanel('person', { personId: p.id, tab: 'career' });
              }),
            tag(t('Samarbete ', 'Teamwork ') + (track?.rapport || 0)),
          ),
      panel(
        heading(p.lifeStage === 'teen' ? t('Gymnasium', 'High school') : t('Högskola', 'College')),
        path,
        tag((course?.credits || 0) + '/6'),
        (course?.credits ?? 0) >= 6
          ? heading(t('Examensbevis', 'Diploma'), 'star')
          : row(
              btn(t('Studera', 'Study'), () => run(b, 'college', +path.value)),
              !course?.aid
                ? btn(t('Studera med bidrag', 'Study with grant'), () =>
                    run(b, 'college', +path.value, 'aid'),
                  )
                : null,
              course && !course.housing
                ? btn(t('Studentrum · 45', 'Student room · 45'), () => run(b, 'housing'))
                : null,
            ),
        muted(
          t(
            'En kurs per dag. Studentrummet sänker avgiften från 25 till 12.',
            'One class a day. Student housing cuts tuition from 25 to 12.',
          ),
        ),
      ),
    );
  },
};
import { sectors, supplies, jobs, units, running } from '../../life/branches';
export const shops: Page = {
  id: 'shops',
  group: 'day',
  icon: 'money',
  title: () => t('Familjeföretag', 'Family business'),
  draw(b) {
    const x = b.s.journal!.trades[b.home.id];
    const name = h('input', {
      class: 'text-input',
      attrs: { maxlength: '30', placeholder: t('Namn', 'Name') },
    });
    const kind = select(sectors.map(([sv, en], i) => [String(i), t(sv, en)]));
    return box(
      btn(t('Kassor och pass','Tills and shifts'),()=>b.go('station'),'money'),
      panel(
        row(
          tag(
            t('Veckans resultat ', 'Weekly net ') +
              (x?.shops || []).reduce(
                (sum, z) => sum + (z.branch?.week === Math.floor(b.day / 7) ? z.branch.total : 0),
                0,
              ),
          ),
          name,
          kind,
          btn(t('Öppna · 200', 'Open · 200'), () => run(b, 'open', +kind.value, name.value), 'plus', true),
        ),
        row(
          tag(t('Skörd ', 'Produce ') + (x?.produce ?? 0)),
          btn(
            x?.keep
              ? t('Sälj skörden automatiskt', 'Auto-sell harvest')
              : t('Behåll skörden', 'Keep harvest'),
            () => run(b, 'keep'),
          ),
        ),
      ),
      ...(x?.shops || []).map((shop, i) => {
        const act = (a: TradeAction['action'], n = 0, v = '') => run(b, a, n, v, i);
        const details = shop.branch;
        const manager = textInput(details?.manager || '', 24),
          wage = numberInput(details?.wage ?? 22, 10, 100);
        const staffView = row(
          field(t('Ansvarig', 'Manager'), manager),
          field(t('Dagslön', 'Daily wage'), wage),
          btn(t('Spara schema', 'Set schedule'), () => act('supervise', +wage.value, manager.value)),
        );
        const lot = b.s.lots[b.s.activeLotId],
          site = details?.lot && b.s.lots[details.lot];
        const choices = Object.values(lot.objects).filter((o) => shop.type===12?o.defId==='billiard-table':
          ['tables', 'kitchen', 'hobby', 'outdoor', 'study'].includes(
            b.api.content.objects[o.defId]?.category,
          ),
        );
        const names = t('Arbetsbänk|Ugn|Disk|Kassa', 'Workbench|Oven|Counter|Till').split('|');
        const recipe = select([
          ['', t('Vanligt bröd', 'Bread')],
          ...b.s
            .journal!.family.recipes.filter((r) => r.learned.includes(b.p.id))
            .map((r) => [r.name, r.name] as const),
        ]);
        const stations = h(
          'details',
          { attrs: { id: 'stations-' + i } },
          h('summary', {
            text: t('Inred arbetsplats', 'Fit out premises') + ' · ' + (site ? site.name : lot.name),
          }),
          muted(
            t(
              'Välj möbler på den aktuella tomten. Ett bord eller en bänk kan vara kassa.',
              'Pick furniture on this lot. A table or counter can be a till.',
            ),
          ),
          ...names.flatMap((label, k) => {
            if (k !== 3 && shop.type !== 3) return [];
            const obj = select(
              choices
                .filter((o) => k !== 1 || b.api.content.objects[o.defId].subcategory === 'stove')
                .map((o) => [o.id, tr(b.api.content.objects[o.defId].name) + ' · ' + o.x + ',' + o.z]),
              details?.station[k],
            );
            return [
              row(
                field(shop.type===12?t("Biljardbord","Billiard table"):label, obj),
                btn(t('Koppla', 'Link') + (details?.station[k] ? ' ✓' : ''), () => {
                  if (act('station', k, obj.value))
                    document.getElementById('stations-' + i)?.setAttribute('open', '');
                }),
              ),
            ];
          }),
        );
        const jobsView =
          shop.type < 3
            ? box()
            : box(
                row(
                  tag(t('Lediga / lager ', 'Available / stock ') + shop.stock),
                  btn(t(...supplies[shop.type]) + ' · ' + units[shop.type], () => act('prepare')),
                ),
                btn(t(...jobs[shop.type]) + ' · ' + shop.price, () => act('service'), 'money', true),
                shop.type === 3 &&
                  row(
                    recipe,
                    btn(
                      t('Jobba vid ', 'Work at ') +
                        names[details?.phase || 0] +
                        ' · 20 min' +
                        (!details?.phase ? ' · 18' : ''),
                      () => act('bake', 0, recipe.value),
                      'pot',
                    ),
                  ),
                ...(details?.returns || []).map((r, k) =>
                  row(
                    tag(dateTime(r.end)),
                    r.tended
                      ? tag('✓')
                      : btn(
                          t(
                            [
                              '',
                              '',
                              '',
                              '',
                              'Mata och rasta',
                              'Serva cykeln',
                              'Servera frukost',
                              'Kontrollera båten',
                              '',
                              'Städa stugan',
                              'Återbruka material','Slå in modellen','Putsa bordet',
                            ][shop.type],
                            'Extra service',
                          ) + ' · 5',
                          () => act('tend', k),
                        ),
                  ),
                ),
              );
        const product = shop.type
          ? list('Sallad|Bakverk', 'Salad|Pastry', shop.product)
          : list('Grönsaker|Bakverk|Tavlor|Möbler', 'Produce|Pastries|Art|Furniture', shop.product);
        const staff = list('0|1|2|3', '0|1|2|3', shop.staff);
        const price = h('input', { class: 'text-input', type: 'number', attrs: { min: '5', max: '120' } });
        price.value = String(shop.price);
        const heir = select(
          b.people
            .filter(
              (p) => p.id !== shop.owner && ['teen', 'youngAdult', 'adult', 'elder'].includes(p.lifeStage),
            )
            .map((p) => [p.id, p.firstName] as const),
        );
        return panel(
          row(
            heading(shop.name),
            tag(b.s.people[shop.owner]?.firstName || '—'),
            tag('★ ' + shop.stars),
            tag(t('Resultat ', 'Net ') + shop.net),
          ),
          row(
            tag(t(...sectors[shop.type])),
            tag(running(shop, b.now) ? t('Öppet', 'Open') : t('Stängt', 'Closed')),
            tag(t('Kassa ', 'Till ') + (details?.till || 0)),
            tag(t('Vecka ', 'Week ') + (details?.week === Math.floor(b.day / 7) ? details.total : 0)),
            details?.manager && tag(details.manager),
          ),
          stations,
          site &&
            site.id !== lot.id &&
            btn(t('Åk till ', 'Go to ') + site.name, () => {
              const r = b.api.travel?.([b.p.id], site.id);
              if (r && b.result(r, undefined, false)) b.close();
            }),
          grid(
            shop.type >= 3
              ? jobsView
              : box(
                  row(
                    product,
                    btn(t('Byt vara', 'Change item'), () => act('menu', +product.value)),
                  ),
                  row(
                    tag(t('Lager ', 'Stock ') + shop.stock),
                    tag(t('Kvalitet ', 'Quality ') + shop.quality + '/5'),
                  ),
                  btn(shop.type ? t('Tillaga 3', 'Cook 3') : t('Tillverka 3', 'Make 3'), () => act('make')),
                ),
            box(
              field(t('Pris', 'Price'), price),
              btn(t('Sätt pris', 'Set price'), () => act('price', +price.value)),
            ),
          ),
          row(
            shop.type < 3 &&
              btn(
                shop.order
                  ? t('Servera eller sälj × ', 'Serve or sell × ') + shop.order
                  : t('Ta beställning', 'Take order'),
                () => act(shop.order ? 'serve' : 'order'),
                'check',
                true,
              ),
            btn(
              details?.closed ? t('Öppna igen', 'Reopen') : t('Stäng tills vidare', 'Close temporarily'),
              () => act('close'),
            ),
            btn(shop.evening ? '16:00–23:00 ⇄' : '07:00–16:00 ⇄', () => act('hours')),
            btn(t('Annonsera · 30', 'Advertise · 30'), () => act('advertise')),
          ),
          h(
            'details',
            {},
            h('summary', { text: t('Personal, omdömen och ägarbyte', 'Staff, reviews and ownership') }),
            row(
              field(t('Personal', 'Staff') + ' · ' + (details?.wage ?? 22), staff),
              btn(t('Spara', 'Save'), () => act('hire', +staff.value)),
            ),
            staffView,
            muted(
              t('Föregående vecka ', 'Last week ') +
                (details?.week === Math.floor(b.day / 7)
                  ? details.prior
                  : details?.week === Math.floor(b.day / 7) - 1
                    ? details.total
                    : 0),
            ),
            ...shop.history.map(muted),
            heir.options.length
              ? row(
                  heir,
                  btn(t('Överlåt', 'Hand over'), () => act('hand', 0, heir.value)),
                )
              : null,
          ),
        );
      }),
    );
  },
};
export const bank: Page = {
  id: 'bank',
  group: 'homes',
  icon: 'money',
  title: () => t('Bank och hyra', 'Bank and rent'),
  draw(b) {
    const x = b.s.journal!.trades[b.home.id];
    const lots = select(
      Object.values(b.s.lots)
        .filter((l) => l.kind === 'residential' && l.id !== b.home.homeLotId && !x?.properties.includes(l.id))
        .map((l) => [l.id, l.name] as const),
    );
    return box(
      panel(
        heading(t('Sparkonto', 'Savings') + ' · ' + (x?.bank || 0)),
        row(
          btn('+ 100', () => run(b, 'deposit')),
          btn('− 100', () => run(b, 'withdraw')),
        ),
        muted(t('1 % varje vecka', '1% weekly')),
      ),
      panel(
        heading(t('Bolån', 'Mortgage') + ' · ' + (x?.loan || 0)),
        row(
          btn('+ 1000', () => run(b, 'borrow')),
          btn('− 100', () => run(b, 'repay')),
        ),
        line(t('Dagligen betalar du 25 plus 0,5 % ränta.', 'Daily payment of 25 plus 0.5% interest.')),
      ),
      panel(
        heading(t('Hyresandelar', 'Rental shares')),
        line(t('Hyresintäkt 45 per dag och bostad.', 'Rental income of 45 per day per home.')),
        lots,
        btn(t('Investera · 3000', 'Invest · 3000'), () => run(b, 'property', 0, lots.value)),
        ...(x?.properties || []).map((id) => tag(b.s.lots[id]?.name || id)),
      ),
    );
  },
};
