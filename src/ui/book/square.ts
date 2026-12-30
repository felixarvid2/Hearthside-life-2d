import {archive} from './deeds'
import {lantern,vocabulary} from "./port"
import {addonEditor,description} from './addonEditor'
import {workshop} from './woodshop'
import {fieldNotes} from './ruins'
import {forestDay} from './forestDay'
import {campWeek} from './campWeek'
import {fieldBook} from './cards'
import {shotControl} from './tenpin'
import {collection} from './collection'
import {localPaper} from './paper'
import {thermalPanel} from './air'
import {board as agilityBoard} from './agility'
import {craftView} from './handmade'
import { motif,studioProof } from './ink'
import { capture,encodePhoto } from './album';
import {
  type Book,
  type Page,
  h,
  t,
  box,
  btn,
  tag,
  field,
  select,
  line,
  heading,
  grid,
  row,
  muted,
  panel,
  portrait,
  textInput,
  tr,
} from './kit';
import { spread } from '../../life/square';
import { type View, type Option } from '../../life/square/model';
import { parsePack, packs, type Pack } from '../../life/square/studio';
import { writeJson, readButton, safeName } from './studio/files';
import {familyShare} from './familyShare'
import { miniature } from './studio/board';
import { gallery,keep,parseItems } from './gallery';
import { remotePanel } from './squareRemote';
import titles from './square.json';
import './square.css';
const en =
  'Interior commissions/Shared homes/First tenant/Through the wall/Courtyard party/Neighbour choices/A walk through town/The local paper/The town museum/Greener streets/Two jobs, one calendar/Career paths/The clinic/The investigation/Workshop and lab/The studio/Film premiere/Meet your pet/Training/Veterinary clinic/Eggs for breakfast/Wool and milk/From foal to fair/Weather and warmth/Laundry day/A second life/Succession/Fire safety/Farewell/The next generation/Children’s stage/Bowling night/Handmade/From practice to royalties/Open stage/The garden party/Under the stars/Summer camp/Forest challenge/Mountain spa/Island waters/The old trail/Two devices/House library/Selective sharing/Creator workshop/Job designer/Create a story/Manage add-ons/Creator market/Family reputation/Haunted house/A final wish/Nightfall/The greenhouse/Otherworldly family/Island mystery/Distant stars/Across the sea/The house we leave behind'.split(
    '/',
  );
const topics = [
  'Kvarteret|Town',
  'Yrken & djur|Work & pets',
  'Gården|Homestead',
  'Fritid|Leisure',
  'Skapare|Creators',
  'Arvet|Legacy',
];
const sw = (a: string) => {
  const [sv, eng] = a.split('|');
  return eng ? t(sv, eng) : tr(sv);
};
const title = (i: number) => t(titles[i], en[i]);
export const squareTitle = title;
export const optionLabel = sw;
const version = (i: number) => Math.floor((i + 241) / 10) + '.' + ((i + 1) % 10);
function creators(b: Book, v: View) {
  const { step } = v,
    area = box(),
    preview = box();
  const install = (pack: Pack) =>
    b.run({ kind: 'square', step, personId: b.p.id, key: 'install', value: JSON.stringify(pack) });
  if(step===45)area.append(workshop(b,v,install))
  if (step === 42 || step === 49) area.append(remotePanel(b, v));
  if (step === 43 || step === 49) {
    area.append(gallery(b));
    const filter = textInput('', 48),
      list = box();
    const draw = () => {
      list.replaceChildren();
      for (const a of b.s.journal!.designs) {
        const terms = [
          a.name,
          a.kind,
          ...a.objects.map((o) => tr(b.api.content.objects[o.defId]?.name || o.defId)),
        ];
        if (!terms.join(' ').toLowerCase().includes(filter.value.toLowerCase())) continue;
        list.append(
          panel(
            heading(a.name),
            miniature(b, a, false),
            btn(t('Öppna', 'Open'), () => b.go('library', undefined, a.id)),
          ),
        );
      }
    };
    filter.oninput = draw;
    draw();
    area.append(field(t('Sök namn eller möbel', 'Search name or furniture'), filter), list);
  }
  if (step===44)area.append(familyShare(b,(name,data)=>{
     const entries=parseItems(b,[{data,author:'',tag:'',license:'use'}])
     if(entries.length)void keep(b,entries,'Min familj')
  }))
  if(step>=45&&step<=47)area.append(addonEditor(b,v,title(step),install))
  if (step >= 44) {
    const search = textInput('', 50),
      list = box();
    const draw = () => {
      list.replaceChildren();
      for (const { a } of packs(v.h)) {
        if (![a.name, a.author, a.type, a.tag].join(' ').toLowerCase().includes(search.value.toLowerCase()))
          continue;
        list.append(
          row(
            tag(a.name+' · v'+a.revision),
            muted(a.author + ' · ' + a.tag),
            description(b,a),
            btn(
              t('Exportera', 'Export'),
              () => void writeJson(b, safeName(a.name) + '.json', JSON.stringify(a)),
              'export',
            ),
          ),
        );
      }
    };
    draw();
    search.oninput = draw;
    area.append(
      panel(
        heading(t('Mina tillägg', 'My add-ons')),
        readButton(b, t('Läs tillägg', 'Read add-on'), 8192, (text) => {
          const a = parsePack(text);
          if (!a) {
            b.message(t('Ogiltigt tillägg', 'Invalid add-on'), true);
            return;
          }
          preview.replaceChildren(
            heading(a.name),
            line(a.author + ' · ' + a.type + ' · ' + a.tag + ' ★ ' + a.level),
            description(b,a),
            btn(t('Lägg till', 'Install'), () => install(a)),
          );
        }),
        preview,
        field(t('Sök namn, skapare eller tagg', 'Search name, creator or tag'), search),
        list,
      ),
    );
  }
  return area;
}
export const square: Page = {
  id: 'square',
  icon: 'map',
  title: () => t('Livet vid torget', 'Life on the square'),
  group: 'day',
  draw(b) {
    const step = Math.max(0, Math.min(59, parseInt(b.focus || '0', 10) || 0)),
      part = Math.floor(step / 10);
    const selected=b.target&&b.s.lots[b.s.activeLotId]?.objects[b.target]?.defId.startsWith('square-')?b.target:undefined
    const v = spread(b.s, b.api.content, b.p, step,false,undefined,selected);
    const go = (i: number) => b.go('square', b.p.id, String(i));
    const tabs = h(
      'div',
      { class: 'sq-tabs' },
      ...topics.map((name, i) =>
        btn(
          sw(name),
          () => go(i * 10),
          ['home', 'briefcase', 'family', 'star', 'build', 'book'][i],
          part === i,
        ),
      ),
    );
    const pages = select(
      Array.from({ length: 10 }, (_, i) => {
        const k = i + part * 10;
        return [String(k), (v.h.n['chapter' + k] ? '✓ ' : '') + version(k) + ' · ' + title(k)] as Option;
      }),
      String(step),
    );
    pages.onchange = () => go(+pages.value);
    const content = b.live ? box() : box(
      tabs,
      h(
        'div',
        { class: 'sq-switch' },
        btn('‹', () => go((step + 59) % 60)),
        field(t('Kapitel', 'Chapter'), pages),
        btn('›', () => go((step + 1) % 60)),
      ),
    );
    const main = b.live?panel():panel(heading(title(step), ['home', 'briefcase', 'family', 'star', 'build', 'book'][part]));
    if (step === 40 || (step === 41&&!v.h.n.temple)) {
      const map = h('div', { class: 'sq-sea' });
      const n=v.h.n, markers=new Map<number,string>([[19,'🏝']])
      for(const [i,need,icon] of [[23,20,'🐢'],[10,40,'🐬'],[8,60,'🪶'],[33,80,'🦭']] as const)
        if(n.island>=need)markers.set(i,icon)
      const active=b.s.passages?.['sail:'+v.home.id]
      const x=n.boatX||0,z=n.boatY||0
      for(let i=0;i<35;i++){
        const aimed=i%7===x&&Math.floor(i/7)===z
        const title=(i%7)+','+Math.floor(i/7)+' '+(markers.get(i)||'')
        map.append(h('button',{type:'button',title,
          ariaLabel:t('Sätt kurs mot ','Set course for ')+title,
          attrs:{'aria-pressed':String(aimed)},disabled:active?.helm?.returning,
          onClick:()=>b.run({kind:'square',step:40,key:'chart',personId:b.p.id,value:String(i)})},
          h('span',{text:aimed?'⛵':markers.get(i)||'﹏'})))
      }
      main.append(muted(t('Tryck på ett mål på sjökortet.','Tap a destination on the chart.')))
      main.append(map);
    }
    if (step === 7) {
      const sorted = Object.values(b.s.people).sort(
        (a, b) =>
          Math.max(0, ...Object.values(b.skills).map((z) => z.level)) -
          Math.max(0, ...Object.values(a.skills).map((z) => z.level)),
      );
      main.append(row(...sorted.slice(0, 4).map((q) => portrait(q, b.s))));
    }
    if (step === 15 || step === 44) main.append(motif(b, v));
    if (step === 15 || step === 59) {
      const mem = b.p.memories
        .slice()
        .reverse()
        .find((a) => a.kind === 'other' && (step === 15 ? a.text.startsWith('📷 ') : a.text === v.h.t.last));
      const proof=mem&&step===15?studioProof(b,v,mem.id):undefined
      if(proof)main.append(proof)
      if (mem)
        main.append(
          btn(
            t('Spara porträtt i albumet', 'Save portrait to album'),
            () =>
              b.run({
                kind: 'photo',
                personId: b.p.id,
                caption: mem.text.slice(0, 40),
                sourceId: mem.id,
                image: proof?encodePhoto(proof):capture(step === 15 ? [b.s.people[v.u.t.model] || b.p] : b.people, true),
              }),
            'camera',
          ),
        );
    }
    const editBelow=b.live&&[45,46,47].includes(step)&&v.actions.some(a=>a.key!=='install')
    if (step >= 42 && step <= 49&&!editBelow) main.append(creators(b, v));
    if(step===47&&b.live&&b.target&&b.s.people[b.target])v.actions.sort((a,c)=>+c.key.endsWith('.'+b.target)-+a.key.endsWith('.'+b.target))
    const binder=step===30?fieldBook(b,v):step===37?campWeek(b,v):step===38?forestDay(b,v):step===41?fieldNotes(b,v):[56,58].includes(step)?lantern(b,v):step===57?vocabulary(b,v):step===59?archive(b,v):undefined
    if(binder)main.append(binder.board)
    if (step === 7) main.append(localPaper(b,v))
    if (v.lines.length) main.append(box(...v.lines.filter(Boolean).map((a) => line(sw(a)))));
    if(step===23)main.append(thermalPanel(b,v))
    if(step===18)main.append(agilityBoard(b,v))
    const exhibition=step===8?collection(b,v):undefined
    if(exhibition)main.append(exhibition.summary)
    const pieces=step===32?craftView(b,v):undefined
    if(pieces)main.append(pieces.before,pieces.after)
    const buttons = grid();
    for (const a of v.actions) {
      if(step===45&&a.key.startsWith('craft.')&&packs(v.h).some(e=>e.a.type==='furniture'&&a.key==='craft.'+e.k))continue
      if(binder?.taken.has(a.key))continue
      if(step===31&&a.key==='bowl'){main.append(shotControl(b,v,a));continue}
      if(pieces&&a.key==='paintStyle')continue
      if(step===23&&/^(zone\.|therm)/.test(a.key))continue
      if(step===18&&/^(?:agility|obstacle|earlierObstacle|leadObstacle|removeObstacle|endRound)\d+$/.test(a.key))continue
      if (['motif', 'install'].includes(a.key)) continue;
      const input = a.input
        ? textInput('', 36)
        : a.options
          ? select(a.options.map(([id, text]) => [id, sw(text)]))
          : null;
      if(input&&step===50&&a.key==='duel'&&b.target&&a.options?.some(q=>q[0]===b.target))input.value=b.target
      if(input&&step===39&&a.key.startsWith('snow')&&b.target?.startsWith('piste.')&&a.options?.some(q=>q[0]===b.target!.slice(6)))input.value=b.target.slice(6)
      if (input && a.key.startsWith('price.'))input.inputMode='numeric'
      if (input && a.key === 'shareWill') {
        input.inputMode = 'decimal';
        input.setAttribute('placeholder','25');
      }
      const label =
        sw(a.title) + (a.cost ? ' · $' + a.cost : '') + (a.minutes ? ' · ' + a.minutes + ' min' : '');
      const button = btn(
        label,
        () => {
          if (a.link) {
            if(/^\d+$/.test(a.link))go(+a.link)
            else b.go(a.link);
            return;
          }
          const success = b.run(
            { kind: 'square', step, key: a.key, personId: b.p.id, value: input?.value || '',station:a.station },
            a.minutes ? t('Tillagd i kön', 'Queued') : undefined,
          );
          if(success&&(/^agility[0-9]+$/.test(a.key)||step===39&&(a.key.startsWith('snow')||a.key.startsWith('spa')||a.key==='peak')||step===22&&['ride','race'].includes(a.key)||step===36&&['build','bringRocket','boost','space'].includes(a.key))){
             b.close()
             b.api.view.focusPerson(b.p.id)
             return
          }
          if (
            success &&
            (a.minutes || (step===55&&['reef','charge'].includes(a.key)) || step===51&&['controlEcho','release','visitBeyond','summon','teach','help','recall','attendHouse'].includes(a.key) || step===50&&a.key==='duel' || ([46,47].includes(step)&&/^pack[0-9]+(\.|$)/.test(a.key)) || ['dish','visit','visitStars','early','napTent', 'walk', 'leave', 'sail', 'return', 'office', 'festival','fairBack','enterFair','guide','museumTrip','museumBack'].includes(a.key))
          )
            b.close();
        },
        a.minutes ? 'clock' : a.link ? 'book' : undefined,
      );
      button.dataset.key=a.key
      button.disabled = !!a.why || a.options?.length === 0;
      const empty =
        step === 19
          ? t('Välj ett sjukt djur eller ta emot en remiss.', 'Choose a sick animal or wait for a referral.')
          : step === 59
            ? t(
                'Du behöver en annan vuxen i hushållet, en verksamhet och ett känt recept.',
                'You need another adult in your home, a business and a known recipe.',
              )
            : step === 1
              ? t('Bygg ett ledigt, slutet rum först.', 'Build an unassigned enclosed room first.')
              : step === 9
                ? t('Lägg en möbel i förrådet först.', 'Store a piece of furniture first.')
                : t('Inga tillgängliga val just nu.', 'No choices available yet.');
      const area = box(
        input && field(sw(a.input || a.title), input),
        button,
        a.why ? muted(sw(a.why)) : a.options?.length === 0 ? muted(empty) : null,
      );
      if(a.piece&&pieces?.entries.has(a.piece))pieces.entries.get(a.piece)!.append(area)
      else if(a.piece&&exhibition?.entries.has(a.piece))exhibition.entries.get(a.piece)!.append(area)
      else if (input) main.append(area);
      else buttons.append(area);
    }
    if (buttons.childElementCount) main.append(buttons);
    if(editBelow)main.append(creators(b,v))
    if(exhibition)main.append(exhibition.intro)
    content.append(main);
    const entries = v.x.history
      .filter((z) => z.home === b.home.id)
      .slice(step === 59 ? -18 : -4)
      .reverse();
    if (entries.length)
      content.append(
        panel(
          heading(t('Hänt i familjen', 'Family log'), 'clock'),
          ...entries.map((z) => muted('D' + (z.day + 1) + ' · ' + z.name + ' · ' + z.text)),
        ),
      );
    return content;
  },
};
