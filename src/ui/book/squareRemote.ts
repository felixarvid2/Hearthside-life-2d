import {
  type Book,
  btn,
  box,
  panel,
  heading,
  field,
  muted,
  tag,
  t,
  textInput,
  select,
  row,
  line,
} from './kit';
import type { View } from '../../life/square/model';
import { parsePack, packs } from '../../life/square/studio';
import { checkpoints, identify } from './checkpoints';
import { recoverPlan, previewPlan } from './gallery';
import { readDesign, designFile } from '../../life/studio/share';
import { importWorld } from '../../persistence/exportImport';
import { writeJson } from './studio/files';
import { miniature } from './studio/board';
type Listing = { author: string; tag: string; data: string };
export function catalog(text: string): Listing[] | null {
  try {
    const a = JSON.parse(text);
    if (
      a.format === 'hearthside-market' &&
      a.version === 1 &&
      Array.isArray(a.items) &&
      a.items.length <= 100 &&
      a.items.every(
        (z: Listing) =>
          z &&
          typeof z.author === 'string' &&
          z.author.length <= 40 &&
          typeof z.tag === 'string' &&
          z.tag.length <= 50 &&
          typeof z.data === 'string' &&
          z.data.length <= 4e6,
      )
    )
      return a.items;
  } catch {}
  return null;
}
// A writable endpoint must implement conditional PUT. Never replace a file
// without the validator from the exact representation shown to the player.
export async function exchange(url: string, body?: string, etag?: string, token = '') {
  const u = new URL(url);
  if (u.protocol !== 'https:' || u.username || u.password || u.hash) throw Error('HTTPS');
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) {
    if (!etag || (!/^"[^"]+"$/.test(etag) && etag !== '*')) throw Error('ETag');
    headers[etag === '*' ? 'If-None-Match' : 'If-Match'] = etag;
    headers['Content-Type'] = 'application/json';
  }
  const r = await fetch(u, {
    method: body === undefined ? 'GET' : 'PUT',
    headers,
    body,
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(20000),
  });
  if (r.status === 404 && body === undefined) return { text: '', etag: '*' };
  if (!r.ok) throw Error(String(r.status));
  if (body !== undefined) return { text: '', etag: '' };
  const reader = r.body?.getReader(),
    decoder = new TextDecoder();
  let total = 0,
    text = '';
  if (reader)
    for (;;) {
      const a = await reader.read();
      if (a.done) break;
      total += a.value.byteLength;
      if (total > 25 * 1024 * 1024) {
        await reader.cancel();
        throw Error('25 MB');
      }
      text += decoder.decode(a.value, { stream: true });
    }
  return { text: text + decoder.decode(), etag: r.headers.get('etag') || '' };
}
export function remotePanel(b: Book, v: View) {
  const cloud = v.step === 42,
    endpoint = textInput('', 1024),
    stage = box();
  endpoint.type = 'url';
  endpoint.autocomplete = 'off';
  const history = cloud ? checkpoints(b) : null;
  const key = textInput('', 128);
  key.type = 'password';
  key.autocomplete = 'off';
  const panelTitle = cloud
    ? t('Privat synkronisering', 'Private sync')
    : t('Gemensam katalog', 'Shared catalog');
  const warning = cloud
    ? t(
        'Använd bara din egen privata HTTPS-fil. Hela världen, även album, skickas först när du väljer att spara externt.',
        'Use only your own private HTTPS file. Saving remotely sends the entire world including albums.',
      )
    : t(
        'Öppna en delad JSON-katalog. Dela endast valda ritningar eller tillägg.',
        'Open a shared JSON catalog. Share only selected plans or add-ons.',
      );
  let serial = 0;
  key.oninput = endpoint.oninput = () => {
    serial++;
    stage.replaceChildren();
  };
  function error(e: unknown) {
    b.message(
      String(e).includes('412')
        ? t(
            'Ändrad på en annan enhet. Läs in båda kopiorna igen.',
            'Changed on another device. Compare both copies again.',
          )
        : t('Kontrollera filformat, CORS och ETag.', 'Check file format, CORS and ETag.') +
            ' ' +
            String(e).slice(0, 40),
      true,
    );
  }
  async function compare() {
    const url = endpoint.value.trim(),
      token = key.value.trim(),
      id = ++serial;
    stage.replaceChildren();
    try {
      const { text, etag } = await exchange(url, undefined, undefined, token);
      if (serial !== id || !stage.isConnected) return;
      const write = async (data: string) => {
        if (id !== serial) return;
        try {
          await exchange(url, data, etag, token);
          b.message(t('Sparat', 'Saved'));
          await compare();
        } catch (e) {
          error(e);
        }
      };
      if (cloud) {
        const local = history!.local();
        if (!local) return;
        const remote = text ? importWorld(text, b.api.content) : undefined;
        if (remote && !remote.ok) throw Error('JSON');
        const label = (s: typeof b.s) =>
          s.households[s.activeHouseholdId].name +
          ' · D' +
          (1 + Math.floor(s.clock.minutes / 1440)) +
          ' · ' +
          s.clock.ticks;
        stage.append(line(t('Här', 'Local') + ' · ' + label(b.s)));
        if (remote) {
          stage.append(
            line(
              t('Där', 'Remote') +
                ' · ' +
                label(remote.state) +
                ' · ' +
                identify(text) +
                ' · #' +
                remote.state.seed,
            ),
            btn(
              t('Spara båda i webbläsaren', 'Keep both in this browser'),
              () => void history!.remember(local, text),
            ),
            btn(t('Hämta båda som filer', 'Download both files'), () => {
              void writeJson(b, 'local.json', local);
              void writeJson(b, 'remote.json', text);
            }),
            btn(t('Öppna extern kopia', 'Open remote copy'), async () => {
              if (
                !window.confirm(
                  t(
                    'Ersätt den öppna världen? Spara först lokalt.',
                    'Replace the open world? Save locally first.',
                  ),
                )
              )
                return;
              if (!(await history!.remember(local, text))) return;
              const r = await b.api.importWorld(text);
              if (r.ok) b.close();
              else b.message(r.reason, true);
            }),
          );
        }
        if (etag)
          stage.append(
            btn(t('Spara externt', 'Save remotely'), () => {
              if (
                window.confirm(
                  t(
                    'Skicka hela sparningen till vald adress och ersätt den externa filen?',
                    'Send your entire save to this endpoint and replace the remote file?',
                  ),
                )
              )
                void history!.remember(...(text ? [local, text] : [local])).then((ok) => {
                  if (ok) void write(local);
                });
            }),
          );
        if (url.endsWith('/world.json') && text)
          stage.append(
            btn(t('Hämta föregående serverkopia', 'Previous server copy'), async () => {
              try {
                const earlier = await exchange(
                  url.replace(/world\.json$/, 'world-previous.json'),
                  undefined,
                  undefined,
                  token,
                );
                if (!earlier.text) throw Error('–');
                await history!.remember(local, earlier.text);
              } catch (e) {
                error(e);
              }
            }),
          );
        return;
      }
      const list = text ? catalog(text) : [];
      if (!list) throw Error('JSON');
      const query = textInput('', 48),
        items = box(),
        author = textInput('', 32),
        tagInput = textInput('', 40);
      const kind = select([
        ['', '★'],
        ['house', t('Hus', 'House')],
        ['room', t('Rum', 'Room')],
        ['addon', t('Tillägg', 'Add-on')],
      ]);
      const draw = () => {
        items.replaceChildren();
        for (const a of list) {
          const pack = parsePack(a.data),
            r = pack ? undefined : recoverPlan(b.api.content, a.data),
            plan = r?.plan;
          if ((!pack && !plan) || (kind.value && kind.value !== (plan?.kind || 'addon'))) continue;
          const name = pack?.name || plan?.name || '';
          if (
            ![name, a.author, a.tag, ...(plan?.objects.map((o) => o.defId) || [])]
              .join(' ')
              .toLowerCase()
              .includes(query.value.toLowerCase())
          )
            continue;
          items.append(
            panel(
              heading(name),
              muted(a.author + ' · ' + a.tag),
              plan && previewPlan(b, plan, r!.missing),
              btn(t('Hämta', 'Get'), () => {
                if (plan) b.run({ kind: 'shelve', plan });
                else
                  b.run({
                    kind: 'square',
                    step: v.step,
                    key: 'install',
                    personId: b.p.id,
                    value: JSON.stringify(pack),
                  });
              }),
            ),
          );
        }
      };
      query.oninput = draw;
      kind.onchange = draw;
      draw();
      stage.append(field(t('Sök', 'Search'), query), kind, items);
      if (!etag || list.length >= 100) return;
      const offers = b.s
        .journal!.designs.flatMap((a) => {
          const out = designFile(b.api.content, {
            ...a,
            objects: a.objects.map((o) => ({
              ...o,
              trim: o.trim ? { ...o.trim, pixels: undefined } : undefined,
            })),
          });
          return out.ok ? [{ name: a.name, data: out.text }] : [];
        })
        .concat(packs(v.h).map(({ a }) => ({ name: a.name, data: JSON.stringify(a) })));
      if (!offers.length) return;
      const choice = select(offers.map((a, i) => [String(i), a.name]));
      stage.append(
        field(t('Skapare', 'Creator'), author),
        field(t('Tagg', 'Tag'), tagInput),
        choice,
        btn(t('Publicera valt innehåll', 'Publish selected item'), () => {
          const a = offers[+choice.value];
          if (
            !a ||
            serial !== id ||
            !window.confirm(t('Dela i katalogen', 'Share in catalog') + ' · ' + a.name + '?')
          )
            return;
          const json = JSON.stringify({
            format: 'hearthside-market',
            version: 1,
            items: [...list, { author: author.value, tag: tagInput.value, data: a.data }],
          });
          if (new Blob([json]).size > 25 * 1024 * 1024) {
            error('25 MB');
            return;
          }
          void write(json);
        }),
      );
    } catch (e) {
      error(e);
    }
  }
  return panel(
    history?.el,
    heading(panelTitle, 'swap'),
    muted(warning),
    field('HTTPS · JSON', endpoint),
    field(t('Åtkomstnyckel (valfri)', 'Access key (optional)'), key),
    btn(t('Läs och jämför', 'Read and compare'), () => void compare()),
    stage,
  );
}
