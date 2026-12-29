import {commissionPage} from './commission'
import {square} from './square'
import {arcPages} from './arc'
import { familyYear,pets } from './year'
import { shifts,shops,bank } from './enterprise'
import { cityPage, council } from './city'
import { quarter } from './quarter';
import { transfer } from './studio/transfer';
import { share } from './studio/share';
import { district } from './studio/district';
import { renovate } from './studio/renovate';
import { outdoors } from './studio/outdoors';
import { plans } from './studio/plans';
import { materials } from './studio/materials';
import { library } from './studio/library';
import { generations } from './generations';
import { history } from './history';
import { heirlooms } from './heirlooms';
import { homes } from './homes';
import { move } from './move';
import { traditions } from './traditions';
import { teens } from './teens';
import { afterSchool } from './clubs';
import { nursery } from './nursery';
import { album } from './album';
import { overview } from './overview';
import { challenge } from './challenge';
import { work } from './work';
import { outings } from './outings';
import { homeLife } from './home';
import { calendar } from './calendar';
import { dayIndex } from '../../core/clock';
import { active, members } from '../../life/shared';
import type { Shell } from '../hud/shell';
import { modal } from '../kit/components';
import { h, icon, portrait, t, time, dayName, tr, type Page, type Book } from './kit';
import { routines } from './routines';
import './book.css';

import {village,viewer} from './village'
import {clubhouse} from './clubhouse'
import {station,legacy} from './station'
import {atelier} from './atelier'
import {coast} from './coast'
import {kinship} from './kinship'
import {weekPage,shopPage,campPage} from './chapters'
const catalogue: Page[] = [
  overview,square,weekPage,...arcPages,shopPage,campPage,village,viewer,cityPage,council,
  clubhouse,station,legacy,kinship,coast,familyYear,pets,shifts,shops,bank,
  calendar,
  routines,
  homeLife,
  outings,
  work,
  challenge,
  album,
  nursery,
  afterSchool,
  teens,
  traditions,
  move,
  homes,
  heirlooms,
  history,
  generations,
  atelier,library,commissionPage,
  materials,
  plans,
  outdoors,
  renovate,
  district,
  share,
  transfer,
  quarter,
];
const groups = {
  day: () => t('Vardag', 'Daily life'),
  family: () => t('Familj', 'Family'),
  homes: () => t('Hem', 'Homes'),
  studio: () => t('Byggateljé', 'Design studio'),
};
export function openBook(sh: Shell, initial?: string, initialFocus?:string) {
  const { api } = sh;
  const s = api.state();
  const building = api.mode()==='build';
  const pages=building?[plans,commissionPage,library,materials,outdoors,renovate,share]:catalogue;
  if (!s || (!building&&api.mode() !== 'live') || !s.journal) return;
  sh.closePanels();
  sh.closeContextMenu();
  sh.dismissHint();
  const speed = api.speed();
  if(!building)api.setSpeed(0);
  const m = modal({
    title: building ? groups.studio() : t('Familjeboken', 'Household book'),
    wide: true,
    onClose: () => {
      if (api.mode() === 'live' && api.state() === s && speed !== 0) api.setSpeed(speed);
    },
  });
  m.el.classList.add('hb');
  m.body.setAttribute('translate', 'no');
  const sidebar = h('nav', { class: 'hb-nav', ariaLabel: t('Kapitel', 'Chapters') });
  const body = h('div', { class: 'hb-content' });
  const per = h('div', { class: 'hb-people' });
  const info = h('p', { class: 'hb-info', role: 'status', attrs: { translate: 'no' } });
  const top = m.el.querySelector('.modal-header')!;
  const toggle = h(
    'button',
    {
      class: 'hb-index',
      type: 'button',
      onClick: () => {
        if (m.el.classList.toggle('hb-menu')) sidebar.scrollTop = 0;
      },
    },
    icon('list', 20),
    t('Sidor', 'Pages'),
  );
  top.prepend(toggle);
  m.body.append(sidebar, body);
  m.body.after(info);
  let focus: string | undefined=initialFocus;
  let pageId = initial ?? (s.journal.pinnedDistrict ? 'quarter' : pages[0]!.id);
  let personId = api.selected();
  function message(text: string, error = false) {
    info.classList.toggle('bad', error);
    info.textContent = text;
  }
  function show(reset = true) {
    if (!s || s !== api.state() || !s.journal) {
      m.close();
      return;
    }
    const now = s.clock.minutes,
      day = dayIndex(now);
    const home = active(s);
    const people = members(s);
    const p = people.find((p) => p.id === personId) ?? people[0];
    if (!p) {
      m.close();
      return;
    }
    personId = p.id;
    const page = pages.find((pg) => pg.id === pageId) ?? pages[0]!;
    const b: Book = {
      chapters: pages,
      section: (key) => groups[key](),
      s,
      home,
      p,
      people,
      sh,
      api,
      now,
      day,
      message,
      close: m.close,
      focus,
      go: (id, who, key) => {
        focus = key;
        pageId = id;
        personId = who ?? personId;
        show();
      },
      refresh: () => show(false),
      result: (r, success = t('Sparat', 'Saved'), redraw = true) => {
        if (!r.ok) {
          message(tr(r.reason), true);
          return false;
        }
        if (redraw) show(false);
        message(success);
        return true;
      },
      run: (a, success, redraw) => b.result(api.manage(a), success, redraw),
    };
    m.el.classList.remove('hb-menu');
    const scroll = reset ? 0 : body.scrollTop;
    const savedFolds = !reset && ['camp','week','wood'].includes(page.id)
      ? [...body.querySelectorAll('details[open] > summary')].map(x => x.textContent?.split(' · ')[0])
      : [];
    const finder = h('input', {
      class: 'text-input',
      type: 'search',
      placeholder: t('Sök sida', 'Find a page'),
      ariaLabel: t('Sök sida', 'Find a page'),
    });
    const jumps = h('div', { class: 'hb-jumps' });
    const headings: HTMLElement[] = [];
    sidebar.replaceChildren(jumps, finder);
    finder.oninput = () => {
      const str = finder.value.trim().toLocaleLowerCase();
      for (const heading of headings) {
        let any = false;
        for (
          let l = heading.nextElementSibling;
          l && l.classList.contains('hb-link');
          l = l.nextElementSibling
        ) {
          const ok = (l.textContent + ' ' + heading.textContent).toLocaleLowerCase().includes(str);
          (l as HTMLElement).hidden = !ok;
          if (ok) any = true;
        }
        heading.hidden = !any;
      }
    };
    for (const key of Object.keys(groups) as Page['group'][]) {
      const ps = pages.filter((x) => x.group === key);
      if (!ps.length) continue;
      const heading = h('h4', { text: groups[key]() });
      headings.push(heading);
      sidebar.append(heading);
      const jump = h(
        'button',
        {
          class: 'hb-jump',
          type: 'button',
          attrs: { 'aria-pressed': String(page.group === key) },
          onClick: () => {
            finder.value = '';
            finder.dispatchEvent(new Event('input'));
            sidebar.scrollTop = Math.max(0, heading.offsetTop - sidebar.offsetTop - 8);
            (heading.nextElementSibling as HTMLElement)?.focus({ preventScroll: true });
          },
        },
        groups[key](),
      );
      jumps.append(jump);
      for (const x of ps)
        sidebar.append(
          h(
            'button',
            {
              type: 'button',
              class: 'hb-link',
              attrs: { 'aria-current': String(page.id === x.id) },
              dataset: { page: x.id },
              onClick: () => b.go(x.id),
            },
            icon(x.icon, 20),
            x.title(),
          ),
        );
    }
    const keepFocus = ['square','quarter','clubhouse','station', 'district', 'move'].includes(page.id);
    per.replaceChildren(
      ...people.map((x) =>
        h(
          'button',
          {
            type: 'button',
            class: 'hb-person',
            attrs: { 'aria-pressed': String(x === p) },
            onClick: () => b.go(page.id, x.id, keepFocus ? focus : undefined),
          },
          portrait(x),
          h('span', { text: x.firstName }),
        ),
      ),
    );
    const header = h(
      'div',
      { class: 'hb-date' },
      h('span', { text: home.name }),
      h('span', { text: dayName(day) + ' · ' + time(now) }),
    );
    body.dataset.page = page.id;
    body.replaceChildren(
      ...(building?[]:[header,per]),
      h('h2', { class: 'hb-title' }, icon(page.icon, 24), page.title()),
      page.draw(b),
    );
    if(savedFolds.length)for(const fold of body.querySelectorAll('details')){
      if(savedFolds.includes(fold.querySelector('summary')?.textContent?.split(' · ')[0]??''))fold.open=true
    }
    body.scrollTop = scroll;
    if (sidebar.clientHeight > 0)
      sidebar.querySelector<HTMLElement>('[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
    message('');
  }
  show();
}
