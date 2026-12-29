import {
  type Book,
  type Page,
  box,
  panel,
  btn,
  row,
  t,
  tr,
  heading,
  tag,
  select,
  field,
  muted,
  grid,
  check,
  clock,
  toMinutes,
  dayName,
  dateTime,
  portrait,
  textInput,
} from './kit';
import {
  adult,
  pupil,
  paint,
  permission,
  wish,
  beds,
  available,
  type FamilyAction,
} from '../../life/kinship';
import { peekRel } from '../../sim/relationships';
import type { Person } from '../../core/types';
export const persons = (a: Person[], value?: string) =>
  select(
    a.map((x) => [x.id, x.firstName + ' ' + x.lastName]),
    value,
  );
export const days = (b: Book, offset = 0) =>
  select(
    Array.from(
      { length: 14 },
      (_, i) => [String(b.day + i), dayName(b.day + i) + ' · ' + (b.day + i + 1)] as const,
    ),
    String(b.day + offset),
  );
export const kinship: Page = {
  id: 'kinship',
  group: 'family',
  title: () => t('Två hem', 'Two homes'),
  icon: 'people',
  draw(b) {
    const { s, p, home, api, now } = b,
      f = s.journal!.family,
      all = Object.values(s.people),
      out = box();
    const run = (action: FamilyAction['action'], opts: Partial<FamilyAction> = {}) =>
      b.run({ kind: 'kinship', action, personId: p.id, ...opts });
    const children = all
      .filter(pupil)
      .sort((a, z) => Number(z.householdId === home.id) - Number(a.householdId === home.id));
    const kid = persons(children, b.focus?.split('|')[0] || p.id),
      child = s.people[kid.value];
    kid.onchange = () => b.go('kinship', p.id, kid.value);
    out.append(
      row(
        heading(t('Familjeveckan', 'Family week'), 'people'),
        btn(t('Veckokalender', 'Weekly calendar'), () => b.go('calendar'), 'clock'),
      ),
    );
    for (const [n, x] of f.stays.entries())
      if (x.host === home.id || s.people[x.child]?.householdId === home.id)
        out.append(
          panel(
            row(
              portrait(s.people[x.child]),
              tag(s.people[x.child].firstName + ' → ' + s.people[x.helper].firstName),
              x.weekly && tag('↻'),
              btn(t('Avboka', 'Cancel stay'), () => run('cancel', { n, personId: x.child })),
            ),
            muted(dateTime(x.start) + ' – ' + dateTime(x.end)),
          ),
        );
    if (child) {
      out.append(row(portrait(child), field(t('Barn', 'Child'), kid)));
      const own = child.householdId === home.id,
        adults = all.filter(
          (a) => adult(a) && (own || a.householdId === home.id) && !!s.households[a.householdId].homeLotId,
        );
      const previous = b.focus?.split('|')[1];
      const helper = persons(
        adults.sort(
          (a, z) => Number(a.householdId === child.householdId) - Number(z.householdId === child.householdId),
        ),
        previous,
      );
      const at = clock(1020),
        until = clock(480),
        start = days(b, now % 1440 >= 1020 ? 1 : 0),
        len = select(Array.from({ length: 6 }, (_, n) => [String(n + 1), String(n + 1)] as const)),
        repeat = check(t('Varje vecka', 'Weekly'));
      const block = box(),
        startAt = () => +start.value * 1440 + toMinutes(at);
      function render() {
        block.replaceChildren();
        const o = s.people[helper.value];
        if (!o) return;
        const host = s.households[o.householdId],
          lot = s.lots[host.homeLotId!],
          mask = permission(s, child, o);
        const pick = check(t('Hämta', 'Pickup'), !!(mask & 1)),
          bed = check(t('Natta', 'Bedtime'), !!(mask & 2)),
          help = check(t('Läxor', 'Homework'), !!(mask & 4));
        const who = { personId: child.id, other: o.id };
        block.append(
          row(
            portrait(o),
            tag(host.name),
            tag(t('Tillit ', 'Trust ') + Math.round(peekRel(s, child.id, o.id).trust)),
          ),
        );
        if (own)
          block.append(
            row(
              pick.view,
              bed.view,
              help.view,
              btn(t('Ge ansvar', 'Set permissions'), () => {
                if (
                  run('rights', { ...who, n: +pick.el.checked + 2 * +bed.el.checked + 4 * +help.el.checked })
                )
                  b.go('kinship', p.id, child.id + '|' + o.id);
              }),
            ),
          );
        if ((own && o.householdId !== home.id) || !own) {
          const look = select(
            child.outfits.outfits.everyday.map((x, i) => [String(i), tr(x.name) || String(i + 1)]),
          );
          const slot = select([
            ['', t('Första lediga', 'First free')],
            ...beds(lot, api.content).map(
              (x) => [x.id, tr(api.content.objects[x.defId].name) + ' · ' + x.x + ',' + x.z] as const,
            ),
          ]);
          const alt = adults.find(
            (a) =>
              a.householdId !== child.householdId &&
              available(api.content, a, startAt()) &&
              (permission(s, child, a) & 3) === 3,
          );
          block.append(
            grid(
              field(t('Hämta', 'Pickup'), start),
              field(t('Klockan', 'Time'), at),
              field(t('Nätter', 'Nights'), len),
              field(t('Hem eller skola', 'Home or school'), until),
            ),
            field(t('Gästsäng', 'Guest bed'), slot),
            field(t('Kläder i andra hemmet', 'Second home outfit'), look),
            row(
              repeat.view,
              btn(t('Barnvakt till 20:00', 'Babysit until 20:00'), () =>
                run('stay', {
                  ...who,
                  start: startAt(),
                  end: +start.value * 1440 + 1200,
                  daycare: true,
                  repeat: repeat.el.checked,
                  look: +look.value,
                }),
              ),

              btn(
                t('Boka övernattning', 'Book sleepover'),
                () =>
                  run('stay', {
                    ...who,
                    look: +look.value,
                    value: slot.value,
                    start: startAt(),
                    end: (+start.value + +len.value) * 1440 + toMinutes(until),
                    repeat: repeat.el.checked,
                  }),
                'home',
                true,
              ),
            ),
          );
          if (!available(api.content, o, startAt()))
            block.append(
              muted(t('Arbetspass krockar.', 'Shift conflict.')),
              alt && alt !== o
                ? btn(alt.firstName, () => {
                    helper.value = alt.id;
                    render();
                  })
                : muted(t('Byt tid', 'Change time')),
            );
          if ((mask & 3) !== 3)
            block.append(
              muted(
                t(
                  'Ge rätt att hämta och natta i barnets hem först.',
                  'Allow pickup and bedtime in the child’s household first.',
                ),
              ),
            );
        }
        const d = f.dates.find((x) => x.child === child.id);
        const choices = t('Pyssel|Lek i parken|Läxläsning', 'Crafts|Park games|Homework').split('|');
        if (d) {
          const opt = { ...who, n: f.dates.indexOf(d) };
          block.append(
            heading(choices[d.activity] + ' · ' + dateTime(d.at)),
            muted([d.friend, d.adult].map((id) => s.people[id]?.firstName).join(' + ')),
            d.missed
              ? btn(t('Be om ursäkt och boka om', 'Apologise and reschedule'), () => run('sorry', opt))
              : row(
                  btn(t('Träffas', 'Meet up'), () => run('meet', opt)),
                  btn(t('Flytta en dag', 'Postpone a day'), () => run('postpone', opt)),
                ),
          );
        } else {
          const friend = persons(children.filter((k) => k !== child)),
            activity = select(
              choices.map((x, i) => [String(i), x]),
              String(wish(child)),
            );
          if (friend.value)
            block.append(
              heading(child.firstName + t(' önskar ', ' wants ') + choices[wish(child)], 'star'),
              row(friend, activity),
              btn(t('Lova en träff i morgon 17:00', 'Promise tomorrow at 17:00'), () =>
                run('promise', {
                  ...who,
                  n: +activity.value,
                  target: friend.value,
                  start: (b.day + 1) * 1440 + 1020,
                }),
              ),
            );
        }
      }
      helper.onchange = start.onchange = at.onchange = render;
      render();
      out.append(panel(field(t('Vuxen eller bonusförälder', 'Adult or step-parent'), helper), block));
      const lot = s.lots[s.activeLotId],
        items = select(
          Object.values(lot.objects)
            .filter((x) =>
              api.content.objects[x.defId]?.interactions.some((i) => /read|sit|play|draw|computer/i.test(i)),
            )
            .map((x) => [x.id, tr(api.content.objects[x.defId].name) + ' · ' + x.x + ',' + x.z]),
        );
      const room = f.rooms.find((x) => x.lot === lot.id && x.child === child.id);
      out.append(
        panel(
          heading(t('Mitt rum', 'My room'), 'home'),
          field(t('Favoritsak', 'Favourite item'), items),
          muted(
            t('Måla · 25. Stjärnan visar favoritfärgen.', 'Paint · 25. The star marks the favourite colour.'),
          ),
          row(
            ...paint.map((color, n) => {
              const el = btn(wish(child) === n ? '★  ' + color : color, () =>
                run('decorate', { personId: child.id, n, value: items.value }),
              );
              el.style.borderBottom = '9px solid ' + color;
              return el;
            }),
          ),
          room && btn(t('Använd favoritsaken', 'Use favourite'), () => run('play', { personId: child.id })),
        ),
      );
    } else
      out.append(
        muted(
          t(
            'Bjud in ett barn när det finns barn i staden.',
            'Invite a child once there are children in town.',
          ),
        ),
      );
    const other = persons(
        all.filter((x) => x !== p && x.location.kind === 'lot' && x.location.lotId === s.activeLotId),
      ),
      name = textInput('', 32),
      note = textInput('', 100);
    out.append(
      panel(
        heading(t('Familjerecept', 'Family recipes'), 'star'),
        field(t('Laga med', 'Cook with'), other),
        row(field(t('Receptnamn', 'Recipe name'), name), field(t('Hälsning', 'Message'), note)),
        btn(t('Skapa ihop · 12', 'Create together · 12'), () =>
          run('recipe', { other: other.value, value: name.value, target: note.value }),
        ),
        ...f.recipes.flatMap((x, n) =>
          x.learned.includes(p.id)
            ? [
                row(
                  tag(x.name),
                  muted(x.note),
                  btn(t('Lär ut · 12', 'Teach · 12'), () => run('cook', { n, other: other.value })),
                ),
              ]
            : [],
        ),
      ),
    );
    return out;
  },
};
