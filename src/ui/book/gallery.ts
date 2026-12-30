import {furnitureSwatch} from './woodshop'
import {
  type Book,
  h,
  btn,
  line,
  row,
  box,
  panel,
  select,
  field,
  muted,
  textInput,
  heading,
  t,
  money,
  tag,
  check,
  tr,
  strong,
  numberInput,
} from './kit';
import { savedOffers } from '../../persistence/shelf';
import {
  type Edition,
  type Listing,
  catalog,
  groups,
  collection,
  contribution,
  edition,
  forSharing,
  issues,
  seriesId,
} from '../../life/square/gallery';
import { packs } from '../../life/square/studio';
import { recoverPlan, type Recovery } from '../../life/studio/replacements';
import { starterShelf } from '../../life/studio/samples';
import { designFile } from '../../life/studio/share';
import { levels, costs } from '../../life/studio/model';
import { unprinted } from '../../building/facings';
import { miniature } from './studio/board';
import { routes } from './studio/routes';
import { estimate, place, stash } from './studio/library';
import { familyCard, moveIn } from './familyShare';
import { readButton, writeJson, safeName } from './studio/files';
import { pigment } from '../../life/square/ink';
import './gallery.css';

export { starterShelf, recoverPlan };
const repository = 'felixarvid2/Hearthside-life-2d';
const site = 'https://github.com/' + repository + '/issues/new?';
function link(label: string, title: string, body: string) {
  return h('a', {
    text: label,
    class: 'market-issue',
    attrs: {
      rel: 'noreferrer noopener',
      target: '_blank',
      href: site + new URLSearchParams({ title, body }),
    },
  });
}
const msg = (b: Book) =>
  b.message(
    t('Kontrollera innehållet och ledigt utrymme.', 'Check the contents and available storage.'),
    true,
  );
const terms = () =>
  [
    ['use', t('Eget bruk', 'Personal use')],
    ['credit', t('Ange skapare', 'Credit required')],
    ['remix', t('Får ändras och delas', 'Remix and share')],
  ] as const;
const termsOf = (e: Edition) => terms().find((a) => a[0] === e.license)![1];
const info = (title: string, ...items: HTMLElement[]) =>
  h('details', { class: 'market-more' }, h('summary', { text: title }), ...items);
function viewPlan(b: Book, e: Edition, full: boolean) {
  const db = b.api.content,
    out = box();
  const choices: Record<string, string> = Object.create(null);
  function update(r: Recovery) {
    const plan = r.plan;
    const list = box(),
      at = box();
    for (const a of r.alternatives) {
      const pick = select(
        a.choices.map((id) => [id, tr(db.objects[id].name) + ' · ' + money(db.objects[id].price)]),
        a.chosen,
      );
      pick.dataset.replace = a.id;
      pick.onchange = () => {
        choices[a.id] = pick.value;
        const next = recoverPlan(db, e.data, choices);
        if (next) update(next);
        else {
          choices[a.id] = a.chosen;
          pick.value = a.chosen;
          b.message(t('Möbeln passar inte här.', 'That item does not fit here.'), true);
        }
      };
      list.append(field(a.count + ' × ' + a.id + ' →', pick));
    }
    const items = new Map<string, number>();
    for (const o of plan.objects) items.set(o.defId, (items.get(o.defId) || 0) + 1);
    const inventory = box(
      ...[...items].map(([id, n]) =>
        muted(n + ' × ' + tr(db.objects[id].name) + ' · ' + money(db.objects[id].price * n)),
      ),
    );
    const buy = btn(
      t('Prova på tomten', 'Try on lot'),
      () => {
        at.replaceChildren(place(b, plan, 'square'));
        at.scrollIntoView({ block: 'center' });
      },
      'map',
    );
    const get = btn(t('Hämta', 'Get'), () => stash(b, plan), 'import', true);

    out.replaceChildren();
    const warn = r.alternatives.length;
    if (warn)
      out.append(
        strong(t('Välj ersättning för saknade möbler', 'Choose replacements for missing furniture')),
        list,
      );
    const price = estimate(b, plan);
    out.append(
      miniature(b, plan, full),
      row(
        tag(money(costs(db, plan).total)),
        tag(plan.width + ' × ' + plan.depth),
        tag(levels(plan) + ' ' + t('plan', 'floors')),
        tag(plan.objects.length + ' ' + t('saker', 'objects')),
      ),
      info(t('Möbler och kostnad', 'Items and cost'), price, inventory),
      routes(b, plan),
      row(get, buy),
      at,
    );
  }
  update(e.archive!);
  return out;
}
function decision(b: Book, e: Edition) {
  if (e.archive) return viewPlan(b, e, true);
  if (e.family) return moveIn(b, JSON.stringify(JSON.parse(e.data)));
  const p = e.pack!;
  const result = box();
  const existing = packs(b.s.journal!.square.books[b.home.id]).find((a) => a.a.name === p.name);
  if (p.type==='furniture')result.append(furnitureSwatch(b,p))
  if (p.type === 'ink') {
    const c = h('canvas', { class: 'market-ink' });
    const n = Math.sqrt(p.pattern.length);
    c.width = c.height = n;
    const g = c.getContext('2d')!;
    for (const [i, cell] of [...p.pattern].entries()) {
      if (cell === '0') continue;
      g.fillStyle = pigment[parseInt(cell, 16)];
      g.fillRect(i % n, Math.floor(i / n), 1, 1);
    }
    result.append(c);
  }
  result.append(row(tag(p.author || '–'), tag(tr(p.type)), tag(tr(p.scope || 'all'))));
  if (p.dependency) result.append(line(t('Kräver ', 'Requires ') + p.dependency));
  if (existing) result.append(muted(t('Installerad version ', 'Installed version ') + existing.a.revision));
  const can =
    !existing ||
    (p.type === existing.a.type && p.author === existing.a.author && p.revision! > existing.a.revision!);
  const exact = h('pre', { class: 'market-data', text: JSON.stringify(p, null, 2) });
  const apply = btn(
    existing ? t('Uppdatera', 'Update') : t('Installera', 'Install'),
    () => {
      b.run({ kind: 'square', step: 49, key: 'install', personId: b.p.id, value: JSON.stringify(p) });
    },
    'import',
    true,
  );
  apply.disabled = !can;
  result.append(info(t('Innehåll', 'Contents'), exact), apply);
  return result;
}
function badges(b: Book, e: Edition) {
  if (e.family) return familyCard(e.family);
  if (e.archive) return miniature(b, e.archive.plan, false);
  if (!e.pack) return box();
  if(e.pack.type==='furniture')return furnitureSwatch(b,e.pack)
  const c = e.pack.type;
  const label =
    c === 'chair'
      ? t('Möbel', 'Furniture')
      : c === 'job'
        ? t('Yrke', 'Career')
        : c === 'ink'
          ? t('Motiv', 'Print')
          : c === 'social'
            ? t('Samtal', 'Conversation')
            : c === 'wish'
              ? t('Önskan', 'Wish')
              : t('Spelregel', 'Rule');
  return row(tag(label), tag(tr(e.pack.scope || 'all')));
}

type Options = {
  keep?: (g: Edition) => void;
  more?: (g: Edition) => HTMLElement;
  private?: boolean;
  title?: string;
  report?: boolean;
};

export function browse(b: Book, all: Edition[], options: Options = {}) {
  const by = groups(all);
  const root = box(),
    search = textInput('', 62),
    list = box(),
    count = tag('');
  root.classList.add('market-search');
  list.classList.add('market-list');
  const kind = select([
    ['', t('Alla', 'All')],
    ['room', t('Rum', 'Rooms')],
    ['house', t('Hus', 'Houses')],
    ['family', t('Hushåll', 'Households')],
    ['addon', t('Tillägg', 'Add-ons')],
  ]);
  const sort = select([
    ['', t('Utvalda', 'Featured')],
    ['name', t('Namn', 'Name')],
    ['cost', t('Billigast', 'Lowest price')],
    ['ed', t('Flest versioner', 'Most versions')],
  ]);
  const budget = check(t('Inom budget', 'Within budget'));
  const width = numberInput(48, 1, 48),
    depth = numberInput(48, 1, 48);
  const safe = check(t('Utan ersättare', 'No substitutions'));
  const extras = info(
    t('Filtrera och sortera', 'Filter and sort'),
    row(field(t('Typ', 'Type'), kind), field(t('Sortering', 'Order'), sort)),
    row(field(t('Maxbredd', 'Max width'), width), field(t('Maxdjup', 'Max depth'), depth)),
    budget.view,
    safe.view,
  );
  const keys = new Map<Edition, string>();
  for (const e of all) {
    const names = (e.archive?.plan.objects || []).flatMap((o) => {
      const def = b.api.content.objects[o.defId];
      return [o.defId, def.name, tr(def.name), ...def.tags];
    });
    keys.set(
      e,
      [e.name, e.tag, e.group, e.author, e.kind, e.note, e.pack?.type, e.series, ...names]
        .join(' ')
        .toLowerCase(),
    );
  }
  let page = 0;
  function show() {
    const tokens = search.value.toLowerCase().trim().split(/\s+/);
    const filtered = by.filter((f) => {
      const first = f[0],
        a = first.archive;
      return (
        (!kind.value || first.kind === kind.value) &&
        (!budget.el.checked || first.price <= b.home.funds) &&
        (!a ||
          (a.plan.width <= Number(width.value) &&
            a.plan.depth <= Number(depth.value) &&
            (!safe.el.checked || !a.missing.length))) &&
        tokens.every((q) => f.some((e) => keys.get(e)!.includes(q)))
      );
    });
    if (sort.value)
      filtered.sort((a, c) =>
        sort.value === 'cost'
          ? a[0].price - c[0].price
          : sort.value === 'ed'
            ? c.length - a.length
            : a[0].name.localeCompare(c[0].name),
      );
    const max = Math.max(1, Math.ceil(filtered.length / 5));
    page = Math.max(0, Math.min(max - 1, page));
    count.textContent = String(filtered.length);
    list.replaceChildren();
    for (const versions of filtered.slice(page * 5, page * 5 + 5)) {
      const entry = panel(),
        slot = box();
      entry.classList.add('market-card');
      const versionsList = select(versions.map((a, i) => [String(i), 'v' + a.edition + ' · ' + a.name]));
      versionsList.setAttribute('aria-label', t('Versionshistorik', 'Version history'));
      if (versions.length > 1) entry.append(field(t('Versionshistorik', 'Version history'), versionsList));
      entry.append(slot);
      const draw = (full = false) => {
        const e = versions[+versionsList.value || 0];
        entry.dataset.kind = e.kind;
        entry.dataset.issue = String(e.edition);
        const toggle = btn(
          full ? t('Fäll ihop', 'Collapse') : t('Granska', 'Inspect'),
          () => draw(!full),
          full ? 'up' : 'search',
          !full,
        );
        const keep = options.keep
          ? btn(t('Spara offline', 'Save offline'), () => options.keep!(e), 'save')
          : null;
        const report = options.report
          ? link(
              t('Rapportera', 'Report'),
              'Gallery · ' + e.series + ' · v' + e.edition,
              e.author + ' · ' + e.name + ' · ' + e.tag + '\n',
            )
          : null;
        slot.replaceChildren(
          heading(e.name),
          muted([...new Set([e.author, e.group, e.tag].filter(Boolean))].join(' · ')),
          row(
            tag('v' + e.edition),
            tag(termsOf(e)),
            e.price > 0 && (!full || !e.archive) && tag(money(e.price)),
          ),
        );
        if (e.archive?.alternatives.length)
          slot.append(muted(t('Saknade möbler · ', 'Missing items · ') + e.archive.alternatives.length));
        if (e.note) slot.append(line(e.note));
        slot.append(row(toggle, keep), full ? decision(b, e) : badges(b, e));
        if (options.more) slot.append(options.more(e));
        if (report && full) slot.append(report);
      };
      versionsList.onchange = () => draw(true);
      draw();
      list.append(entry);
    }
    if (!filtered.length) list.append(muted(t('Inga träffar.', 'No matches.')));
    if (max > 1) {
      const change = (n: number) => {
        page += n;
        show();
        root.scrollIntoView({ block: 'start' });
      };
      const prev = btn('‹', () => change(-1)),
        next = btn('›', () => change(1));
      prev.disabled = !page;
      next.disabled = page + 1 >= max;
      list.append(row(prev, tag(page + 1 + ' / ' + max), next));
    }
  }
  for (const i of [search, kind, sort, width, depth, budget.el, safe.el])
    i.oninput = () => {
      page = 0;
      show();
    };
  root.append(
    row(field(options.title || t('Sök i galleriet', 'Find in gallery'), search), count),
    extras,
    list,
  );
  show();
  return root;
}

export function parseItems(b: Book, items: Listing[]) {
  return items.flatMap((o) => {
    const e = edition(b.api.content, o);
    return e ? [e] : [];
  });
}
export async function keep(b: Book, items: Edition[], source = 'file') {
  try {
    await savedOffers({ new: items.map((e) => forSharing(b.api.content, e)), source });
    b.message(t('Sparat i Min samling på den här enheten.', 'Saved to My collection on this device.'));
    return true;
  } catch {
    msg(b);
    return false;
  }
}
export function localFiles(b: Book) {
  const db = b.api.content;
  const files: Listing[] = b.s.journal!.designs.flatMap((d) => {
    const f = designFile(db, { ...d, objects: d.objects.map(unprinted) });
    return f.ok ? [{ author: '', data: f.text, tag: '', series: seriesId(d.kind, d.name) }] : [];
  });
  for (const { a } of packs(b.s.journal!.square.books[b.home.id])) {
    files.push({ author: a.author, tag: a.tag, data: JSON.stringify(a) });
  }
  return parseItems(b, files);
}

export function publish(b: Book, offers: Edition[], previous?: Listing[], post?: (x: Listing) => void) {
  const form = box();
  const by = textInput('', 32),
    topic = textInput('', 50),
    name = textInput('', 48),
    note = textInput('', 140);
  const license = select(terms()),
    ed = numberInput(1, 1, 9999),
    anchor = select([]);
  const selected = select(offers.map((a, i) => [String(i), a.name + ' · v' + a.edition]));
  if (!offers.length)
    return muted(
      t('Spara ett bygge, ett hushåll eller ett paket först.', 'Save a design, household or pack first.'),
    );
  const preview = box(),
    submit = box();
  let serial = 0;
  const update = async () => {
    const n = ++serial;
    submit.replaceChildren();
    const art = offers[+selected.value];
    if (!art) return;
    const author = by.value.trim();
    const same = (previous || []).filter(
      (v) => v.series === anchor.value && v.author.toLowerCase() === author.toLowerCase(),
    );
    const rev = +ed.value;
    if (!author) {
      submit.append(muted(t('Ange ett skaparnamn.', 'Choose a creator name.')));
      return;
    }
    if (same.some((v) => (v.edition || 1) >= rev)) {
      submit.append(muted(t('Välj ett högre versionsnummer.', 'Choose a higher version number.')));
      return;
    }
    try {
      const item = {
        ...forSharing(b.api.content, art),
        author,
        license: license.value,
        edition: rev,
        series: anchor.value,
        note: note.value.trim(),
        group: name.value.trim(),
        tag: topic.value.trim(),
      };
      const data = collection([item]);
      const copy = h('textarea', { class: 'text-input', attrs: { readonly: '', rows: '5' } });
      try {
        copy.value = 'HEARTHSIDE-FILE\n' + (post ? data : await contribution(data));
      } catch {
        copy.value = '';
      }
      if (n !== serial) return;
      const submitGit = link(
        t('Föreslå i galleriet', 'Submit to gallery'),
        'Gallery · ' + art.name + ' · v' + rev,
        copy.value.length <= 1200 ? copy.value : t('Klistra in kopian här', 'Paste the copy here'),
      );
      const bar = row(
        btn(
          t('Spara fil', 'Save file'),
          () => void writeJson(b, safeName(art.name) + '-v' + rev + '.json', data),
          'export',
        ),
      );
      if (!post && !copy.value)
        bar.append(
          muted(
            t(
              'För stort för GitHub. Använd en fil eller gruppkatalog.',
              'Too large for GitHub. Use a file or shared catalogue.',
            ),
          ),
        );
      else if (!post) {
        bar.append(
          btn(t('Kopiera', 'Copy'), async () => {
            copy.select();
            try {
              await navigator.clipboard.writeText(copy.value);
            } catch {
              copy.focus();
              copy.select();
            }
          }),
          submitGit,
        );
      } else {
        bar.append(
          btn(
            t('Publicera valt innehåll', 'Publish selected item'),
            () => {
              if (
                window.confirm(
                  t('Dela i katalogen', 'Share in catalog') + ' · ' + art.name + ' · v' + rev + '?',
                )
              )
                post(item);
            },
            'export',
            true,
          ),
        );
      }
      submit.append(
        tag(Math.ceil(new Blob([data]).size / 1024) + ' kB'),
        muted(
          post
            ? t('Synligt för alla som når katalogen.', 'Visible to everyone with catalogue access.')
            : t(
                'Förslaget blir offentligt när du skickar formuläret på GitHub. Granskning krävs.',
                'Public once you submit the form on GitHub. Review required.',
              ),
        ),
        copy,
        bar,
      );
    } catch {
      submit.append(muted(t('Kontrollera val och storlek.', 'Check your selections and size.')));
    }
  };
  const choose = () => {
    const e = offers[+selected.value];
    by.value = e.author;
    by.readOnly = !!e.pack && !!e.author;
    topic.value = e.tag;
    license.value = e.license;
    license.disabled = !!e.pack;
    ed.value = String(e.edition);
    ed.disabled = !!e.pack;
    name.value = e.group || '';
    note.value = e.note || '';
    const id = e.series || seriesId(e.kind, e.name);
    const all = new Map([[id, e.name]]);
    for (const z of parseItems(b, previous || []))
      if (z.kind === e.kind && z.author === by.value && z.series && !e.pack) all.set(z.series, z.name);
    anchor.replaceChildren(
      ...[...all].map(([value, label]) => h('option', { text: label + ' · ' + value, value })),
    );
    anchor.value = id;
    preview.replaceChildren(badges(b, e));
    update();
  };
  selected.onchange = choose;
  for (const x of [by, topic, license, ed, name, note, anchor]) x.oninput = update;
  form.append(
    field(t('Dela', 'Share'), selected),
    preview,
    field(t('Skapare', 'Creator'), by),
    field(t('Samling', 'Collection'), name),
    field(t('Taggar', 'Tags'), topic),
    field(t('Ändringar', 'Changes'), note),
    field(t('Verk', 'Item'), anchor),
    field(t('Version', 'Version'), ed),
    field(t('Villkor', 'Terms'), license),
    submit,
  );
  choose();
  return form;
}
export function collectionPanel(b: Book) {
  const status = box(),
    file = box();
  let serial = 0;
  async function refresh(change: Parameters<typeof savedOffers>[0] = {}) {
    const stamp = ++serial;
    try {
      const saved = await savedOffers(change);
      if (!status.isConnected || serial !== stamp) return;
      const loaded = saved.flatMap((r) => {
        const z = edition(b.api.content, r.item);
        return z ? [{ r, z }] : [];
      });
      const fav = check(t('Endast favoriter', 'Favorites only')),
        results = box(),
        exportPanel = box();
      const checks = new Set<Edition>();
      const save = () => {
        if (!checks.size) {
          exportPanel.replaceChildren();
          return;
        }
        exportPanel.replaceChildren(
          btn(
            t('Exportera markerade · ', 'Export selected · ') + checks.size,
            () => {
              try {
                const body = collection([...checks].map((e) => forSharing(b.api.content, e)));
                void writeJson(b, 'Hearthside-collection.json', body);
              } catch {
                msg(b);
              }
            },
            'export',
            true,
          ),
        );
      };
      const draw = () => {
        const data = loaded.filter((o) => !fav.el.checked || o.r.star);
        const more = (e: Edition) => {
          const r = data.find((o) => o.z === e)!.r;
          const pin = btn(
            r.star ? t('Avmarkera', 'Unstar') : t('Favorit', 'Favorite'),
            () => void refresh({ star: r.id }),
            'star',
            r.star,
          );
          const remove = btn(
            t('Ta bort', 'Remove'),
            () => {
              if (
                window.confirm(
                  t('Ta bort den här versionen ur samlingen?', 'Remove this version from the collection?'),
                )
              )
                void refresh({ forget: r.id });
            },
            'trash',
          );
          remove.disabled = r.star;
          const select = check(t('Ta med i fil', 'Include in file'), checks.has(e));
          select.el.onchange = () => {
            if (select.el.checked) checks.add(e);
            else checks.delete(e);
            save();
          };
          return box(
            muted(r.source + ' · ' + new Date(r.when).toISOString().slice(0, 10)),
            row(pin, remove),
            select.view,
          );
        };
        results.replaceChildren(
          browse(
            b,
            data.map((q) => q.z),
            { title: t('Sök i samling', 'Search collection'), more },
          ),
        );
      };
      fav.el.onchange = draw;
      status.replaceChildren(fav.view, results, exportPanel);
      draw();
    } catch {
      msg(b);
    }
  }
  const show = btn(t('Visa min samling', 'Show my collection'), () => void refresh(), 'book');
  const open = readButton(
    b,
    t('Öppna fil eller samling', 'Open file or collection'),
    25 * 1024 * 1024,
    (text) => {
      const candidates = catalog(text) ?? [{ data: text, tag: '', author: '' }];
      const list = parseItems(b, candidates);
      file.replaceChildren();
      if (!list.length) {
        msg(b);
        return;
      }
      file.append(
        tag(list.length + ' / ' + candidates.length),
        btn(
          t('Spara alla godkända', 'Keep all valid items'),
          async () => {
            if (await keep(b, list)) {
              file.replaceChildren();
              await refresh();
            }
          },
          'save',
        ),
        browse(b, list, { title: t('Sök i filen', 'Search this file'), keep: (e) => void keep(b, [e]) }),
      );
    },
  );
  return panel(
    heading(t('Min samling', 'My collection'), 'book'),
    muted(t('På den här enheten, även i nya världar.', 'On this device, including in new worlds.')),
    row(show, open),
    file,
    status,
  );
}

export function gallery(b: Book) {
  const local = parseItems(b, starterShelf(b.api.content, b.s));
  const list = box(),
    notice = box();
  const owned = localFiles(b);
  function draw(add: Edition[] = []) {
    list.replaceChildren(
      browse(b, [...add, ...local], {
        report: true,
        keep: (item) => void keep(b, [item], add.includes(item) ? 'GitHub' : 'Hearthside'),
      }),
    );
  }
  draw();
  const refresh = async () => {
    try {
      const all: Edition[] = [];
      let page = 1;
      for (; page <= 5; page++) {
        const res = await fetch(
          'https://api.github.com/repos/' +
            repository +
            '/issues?labels=gallery&state=open&per_page=50&page=' +
            page,
          {
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
            signal: AbortSignal.timeout(12000),
          },
        );
        if (!res.ok) throw Error();
        const items = await res.json();
        if (!Array.isArray(items)) throw Error();
        all.push(...(await issues(b.api.content, items)));
        if (items.length < 50 || !list.isConnected) break;
      }
      notice.replaceChildren(line('✓ GitHub · ' + all.length));
      draw(all);
    } catch {
      notice.replaceChildren(muted(t('Visar den lokala katalogen.', 'Displaying the offline catalogue.')));
      draw();
    }
  };
  const sharing = info(t('Dela ett förslag', 'Share a submission'));
  sharing.ontoggle = () => {
    if (!sharing.open || sharing.children.length > 1) return;
    void savedOffers()
      .catch(() => [])
      .then((list) => {
        if (sharing.children.length > 1) return;
        const family = parseItems(
          b,
          list.filter((e) => e.source === 'Min familj').map((o) => o.item),
        );
        sharing.append(publish(b, [...owned, ...family]));
      });
  };
  return panel(
    heading(t('Galleri', 'Gallery'), 'home'),
    btn(t('Läs granskade bidrag från GitHub', 'Read reviewed GitHub entries'), () => void refresh()),
    notice,
    sharing,
    list,
    collectionPanel(b),
  );
}
