import { ageOrder, canPerform, collection } from '../../../pixel/stories/catalogue';
import { paintStage } from '../../../pixel/stories/stage';
import { box, btn, field, h, icon, panel, row, select, t, tag, type Book } from './kit';
import './performances.css';

type Name = { sv: string; en: string };
type Section = Name & { id: string; scenes: Scene[] };
type Scene = Name & { id: string; flags: string; clips: Clip[]; book: Section };
type Clip = Name & { id: string; scene: Scene; number: number; index: number };
const books = collection.books as Section[];
const clips = collection.all as Clip[];
const label = (n: Name) => t(n.sv, n.en);
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
const option = (q: Name & { id: string }) => h('option', { value: q.id, text: label(q) });
const numbered = (n: number) => String(n).padStart(2, '0');
const stageNames = () =>
  t(
    'Bebis|Småbarn|Barn|Tonåring|Ung vuxen|Vuxen|Äldre',
    'Baby|Toddler|Child|Teen|Young adult|Adult|Elder',
  ).split('|');
let recent = '';
export function performances(b: Book, classic: HTMLElement) {
  const { api, p } = b;
  const canvas = h('canvas', { class: 'rehearsal-view', attrs: { width: 154, height: 90, role: 'img' } });
  const book = select([]),
    place = select([]),
    take = select([]),
    age = select([]);
  book.dataset.track = 'theme';
  place.dataset.track = 'scene';
  take.dataset.track = 'clip';
  age.dataset.track = 'stage';
  book.replaceChildren(...books.map(option));
  const title = h('strong', { class: 'rehearsal-title' }),
    count = tag('');
  const ageText = stageNames();
  const stage = panel();
  let current: Clip =
    collection.byId.get(recent) || clips.find((c) => canPerform(c.scene, p.lifeStage)) || clips[0];
  let results: Clip[] = clips;
  let paused = api.settings().reducedMotion,
    back = false,
    chain = true,
    timer = paused ? 1.5 : 0,
    last = 0,
    painted = -5;
  const search = h('input', {
    type: 'search',
    class: 'text-input rehearsal-find',
    placeholder: t('Sök rörelse eller nummer', 'Search by action or number'),
    ariaLabel: t('Sök rörelse', 'Find a movement'),
    attrs: { autocomplete: 'off' },
  });
  const matches = h('div', { class: 'rehearsal-results' });
  const scrub = h('input', {
    type: 'range',
    class: 'rehearsal-scrub',
    ariaLabel: t('Bildruta', 'Frame'),
    attrs: { min: 0, max: 120, step: 1 },
  });
  const speed = select([
    ['1', '1×'],
    ['0.5', '½×'],
    ['0.25', '¼×'],
  ]);
  speed.setAttribute('aria-label', t('Hastighet', 'Speed'));
  const shot = btn('', () => setPause(!paused));
  const repeat = btn('', () => {
    chain = !chain;
    buttons();
  });
  const turn = btn('↻', () => {
    back = !back;
    paint();
  });
  turn.setAttribute('aria-label', t('Vänd figuren', 'Turn around'));
  const play = btn(
    t('Prova i spelvyn', 'Preview in live view'),
    () => {
      if (!canPerform(current.scene, p.lifeStage)) return;
      if (b.run({ kind: 'village', personId: p.id, action: 'rehearse', id: current.id }, undefined, false)) {
        b.close();
        api.view.focusPerson(p.id);
      }
    },
    'star',
    true,
  );
  play.classList.add('rehearsal-go');
  const why = h('p', { class: 'hb-muted' });
  function buttons() {
    shot.replaceChildren(icon(paused ? 'play' : 'pause', 21));
    shot.setAttribute('aria-label', paused ? t('Spela', 'Play') : t('Paus', 'Pause'));
    repeat.textContent = chain ? t('Spela alla', 'Play all') : t('Upprepa', 'Repeat');
    repeat.setAttribute('aria-pressed', String(chain));
  }
  function setPause(stop: boolean) {
    paused = stop;
    buttons();
  }
  function paint() {
    const at = Math.round(timer * 40);
    paintStage(canvas, p, current, age.value, at / 120, back);
    scrub.value = String(at);
    painted = at;
  }
  function show(next: Clip, reset = true) {
    const scene = next.scene;
    current = next;
    recent = next.id;
    if (reset) timer = paused ? 1.5 : 0;
    book.value = scene.book.id;
    place.replaceChildren(...scene.book.scenes.map(option));
    place.value = scene.id;
    take.replaceChildren(
      ...scene.clips.map((c) => h('option', { value: c.id, text: numbered(c.index + 1) + ' · ' + label(c) })),
    );
    take.value = next.id;
    const ageWas = age.value || p.lifeStage;
    const allowed = ageOrder.filter((a) => canPerform(scene, a));
    age.replaceChildren(...allowed.map((a) => h('option', { value: a, text: ageText[ageOrder.indexOf(a)] })));
    age.value = allowed.includes(ageWas) ? ageWas : allowed.includes(p.lifeStage) ? p.lifeStage : allowed[0];
    play.disabled = !canPerform(scene, p.lifeStage);
    why.textContent = play.disabled
      ? t('Visas i förhandsvyn för vald ålder.', 'Shown in the preview for this age.')
      : '';
    why.hidden = !play.disabled;
    title.textContent = label(next);
    count.textContent = next.number + ' / ' + clips.length;
    canvas.setAttribute('aria-label', label(scene) + ' · ' + label(next));
    canvas.dataset.clip = next.id;
    buttons();
    paint();
  }
  function step(n: number, manual = true) {
    const set = results.length ? results : clips;
    show(set[(set.indexOf(current) + n + set.length) % set.length], manual);
  }
  function find() {
    const words = fold(search.value.trim()).split(/\s+/);
    results = search.value.trim()
      ? clips.filter((q) => {
          const hay = fold([label(q.scene.book), label(q.scene), label(q), q.sv, q.en].join(' '));
          return words.every((w) => (/^\d+$/.test(w) ? Number(w) === q.number : hay.includes(w)));
        })
      : clips;
    matches.replaceChildren();
    if (!search.value.trim()) return;
    matches.append(tag(results.length + ' ' + t('träffar', 'matches')));
    for (const c of results.slice(0, 5)) {
      const jump = btn(label(c.scene) + ' · ' + label(c), () => {
        show(c);
        matches.replaceChildren();
        canvas.scrollIntoView({ block: 'nearest' });
      });
      jump.dataset.jump = c.id;
      matches.append(jump);
    }
    if (results.length === 1) show(results[0]);
  }
  const clear = () => {
    search.value = '';
    find();
  };
  search.oninput = find;
  book.onchange = () => {
    clear();
    show(books[book.selectedIndex].scenes[0].clips[0]);
  };
  place.onchange = () => {
    clear();
    show(current.scene.book.scenes[place.selectedIndex].clips[0]);
  };
  take.onchange = () => {
    clear();
    show(current.scene.clips[take.selectedIndex]);
  };
  age.onchange = paint;
  scrub.oninput = () => {
    setPause(true);
    timer = Number(scrub.value) / 40;
    paint();
  };
  const prev = btn('◀', () => step(-1)),
    next = btn('▶', () => step(1));
  prev.setAttribute('aria-label', t('Föregående rörelse', 'Previous movement'));
  next.setAttribute('aria-label', t('Nästa rörelse', 'Next movement'));
  prev.replaceChildren(icon('back', 21));
  next.replaceChildren(icon('next', 21));
  turn.replaceChildren(icon('rotateRight', 20));
  const controls = h('div', { class: 'rehearsal-controls' }, prev, shot, next, turn, speed);
  stage.classList.add('rehearsal');
  stage.append(
    row(title, count),
    canvas,
    scrub,
    controls,
    field(t('Tema', 'Theme'), book),
    field(t('Situation', 'Situation'), place),
    field(t('Rörelse', 'Movement'), take),
    search,
    matches,
    row(field(t('Visa ålder', 'Preview age'), age), repeat),
    play,
    why,
  );
  const modern = btn(t('Scener', 'Scenes'), () => switchTo(true));
  const old = btn(t('Kvarteret', 'Neighbourhood'), () => switchTo(false));
  const shell = box(h('div', { class: 'motion-switch' }, modern, old));
  function switchTo(active: boolean) {
    modern.setAttribute('aria-pressed', String(active));
    old.setAttribute('aria-pressed', String(!active));
    classic.hidden = active;
    stage.hidden = !active;
    if (active) show(current);
    shell.append(active ? classic : stage);
    shell.insertBefore(active ? stage : classic, shell.children[1]);
  }
  classic.classList.add('rehearsal-old');
  shell.append(classic, stage);
  switchTo(!!b.live && b.focus !== 'age');
  function frame(now: number) {
    if (!shell.isConnected) return;
    if (!stage.hidden && !paused && !document.hidden) {
      timer += Math.min(0.2, (now - (last || now)) / 1000) * Number(speed.value);
      if (timer >= 3) {
        timer = timer % 3;
        if (chain) step(1, false);
      }
      if (Math.abs(painted - timer * 40) >= 1.9) paint();
    }
    last = now;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return shell;
}
