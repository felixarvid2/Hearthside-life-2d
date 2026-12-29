import type { Shell } from './shell';
import type { Person } from '../../core/types';
import { petSprite } from '../../../pixel/companions.js';
import { avatar, images } from '../../../pixel/figures.js';
import { outfitFor } from '../../characters/outfits';
import { workplaces, newTasks } from '../../content/jobs';
import { shiftWindowOf } from '../../sim/careers';
import { duration, priority } from '../../sim/workday';
import { formatMoney } from '../../core/money';
import { h, setText } from '../kit/dom';
import { modal } from '../kit/components';
import { localize as tr } from '../language';
import { t } from '../book/text';
const time = (n: number) =>
  String(Math.floor(n / 60) % 24).padStart(2, '0') + ':' + String(Math.floor(n % 60)).padStart(2, '0');
const stations = [
  [67, 120],
  [137, 90],
  [215, 90],
  [285, 120],
];
const spots = [
  [89, 146],
  [147, 122],
  [205, 122],
  [263, 146],
  [176, 174],
];

const details: Record<string, string[]> = {
  baker: ['chair-spindle-back', 'chair-spindle-back'],
  stylist: ['armchair-lounge', 'chair-office-mesh'],
  potter: ['vase-round-blue', 'bowl-ceramic-duo'],
  tailor: ['chest-blanket', 'stool-bar'],
  joiner: ['chair-spindle-back', 'chest-cedar-hope'],
  nurseryPlants: ['plant-orchid', 'vase-flower-bouquet'],
  sound: ['speaker-tower', 'speaker-tower'],
  fitnessCoach: ['yoga-mat', 'trophy-cup-gold'],
  detective: ['books-stack', 'filing-lateral-wood-top'],
  astronomy: ['telescope', 'globe-desk-brass'],
};

// Pixel coordinates for a cutaway workplace. The same atlas and work outfit are used on the home lot.
function scenery(g: CanvasRenderingContext2D, color: string, night: boolean) {
  function rect(x: number, y: number, w: number, h: number, c: string) {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  }
  const dark = '#613941';
  rect(0, 0, 352, 214, night ? '#25233f' : '#e5c595');
  if (images.meadow) g.drawImage(images.meadow, 0, 0);
  rect(0, 0, 352, 214, night ? '#191536ba' : '#85502925');
  for (let i = 0; i < 336; i++) {
    const run = Math.abs(i - 168),
      top = Math.floor(run * 0.41),
      x = i + 8;
    rect(x, top + 8, 1, 195 - 2 * top, dark);
    rect(x, top + 10, 1, 189 - 2 * top, color);
    rect(x, top + 14, 1, 53, x < 176 ? '#ffe9bd' : '#e6c594');
    if (i % 8 === 0) rect(x, top + 14, 1, 48, '#99583527');
    rect(x, top + 54, 1, 10, color);
    rect(x, top + 65, 1, Math.max(1, 137 - 2 * top), '#ba7442');
    rect(x, top + 65, 1, Math.max(1, 129 - 2 * top), '#e6ae6e');
    if (run >= 62 && run <= 111) {
      const n = run - 62;
      rect(x, top + 18, 1, 34, dark);
      if (n >= 2 && n <= 47) rect(x, top + 20, 1, 30, '#fff6ca');
      if (n > 4 && n < 45 && Math.abs(n - 25) > 1) {
        rect(x, top + 22, 1, 10, night ? '#343567' : '#7bcbd3');
        rect(x, top + 34, 1, 12, night ? '#655794' : '#b8e4de');
        if (n % 14 === 0 && night) rect(x, top + 24, 1, 1, '#fffad3');
        if (!night) rect(x, top + 42 - Math.round(Math.sin(n / 6)), 1, 4, '#9bca70');
      }
      rect(x, top + 51, 1, 2, '#b66a40');
    }
  }
  for (let y = 66; y < 194; y++)
    for (let x = 14; x < 339; x++) {
      const u = (x - 176) / 42 + (y - 130) / 17.2,
        v = (176 - x) / 42 + (y - 130) / 17.2;
      if (Math.max(Math.abs(u), Math.abs(v)) > 3.7) continue;
      if (Math.abs(u) < 1.9 && Math.abs(v) < 1.9) {
        rect(x, y, 1, 1, Math.max(Math.abs(u), Math.abs(v)) > 1.72 ? '#ffe3a2' : color);
      } else if (Math.floor((u + 10) * 8) % 8 === 0 || Math.floor((v + 10) * 8) % 8 === 0)
        rect(x, y, 1, 1, '#d7985d');
    }
  if (images.plant) {
    for (const [x, y] of [
      [176, 72],
      [35, 143],
      [317, 143],
    ])
      g.drawImage(images.plant, x - 11, y - 32, 22, 33);
  }
}
export function openWorkplace(sh: Shell, p: Person) {
  const api = sh.api,
    world = api.state(),
    cs = p.career,
    shift = cs?.shift;
  if (!world || !cs || shift?.status !== 'atWork') return;
  const w = shiftWindowOf(api.content, p, shift.occurrence),
    site = workplaces[cs.careerId];
  if (!w || !site) return;
  sh.closePanels();
  sh.hideAwayCard();
  sh.dismissHint();
  const speed = api.speed();
  let frame = 0,
    careful = false,
    lastView = '';
  const m = modal({
    title: tr(site.name),
    wide: true,
    onClose: () => {
      cancelAnimationFrame(frame);
      if (api.state() === world && api.mode() === 'live') api.setSpeed(speed);
    },
  });
  m.el.classList.add('job-scene');
  m.body.translate = false;
  m.el.style.setProperty('--shop', site.color);
  const rush = priority(w.day);
  const tasks = newTasks[cs.careerId].map((a) => {
    const [sv, en] = a.split('|');
    return t(sv, en);
  });
  const clock = h('strong'),
    bonus = h('strong'),
    status = h('p', { class: 'job-status' }),
    alert = h('p', { class: 'job-alert', attrs: { role: 'status' } });
  const canvas = h('canvas', { attrs: { width: 352, height: 214, 'aria-hidden': 'true' } });
  const g = canvas.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const room = h('div', { class: 'job-room' }, canvas);
  const floor = canvas.cloneNode() as HTMLCanvasElement;
  scenery(floor.getContext('2d')!, site.color, w.start % 1440 >= 900);
  const props = [...site.props, ...(details[cs.careerId] || [])].map((id) => {
    const im = new Image();
    im.src = api.thumbnails.furniture(id);
    return im;
  });
  let error = '';
  const command = (index: number) => {
    const result = api.manage({ kind: 'workday', action: 'station', personId: p.id, index, careful });
    error = result.ok ? '' : tr(result.reason);
    if (!result.ok) {
      setText(status, error);
      return;
    }
    sh.sound('confirm');
    if (api.speed() === 0) api.setSpeed(2);
  };
  const choices = tasks.map((task, i) =>
    h(
      'button',
      { class: 'job-station', type: 'button', onClick: () => command(i) },
      h('b', { text: String(i + 1) }),
      task,
    ),
  );
  const pins = stations.map(([x, y], i) =>
    h('button', {
      class: 'job-pin',
      type: 'button',
      ariaLabel: tasks[i],
      style: { left: (x / 352) * 100 + '%', top: ((y - 66) / 214) * 100 + '%' },
      onClick: () => command(i),
    }),
  );
  room.append(...pins);
  const modes = [false, true].map((c) =>
    h('button', {
      type: 'button',
      text: (c ? t('Noggrant', 'Careful') : t('Vanligt', 'Standard')) + ' · ' + duration(c) + ' min',
      onClick: () => {
        careful = c;
      },
    }),
  );
  const rates = ([0, 1, 2, 3] as const).map((s) =>
    h('button', {
      type: 'button',
      text: ['II', '1×', '4×', '15×'][s],
      ariaLabel: [t('Paus', 'Pause'), '1×', '4×', '15×'][s],
      onClick: () => api.setSpeed(s),
    }),
  );
  m.body.append(
    h('div', { class: 'job-row' }, clock, bonus),
    room,
    alert,
    h('div', { class: 'job-row job-modes' }, ...modes),
    h('div', { class: 'job-tasks' }, ...choices),
    status,
  );
  m.footer.append(
    h('div', { class: 'job-row' }, ...rates),
    h('button', { type: 'button', text: t('Till hushållet', 'Household'), onClick: m.close }),
  );
  const outfit = outfitFor(p, 'work');
  const draw = () => {
    if (
      !m.el.isConnected ||
      api.state() !== world ||
      api.mode() !== 'live' ||
      cs !== p.career ||
      shift !== p.career.shift ||
      shift.status !== 'atWork'
    ) {
      m.close();
      return;
    }
    const x = cs.site,
      now = world.clock.minutes,
      working = !!x?.until,
      done = x?.done ?? [];
    const view = [now, x?.station, x?.until, careful, api.speed(), props.every((im) => im.complete)].join(
      ':',
    );
    if (lastView === view) {
      frame = requestAnimationFrame(draw);
      return;
    }
    lastView = view;
    const urgent = !done.includes(rush) && now <= w.start + 90;
    setText(clock, time(now) + ' / ' + time(w.end));
    setText(bonus, done.length + '/4 · ' + t('Bonus ', 'Bonus ') + formatMoney(x?.bonus ?? 0));
    setText(
      alert,
      urgent
        ? '★ ' + tr(site.requests[rush]) + ' · ' + tasks[rush] + t(' före ', ' by ') + time(w.start + 90)
        : done.length === 4
          ? t(
              'Alla stationer klara! Resten av passet sköts automatiskt.',
              'All done! The rest of the shift runs automatically.',
            )
          : t('Klara alla fyra för en extra timlön.', 'Finish all four for an extra hour of pay.'),
    );
    const tooLate = Math.max(now, w.start) + duration(careful) > w.end;
    setText(
      status,
      error ||
        (working
          ? now < x.start
            ? t('Startar ', 'Starts ') + time(x.start)
            : tasks[x.station] + ' · ' + Math.ceil(x.until - now) + ' min'
          : done.length === 4
            ? t('Du kan gå tillbaka till hushållet.', 'You can return to your household.')
            : tooLate
              ? t('Tiden räcker inte för detta arbetstempo.', 'Not enough time at this pace.')
              : t(
                  'Välj en station. Noggrant arbete ger högre bonus.',
                  'Pick a station. Careful work pays more.',
                )),
    );
    for (let i = 0; i < 4; i++) {
      const busy = working && x.station === i,
        complete = done.includes(i);
      for (const b of [pins[i], choices[i]]) {
        b.disabled = complete || working || tooLate;
        b.classList.toggle('finished', complete);
        b.classList.toggle('priority', urgent && i === rush);
        b.classList.toggle('busy', busy);
      }
      setText(pins[i], complete ? '✓' : busy ? '…' : (urgent && i === rush ? '★' : '') + (i + 1));
      if (rates[i].getAttribute('aria-pressed') !== String(api.speed() === i))
        rates[i].setAttribute('aria-pressed', String(api.speed() === i));
    }
    modes.forEach((b, i) => {
      b.disabled = working;
      const v = String(working ? x.careful === !!i : careful === !!i);
      if (b.getAttribute('aria-pressed') !== v) b.setAttribute('aria-pressed', v);
    });
    g.drawImage(floor, 0, 0);
    props.forEach((im, i) => {
      const [u, v] = stations[i] ?? (i === 4 ? [116, 165] : [236, 165]);
      if (!im.naturalWidth) return;
      const k = i >= 4 ? Math.min(38 / im.width, 30 / im.height) : Math.min(68 / im.width, 54 / im.height),
        width = Math.round(im.width * k),
        height = Math.round(im.height * k);
      g.drawImage(im, Math.round(u - width / 2), v - height, width, height);
    });
    if (cs.careerId === 'vet') {
      petSprite(g, { species: 'cat', coat: '#cc784a', bond: 30 }, 114, 162, now / 10, 10);
      petSprite(g, { species: 'dog', coat: '#ddaf72', bond: 30 }, 235, 161, now / 10, 10);
    }
    if (cs.careerId === 'baker') {
      // Slashed loaves and a frosted berry cake for the display counters.
      for (const i of [63, 74, 85, 284, 295]) {
        const y = (i < 100 ? 83 : 79) + Math.round((i % 3) * 1.5);
        g.fillStyle = '#87412b';
        g.fillRect(i - 6, y, 13, 6);
        g.fillRect(i - 4, y - 2, 9, 9);
        g.fillStyle = '#ec973a';
        g.fillRect(i - 5, y, 11, 5);
        g.fillRect(i - 4, y - 1, 9, 3);
        g.fillStyle = '#ffe2a1';
        for (const d of [-3, 0, 3]) g.fillRect(i + d, y, 1, 3);
      }
      g.fillStyle = '#9f4e3a';
      g.fillRect(206, 63, 18, 9);
      g.fillStyle = '#fff7d9';
      g.fillRect(206, 62, 18, 5);
      g.fillRect(208, 60, 14, 3);
      g.fillRect(206, 69, 18, 1);
      g.fillStyle = '#d3344b';
      for (const i of [210, 215, 220]) g.fillRect(i, 59, 3, 3);
    }
    const from = spots[x && x.previous >= 0 ? x.previous : 4],
      to = spots[x?.station ?? 4];
    const progress = working ? Math.min(1, Math.max(0, (now - x.start) / 6)) : 1;
    const u = Math.round(from[0] + (to[0] - from[0]) * progress),
      v = Math.round(from[1] + (to[1] - from[1]) * progress);
    const moving = progress > 0 && progress < 1;
    const walk = moving ? Math.floor(now * 2) % 2 : 0;
    const sprite = avatar(
      p.appearance,
      outfit,
      walk,
      working && progress === 1,
      false,
      false,
      '',
      p.lifeStage,
    );
    g.fillStyle = '#55283166';
    g.beginPath();
    g.ellipse(u, v, 12, 4, 0, 0, 2 * Math.PI);
    g.fill();
    g.save();
    g.translate(u, v - walk - (working && progress === 1 ? Math.round(Math.sin(now * 1.5)) : 0));
    if (moving ? to[0] < from[0] : u > 176) g.scale(-1, 1);
    g.drawImage(sprite, -20, -54, 40, 54);
    g.restore();
    if (working) {
      g.fillStyle = '#4b2632';
      g.fillRect(u - 19, v + 5, 38, 6);
      g.fillStyle = '#ffcf59';
      g.fillRect(u - 18, v + 6, Math.max(0, Math.round((36 * (now - x.start)) / (x.until - x.start))), 4);
    }
    frame = requestAnimationFrame(draw);
  };
  draw();
}
