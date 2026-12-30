import {
  type Book,
  row,
  box,
  tag,
  field,
  h,
  btn,
  select,
  t,
  tr,
  textInput,
  numberInput,
  panel,
  heading,
  muted,
  small,
  check,
  clock,
  toMinutes,
  dayName,
  grid,
  line,
  time,
} from './kit';
import { type View, type Option } from '../../life/square/model';
import { NEED_IDS } from '../../core/types';
import {
  type Pack,
  type Requirement,
  type Moment,
  type Vocation,
  parsePack,
  defaultJob,
  defaultMoment,
  dependencies,
  bases,
  whenList,
  acts,
  roles,
  weatherList,
  places,
  packs,
  revisionList,
} from '../../life/square/addons';
import { dutyNames } from '../../life/square/vocations';
import './addonEditor.css';
const sw = (s: string) => {
  const [a, b] = s.split('|');
  return t(a, b);
};
const choices = (keys: readonly string[], sv: string, en: string): Option[] =>
  keys.map((k, i) => [k, t(sv.split('/')[i], en.split('/')[i])]);
function more(title: string, ...items: HTMLElement[]) {
  return h('details', { class: 'addon-fold' }, h('summary', { text: title }), box(...items));
}
function week(initial: string) {
  const days = Array.from({ length: 7 }, (_, i) =>
    check(dayName(i).slice(0, 2), initial.includes(String(i))),
  );
  const el = row(...days.map((d) => d.view));
  el.classList.add('addon-week');
  return { el, get: () => days.map((d, i) => (d.el.checked ? i : '')).join('') };
}
function job(b: Book, a?: Pack) {
  const w = a?.career || defaultJob();
  const mode = select(
    [
      ['freelance', t('Frilans', 'Freelance')],
      ['part', t('Deltid', 'Part time')],
      ['full', t('Heltid · 18+', 'Full time · 18+')],
    ],
    w.mode,
  );
  const length = numberInput(w.length, 30, 480),
    pay = numberInput(w.pay, 5, 1000),
    mastery = numberInput(w.mastery, 1, 10);
  const days = week(a?.days || '01234'),
    at = clock((a?.hour ?? 9) * 60 + w.minute);
  const path = textInput(a?.career?.branches[0] ?? t('Chef', 'Manager'), 28),
    expert = textInput(w.branches[1], 28),
    after = numberInput(w.promotion, 1, 12);
  const skill = select(
    [
      ['', t('Följer arbetsuppgiften', 'By assignment')],
      ...Object.entries(b.api.content.skills).map(([k, s]) => [k, tr(s.name)] as Option),
    ],
    w.profession,
  );
  const slots = box(),
    summary = muted(''),
    calendar = box(field(t('Passet börjar', 'Shift starts'), at), days.el);
  const sequence = [...w.duties];
  const addTask = btn(
    t('Lägg till ett pass', 'Add another assignment'),
    () => {
      if (sequence.length < 7) {
        sequence.push(0);
        paint();
      }
    },
    'plus',
  );
  function paint() {
    addTask.disabled = sequence.length >= 7;
    slots.replaceChildren();
    sequence.forEach((value, i) => {
      const choice = select(
        dutyNames.map((id, n) => [String(n), sw(id)]),
        String(value),
      );
      choice.onchange = () => {
        sequence[i] = +choice.value;
      };
      const place = row(field(t('Uppgift ', 'Assignment ') + (i + 1), choice));
      if (sequence.length > 1)
        place.append(
          small(t('Ta bort', 'Remove'), 'trash', () => {
            sequence.splice(i, 1);
            paint();
          }),
        );
      slots.append(place);
    });
  }
  function detail() {
    const scheduled = mode.value !== 'freelance';
    calendar.hidden = !scheduled;
    const l = +length.value,
      first = toMinutes(at);
    const timing =
      scheduled && Number.isFinite(first)
        ? time(first) + '–' + time(first + l) + (first + l >= 1440 ? ' (+1)' : '')
        : '';
    summary.textContent = [timing, l + ' min', '$' + pay.value, '★ $' + Math.floor(+pay.value * 1.12)]
      .filter(Boolean)
      .join(' · ');
    mastery.disabled = !skill.value;
  }
  mode.onchange = () => {
    length.min = mode.value === 'full' ? '300' : '30';
    length.max = mode.value === 'part' ? '240' : '480';
    length.value = mode.value === 'full' ? '420' : mode.value === 'part' ? '180' : '90';
    detail();
  };
  for (const ctrl of [skill, at, pay, length]) ctrl.addEventListener('input', detail);
  detail();
  paint();
  const el = box(
    field(t('Anställning', 'Contract'), mode),
    calendar,
    grid(field(t('Minuter', 'Minutes'), length), field(t('Lön per pass', 'Pay per shift'), pay)),
    summary,
    heading(t('Ett uppdrag per pass', 'One assignment per shift'), 'briefcase'),
    slots,
    addTask,
    muted(
      t(
        'Nästa pass går till nästa plats i listan. Resan börjar upp till 40 min före schemat.',
        'Each shift moves to the next assignment. Departure is up to 40 min early.',
      ),
    ),
    grid(field(t('Färdighet', 'Skill'), skill), field(t('Miniminivå', 'Minimum level'), mastery)),
    heading(t('Befordran', 'Promotion'), 'star'),
    field(t('Pass per befordran', 'Shifts per promotion'), after),
    grid(
      field(t('Högre lön', 'Higher pay') + ' · +24 %', path),
      field(t('Övning', 'Training') + ' · ×2', expert),
    ),
  );
  return {
    el,
    get: (): Partial<Pack> => {
      const start = mode.value === 'freelance' ? 540 : toMinutes(at);
      return {
        days: mode.value === 'freelance' ? '' : days.get(),
        hour: Math.floor(start / 60),
        career: {
          mode: mode.value as Vocation['mode'],
          length: +length.value,
          pay: +pay.value,
          mastery: +mastery.value,
          profession: skill.value,
          minute: start % 60,
          promotion: +after.value,
          branches: [path.value.trim(), expert.value.trim()],
          duties: sequence,
        },
      };
    },
  };
}
export const whenOptions = () =>
  choices(
    whenList,
    'Klockslag/Måltid/Sömn/Bad/Läxläsning/Läsning/Arbete/Lek eller spel/Samtal/Utomhus',
    'Time/Meal/Sleep/Swim/Study/Reading/Work/Play/Conversation/Outdoors',
  );
export const placeOptions = () =>
  choices(
    places,
    'Var som helst/Hemma/Parken/Kaféet/Biblioteket/Gymmet/Ateljén',
    'Anywhere/Home/Park/Café/Library/Gym/Arts',
  );
const needOptions = () =>
  choices(NEED_IDS, 'Hunger/Energi/Hygien/Blåsa/Nöje/Socialt', 'Hunger/Energy/Hygiene/Bladder/Fun/Social');
export const roleOptions = () =>
  choices(roles, 'Alla/Jämnåriga/Släkt/Vänner/Nära vänner', 'Everyone/Peers/Relatives/Friends/Close friends');
export const activityOptions = () =>
  choices(
    acts,
    'Samtal/Visa/Berätta/Skapa/Musik/Träna/Titta/Vila',
    'Talk/Show/Teach/Craft/Music/Practice/Watch/Relax',
  );
export const weatherOptions = () =>
  choices(weatherList, 'Alla väder/Klart/Regn/Snö/Molnigt', 'Any weather/Clear/Rain/Snow/Cloudy');
export function description(b: Book, a: Pack) {
  const d = box();
  const w = a.career,
    m = a.moment;
  if (w) {
    const from = (a.hour ?? 9) * 60 + w.minute;
    d.append(
      line(
        (w.mode === 'freelance'
          ? t('Frilans', 'Freelance')
          : [...(a.days || '')].map((i) => dayName(+i).slice(0, 2)).join(' ') +
            ' · ' +
            time(from) +
            '–' +
            time(from + w.length)) +
          ' · ' +
          w.length +
          ' min · $' +
          w.pay,
      ),
      row(...w.duties.map((n) => tag(sw(dutyNames[n])))),
      muted(
        (w.profession
          ? tr(b.api.content.skills[w.profession]?.name || w.profession) + ' ' + w.mastery + ' · '
          : '') +
          '★ ' +
          w.promotion +
          ' → ' +
          w.branches.join(' / '),
      ),
    );
  }
  if (m) {
    const label = (items: Option[], id: string) => items.find((q) => q[0] === id)?.[1];
    d.append(
      line(
        [
          a.type === 'social'
            ? label(activityOptions(), m.activity)
            : m.when === 'clock'
              ? time(m.at)
              : label(whenOptions(), m.when),
          m.place !== 'here' ? label(placeOptions(), m.place) : '',
          m.weather !== 'all' ? label(weatherOptions(), m.weather) : '',
          m.role !== 'all' ? label(roleOptions(), m.role) : '',
        ]
          .filter(Boolean)
          .join(' · '),
      ),
      muted(
        [...m.days].map((i) => dayName(+i).slice(0, 2)).join(' ') +
          ' · ' +
          label(needOptions(), m.need) +
          ' ≤' +
          m.below +
          ' → +' +
          m.gain +
          ' · ' +
          t('Paus', 'Rest') +
          ' ' +
          m.cooldown +
          ' min',
      ),
    );
  }
  for (const r of dependencies(a)) d.append(muted('↳ ' + r.name + ' v' + r.min + '+ ' + r.author));
  return d;
}
function story(type: string, a?: Pack) {
  const m = a?.moment || {
    ...defaultMoment(),
    ...(type === 'rule' ? { need: 'energy' as const, gain: 4 } : {}),
    ...(type === 'wish' ? { when: 'play' as const, cooldown: 1440 } : {}),
  };
  const when = select(whenOptions(), m.when),
    at = clock(m.at),
    place = select(placeOptions(), m.place),
    weather = select(weatherOptions(), m.weather);
  const need = select(needOptions(), m.need),
    cap = numberInput(m.below, 1, 100),
    gain = numberInput(m.gain, 1, 20),
    pause = numberInput(m.cooldown, 10, 10080);
  const activity = select(activityOptions(), m.activity),
    minutes = numberInput(m.minutes, 5, 120),
    friend = numberInput(m.friendly, 0, 6);
  const role = select(roleOptions(), m.role),
    days = week(m.days),
    yes = textInput(a?.answer || t('Gärna!', 'Sure!'), 36),
    no = textInput(a?.moment?.no ?? t('Nej tack', 'No thanks'), 36);
  const after = textInput(m.success, 54);
  const timed = field(t('Klockslag', 'Time'), at);
  function update() {
    timed.hidden = when.value !== 'clock';
  }
  when.onchange = update;
  update();
  const el = box();
  if (type === 'social')
    el.append(
      grid(field(t('Aktivitet', 'Activity'), activity), field(t('Minuter', 'Minutes'), minutes)),
      field(t('Sällskap', 'Company'), role),
      grid(field(t('Ja-svar', 'Accept reply'), yes), field(t('Nej-svar', 'Decline reply'), no)),
      field(t('Vänskap', 'Friendship') + ' +0–6', friend),
      muted(
        t(
          'Den andra personen svarar utifrån vänskap, humör och gränser.',
          'The other person replies based on friendship, mood and boundaries.',
        ),
      ),
    );
  else
    el.append(
      field(t('Utlösare', 'Trigger'), when),
      timed,
      muted(
        t(
          'Gäller när aktiviteten slutförs eller vid valt klockslag.',
          'Triggered by completed activities or the chosen time.',
        ),
      ),
    );
  el.append(
    days.el,
    grid(field(t('Plats', 'Place'), place), field(t('Väder', 'Weather'), weather)),
    field(t('Behov', 'Need'), need),
    grid(field(t('Högst', 'At most'), cap), field(t('Öka med', 'Add') + ' 1–20', gain)),
    field(t('Väntetid i minuter', 'Cooldown in minutes'), pause),
    field(t('Text i loggen', 'Journal entry'), after),
  );
  return {
    el,
    get: (): Partial<Pack> => ({
      ...(type === 'social' ? { answer: yes.value } : {}),
      moment: {
        ...m,
        when: when.value as Moment['when'],
        at: when.value === 'clock' ? toMinutes(at) : 0,
        days: days.get(),
        place: place.value as Moment['place'],
        weather: weather.value as Moment['weather'],
        need: need.value as Moment['need'],
        below: +cap.value,
        gain: +gain.value,
        cooldown: +pause.value,
        activity: activity.value as Moment['activity'],
        minutes: +minutes.value,
        role: role.value as Moment['role'],
        friendly: +friend.value,
        no: no.value,
        success: after.value,
      },
    }),
  };
}

function classic(b: Book, a?: Pack) {
  const base = select(
    bases.map((k) => [k, tr(b.api.content.objects[k].name)]),
    a?.base,
  );
  const colour = textInput(a?.colour || '#338a76', 7);
  colour.type = 'color';
  const cost = numberInput(a?.cost || 120, 40, 2000),
    info = muted('');
  const update = () => {
    const d = b.api.content.objects[base.value];
    info.textContent =
      d.footprint.w + ' × ' + d.footprint.d + ' · 🪑 ' + d.slots.filter((q) => q.kind === 'sit').length;
  };
  base.onchange = update;
  update();
  return {
    el: box(
      field(t('Grundform', 'Base'), base),
      grid(field(t('Färg', 'Colour'), colour), field('$ 40–2000', cost)),
      info,
    ),
    get: (): Partial<Pack> => ({ base: base.value, cost: +cost.value, colour: colour.value }),
  };
}
function requirements(a?: Pack) {
  const list = box(),
    fields: (() => Requirement)[] = [];
  const plus = btn(t('Lägg till beroende', 'Add a dependency'), () => add(), 'plus');
  function add(v?: Requirement) {
    if (fields.length >= 6) return;
    const name = textInput(v?.name || '', 36),
      author = textInput(v?.author || ''),
      min = numberInput(v?.min || 1, 1, 999);
    const get = () => ({ name: name.value.trim(), author: author.value.trim(), min: +min.value });
    fields.push(get);
    const view = panel(
      row(
        field(t('Kräver paket', 'Requires add-on'), name),
        small(t('Ta bort', 'Remove'), 'trash', () => {
          view.remove();
          fields.splice(fields.indexOf(get), 1);
          plus.disabled = false;
        }),
      ),
      grid(field(t('Skapare', 'Creator'), author), field(t('Lägsta version', 'Min. version'), min)),
    );
    list.append(view);
    plus.disabled = fields.length >= 6;
  }
  if (a) for (const d of dependencies(a)) add(d);
  return { el: box(list, plus), get: () => fields.map((f) => f()) };
}
export function addonEditor(b: Book, v: View, title: string, install: (a: Pack) => boolean) {
  const step = v.step;
  const types: Option[] =
    step === 45
      ? [
          ['rule', t('Egen regel', 'Custom rule')],
          ['chair', t('Egen sittmöbel', 'Custom seating')],
        ]
      : step === 46
        ? [['job', t('Yrke', 'Job')]]
        : [
            ['wish', t('Önskan', 'Wish')],
            ['social', t('Umgås', 'Social')],
          ];
  const available = packs(v.h).filter((o) => types.some((z) => z[0] === o.a.type));
  const edit = select([
    ['', t('Nytt tillägg', 'New add-on')],
    ...available.map((o) => [o.k, o.a.name + ' · v' + o.a.revision] as Option),
  ]);
  const content = box();
  const root = panel(
    heading(title, 'build'),
    available.length ? field(t('Ny version av', 'New version of'), edit) : null,
    content,
  );
  root.classList.add('addon-panel');
  function show() {
    const a = available.find((o) => o.k === edit.value)?.a;
    const type = select(types, a?.type),
      name = textInput(a?.name || '', 36),
      author = textInput(a?.author || ''),
      tags = textInput(a?.tag || '');
    const audience = select(
      [
        ['all', step === 46 ? t('Från tonår', 'Teen and up') : t('Från skolålder', 'Children and up')],
        ...(step === 46 ? [] : [['teen', t('Från tonår', 'Teen and up')] as Option]),
        ['adult', '18+'],
      ],
      a?.scope,
    );
    const rev = numberInput(
      a ? Math.max(...revisionList(v.h, edit.value).map((r) => r.revision || 1)) + 1 : 1,
      1,
      999,
    );
    const terms = select(
      [
        ['use', t('Endast användning', 'Use only')],
        ['credit', t('Ange skapare', 'Credit required')],
        ['remix', t('Får ändras', 'Remix allowed')],
      ],
      a?.license,
    );
    const level = numberInput(a?.level || 0, 0, 3);
    const deps = requirements(a);
    const options = box();
    let form: ReturnType<typeof job>;
    function refresh() {
      form = type.value === 'job' ? job(b, a) : type.value === 'chair' ? classic(b, a) : story(type.value, a);
      options.replaceChildren(form.el);
    }
    type.onchange = refresh;
    type.disabled = !!a;
    refresh();
    const save = () => {
      for (const input of content.querySelectorAll('input')) {
        if (!input.closest('[hidden]') && !input.reportValidity()) return;
      }
      if (!name.value.trim()) {
        name.focus();
        return;
      }
      const data = {
        format: 'hearthside-addon',
        version: 1,
        type: type.value,
        scope: audience.value,
        revision: +rev.value,
        requires: deps.get(),
        license: terms.value,
        name: name.value.trim(),
        author: author.value.trim(),
        tag: tags.value.trim(),
        level: +level.value,
        pattern: '',
        ...form.get(),
      };
      const pack = parsePack(JSON.stringify(data));
      if (!pack) {
        b.message(
          t(
            'Kontrollera dagar, starttid (06:00–20:59 för jobb), namn och beroenden.',
            'Check days, start time (06:00–20:59 for work), names and dependencies.',
          ),
          true,
        );
        return;
      }
      install(pack);
    };
    content.replaceChildren(
      ...(types.length > 1 ? [field(t('Typ', 'Type'), type)] : []),
      field(t('Namn', 'Name'), name),
      field(t('Målgrupp', 'Audience'), audience),
      options,
      ...(step === 46 ? [field(t('Erfarenhet som krävs', 'Experience needed'), level)] : []),
      more(
        t('Skapare och version', 'Creator and version'),
        grid(field(t('Skapare', 'Creator'), author), field(t('Revision', 'Revision'), rev)),
        field(t('Taggar', 'Tags'), tags),
        field(t('Villkor', 'Licence'), terms),
        deps.el,
      ),
      btn(t('Skapa tillägg', 'Create add-on'), save, 'build', true),
    );
  }
  edit.onchange = show;
  show();
  for (const el of root.querySelectorAll('select'))
    el.setAttribute('aria-label', el.closest('label')?.querySelector('span')?.textContent || '');
  return root;
}
