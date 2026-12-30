import { type Book, h, btn, line, muted, grid, row, select, personOptions, t, tr } from './kit';
import { modal } from '../kit/components';
import { formatClock } from '../../core/clock';
import { parseEdgeKey, parseTileKey } from '../../core/ids';
import { attending, stations, pupilPosition } from '../../life/schoolDay';
import { profile } from '../../life/arc';
import { avatar } from '../../../pixel/figures.js';
import { currentOutfit } from '../../characters/outfits';

export function followPupil(b: Book) {
  const { api, s, p } = b,
    lot = s.lots[p.school?.campusId??s.journal!.chapters.school];
  if (!lot || !attending(p)) return;
  const background = api.thumbnails.blueprint?.({
    kind: 'house',
    name: lot.name,
    width: lot.width,
    depth: lot.depth,
    cells: Object.entries(lot.floors).map(([k, finish]) => ({ ...parseTileKey(k), finish })),
    walls: Object.values(lot.walls),
    objects: Object.values(lot.objects),
    openings: Object.values(lot.openings).map((o) => ({ ...o, ...parseEdgeKey(o.wallId) })),
    pools: [],
    roofs: [],
    fences: [],
  });
  if (!background) return;
  b.close();
  const previous = api.speed();
  const m = modal({
    title: p.firstName + ' · ' + lot.name,
    wide: true,
    onClose: () => {
      if (api.state() === s) api.setSpeed(previous);
    },
  });
  m.body.setAttribute('translate', 'no');
  const map = h('canvas', {
    attrs: { width: 354, height: 254 },
    ariaLabel: t('Karta över skolan', 'School map'),
  });
  map.style.cssText =
    'display:block;width:100%;margin:auto;image-rendering:pixelated;border-radius:8px;cursor:crosshair';
  const g = map.getContext('2d')!,
    z = profile(s, p).score;
  const scale = Math.min(
    1.75,
    540 / (24 * (lot.width + lot.depth) + 28),
    330 / (12 * (lot.width + lot.depth) + 110),
  );
  const center = Math.round(165 + 38 * scale);
  let ox = 74,
    oy = 62;
  const project = (x: number, y: number) => [
    270 + 24 * (x - y) * scale,
    center + 12 * (x + y + 1 - 24) * scale,
  ];
  const names = [
    t('Matte', 'Math'),
    t('Språk', 'Language'),
    t('Bild', 'Art'),
    t('Lunch', 'Lunch'),
    t('Rast', 'Recess'),
    profile(s, p).choice.locker || t('Skåp', 'Locker'),
  ];
  const peers = Object.values(s.people).filter((u) => u !== p && attending(u)&&u.location.lotId===lot.id);
  const friend = select(personOptions(peers)),
    status = line(''),
    notice = muted('');
  const walk = (n: number, value = '') => {
    const result = api.manage({
      kind: 'arc',
      action: 'schoolWalk',
      personId: p.id,
      other: friend.value || undefined,
      n,
      value,
    });
    notice.textContent = result.ok ? '' : tr(result.reason);
    if (result.ok && !api.speed()) api.setSpeed(1);
  };
  map.onclick = (e) => {
    const r = map.getBoundingClientRect(),
      x = ((e.clientX - r.left) * 354) / r.width + ox,
      y = ((e.clientY - r.top) * 254) / r.height + oy;
    const index = stations.findIndex(([i, j]) => {
      const [u, v] = project(i, j);
      return Math.hypot(u - x, v - 10 - y) < 13;
    });
    if (index >= 0) {
      walk(index);
      return;
    }
    const a = (x - 270) / (48 * scale),
      d = (y - center) / (24 * scale);
    walk(6, [Math.floor(12 + d + a), Math.floor(12 + d - a)].join(','));
  };
  const controls = grid(...names.map((l, i) => btn(i + 1 + ' · ' + l, () => walk(i))));
  controls.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px';
  const speed = row(
    ...([0, 1, 2, 3] as const).map((n) =>
      btn([t('Paus', 'Pause'), '▶', '▶▶', '▶▶▶'][n], () => api.setSpeed(n)),
    ),
  );
  m.body.append(
    status,
    map,
    muted(
      t(
        'Tryck på golvet för att gå. Välj ett nummer för att börja passet när eleven är framme.',
        'Tap the floor to walk. Choose a number to start a period on arrival.',
      ),
    ),
    controls,
    btn(t('Skolka en lektion', 'Skip one class'), () => {
      const r = api.manage({ kind: 'arc', action: 'skip', personId: p.id });
      notice.textContent = r.ok
        ? t('Missar ett pass. Rektorn kan ringa hem.', 'Missing class. The principal may call home.')
        : tr(r.reason);
    }),
    notice,
  );
  if (peers.length) m.body.append(friend);
  m.footer.append(
    speed,
    btn(t('Tillbaka', 'Back'), () => m.close()),
  );
  const frame = () => {
    if (!m.el.isConnected) return;
    if (api.state() !== s || !attending(p)) {
      m.close();
      return;
    }
    const now = s.clock.minutes;
    status.textContent =
      formatClock(now) +
      ' · ' +
      (z.walkTo !== undefined
        ? t('På väg', 'Walking')
        : z.lesson > now
          ? (names[z.period] || t('Skolk', 'Skipping class')) + ' → ' + formatClock(z.lesson)
          : t('Välj aktivitet', 'Choose activity'));
    const pos = pupilPosition(s, p),
      [x, y] = project(pos.x, pos.z);
    ox = Math.round(Math.max(0, Math.min(186, x - 177)));
    oy = Math.round(Math.max(0, Math.min(76, y - 127)));
    g.setTransform(1, 0, 0, 1, -ox, -oy);
    g.imageSmoothingEnabled = false;
    g.drawImage(background, 0, 0);
    const desks = Object.values(lot.objects).filter((o) => o.defId === 'chair-desk');
    for (const [i, u] of peers.slice(0, desks.length).entries()) {
      const [x, y] = project(desks[i].x, desks[i].z);
      g.drawImage(
        avatar(u.appearance, currentOutfit(u), 0, true, false, false, '', u.lifeStage),
        x - 9,
        y - 23,
        18,
        24,
      );
    }
    for (const [n, [i, j]] of stations.entries()) {
      const [x, y] = project(i, j);
      if (n === 5) {
        g.fillStyle = ['#486e54', '#a96325', '#8a4c26', '#ac4460', '#7662a3'][z.paint || 0];
        g.fillRect(x + 6, y - 23, 19, 25);
        g.font = '13px sans-serif';
        g.fillText(['🌿', '⭐', '🏀', '🎨', '🎵'][z.paint || 0], x + 16, y - 7);
      }
      g.fillStyle = z.walkTo === n ? '#ac512f' : '#285d55';
      g.beginPath();
      g.arc(x, y - 10, 10, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffedcd';
      g.font = 'bold 14px sans-serif';
      g.textAlign = 'center';
      g.fillText(String(n + 1), x, y - 5);
    }
    const a = avatar(
      p.appearance,
      currentOutfit(p),
      z.walkTo === undefined ? 0 : 1 + (Math.floor(now * 4) % 2),
      false,
      false,
      false,
      '',
      p.lifeStage,
    );
    g.drawImage(a, x - 14, y - 34, 28, 36);
    g.fillStyle = '#ffbf47';
    g.fillRect(x - 4, y - 40, 8, 5);
    requestAnimationFrame(frame);
  };
  api.setSpeed(1);
  frame();
}
