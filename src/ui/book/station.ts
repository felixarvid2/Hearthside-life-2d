import { displayArea } from '../../world/rooms';
import {
  h,
  t,
  tr,
  btn,
  box,
  panel,
  row,
  field,
  tag,
  heading,
  muted,
  select,
  textInput,
  numberInput,
  personOptions,
  dateTime,
  type Book,
  type Page,
} from './kit';
import { avatar } from '../../../pixel/figures';
import { currentOutfit } from '../../characters/outfits';
import { send } from './clubhouse';
import { project } from '../../life/station';
import { computeRooms } from '../../world/rooms';
import { board } from './studio/board';
import { route } from '../../life/branches';
import type { Game } from '../../game/Game';
const objectChoices = (b: Book) =>
  Object.values(b.s.lots[b.s.activeLotId].objects).map(
    (o) => [o.id, tr(b.api.content.objects[o.defId].name) + ' · ' + o.x + ', ' + o.z] as const,
  );
const tab = (b: Book, id: string, sv: string, en: string) => btn(t(sv, en), () => b.go(id));
export const station: Page = {
  id: 'station',
  group: 'studio',
  icon: 'money',
  title: () => t('Stationshuset', 'Station House'),
  draw(b) {
    const { s, home, p, api } = b,
      l = s.lots[s.activeLotId],
      k = s.journal!.evening.legacy,
      shops = s.journal!.trades[home.id]?.shops || [],
      people = Object.values(s.people);
    const out = box(
      row(
        tab(b, 'plans', 'Ritningar', 'Plans'),
        tab(b, 'atelier', 'Fasad och nycklar', 'Façade and keys'),
        tab(b, 'shops', 'Familjeföretag', 'Family business'),
      ),
    );
    const items = objectChoices(b);
    const levels = Array.from({ length: l.levels }, (_, i) => i),
      rooms = levels.flatMap((level) => computeRooms(l, level).filter((r) => !r.outdoor));
    const room = select(
      rooms.map((r, i) => [
        String(i),
        r.level +
          1 +
          ' · ' +
          displayArea(r) +
          ' m² · ' +
          (k.rooms[l.id + ':' + r.level + ':' + r.id] || String(i + 1)),
      ]),
    );
    const zone = select([
      ['home', t('Bostad', 'Home')],
      ['hall', t('Gemensam hall', 'Shared hall')],
      ...shops.map((x, i) => ['shop' + i, x.name] as const),
      ...personOptions(people.filter((w) => s.households[w.householdId]?.homeLotId)),
    ]);
    const destination = select(items),
      map = box(),
      info = muted('');
    const draw = () => {
      const r = rooms[+room.value],
        o = l.objects[destination.value],
        level = r?.level ?? 0;
      const m = board(l.width, l.depth);
      m.clear();
      m.picture(api.content, l, level);
      for (const q of r?.tiles || []) m.inset(q.x, q.z, 1, 1, '#ffb64788');
      if (o) {
        const paths = [route(l, api.content, o.id, false), route(l, api.content, o.id)];
        paths.forEach((path, i) => {
          for (const pos of path)
            if (pos.level === level) m.inset(pos.x, pos.z, 1, 1, i ? '#136252' : '#bb403b', i ? 0.32 : 0.12);
        });
        info.textContent = [t('Familj', 'Family'), t('Kund', 'Customer')]
          .map((x, i) => x + ' ' + (paths[i].length ? '✓' : '×'))
          .join(' · ');
      }
      map.replaceChildren(m.el);
    };
    if (rooms.length) {
      room.onchange = destination.onchange = draw;
      draw();
      out.append(
        panel(
          heading(t('Lokaler och gångvägar', 'Rooms and routes')),
          row(
            room,
            zone,
            btn(t('Tilldela', 'Assign'), () => {
              const r = rooms[+room.value];
              send(b, 'room', { id: String(r.id), n: r.level, value: zone.value });
            }),
          ),
          map,
          field(t('Provgå till', 'Test route to'), destination),
          info,
        ),
      );
    }
    const windows = Object.values(l.openings).filter((w) => api.content.openings[w.defId]?.kind === 'window');
    if (windows.length) {
      const win = select(windows.map((w) => [w.id, tr(api.content.openings[w.defId].name) + ' ' + w.wallId])),
        name = textInput('', 16);
      const range = (min: number, max: number) => h('input', { type: 'range', attrs: { min, max } }),
        width = range(6, 22),
        height = range(8, 32);
      const read = () => {
        const sign = k.signs[win.value];
        name.value = sign?.name || '';
        width.value = String(sign?.width || 22);
        height.value = String(sign?.height || 24);
      };
      win.onchange = read;
      read();
      out.append(
        panel(
          heading(t('Skyltfönster', 'Shop window')),
          win,
          row(
            field(t('Skylt', 'Sign'), name),
            field(t('Bredd', 'Width'), width),
            field(t('Höjd', 'Height'), height),
          ),
          btn(t('Sätt upp skylt', 'Hang sign'), () =>
            send(b, 'sign', { id: win.value, value: name.value, n: +width.value, m: +height.value }),
          ),
        ),
      );
    }
    if (!shops.length) return out;
    const n = Math.max(
        0,
        shops.findIndex((x, i) => String(i) === b.focus),
      ),
      x = shops[n],
      a = x.branch;
    const shop = select(
      shops.map((x, i) => [String(i), x.name]),
      String(n),
    );
    shop.onchange = () => b.go('station', p.id, shop.value);
    const amount = numberInput(100, 1, 100000),
      who = select(
        personOptions(people.filter((x) => ['teen', 'youngAdult', 'adult', 'elder'].includes(x.lifeStage))),
      );
    const act = (action: string, m = 0, value = '', id = '') => send(b, action, { n, m, value, id });
    const coffee = select(
      shops.flatMap((y, i) => (y.type === 3 && x !== y ? [[String(i), y.name] as const] : [])),
    );
    const till = select(items),
      role = select([
        ['0', t('Kassa', 'Till')],
        ['1', t('Ugn', 'Oven')],
        ['2', t('Uthyrning', 'Rentals')],
      ]);
    const color = select(
      ['Röd', 'Blå', 'Gul', 'Grön'].map((s, i) => [String(i), t(s, ['Red', 'Blue', 'Yellow', 'Green'][i])]),
    );
    out.prepend(
      panel(
        heading(t('Företagets kassa', 'Business cash'), 'money'),
        shop,
        !!a?.station[3] && box(
          tag(s.lots[a.lot]?.name||''),
          ...(a.clerks??[]).map(w=>{
            const u=s.people[w.id],d=u?.location;
            const duty=d?.kind==='offlot'?d.post:undefined;
            const state=!duty?t('På väg','On the way'):duty.activity==='shop.rest'?t('Rast','Break'):
              duty.activity==='shop.oven'?t('Bakar','Baking'):duty.activity==='shop.rental'?t('Uthyrning','Rentals'):
              duty.reached===undefined?t('Går till kassan','Walking to till'):t('Vid kassan','At till');
            return muted([u?.firstName,state].join(' · '));
          }),
          ...(a.customers??[]).map(w=>{
             const customer=s.people[w.id],loc=customer?.location;
             const d=loc?.kind==='offlot'?loc.post:undefined;
             const state=w.paid?t('Betalt','Paid'):!d?t('På väg','On the way'):
               d.activity==='shop.browse'?t('I kö','In line'):d.reached===undefined?t('Handlar','Shopping'):t('Betalar','Checking out');
             return muted([customer?.firstName,state].join(' · '));
          })
        ),
        row(
          tag(a?.cash === undefined ? t('Delad kassa', 'Shared cash') : '$' + a.cash),
          tag(t('Resultat ', 'Net ') + x.net),
          tag(t('Fika ', 'Pastries ') + (a?.coffee || 0)),
        ),
        row(
          amount,
          btn(t('Sätt in', 'Deposit'), () => act('bank', +amount.value)),
          btn(t('Dela ut vinst', 'Pay dividend'), () => act('dividend', +amount.value)),
        ),
        coffee.options.length > 0 &&
          row(
            coffee,
            btn(t('Beställ fika', 'Order pastries'), () => act('orderCoffee', +coffee.value)),
          ),
        x.type === 11 &&
          row(
            color,
            btn(t('Specialbeställning · 1 h', 'Custom order · 1 h'), () =>
              act('custom', 0, color.selectedOptions[0].text),
            ),
          ),
        x.type === 12 &&
          !!a?.returns.length &&
          btn(t('Avboka bord utan avgift', 'Cancel table at no charge'), () => act('refund')),
        h(
          'details',
          {},
          h('summary', { text: t('Pass och delägare', 'Shifts and co-owners') }),
          box(
            who,
            row(
              role,
              btn(t('Tilldela pass', 'Assign shift'), () => act('crew', +role.value, who.value)),
              btn(
                a?.rest && a.rest > b.now ? t('Tillbaka', 'Resume') : t('Rast · 30 min', 'Break · 30 min'),
                () => act('rest'),
              ),
            ),
            ...(a?.crew || []).flatMap((id, i) =>
              s.people[id] ? [tag(role.options[i].text + ' · ' + s.people[id].firstName)] : [],
            ),
            btn(
              a?.temp === p.id ? t('Avsluta inhopp', 'End cover') : t('Hoppa in själv', 'Cover shift'),
              () => act('substitute'),
            ),
            btn(
              a?.trial
                ? t('Avsluta provveckan', 'End trial')
                : t('Prova ny chef i en vecka', 'Trial manager for a week'),
              () => act('mentorShift', 0, who.value),
            ),
            !!a?.trial && muted((s.people[a.deputy!]?.firstName || '') + ' · ' + dateTime(a.trial)),
            a?.partner
              ? row(
                  tag((s.people[a.partner]?.firstName || '') + ' · ' + a.percent + ' %'),
                  btn(t('Köp ut för valt belopp', 'Buy out for selected amount'), () =>
                    act('buyout', +amount.value),
                  ),
                )
              : row(
                  ...[25, 50, 75].map((i) =>
                    btn(t('Ge andel ', 'Give share ') + i + ' %', () => act('associate', i, who.value)),
                  ),
                ),
            row(
              till,
              btn(t('Växla extrakassa', 'Toggle extra till'), () => act('second', 0, '', till.value)),
            ),
          ),
        ),
      ),
    );
    return out;
  },
};

export function camera(b: Book) {
  const game = b.api as Game,
    v = game.gameView;
  const k = b.s.journal!.evening.legacy,
    l = b.s.activeLotId,
    stored = k.cameras[l];
  const photo = () => {
    const c = h('canvas', { attrs: { width: 560, height: 340 } }),
      g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    const scale = Math.min(560 / v.canvas.width, 340 / v.canvas.height),
      w = v.canvas.width * scale,
      hgt = v.canvas.height * scale;
    g.fillStyle = '#452735';
    g.fillRect(0, 0, 560, 340);
    g.drawImage(v.canvas, (560 - w) / 2, (340 - hgt) / 2, w, hgt);
    if (
      b.run({
        kind: 'photo',
        personId: b.p.id,
        sourceId: 'now',
        caption: b.s.lots[l].name,
        image: c.toDataURL('image/webp', 0.84),
      })
    )
      b.go('album');
  };
  return panel(
    heading(t('Samma plats igen', 'Same spot again'), 'camera'),
    row(
      btn(t('Spara vinkel', 'Save angle'), () => {
        k.cameras[l] = { lot: l, x: v.x, z: v.z, r: v.r, zoom: v.zoom, level: v.level };
        b.refresh();
      }),
      !!stored &&
        btn(t('Återställ vinkel', 'Restore angle'), () => {
          b.close();
          Object.assign(v, { x: stored.x, z: stored.z, r: stored.r, zoom: stored.zoom, dirty: true });
          v.setActiveLevel(Math.min(stored.level, b.s.lots[l].levels - 1));
        }),
      btn(t('Ta foto', 'Take photo'), photo, 'camera', true),
    ),
  );
}
function ageGallery(b: Book) {
  const names = [
    t('Bebis', 'Baby'),
    t('Småbarn', 'Toddler'),
    t('Barn', 'Child'),
    t('Tonåring', 'Teen'),
    t('Ung vuxen', 'Young adult'),
    t('Vuxen', 'Adult'),
    t('Äldre', 'Elder'),
  ];
  const people = h('div', { class: 'age-strip' });
  const p = b.p,
    outfit = currentOutfit(p);
  const draw = (angle: number) => {
    people.replaceChildren(
      ...['baby', 'toddler', 'child', 'teen', 'youngAdult', 'adult', 'elder'].map((age, i) => {
        const fig = avatar(p.appearance, outfit, 0, angle === 2, false, angle === 1, '', age);
        return h(
          'div',
          { class: age === p.lifeStage ? 'today' : '' },
          h('img', { attrs: { src: fig.toDataURL(), alt: names[i] } }),
          h('span', { text: names[i] }),
        );
      }),
    );
  };
  draw(0);
  return panel(
    heading(p.firstName + ' · ' + t('Genom livet', 'Through the years'), 'family'),
    people,
    btn(t('Prova rörelser','Try movements'),()=>b.go('viewer',p.id,'age'),'social'),
    row(
      ...[t('Framifrån', 'Front'), t('Sida', 'Side'), t('Bakifrån', 'Back')].map((s, i) =>
        btn(s, () => draw(i)),
      ),
    ),
  );
}
export const legacy: Page = {
  id: 'succession',
  group: 'family',
  icon: 'star',
  title: () => t('Arv och drömmar', 'Legacy and dreams'),
  draw(b) {
    const { s, p, home, now } = b,
      hid = home.id,
      j = s.journal!,
      z = j.evening.legacy,
      f = project(z, p.id),
      d = z.council[hid],
      all = Object.values(s.people),
      others = all.filter((x) => x !== p),
      shops = j.trades[hid]?.shops || [];
    const adult = others.filter((x) => ['youngAdult', 'adult', 'elder'].includes(x.lifeStage)),
      dest = select(personOptions(adult.filter((x) => s.households[x.householdId]?.homeLotId)));
    const dream = select(
      [
        ['rail', t('Modellbyggare', 'Model maker')],
        ['pool', t('Biljardproffs', 'Pool champion')],
        ['bread', t('Bagare', 'Baker')],
      ],
      f.dream,
    );
    const mentor = select(
        personOptions(
          [...adult].sort((a, b) => Number(b.location.kind === 'lot') - Number(a.location.kind === 'lot')),
        ),
        f.mentor,
      ),
      hobby = select(
        [
          ['', t('Inget val', 'Undecided')],
          ...Array.from(dream.options).map((o) => [o.value, o.text] as const),
        ],
        f.hobby,
      );
    const item = select(
        objectChoices(b).sort(([a], [d]) => {
          const rank = (id: string) =>
            Number(
              /games|dining|desk|counter/.test(
                b.api.content.objects[s.lots[s.activeLotId].objects[id].defId].subcategory || '',
              ),
            );
          return rank(d) - rank(a);
        }),
      ),
      model = textInput(f.model, 22),
      color = select(
        [
          ['0', t('Röd', 'Red')],
          ['1', t('Blå', 'Blue')],
          ['2', t('Gul', 'Yellow')],
          ['3', t('Grön', 'Green')],
        ],
        String(f.color),
      );
    const tools = [t('Visp', 'Whisk'), t('Kö', 'Cue'), t('Räls', 'Rails')];
    const proposal = textInput(d?.proposal || t('Bygg om vinden', 'Attic conversion'), 42),
      budget = numberInput(d?.budget || 200, 20, 5000);
    const choice = select([
      ['home', s.lots[home.homeLotId!]?.name || home.name],
      ...shops.map((x, i) => ['shop' + i, x.name] as const),
      ...(j.coast.owners.includes(hid) ? [['cottage', 'Talltorpet'] as const] : []),
      ['property', t('Vald möbel', 'Selected object')],
    ]);
    const rate = numberInput(50, 0, 500),
      flat = z.flats[hid];
    const cast = select(personOptions(others));
    return box(
      ageGallery(b),
      camera(b),
      panel(
        heading(p.firstName + ' · ' + t('Framtid', 'Future'), 'star'),
        row(
          dream,
          btn(t('Välj dröm', 'Set dream'), () => send(b, 'dream', { value: dream.value })),
        ),
        ...Object.entries(f.tries || {})
          .filter(([, n]) => n >= 2)
          .map(([v, n]) =>
            muted(
              t('Upptäckt intresse · ', 'Discovered interest · ') +
                (Array.from(hobby.options).find((o) => o.value === v)?.text || v) +
                ' × ' +
                n,
            ),
          ),
        row(
          hobby,
          btn(t('Favorithobby', 'Favourite hobby'), () => send(b, 'hobby', { value: hobby.value })),
        ),
        row(
          mentor,
          btn(t('Välj mentor', 'Set mentor'), () => send(b, 'mentor', { value: mentor.value })),
        ),
        tag(f.certificate ? t('Yrkesbevis', 'Certificate') : f.practice + ' / 3'),
        f.next > now
          ? muted(dateTime(f.next))
          : f.practice === 3
            ? box(
                muted(t('Välj rätt verktyg', 'Pick the right tool')),
                row(...tools.map((label, n) => btn(label, () => send(b, 'lesson', { n })))),
              )
            : !f.certificate &&
              btn(t('Följ med mentorn · 45 min', 'Shadow mentor · 45 min'), () => send(b, 'lesson')),
      ),
      panel(
        heading(t('Min verkstad', 'My workshop'), 'train'),
        field(t('Möbel · välj ett bord eller en bänk', 'Furniture · choose table or counter'), item),
        row(model, color, tag(f.step + ' / 3')),
        f.step < 3
          ? btn([t('Skissa · 25', 'Sketch · 25'), t('Bygg', 'Assemble'), t('Måla', 'Paint')][f.step], () =>
              send(b, 'craft', { id: item.value, n: +color.value, value: model.value }),
            )
          : row(
              cast,
              btn(t('Ge bort', 'Gift'), () => send(b, 'gift', { value: cast.value })),
              btn(t('Sälj', 'Sell'), () => send(b, 'sell')),
            ),
        tab(b, 'clubhouse', 'Klubbhuset', 'Clubhouse'),
      ),
      panel(
        heading(t('Familjeråd', 'Family council')),
        !d || d.done
          ? row(
              proposal,
              budget,
              btn(t('Föreslå', 'Propose'), () =>
                send(b, 'propose', { value: proposal.value, n: +budget.value }),
              ),
            )
          : box(
              tag(d.proposal + ' · ' + (d.paid + d.hours * 10) + ' / ' + d.budget),
              row(
                btn(t('Bidra med 20', 'Contribute 20'), () => send(b, 'contribute', { n: 20 })),
                btn(t('Hjälp till · 1 h', 'Help · 1 h'), () => send(b, 'contribute')),
              ),
            ),
        d?.done && tag(t('Byggbudgeten är klar', 'Building budget ready')),
      ),
      panel(
        heading(t('Rum och överlåtelse', 'Rooms and handover')),
        field(t('Mottagare', 'Recipient'), dest),
        row(
          rate,
          flat
            ? btn(t('Avsluta hyra', 'End rent') + ' · ' + flat.rate, () => send(b, 'endRent'))
            : btn(t('Dagshyra', 'Daily rent'), () =>
                send(b, 'roommate', { value: dest.value, n: +rate.value }),
              ),
          tab(b, 'station', 'Tilldela rum', 'Assign rooms'),
          tab(b, 'move', 'Flytta', 'Move'),
        ),
        row(
          choice,
          btn(t('Lägg till förslag', 'Add proposal'), () => {
            const id = choice.value,
              kind = id.startsWith('shop') ? 'business' : id;
            send(b, 'plan', {
              id: kind === 'property' ? item.value : id,
              value: dest.value,
              n: kind === 'business' ? +id.slice(4) : 0,
              ids: [kind],
            });
          }),
        ),
        ...(z.plans[hid] || []).map((r, n) =>
          row(
            tag(tr(r.name) + ' → ' + s.people[r.to]?.firstName),
            btn(t('Avböj', 'Decline'), () => send(b, 'decline', { n })),
            btn(t('Godkänn och överlåt', 'Confirm transfer'), () => send(b, 'confirm', { n }), 'check', true),
          ),
        ),
        ...Object.entries(z.property)
          .filter(([id]) => s.lots[id] || s.lots[s.activeLotId].objects[id])
          .map(([id, to]) =>
            tag(
              (s.lots[id]?.name || objectChoices(b).find((x) => x[0] === id)?.[1]) +
                ' · ' +
                s.people[to]?.firstName,
            ),
          ),
      ),
    );
  },
};
