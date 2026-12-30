import {localOrGuest} from '../../sim/city/residents';
import {
  h,
  t,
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
  check,
  portrait,
  personOptions,
  dayName,
  dateTime,
  type Book,
  type Page,
} from './kit';
import { club, here, railPath, oval, exits, type EventAction, type Pair } from '../../life/evening';
import { project } from '../../life/station';
import type { Person } from '../../core/types';
export function send(b: Book, action: string, more: Partial<EventAction> = {}, close = false) {
  const ok = b.run({ kind: 'evening', action, personId: b.p.id, ...more }, undefined, !close);
  if (ok && close) b.close();
  return ok;
}
function aim(b: Book, g: Pair) {
  const canvas = h('canvas', {
      class: 'baize',
      attrs: { width: 288, height: 136, tabindex: 0, 'aria-label': t('Dra för att sikta', 'Drag to aim') },
    }),
    ctx = canvas.getContext('2d')!;
  const range = (v: number) => h('input', { type: 'range', value: String(v), attrs: { min: 0, max: 100 } });
  const angle = range(62),
    force = range(50),
    cushion = check(t('Vallstöt', 'Bank shot'));
  const paint = () => {
    const y = 115 - +angle.value * 0.92,
      bank = cushion.el.checked;
    ctx.fillStyle = '#774131';
    ctx.fillRect(0, 0, 288, 136);
    ctx.fillStyle = '#efac61';
    ctx.fillRect(4, 4, 280, 128);
    ctx.fillStyle = '#176452';
    ctx.fillRect(7, 7, 274, 122);
    const ball = (x: number, y: number, r: number, c: string) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fillStyle = c;
      ctx.fill();
    };
    for (const x of [10, 144, 278]) for (const y of [10, 126]) ball(x, y, 7, '#231d24');
    ctx.strokeStyle = '#ffdf95';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(58 - +force.value * 0.45, 68 + (68 - y) * 0.15);
    ctx.lineTo(63, 68);
    ctx.stroke();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#fff7d2';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(73, 68);
    if (bank) ctx.lineTo(143, 125);
    ctx.lineTo(215, y);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const [x, v, c] of [
      [70, 68, 'ivory'],
      [215, bank ? 93 : 53, '#ffb545'],
    ] as const) {
      ball(x, v, 7, '#142d2d');
      ball(x, v - 1, 6, c);
      ball(x - 2, v - 3, 2, '#ffffff');
    }
    ctx.fillStyle = '#f5cb59';
    ctx.fillRect(16, 119, +force.value * 2.52, 4);
  };
  const drag = (ev: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    angle.value = String(Math.round((115 - (136 * (ev.clientY - r.top)) / r.height) / 0.92));
    force.value = String(Math.round(((ev.clientX - r.left) * 100) / r.width));
    paint();
  };
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag(e);
  };
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) drag(e);
  };
  angle.oninput = force.oninput = cushion.el.onchange = paint;
  paint();
  return box(
    canvas,
    row(field(t('Sikte', 'Aim'), angle), field(t('Styrka', 'Power'), force)),
    row(
      cushion.view,
      btn(
        t('Stöt', 'Shoot'),
        () =>
          send(b, 'shot', { id: g.table, n: +angle.value, m: +force.value, flag: cushion.el.checked }, true),
        'billiards',
        true,
      ),
    ),
  );
}
function railway(b: Book, id: string) {
  const e = b.s.journal!.evening,
    r = e.rails[id] || oval(),
    l = b.s.lots[b.s.activeLotId],
    a = r.tiles.split(''),
    stops = r.stops.split(''),
    stack: string[] = [];
  const board = h('div', { class: 'model-board' }),
    mode = select(
      [
        [t('Spår', 'Track'), '0'],
        [t('Station', 'Station'), '1'],
        [t('Tunnel', 'Tunnel'), '2'],
        [t('Hållplats', 'Stop'), '3'],
      ].map(([label, key]) => [key, label]),
    ),
    alt = check(t('Lägg om växel', 'Switch track'), r.alternate);
  const tables = Object.values(l.objects).filter((o) => o.id !== id && o.defId === 'model-railway');
  const link = select(
    [['', t('Ett bord', 'One table')], ...tables.map((o) => [o.id, '+ ' + o.x + ', ' + o.z] as const)],
    r.link,
  );
  const note = muted('');
  const cells = a.map((_, i) =>
    h('button', {
      type: 'button',
      attrs: { 'aria-label': t('Ruta ', 'Tile ') + (i + 1) },
      onClick: () => {
        stack.push(a.join('') + stops.join(''));
        if (+mode.value === 0) a[i] = String((+a[i] + 1) % 8);
        else stops[i] = stops[i] === mode.value ? '0' : mode.value;
        draw();
      },
    }),
  );
  board.append(...cells);
  function draw() {
    const valid = railPath(a.join(''), alt.el.checked);
    cells.forEach((c, i) => {
      c.textContent = ['', '─', '│', '└', '┌', '┐', '┘', '┬'][+a[i]];
      c.className = valid.includes(i) ? 'connected' : '';
      if (+stops[i]) c.append(h('small', { text: ['', '⌂', '∩', '◆'][+stops[i]] }));
    });
    note.textContent = valid.length
      ? t('Sluten bana · ', 'Closed loop · ') + valid.length
      : t('Öppen skarv. Tryck för att byta spår.', 'Gap in track. Tap to change a piece.');
  }
  draw();
  alt.el.onchange = draw;
  return panel(
    heading(t('Modelljärnvägen', 'Model railway'), 'train'),
    row(mode, link),
    board,
    note,
    row(
      alt.view,
      btn(t('Ångra', 'Undo'), () => {
        const v = stack.pop();
        if (v) {
          a.splice(0, 18, ...v.slice(0, 18));
          stops.splice(0, 18, ...v.slice(18));
          draw();
        }
      }),
      btn(
        t('Spara bana', 'Save layout'),
        () =>
          send(b, 'rails', {
            id,
            value: a.join('') + stops.join(''),
            ids: [link.value],
            flag: alt.el.checked,
          }),
        'check',
        true,
      ),
    ),
    muted(
      t(
        'Placera en station och kör tillsammans för en leverans.',
        'Place a station and drive together to deliver cargo.',
      ),
    ),
  );
}
export const clubhouse: Page = {
  id: 'clubhouse',
  group: 'day',
  icon: 'billiards',
  title: () => t('Klubbhuset', 'Clubhouse'),
  draw(b) {
    const { s, p, now } = b,
      l = s.lots[s.activeLotId],
      k = club(s),
      e = s.journal!.evening;
    const out = box(),
      all = Object.values(s.people).filter((x) => !['baby', 'toddler'].includes(x.lifeStage)),
      others = all.filter((x) => x !== p),
      local = others.filter((x) => here(x, l.id));
    const name = (id: string) => s.people[id]?.firstName || '–';
    const tables = Object.values(l.objects).filter((o) =>
      ['billiard-table', 'model-railway'].includes(o.defId),
    );
    const chosen = tables.find((o) => o.id === b.focus) || tables[0],
      train = chosen?.defId === 'model-railway';
    const mode = select(
      tables.map((o) => [
        o.id,
        (o.defId === 'model-railway' ? t('Tågbana', 'Railway') : t('Biljard', 'Pool')) +
          ' · ' +
          o.x +
          ', ' +
          o.z,
      ]),
      chosen?.id,
    );
    mode.onchange = () => b.go('clubhouse', p.id, mode.value);
    const pair = e.pairs.find((x) => x.table && x.table === chosen?.id);
    if (pair && pair.suspended === undefined) {
      const g = pair;
      out.append(
        panel(
          heading(g.players.map(name).join(' · ') + '   ' + g.score.join(' – ')),
          tag(
            !g.start
              ? t('På väg', 'On the way')
              : g.end
                ? t('Spelar', 'Playing')
                : t('På tur · ', 'Turn · ') + name(g.players[g.turn]),
          ),
          g.kind === 'pool' &&
            row(
              btn(g.auto ? t('Sikta själv', 'Aim manually') : t('Automatiska slag', 'Auto shots'), () =>
                send(b, 'auto', { id: g.table }),
              ),
            ),
          !g.auto && !!g.start && !g.end && now >= g.next && aim(b, g),
          btn(t('Fortsätt i spelvyn', 'Continue in live view'), b.close),
        ),
      );
    }
    if (pair?.suspended !== undefined)
      out.append(
        panel(
          tag(pair.players.map(name).join(' · ') + ' ' + pair.score.join(' – ')),
          muted(
            t(
              'Matchen återupptas när båda är tillbaka här inom ett dygn.',
              'The match resumes if both return here within one day.',
            ),
          ),
        ),
      );
    const auto = check(t('Automatiska slag', 'Auto shots'), true);
    const play = (x: Person, action: string) =>
      send(b, action, { value: x.id, id: chosen?.id, flag: !auto.el.checked }, true);
    const cast = panel(
      heading(t('Tillsammans', 'Together'), 'social'),
      chosen
        ? row(mode, !train && auto.view)
        : muted(
            t('Sök efter Tågbana eller Biljardbord i Köp.', 'Find Model Railway or Billiard Table in Buy.'),
          ),
    );
    if (!local.length)
      cast.append(
        muted(
          t('Bjud in någon eller välj ett annat hushåll.', 'Invite a guest or choose another household.'),
        ),
      );
    for (const x of local) {
      const busy = [p, x].find((w) => w.queue.some((a) => a.source !== 'autonomy'));
      cast.append(
        row(
          portrait(x),
          tag(x.firstName),
          busy
            ? muted(busy.firstName + t(' är upptagen', ' is busy'))
            : row(
                chosen &&
                  !pair &&
                  btn(
                    train ? t('Kör ihop', 'Drive together') : t('Spela till 3', 'Play to 3'),
                    () => play(x, train ? 'train' : 'pool'),
                    train ? 'train' : 'billiards',
                    true,
                  ),
                btn(t('Dansa', 'Dance'), () => play(x, 'dance')),
                btn(t('Kram', 'Hug'), () => play(x, 'hug')),
                btn(t('Läs saga', 'Read a story'), () => play(x, 'read')),
              ),
        ),
      );
    }
    out.append(cast);
    if (train) out.append(railway(b, chosen.id));
    const visit = select(personOptions(others.filter((x) => localOrGuest(s,x) && x.location.lotId!==s.activeLotId))),
      until = select(
        [16, 17, 18, 19, 20, 21, 22].map((n) => [String(60 * n), n + ':00']),
        '1140',
      );
    out.append(
      panel(
        heading(t('Efter skolan', 'After school')),
        row(
          visit,
          field(t('Hemgång', 'Leave'), until),
          btn(t('Bjud hem', 'Invite home'), () => send(b, 'invite', { value: visit.value, n: +until.value })),
        ),
      ),
    );
    const title = textInput(k.name, 28),
      badge = k.badge.split(''),
      paint = h('div', { class: 'club-patch' });
    for (let i = 0; i < 25; i++) {
      const cell = h('button', { type: 'button', attrs: { 'aria-label': 'Pixel ' + (i + 1) } });
      const show = () => {
        cell.className = badge[i] === '1' ? 'on' : '';
      };
      cell.onclick = () => {
        badge[i] = badge[i] === '1' ? '0' : '1';
        show();
      };
      show();
      paint.append(cell);
    }
    const members = others.map((q) => ({
      q,
      ...check(q.firstName + ' ' + q.lastName, k.members.includes(q.id)),
    }));
    const day = select(
      Array.from({ length: 7 }, (_, i) => [String(i), dayName(i)]),
      String(k.day),
    );
    out.append(
      panel(
        heading(k.name || t('Ny förening', 'New club'), 'star'),
        row(paint, box(field(t('Namn', 'Name'), title), row(day, tag('17:00 · ' + l.name)))),
        h(
          'details',
          {},
          h('summary', { text: t('Medlemmar', 'Members') + ' · ' + k.members.length }),
          row(...members.map((x) => x.view)),
        ),
        row(
          btn(t('Spara klubb här', 'Save club here'), () =>
            send(b, 'club', {
              value: title.value,
              id: badge.join(''),
              ids: members.filter((x) => x.el.checked).map((x) => x.q.id),
              n: +day.value,
            }),
          ),
          !!k.name &&
            btn(t('Öppen kväll · 3 h', 'Open evening · 3 h'), () => send(b, 'party', {}, true), 'star', true),
        ),
        k.until > now && tag(dateTime(k.until)),
        btn(t('Fotografera', 'Take photo'), () => b.go('succession')),
      ),
    );
    const entrants = k.members.map((id) => ({ id, ...check(name(id), true) }));
    out.append(
      panel(
        heading(t('Kvartersmästerskap', 'Championship'), 'billiards'),
        k.last && tag(k.last),
        k.champ && tag('★ ' + name(k.champ)),
        ...k.trophies.slice(0, 4).map((id) => tag('🏆 ' + name(id))),
        k.bracket.length
          ? box(
              ...k.bracket
                .filter((_, i) => i % 2 === 0)
                .map((_, i) => row(...k.bracket.slice(2 * i, 2 * i + 2).map((id) => tag(name(id))))),
              row(
                btn(t('Flytta match', 'Postpone match'), () => send(b, 'delay')),
                ...k.bracket
                  .slice(0, 2)
                  .map((id) => btn(name(id) + ' · WO', () => send(b, 'bye', { value: id }))),
              ),
            )
          : box(
              row(...entrants.map((x) => x.view)),
              btn(t('Lotta 4 eller 8', 'Draw 4 or 8'), () =>
                send(b, 'bracket', { ids: entrants.filter((x) => x.el.checked).map((x) => x.id) }),
              ),
            ),
      ),
    );
    const model = project(e.legacy, p.id);
    const entry = model.step
      ? model.step === 3 && now >= model.next
        ? model.model
        : ''
      : chosen
        ? mode.selectedOptions[0].text
        : '';
    out.append(
      panel(
        heading(t('Modellutställning', 'Exhibition'), 'train'),
        !!entry &&
          !k.entries.includes(p.id) &&
          btn(t('Ställ ut', 'Exhibit') + ' · ' + entry, () => send(b, 'exhibit', { id: chosen?.id })),
        ...k.entries.map((id) =>
          row(
            tag(
              name(id) +
                ' · ' +
                (e.legacy.projects[id]?.model || '') +
                ' ★ ' +
                Object.values(k.votes).filter((v) => v === id).length,
            ),
            btn(t('Rösta', 'Vote'), () => send(b, 'vote', { value: id })),
          ),
        ),
        k.show && btn(t('Lämna tillbaka', 'Return exhibits'), () => send(b, 'return')),
      ),
    );
    return out;
  },
};
