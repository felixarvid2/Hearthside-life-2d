import {unprinted} from '../../building/facings';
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
} from './kit';
import { readDesign, designFile } from '../../life/studio/share';
import { type Blueprint, costs } from '../../life/studio/model';
import { roomShape, changeOpening, furnish } from '../../life/studio/draw';
import { findSite, propose } from '../../life/studio/build';
import { miniature } from './studio/board';
import { parsePack, packs } from '../../life/square/studio';
import { importHouseholdTemplate } from '../../characters/creator';
import { writeJson } from './studio/files';
import type { ContentDB } from '../../content/types';
import { defaultFinishes } from '../../world/objects';

const repository = 'felixarvid2/Hearthside-life-2d';
const issue = 'https://github.com/' + repository + '/issues/new?';
function link(label: string, title: string, body: string) {
  return h('a', {
    text: label,
    attrs: {
      rel: 'noreferrer noopener',
      target: '_blank',
      href: issue + new URLSearchParams({ title, body }),
    },
  });
}
export function recoverPlan(db: ContentDB, text: string) {
  const first = readDesign(db, text);
  if (first.ok) return { plan: first.plan, missing: [] as string[] };
  if (text.length > 4000000) return;
  try {
    const source = JSON.parse(text),
      missing: string[] = [];
    if (!Array.isArray(source?.plan?.objects) || source.plan.objects.length > 2500) return;
    for (const o of source.plan.objects) {
      if (db.objects[o.defId]) continue;
      if (typeof o.defId !== 'string' || o.defId.length > 100) return;
      const id = /chair|seat|stool/.test(o.defId) ? 'chair-dining-oak' : 'plant-potted';
      missing.push(o.defId + ' → ' + db.objects[id].name);
      o.defId = id;
      o.finishes = defaultFinishes(db.objects[id]);
      delete o.facings;
      delete o.trim;
      delete o.dyes;
    }
    const result = readDesign(db, JSON.stringify(source));
    if (result.ok) return { plan: result.plan, missing };
  } catch {}
}
export function previewPlan(b: Book, plan: Blueprint, missing: string[]) {
  const db = b.api.content,
    out = box();
  return box(
    miniature(b, plan, false),
    line(plan.width + ' × ' + plan.depth + ' · ' + money(costs(db, plan).total)),
    ...missing.map(muted),
    btn(t('Prova gångvägar', 'Check paths'), () => {
      const at = findSite(b.s, db, plan);
      if (!at) {
        out.replaceChildren(muted(t('Ingen ledig yta här.', 'No vacant space here.')));
        return;
      }
      const check = propose(b.s, db, plan, at);
      out.replaceChildren(
        line(check.ok ? '✓ ' + at.x + ', ' + at.z + ' · ' + money(check.cost) : check.reason),
      );
    }),
    out,
  );
}
export function starterShelf(db: ContentDB) {
  const offers: { name: string; data: string; author: string; tag: string }[] = [];
  for (const [i, name] of ['Målarens vrå', 'Nattugglan', 'Läslyckan', 'Sjöboden'].entries()) {
    const a = roomShape(i === 3 ? 8 : 6, i === 3 ? 6 : 5);
    a.name = name;
    a.kind = i === 3 ? 'house' : 'room';
    changeOpening(a, { x: 3, z: a.depth - 1 }, 0, 's', 'door-glazed');
    changeOpening(a, { x: 4, z: 0 }, 0, 'n', 'window-sash');
    furnish(
      db,
      a,
      { x: 0, z: 0 },
      0,
      ['square-studio', 'square-dj', 'bookcase-open', 'bed-single-pine'][i],
      0,
    );
    furnish(db, a, { x: 2, z: 0 }, 0, 'lamp-floor-round', 0);
    furnish(db, a, { x: 1, z: 3 }, 0, 'armchair-lounge', 2);
    if (i === 3) {
      furnish(db, a, { x: 6, z: 0 }, 0, 'fridge-standard', 0);
      furnish(db, a, { x: 7, z: 0 }, 0, 'counter-sink', 0);
      furnish(db, a, { x: 5, z: 3 }, 0, 'table-dining-oak', 0);
      furnish(db, a, { x: 5, z: 2 }, 0, 'chair-dining-oak', 0);
    }
    const file = designFile(db, a);
    if (file.ok)
      offers.push({ name, data: file.text, author: 'Hearthside', tag: ['studio', 'dj', 'bok', 'stuga'][i] });
  }
  return offers;
}
export function gallery(b: Book) {
  const db = b.api.content,
    offers = starterShelf(db),
    query = textInput('', 50),
    list = box(),
    notice = box();
  const filter = select([
    ['', '★'],
    ['house', t('Hus', 'House')],
    ['room', t('Rum', 'Room')],
    ['addon', t('Tillägg', 'Add-ons')],
  ]);
  function draw() {
    list.replaceChildren();
    for (const o of offers) {
      const archive = recoverPlan(db, o.data),
        pack = parsePack(o.data);
      if (!archive && !pack) continue;
      if (filter.value && filter.value !== (archive?.plan.kind || 'addon')) continue;
      const name = archive?.plan.name || pack!.name;
      if (
        ![o.author, o.tag, name, ...(archive?.plan.objects.map((q) => q.defId) || [])]
          .join(' ')
          .toLowerCase()
          .includes(query.value.toLowerCase())
      )
        continue;
      list.append(
        panel(
          heading(name),
          muted(
            o.author +
              ' · ' +
              o.tag +
              ' · ' +
              (pack
                ? 'v' + pack.revision + ' · ' + pack.license
                : t('Se skaparens villkor', 'Check creator terms')),
          ),
          archive && previewPlan(b, archive.plan, archive.missing),
          row(
            btn(t('Hämta', 'Get'), () => {
              if (archive) b.run({ kind: 'shelve', plan: archive.plan });
              else
                b.run({
                  kind: 'square',
                  step: 49,
                  personId: b.p.id,
                  key: 'install',
                  value: JSON.stringify(pack),
                });
            }),
            link(
              t('Rapportera', 'Report'),
              'Gallery · ' + o.author + ' · ' + name,
              'Report · ' + o.tag + ' · ' + o.name + '\n',
            ),
          ),
        ),
      );
    }
  }
  query.oninput = filter.onchange = draw;
  draw();
  const refresh = async () => {
    try {
      const res = await fetch(
        'https://api.github.com/repos/' + repository + '/issues?labels=gallery&state=open&per_page=50',
        { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12000) },
      );
      if (!res.ok) throw Error();
      const entries = await res.json();
      offers.splice(4);
      for (const e of entries) {
        if (!e?.user?.login || e.pull_request || typeof e.body !== 'string' || e.body.length > 60000)
          continue;
        const file = e.body.match(/HEARTHSIDE-FILE\s*\n([^\n]+)/)?.[1]?.trim();
        if (!file) continue;
        const r = recoverPlan(db, file),
          a = parsePack(file);
        if (!a && !r) continue;
        offers.push({ name: '#' + e.number, data: file, author: String(e.user.login), tag: '#' + e.number });
      }
      notice.replaceChildren(line('✓ GitHub · ' + (offers.length - 4)));
      draw();
    } catch {
      notice.replaceChildren(muted(t('Visar den lokala katalogen.', 'Displaying the offline catalogue.')));
    }
  };
  const owned = b.s.journal!.designs.flatMap((d) => {
    const f = designFile(db,{...d,objects:d.objects.map(unprinted)});
    return f.ok ? [{ name: d.name, data: f.text }] : [];
  });
  for (const { a } of packs(b.s.journal!.square.books[b.home.id]))
    owned.push({ name: a.name, data: JSON.stringify(a) });
  const share = box();
  if (owned.length) {
    const pick = select(owned.map((o, i) => [String(i), o.name]));
    const preview = box();
    function show() {
      const a = owned[+pick.value];
      const pack = parsePack(a.data);
      const body = 'HEARTHSIDE-FILE\n' + a.data;
      const text = h('textarea', { class: 'text-input', attrs: { readonly: '', rows: '4' } });
      text.value = body;
      const terms = pack?.license || t('Ange villkor i formuläret.', 'Specify terms in the form.');
      preview.replaceChildren(
        muted(
          t(
            'Offentligt på GitHub efter att du själv skickar formuläret. Kräver granskning. Villkor ',
            'Public on GitHub once you submit. Requires review. Terms ',
          ) + terms,
        ),
        text,
        btn(t('Kopiera', 'Copy'), async () => {
          try {
            await navigator.clipboard.writeText(body);
            text.select();
          } catch {
            text.select();
          }
        }),
        link(
          t('Föreslå i galleriet', 'Submit to gallery'),
          'Gallery · ' + a.name,
          body.length <= 1200 ? body : t('Klistra in kopian här', 'Paste the copy here'),
        ),
      );
    }
    pick.onchange = show;
    show();
    share.append(field(t('Dela', 'Share'), pick), preview);
  }
  return panel(
    heading(t('Galleri', 'Gallery'), 'home'),
    field(t('Sök i galleriet', 'Find in gallery'), query),
    filter,
    btn(t('Läs granskade bidrag från GitHub', 'Read reviewed GitHub entries'), refresh),
    notice,
    share,
    list,
  );
}
