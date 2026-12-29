import {journey} from '../../sim/journey'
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
  grid,
} from './kit';
import type { CityAction } from '../../life/city';
const labels = (sv: string, en: string) => t(sv, en).split('|');
const list = (names: string[], i = 0) =>
  select(
    names.map((x, k) => [String(k), x] as const),
    String(i),
  );
const buildings = () =>
  labels(
    'Skola|Sjukhus|Hotell|Bibliotek|Restaurang|Lekpark|Idrott|Marknad|Stuga|Villa|Hyreshus',
    'School|Hospital|Hotel|Library|Restaurant|Playground|Sports|Market|Cottage|Villa|Rental',
  );
function command(b: Book, action: CityAction['action'], choice = 0, value = '', index = 0) {
  return b.run({ kind: 'city', personId: b.p.id, action, choice, value, index });
}
function map(b: Book) {
  const { s } = b,
    { districts, city } = s.journal!;
  const ids = new Set(districts.flatMap((d) => d.plots));
  const annexes = new Set([...Object.values(city.cellars), ...Object.values(city.apartments).flat()]);
  const main = Object.keys(s.lots).filter((k) => !ids.has(k) && !annexes.has(k));
  const canvas = h('canvas', { class: 'town-canvas', ariaLabel: t('Stadskarta', 'Town map') });
  const size = 8;
  canvas.width = 384;
  canvas.height = 230;
  const g = canvas.getContext('2d')!;
  const points: { x: number; y: number; k: number; district: number; id: string | null; label: string }[] =
    [];
  function box(x: number, y: number, w: number, h: number, c: string) {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  }
  function diamond(x: number, y: number, r: number, c: string) {
    for (let i = -r; i <= r; i++) box(x - (r - Math.abs(i)) * 2, y + i, (r - Math.abs(i)) * 4 + 1, 1, c);
  }
  function tree(x: number, y: number) {
    box(x - 1, y - 6, 3, 7, '#834837');
    for (let i = 0; i < 3; i++) {
      box(x - 4 + i, y - 7 - i * 3, 9 - 2 * i, 4, ['#21604c', '#398353', '#80b54e'][i]);
      box(x - 2 + i, y - 7 - i * 3, 3, 2, '#b4d761');
    }
  }
  function house(x: number, y: number, n: number) {
    const roof = [
      '#ab5142',
      '#53a099',
      '#975270',
      '#446986',
      '#ca5745',
      '#bb7049',
      '#487f8d',
      '#eb8b38',
      '#a34135',
      '#9e4c40',
      '#5f7290',
    ][n];
    const floors = n === 10 || n === 2 ? 3 : n < 4 ? 2 : 1;
    for (let j = 0; j < floors; j++) {
      const v = y - 8 * j;
      for (let i = 0; i < 12; i++) {
        box(x - i, v - 7 - Math.floor(i / 2), 1, 10, '#a4614a');
        box(x + i, v - 7 - Math.floor(i / 2), 1, 10, '#ffcb83');
      }
      for (const i of [-8, -4, 4, 8]) {
        box(x + i - 1, v - 8 - Math.floor(Math.abs(i) / 2), 3, 5, '#603540');
        box(x + i, v - 7 - Math.floor(Math.abs(i) / 2), 2, 3, '#b9eff0');
      }
    }
    const r = y - 8 * floors;
    diamond(x, r - 4, 7, '#693540');
    diamond(x, r - 6, 7, roof);
    diamond(x, r - 8, 5, roof);
    box(x - 5, r - 9, 6, 1, '#ffbb7a');
    if (n === 1) {
      box(x - 3, r - 7, 7, 3, '#fffada');
      box(x - 1, r - 9, 3, 7, '#fffada');
    }
  }
  function cell(a: number, z: number, k: number, district: number, id: string | null) {
    const x = 192 + (a - z) * 23,
      y = 35 + (a + z) * 12,
      lot = id ? s.lots[id] : null,
      d = districts[district];
    const n = city.terrain[d?.id + ':' + k] || 0;
    diamond(x, y, 12, '#8e8176');
    diamond(x, y, 11, '#b39a81');
    diamond(x, y - 1, 10, '#dda96e');
    diamond(x, y - 2, 9, ['#afcd68', '#70ac5e', '#6fcfe3', '#f8db88', '#a3c35c', '#daa46b'][n]);
    if (n === 2) for (let i = 0; i < 4; i++) box(x - 7 + i * 2, y - 4 + i * 2, 5, 1, '#defafa');
    if (n === 1 || n === 4) tree(x - 7, y + 1);
    if (lot) {
      const kind = city.apartments[lot.id]
        ? 10
        : (city.services[lot.id] ??
          (lot.kind === 'venue' ? (lot.venueType === 'park' ? 5 : 4) : lot.rent ? 10 : 8));
      if (kind === 5) {
        tree(x - 6, y + 1);
        tree(x + 5, y - 2);
        box(x, y, 7, 2, '#e98b42');
      } else house(x, y, kind);
      if (lot.id === s.activeLotId) {
        diamond(x, y - 28, 4, '#65343a');
        diamond(x, y - 29, 3, '#ffde53');
      }
    } else if (district < 0) {
      tree(x, y);
      return;
    } else {
      box(x - 2, y - 3, 5, 1, '#fffdd1');
      box(x, y - 5, 1, 5, '#fffdd1');
    }
    points.push({ x, y, k, district, id, label: lot?.name || d.name + ' · ' + (k + 1) });
  }
  box(0, 0, 384, 230, '#86c557');
  for (let i = 0; i < 145; i++) tree((i * 73 + Math.floor((i * i) / 31)) % 384, (i * 47 + i * i) % 230);
  for (let j = 0; j < size * 2; j++)
    for (let i = 0; i < size; i++) {
      const z = j - i;
      if (z < 0 || z >= 8) continue;
      if (i >= 2 && i < 6 && z >= 2 && z < 6) {
        const k = (i - 2) * 4 + z - 2;
        cell(i, z, k, -1, main[k] ?? null);
        continue;
      }
      const index = (i >= 4 ? 1 : 0) + (z >= 4 ? 2 : 0);
      const k = (i % 4) * 4 + (z % 4);
      const slots = [0, 1, 2, 4, 5, 6, 8, 9, 10].map(
        (v) => (i >= 4 ? 3 - Math.floor(v / 4) : Math.floor(v / 4)) * 4 + (z >= 4 ? 3 - (v % 4) : v % 4),
      );
      const pos = slots.indexOf(k);
      if (pos >= 0 && districts[index]) cell(i, z, pos, index, districts[index].plots[pos] ?? null);
      else {
        const x = 192 + (i - z) * 23,
          y = 35 + (i + z) * 12;
        diamond(x, y, 11, '#99c65c');
        tree(x, y);
        if (pos < 0) tree(x + 8, y + 5);
      }
    }
  // The central 4 by 4 and the four 3 by 3 blocks share their corners.
  for (let j = 0; j < districts.length; j++)
    for (let k = 0; k < 9; k++) {
      if (points.some((p) => p.district === j && p.k === k)) continue;
      cell(j % 2 ? 7 : 0, j >= 2 ? 4 : 3, k, j, districts[j].plots[k] ?? null);
    }
  for (let k = 16; k < main.length; k++)
    points.push({ x: -100, y: -100, id: main[k], label: s.lots[main[k]].name, district: -1, k });
  const road = journey(s)
  if(road){
    const from = points.find(p=>p.id===road.from.id),to=points.find(p=>p.id===road.to.id)
    if(from&&to&&from.x>=0&&to.x>=0){
      const xy=(u:number)=>[Math.round(from.x+(to.x-from.x)*u),Math.round(from.y+(to.y-from.y)*u)]
      for(let i=0;i<=30;i++){
        const [x,y]=xy(i/30)
        box(x-1,y-1,3,3,i/30<=road.progress?'#ffde53':'#704238')
      }
      const [x,y]=xy(road.progress)
      diamond(x,y,6,'#65343a');diamond(x,y,4,'#ffde53')
    }
  }
  const vehicle = road ? 0 : city.vehicles[b.home.id] || 0;
  if (city.garage.includes(b.home.id)) {
    const garage = points.find((p) => p.id === b.home.homeLotId);
    if (garage) {
      const x = garage.x + 6,
        y = garage.y;
      box(x, y - 7, 10, 7, '#713938');
      box(x + 1, y - 6, 8, 6, '#ffd484');
      box(x + 2, y - 4, 6, 4, '#6e7174');
    }
  }
  if (vehicle) {
    box(180, 123, 14, 5, '#623b42');
    box(181, 121, 12, 5, vehicle === 1 ? '#ffcd58' : '#ce6561');
    box(183, 122, 6, 2, '#aef4ef');
    for (const i of [182, 190]) box(i, 126, 3, 3, '#402639');
  }
  const marker = h('div', { class: 'town-point' });
  const content = h('div', { class: 'hb-stack' });
  const picker = list(points.map((pt) => pt.label));
  function choose(index: number) {
    const pt = points[index];
    picker.value = String(index);
    marker.style.left = (pt.x / 384) * 100 + '%';
    marker.style.top = ((pt.y - 5) / 230) * 100 + '%';
    const lot = pt.id && s.lots[pt.id];
    const d = districts[pt.district],
      service = lot ? city.services[lot.id] : undefined;
    const act = (action: CityAction['action'], value: string) => {
      if (
        b.run(
          { kind: 'city', personId: b.p.id, action, choice: pt.k, value, index: pt.district },
          undefined,
          false,
        )
      )
        b.go('city', b.p.id, String(index));
    };
    content.replaceChildren();
    if (d) content.append(tag(d.name + ' · ' + (pt.k + 1)));
    if (lot) {
      const resident = Object.values(s.households).find((x) => x.homeLotId === lot.id);
      const proprietor = Object.keys(city.ventures).find((k) => city.ventures[k] === lot.id);
      const visit = () => {
        const r = b.api.travel?.([b.p.id], lot.id);
        if (r && b.result(r, undefined, false)) b.close();
      };
      content.append(
        row(
          heading(lot.name),
          service === undefined ? null : tag(buildings()[service]),
          resident ? tag(resident.name) : null,
          proprietor ? tag(s.people[proprietor]?.firstName || '') : null,
          lot.id !== s.activeLotId
            ? btn(t('Res hit', 'Travel'), visit, 'map', true)
            : service === undefined
              ? tag(t('Här', 'Here'))
              : btn(
                  labels(
                    'Lektion|Hälsokontroll|Vila|Läs|Ät|Lek|Träna|Handla',
                    'Lesson|Checkup|Rest|Read|Eat|Play|Train|Shop',
                  )[service] + ' · 10',
                  () => command(b, 'visit'),
                ),
        ),
      );
      for (const id of city.apartments[lot.id] || []) {
        const unit = s.lots[id];
        const tenant = Object.values(s.households).find((x) => x.homeLotId === id);
        const go = () => {
          const r = b.api.travel?.([b.p.id], id);
          if (r && b.result(r, undefined, false)) b.close();
        };
        content.append(
          row(
            btn(unit.name, go),
            tag(tenant?.name || t('Ledig', 'Vacant')),
            tag(t('Hyra ', 'Rent ') + (unit.rent || 0) / 100),
          ),
        );
      }
      if (d && !resident && lot.kind === 'residential') {
        const name = h('input', {
          class: 'text-input',
          attrs: { placeholder: t('Efternamn', 'Surname'), maxlength: '24' },
        });
        content.append(
          row(
            name,
            btn(t('Flytta in familj', 'Move in family'), () => act('settleFamily', name.value)),
          ),
        );
      }
    } else {
      const terrain = list(
        labels('Äng|Skog|Sjö|Strand|Dunge|Stig', 'Meadow|Forest|Lake|Beach|Woods|Path'),
        city.terrain[d.id + ':' + pt.k],
      );
      const build = list(buildings());
      const plans = select(
        s.journal!.designs.filter((d) => d.kind === 'house').map((d) => [d.id, d.name] as const),
      );
      if (plans.options.length) {
        const venue = list(buildings().slice(0, 8));
        content.append(
          row(
            plans,
            venue,
            btn(t('Bygg från ritning', 'Build from plan'), () =>
              act('custom', plans.value + '|' + venue.value),
            ),
          ),
        );
      }
      content.append(
        row(
          terrain,
          btn(t('Forma mark', 'Landscape'), () => act('land', terrain.value)),
        ),
        row(
          build,
          btn(t('Bygg', 'Build'), () => act('build', build.value), 'plus', true),
        ),
      );
    }
  }
  picker.onchange = () => choose(+picker.value);
  canvas.onclick = (e) => {
    const r = canvas.getBoundingClientRect(),
      x = ((e.clientX - r.left) * 384) / r.width,
      y = ((e.clientY - r.top) * 230) / r.height;
    const dist = (pt: (typeof points)[number]) => Math.hypot(pt.x - x, (pt.y - y - 4) * 1.6);
    choose(points.indexOf([...points].sort((a, b) => dist(a) - dist(b))[0]));
  };
  choose(
    Math.max(
      0,
      points.findIndex((v, i) => (b.focus ? i === +b.focus : v.id === s.activeLotId)),
    ),
  );
  return panel(h('div', { class: 'town-frame' }, canvas, marker), picker, content);
}
export const cityPage: Page = {
  id: 'city',
  group: 'homes',
  icon: 'map',
  title: () => t('Stadskarta', 'Town map'),
  draw(b) {
    const { city, districts } = b.s.journal!,
      name = h('input', {
        class: 'text-input',
        attrs: { placeholder: t('Kvarterets namn', 'District name'), maxlength: '28' },
      });
    const landscape = list(labels('Äng|Sjökant|Strand|Skog', 'Meadow|Lakeside|Beach|Forest'));
    const vehicle = list(
      labels('Gå|Buss · 5|Cykel · 50|Bil · 600', 'Walk|Bus · 5|Bicycle · 50|Car · 600'),
      city.vehicles[b.home.id],
    );
    const home = b.home.homeLotId || '',
      cellar = city.cellars[home];
    const enter = () => {
      const r = b.api.travel?.([b.p.id], cellar === b.s.activeLotId ? home : cellar);
      if (r && b.result(r, undefined, false)) b.close();
    };
    return box(
      row(
        heading(city.name),btn(t('Skärgården','Archipelago'),()=>b.go('coast'),'sun'),
        tag(Object.keys(b.s.households).length + ' ' + t('hushåll', 'households')),
        btn(t('Stadshuset', 'Town hall'), () => b.go('council')),
      ),
      map(b),
      panel(
        cellar
          ? btn(
              cellar === b.s.activeLotId ? t('Gå upp', 'Upstairs') : t('Gå till källaren', 'Down to cellar'),
              enter,
            )
          : btn(t('Bygg källare · 500', 'Build cellar · 500'), () => command(b, 'cellar')),
        row(
          vehicle,
          btn(t('Välj färdsätt', 'Set transport'), () => command(b, 'vehicle', +vehicle.value)),
          city.garage.includes(b.home.id)
            ? tag(t('Garage', 'Garage'))
            : btn(t('Bygg garage · 300', 'Build garage · 300'), () => command(b, 'garage')),
        ),
      ),
      districts.length < 4
        ? panel(
            heading(t('Nytt kvarter', 'New district')),
            row(
              name,
              landscape,
              btn(
                t('Skapa', 'Create'),
                () => command(b, 'district', +landscape.value, name.value),
                'plus',
                true,
              ),
            ),
          )
        : null,
      row(
        btn(t('Egna ritningar', 'Custom plans'), () => b.go('district')),
        btn(t('Dela', 'Share'), () => b.go('share')),
      ),
    );
  },
};
export const council: Page = {
  id: 'council',
  group: 'homes',
  icon: 'home',
  title: () => t('Stadshuset', 'Town hall'),
  draw(b) {
    const { city } = b.s.journal!,
      name = h('input', { class: 'text-input', attrs: { maxlength: '30' } });
    name.value = city.name;
    const projects = labels(
      'Snabbare vägar|Grönområden|Skolstöd|Stadsfest',
      'Faster roads|Parks|School aid|Festival',
    );
    const modes = labels('Familjeliv|Kreativt|Stadshistoria', 'Family life|Creative|Town story');
    return box(
      panel(
        row(
          name,
          btn(t('Byt namn', 'Rename'), () => command(b, 'rename', 0, name.value)),
        ),
        row(...modes.map((v, i) => btn(v, () => command(b, 'mode', i), undefined, i === city.mode))),
        city.mode === 1
          ? box(
              line(t('Fri byggbudget', 'Unlimited building funds')),
              btn(city.freeze ? t('Starta behov', 'Resume needs') : t('Pausa behov', 'Pause needs'), () =>
                command(b, 'needs'),
              ),
            )
          : null,
        btn(
          b.s.settings.aging === 'off'
            ? t('Starta åldrande', 'Resume aging')
            : t('Pausa åldrande', 'Pause aging'),
          () => command(b, 'aging'),
        ),
        muted(
          t(
            'I Stadshistoria lockar mötesplatser nya familjer till tomma hem. Invånare startar verksamheter och bidrar till budgeten.',
            'In Town story, venues attract families to vacant homes. Residents open businesses and contribute taxes.',
          ),
        ),
      ),
      panel(
        heading(t('Budget ', 'Budget ') + city.budget),
        row(
          btn(t('Bidra med 100', 'Donate 100'), () => command(b, 'fund')),
          tag(t('Senaste ja-röster ', 'Last yes votes ') + city.voted),
        ),
        line(t('Rösta om ett projekt per dag · 200', 'Vote for one project per day · 200')),
        ...Object.values(b.s.households)
          .filter((h) => h.id !== b.home.id)
          .slice(0, 2)
          .map((house, i) => {
            const pending = projects.filter((_, k) => !city.projects.includes(k));
            return pending.length
              ? muted(house.name + t(' önskar ', ' requests ') + pending[(city.day + i) % pending.length])
              : null;
          }),
        ...projects.map((name, i) =>
          city.projects.includes(i) ? tag('✓ ' + name) : btn(name, () => command(b, 'vote', i)),
        ),
        city.projects.includes(3)
          ? btn(t('Ordna fest · 100', 'Host festival · 100'), () => command(b, 'festival'))
          : null,
      ),
      row(
        btn(t('Stadskarta', 'Town map'), () => b.go('city')),
        btn(t('Dela världen', 'Share world'), () => b.go('transfer')),
      ),
    );
  },
};
