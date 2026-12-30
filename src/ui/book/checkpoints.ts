import {
  type Book,
  btn,
  muted,
  heading,
  box,
  panel,
  t,
  field,
  textInput,
  row,
  select,
  tag,
  strong,
} from './kit';
import { writeJson, readButton } from './studio/files';
import { branch, compareCopies, describe, deviceName, limit, type Summary } from '../../persistence/lineage';
import { type Entry, indexCopies, readPoint } from '../../persistence/restorePoints';

export function identify(json: string) {
  return deviceName(JSON.parse(json).device);
}
export function difference(local: Summary, other: Summary) {
  switch (compareCopies(local.mark, other.mark)) {
    case 'same':
      return t('Samma version', 'Same revision');
    case 'different':
      return t('Två olika världar', 'Two different worlds');
    case 'behind':
      return t('Den andra kopian bygger vidare på din.', 'The other copy continues from yours.');
    case 'ahead':
      return t('Du har spelat vidare här.', 'You continued on this device.');
    case 'conflict':
      return t(
        'Två olika förlopp. Behåll båda för att kunna fortsätta på valfri gren.',
        'Separate timelines. Keep both to play either one.',
      );
    default:
      return t('Okänt släktskap. Behåll båda kopiorna.', 'Unknown origin. Keep both copies.');
  }
}
function summaryCard(x: Entry) {
  const bytes =
    x.bytes > 1048576 ? (x.bytes / 1048576).toFixed(1) + ' MB' : Math.ceil(x.bytes / 1024) + ' kB';
  return box(
    strong((x.pin ? '★ ' : '') + x.device + ' · ' + x.label),
    muted([x.at + ' UTC', x.mark ? '#' + x.mark.root.slice(0, 6) : '#' + x.seed, bytes].join(' · ')),
  );
}
const prefs = 'hearthside-pixel.backup';
function setting(k: string, initial: string) {
  try {
    return localStorage.getItem(prefs + k) || initial;
  } catch {
    return initial;
  }
}
function set(k: string, value: string) {
  try {
    localStorage.setItem(prefs + k, value);
  } catch {}
}
export function checkpoints(b: Book) {
  const device = textInput(setting('.device', t('Min enhet', 'My device')), 32),
    stage = box();
  const size = select(
    [10, 30, 50, 100].map((n) => [String(n), String(n)]),
    setting('.keep', '30'),
  );
  device.onchange = () => set('.device', deviceName(device.value));
  size.onchange = () => set('.keep', size.value);
  const local = () => {
    const data = b.api.exportWorld();
    if (!data || b.s !== b.api.state()) throw Error('World');
    return branch(b.s, data, device.value);
  };
  const card = (data: string) => describe(data, b.api.content);
  const failure = () =>
    b.message(
      t(
        'Kontrollera filen och ledigt utrymme. Kopior kan behöva stängas i andra flikar.',
        'Check file and storage space. Close other tabs with restore points if needed.',
      ),
      true,
    );
  let revision = 0;
  const open = async (text: string) => {
    if (
      !window.confirm(t('Behåll båda och öppna den valda kopian?', 'Keep both and open the selected copy?'))
    )
      return;
    try {
      if (!(await remember(local(), text)) || b.s !== b.api.state() || !stage.isConnected) return;
      const result = await b.api.importWorld(text);
      if (result.ok) b.close();
      else b.message(result.reason, true);
    } catch {
      failure();
    }
  };
  const compare = (text: string, here = local()) => {
    const a = card(here),
      other = card(text);
    const both = btn(
      t('Spara båda i webbläsaren', 'Keep both in this browser'),
      async () => {
        if (await remember(here, text)) {
          both.disabled = true;
          both.textContent = t('Båda sparade', 'Both saved');
        }
      },
      'save',
      true,
    );
    both.dataset.copy = 'both';
    const result = panel(
      heading(difference(a, other), 'swap'),
      tag(t('Här', 'Local')),
      summaryCard(a),
      tag(t('Annan kopia', 'Other copy')),
      summaryCard(other),
      both,
      btn(t('Öppna extern kopia', 'Open remote copy'), () => void open(text), 'load'),
      btn(t('Hämta båda som filer', 'Download both files'), () => {
        void writeJson(b, 'local.json', here);
        void writeJson(b, 'remote.json', text);
      }),
    );
    result.classList.add('copy-diff');
    result.dataset.relation = compareCopies(a.mark, other.mark);
    return result;
  };
  async function refresh(change: Parameters<typeof indexCopies>[0] = {}) {
    const stamp = ++revision;
    try {
      const list = await indexCopies(change);
      if (stamp !== revision) return true;
      const query = textInput('', 60);
      const toggle = btn('★', () => {
        pinned = !pinned;
        toggle.setAttribute('aria-pressed', String(pinned));
        page = 0;
        draw();
      });
      toggle.setAttribute('aria-label', t('Visa fästa kopior', 'Show pinned copies'));
      let pinned = false,
        page = 0;
      const results = box();
      const draw = () => {
        const filtered = list.filter(
          (r) =>
            (!pinned || r.pin) &&
            [r.label, r.device, r.mark?.root, r.seed, r.at]
              .join(' ')
              .toLowerCase()
              .includes(query.value.toLowerCase()),
        );
        results.replaceChildren();
        if (!filtered.length) {
          results.append(muted(t('Inga kopior.', 'No copies.')));
          return;
        }
        for (const r of filtered.slice(page * 6, page * 6 + 6)) {
          const read = async (fn: (text: string) => unknown) => {
            try {
              const data = await readPoint(r.id!);
              if (stamp === revision && stage.isConnected) await fn(data);
            } catch {
              failure();
            }
          };
          const bookmark = btn(
            r.pin ? t('Lossa', 'Unpin') : t('Fäst', 'Pin'),
            () => void refresh({ pin: r.id }),
            'star',
            r.pin,
          );
          bookmark.dataset.copy = 'pin';
          const remove = btn(
            t('Ta bort', 'Remove'),
            () => {
              if (
                window.confirm(
                  t('Ta bort denna kopia?', 'Remove this copy?') + '\n' + r.device + ' · ' + r.label,
                )
              )
                void refresh({ remove: r.id });
            },
            'trash',
          );
          remove.disabled = !!r.pin;
          const preview = box();
          const item = panel(
            summaryCard(r),
            row(
              btn(t('Öppna kopia', 'Open copy'), () => void read(open), 'load'),
              btn(
                t('Jämför', 'Compare'),
                () => void read((data) => preview.replaceChildren(compare(data))),
                'swap',
              ),
            ),
            row(
              bookmark,
              btn(
                t('Ladda ner', 'Download'),
                () => void read((data) => writeJson(b, 'copy-' + r.id + '.json', data)),
                'export',
              ),
              remove,
            ),
            preview,
          );
          item.classList.add('recovery-card');
          item.dataset.point = String(r.id);
          results.append(item);
        }
        if (filtered.length > 6) {
          const prev = btn('‹', () => {
            if (page) {
              page--;
              draw();
            }
          });
          const next = btn('›', () => {
            if (page + 1 < Math.ceil(filtered.length / 6)) {
              page++;
              draw();
            }
          });
          prev.disabled = !page;
          next.disabled = page + 1 >= Math.ceil(filtered.length / 6);
          results.append(row(prev, tag(page + 1 + ' / ' + Math.ceil(filtered.length / 6)), next));
        }
      };
      query.oninput = () => {
        page = 0;
        draw();
      };
      stage.replaceChildren(
        row(field(t('Sök bland kopior', 'Search restore points'), query), toggle, tag(String(list.length))),
        results,
      );
      draw();
      return true;
    } catch {
      failure();
      return false;
    }
  }
  async function remember(...data: string[]) {
    try {
      return await refresh({ add: data.map((data) => ({ ...card(data), data })), keep: +size.value });
    } catch {
      failure();
      return false;
    }
  }
  const imported = box();
  return {
    device,
    remember,
    local,
    compare,
    open,
    el: panel(
      heading(t('Återställningspunkter', 'Restore points'), 'save'),
      field(t('Enhetsnamn', 'Device name'), device),
      field(t('Senaste kopior per värld', 'Recent copies per world'), size),
      muted(
        t(
          'Fästa kopior och andra förlopp sparas separat. Du kan alltid jämföra innan du byter.',
          'Pinned copies and separate timelines are retained separately. Compare before switching.',
        ),
      ),
      row(
        btn(
          t('Spara kopia', 'Keep copy'),
          () => {
            try {
              void remember(local());
            } catch {
              failure();
            }
          },
          'save',
          true,
        ),
        btn(t('Visa kopior', 'Show copies'), () => void refresh(), 'list'),
      ),
      btn(t('Exportera till fil', 'Export to file'), () => {
        try {
          void writeJson(b, 'world.json', local());
        } catch {
          failure();
        }
      }),
      readButton(b, t('Behåll båda filerna', 'Keep both files'), limit, (text) => {
        try {
          const here = local();
          imported.replaceChildren(compare(text, here));
          void remember(here, text);
        } catch {
          failure();
        }
      }),
      imported,
      stage,
    ),
  };
}
export type Points = ReturnType<typeof checkpoints>;
