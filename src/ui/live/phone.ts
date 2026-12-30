import type { Shell } from '../hud/shell';
import { dayIndex } from '../../core/clock';
import { active, members } from '../../life/shared';
import { isAdult } from '../../core/relations';
import { partnerFor } from '../../life/couple';
import { h, t, tr, portrait, icon, muted, small, type Book } from '../book/kit';
import { catalogue, groups } from '../book/catalogue';
import { contacts } from './contacts';
import { sheet } from './sheet';
import { dialCab } from './dispatch';
import { cosies } from './cosy';
import {
  apps,
  districtKey,
  allActivities,
  titleOf,
  parentOf,
  keywords,
  plain,
  iconOf,
  targets,
} from './apps';
import './phone.css';

type Route = {
  key: string;
  target?: string;
  focus?: string;
  person?: string;
  query?: string;
  scroll?: number;
  list?: string[];
  title?: string;
};

function reveal(target: HTMLElement) {
  for (let a: HTMLElement | null = target; a; a = a.parentElement)
    if (a instanceof HTMLDetailsElement) a.open = true;
  target.scrollIntoView({ block: 'start' });
}

// Long forms keep all their dependent controls. The jump buttons scroll to
// existing sections, so typed names and custom selections survive browsing.
function outline(root: HTMLElement, important?: string) {
  const nodes = Array.from(root.querySelectorAll<HTMLElement>('h3,summary')).filter((el) =>
    el.textContent?.trim(),
  );
  const items = new Map<string, HTMLElement>();
  for (const node of nodes) {
    const label = node.textContent!.trim().split(' · ')[0];
    if (label && label.length <= 40 && !items.has(label)) items.set(label, node);
  }
  if (items.size > 2) {
    const nav = h('div', { class: 'phone-jump' });
    for (const [text, el] of items)
      nav.append(h('button', { type: 'button', text, onClick: () => reveal(el) }));
    root.prepend(nav);
  }
  if (important) {
    const words = plain(important).split(/\s+/);
    const found = Array.from(root.querySelectorAll<HTMLElement>('h3,summary,button,label')).find((el) =>
      words.every((word) => plain(el.textContent || '').includes(word)),
    );
    if (found) reveal(found);
  }
}

function normal(key: string, focus?: string) {
  if (key === 'square') return focus && districtKey(focus) ? focus : 'townList';
  return key;
}

export function activities(sh: Shell, key = 'launcher', focus?: string, options?: Partial<Route>) {
  const { api } = sh,
    world = api.state();
  if (!world?.journal || api.mode() !== 'live') return;
  const s = world;
  if (key === 'taxi') {
    const actor = s.people[api.selected() || ''] || members(s)[0];
    if (actor) dialCab(sh, actor, focus);
    return;
  }
  const d = sheet(sh, t('Telefon', 'Phone'), 'phone-sheet');
  const header = d.el.querySelector('.modal-header')!,
    title = header.querySelector('h2')!;
  const trail: Route[] = [];
  let rt: Route = { key: normal(key, focus), focus, person: api.selected() ?? undefined, ...options };
  const close = d.close;
  const back = small(t('Tillbaka', 'Back'), 'back', () => {
    const page = trail.pop();
    if (page) rt = page;
    else rt = { key: 'launcher', person: rt.person };
    draw(true);
  });
  back.classList.add('phone-back');
  const top = small(t('Till telefonen', 'Phone home'), 'phone', () => {
    trail.length = 0;
    rt = { key: 'launcher', person: rt.person };
    draw(true);
  });
  top.classList.add('phone-top');
  header.prepend(back);
  title.after(top);
  d.body.before(d.message);
  const message = (text: string, bad = false) => {
    d.message.classList.toggle('bad', bad);
    d.message.textContent = text;
  };
  const next = (route: Route) => {
    if (rt.key !== route.key) {
      trail.push({ ...rt, scroll: d.body.scrollTop });
      if (trail.length > 20) trail.shift();
    }
    rt = { ...route, person: route.person ?? rt.person };
    draw(true);
  };
  function draw(reset = false) {
    if (!d.el.isConnected) return;
    if (api.state() !== s || !s.journal || api.mode() !== 'live') {
      close();
      return;
    }
    const people = members(s),
      p = people.find((u) => u.id === rt.person) || people[0];
    if (!p) {
      close();
      return;
    }
    rt.person = p.id;
    const canCuddle = isAdult(p);
    const { key } = rt,
      app = apps.find((a) => a.id === key);
    const step = districtKey(key);
    const form = targets.get(step ? 'square' : key);
    const scroll = reset ? rt.scroll || 0 : d.body.scrollTop;
    const folds = new Set(
      !reset
        ? Array.from(d.content.querySelectorAll('details[open] > summary')).map(
            (a) => a.textContent?.split(' · ')[0],
          )
        : [],
    );
    const go = (id: string, person?: string, focus?: string) =>
      next({ key: normal(id, focus), person, focus });
    const choose = (id: string, query?: string) => {
      if (id === 'cosy') {
        close();
        cosies(sh, p, rt.focus);
        return;
      }
      if (id === 'taxi') {
        close();
        dialCab(sh, p, rt.focus);
        return;
      }
      next({ key: id, focus: rt.list ? rt.focus : undefined, target: rt.target, query });
    };
    if (key === 'cosy' || key === 'taxi') {
      choose(key);
      return;
    }
    const label =
      rt.title || (key === 'townList' ? t('I stan', 'Around town') : titleOf(key)) || t('Telefon', 'Phone');
    title.textContent = label;
    d.el.setAttribute('aria-label', label);
    const launch = key === 'launcher';
    d.el.classList.toggle('phone-form', !!form);
    d.el.dataset.screen = key;
    back.hidden = launch;
    top.hidden = launch || !trail.length;
    message('');
    const strip = h(
      'div',
      { class: 'phone-users' },
      ...people.map((u) =>
        h(
          'button',
          {
            type: 'button',
            attrs: { 'aria-pressed': u.id === p.id ? 'true' : 'false' },
            onClick: () => {
              if (u.id === p.id) return;
              rt = { ...rt, person: u.id, scroll: 0 };
              draw(true);
            },
          },
          portrait(u, s),
          h('span', { text: u.firstName }),
        ),
      ),
    );
    d.content.replaceChildren(strip);
    const chip = (id: string, quick = false, query?: string) => {
      const label =
          quick && id === 'calendar'
            ? t('Vecka', 'Week')
            : quick && id === 'contacts'
              ? t('Bjud in', 'Invite')
              : titleOf(id),
        parent = parentOf(id);
      const el = h(
        'button',
        {
          class: quick ? 'phone-quick' : 'phone-op',
          type: 'button',
          dataset: { activity: id },
          onClick: () => choose(id, query),
        },
        icon(iconOf(id), quick ? 19 : 22),
        h('span', { text: label }),
        !quick && icon('next', 16),
      );
      if (parent) el.style.setProperty('--swatch', parent.tint);
      return el;
    };
    const valid = (id: string) => id !== 'cosy' || canCuddle;
    const buttons = (keys: string[], q?: string) =>
      h('div', { class: 'phone-list' }, ...keys.filter(valid).map((id) => chip(id, false, q)));
    if (key === 'contacts') {
      d.content.append(
        contacts(sh, p, (q) => {
          if (d.accept(api.manage({ kind: 'village', action: 'call', personId: p.id, id: q.id }))) {
            api.select(p.id);
            api.view.focusPerson(p.id);
          }
        }),
      );
    } else if (launch || (!form && !app && !rt.list)) {
      const mode = key === 'townList';
      const input = h('input', {
        type: 'search',
        class: 'text-input',
        value: rt.query || '',
        placeholder: t('Sök aktivitet', 'Find activity'),
        ariaLabel: t('Sök aktivitet', 'Find activity'),
        attrs: { autocomplete: 'off' },
      });
      const search = h('label', { class: 'phone-search' }, icon('search', 20), input);
      const hits = h('div', { class: 'phone-hits' });
      const actions = allActivities().filter((a) => !mode || districtKey(a));
      const quick = ['taxi', 'contacts', canCuddle && partnerFor(s, p) ? 'cosy' : 'calendar'];
      const launcher = h(
        'div',
        { class: 'phone-grid' },
        ...apps.map((a) => {
          const el = h(
            'button',
            { type: 'button', dataset: { app: a.id }, onClick: () => next({ key: a.id }) },
            h('span', { class: 'phone-tile' }, icon(a.icon, 28)),
            h('span', { text: a.title() }),
          );
          el.style.setProperty('--swatch', a.tint);
          return el;
        }),
      );
      const first = h(
        'div',
        { class: 'phone-start' },
        h('div', { class: 'phone-bar' }, ...quick.map((a) => chip(a, true))),
        launcher,
        h(
          'button',
          {
            class: 'phone-all',
            type: 'button',
            onClick: () => next({ key: 'everything', title: t('Alla aktiviteter', 'All activities') }),
          },
          icon('list', 19),
          t('Alla aktiviteter', 'All activities'),
        ),
      );
      function results() {
        rt.query = input.value;
        const str = plain(input.value);
        if (launch && !str) {
          hits.replaceChildren(first);
          return;
        }
        const words = str.split(/\s+/);
        const rank = (id: string) =>
          plain(titleOf(id)).startsWith(str) ? 0 : plain(titleOf(id)).includes(str) ? 1 : 2;
        const list = actions.filter((id) => valid(id) && words.every((part) => keywords(id).includes(part)));
        list.sort(
          (a, b) => rank(a) - rank(b) || titleOf(a).localeCompare(titleOf(b), document.documentElement.lang),
        );
        hits.replaceChildren(
          list.length
            ? buttons(list, str)
            : muted(t('Inga träffar. Prova ett annat ord.', 'No matches. Try a different word.')),
        );
      }
      input.oninput = results;
      input.onkeydown = (e) => {
        if (e.key === 'Enter' && input.value.trim())
          hits.querySelector<HTMLButtonElement>('.phone-op')?.click();
      };
      results();
      d.content.append(search, hits);
    } else if (!form) {
      const list = rt.list || app?.items || [];
      d.content.append(buttons(list));
    } else {
      const ctx: Book = {
        live: true,
        target: rt.target,
        chapters: catalogue,
        section: (k) => groups[k](),
        api,
        sh,
        s,
        p,
        people,
        home: active(s),
        now: s.clock.minutes,
        day: dayIndex(s.clock.minutes),
        focus: step ? key : rt.focus,
        close,
        go,
        message,
        refresh: () => draw(),
        result: (r, success = t('Sparat', 'Saved'), redraw = true) => {
          if (!r.ok) {
            message(tr(r.reason), true);
            sh.sound('error');
            return false;
          }
          if (redraw) draw();
          message(success);
          return true;
        },
        run: (command, success, redraw) => ctx.result(api.manage(command), success, redraw),
      };
      const root = form.draw(ctx);
      root.classList.add('phone-controls');
      root.dataset.activityForm = form.id;
      d.content.append(root);
      for (const fold of root.querySelectorAll('details')) {
        if (folds.has(fold.querySelector('summary')?.textContent?.split(' · ')[0] ?? '')) fold.open = true;
      }
      d.body.scrollTop = scroll;
      outline(root, reset && !scroll ? rt.query : undefined);
      if (!reset || !rt.query) d.body.scrollTop = scroll;
      if(reset&&rt.target?.startsWith('resort.')){
        const action=Array.from(root.querySelectorAll<HTMLElement>('[data-key]')).find(el=>el.dataset.key===rt.target!.slice(7))
        if(action)reveal(action.closest<HTMLElement>('.hb-row')||action)
      }
      return;
    }
    d.body.scrollTop = scroll;
  }
  draw(true);
}
