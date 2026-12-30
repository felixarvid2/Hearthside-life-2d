import type { WorldState, PointXZ } from '../../core/types';
import { BLOCK, cityOf, ISLAND, QUAY, BANK, worldPoint, type Plot } from '../../world/city/blocks';
import { bodyOf } from '../../world/city/body';
import { sample, streetPlan, vehicle, waterborne, type Passage } from '../../world/city/itinerary';
import { journey } from '../../sim/journey';
import { h } from '../kit/dom';
import { pinPosition } from './neighbourhoodModel';
import type { LotInfo } from '../../game/api';

const svgNS = 'http://www.w3.org/2000/svg';
function element<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>) {
  const node = document.createElementNS(svgNS, tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, String(v));
  return node;
}
const rect = (x: number, y: number, width: number, height: number, fill: string) =>
  element('rect', { x, y, width, height, fill });
let numbering = 0;
function line(points: PointXZ[], stroke: string, width: number, dash?: string) {
  const a = element('polyline', {
    points: points.map((p) => p.x.toFixed(2) + ',' + p.z.toFixed(2)).join(' '),
    stroke,
    fill: 'none',
    'stroke-width': width,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
  if (dash) a.setAttribute('stroke-dasharray', dash);
  return a;
}
function trail(s: WorldState, r: Passage, primary: boolean, layer: SVGSVGElement) {
  const now = s.clock.minutes,
    pos = sample(r.stops, now);
  if (!r.stand || now < r.end) {
    layer.append(
      line(r.stops, '#67413e', primary ? 2.45 : 1.55),
      line(r.stops, primary ? '#ffeac9' : '#c6ebdc', primary ? 1.42 : 0.91, '1.2 1.65'),
      line([...r.stops.slice(0, pos.leg), pos], primary ? '#ffbf43' : '#4ab6a2', primary ? 1.55 : 1),
    );
  }
  return pos;
}
// Coordinates used for map pins, route lines and moving dots use the
// exact same transform. One repeating vector tile covers all the roads.
// A large park or a house occupying several blocks covers the internal roads.
export function streetMap(container: HTMLElement, s: WorldState, ids: string[]) {
  const city = cityOf(s);
  const sites = ids.map((id) => city.plots.get(id)).filter((p): p is Plot => !!p);
  const list = sites.length ? sites : [...city.plots.values()];
  const a = Math.min(...list.map((p) => p.left)) - 8,
    b = Math.min(...list.map((p) => p.back)) - 8,
    right = Math.max(...list.map((p) => p.east)) + 8,
    bottom = Math.max(...list.map((p) => p.front)) + 8;
  const width = right - a,
    height = bottom - b;
  const pos = (q: PointXZ) => ({ left: (100 * (q.x - a)) / width, top: (100 * (q.z - b)) / height });
  if (!Number.isFinite(width + height)) return { pin: pinPosition, tick: () => {} };
  container.style.width = 'max(100%, ' + Math.round((width / BLOCK) * 162) + 'px)';
  container.style.height = 'max(100%, ' + Math.round((height / BLOCK) * 138) + 'px)';
  const viewBox = [a, b, width, height].join(' ');
  const layer = (name: string) =>
    element('svg', { class: name, viewBox, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const roads = layer('street-plan'),
    routes = layer('street-routes');
  const id = 'block' + ++numbering;
  const pattern = element('pattern', { id, patternUnits: 'userSpaceOnUse', width: BLOCK, height: BLOCK });
  pattern.append(
    rect(0, 0, BLOCK, BLOCK, '#a6c379'),
    rect(0, 0, BLOCK, 4.35, '#f6dda8'),
    rect(0, BLOCK - 4.35, BLOCK, 4.35, '#f6dda8'),
    rect(0, 0, 4.35, BLOCK, '#f6dda8'),
    rect(BLOCK - 4.35, 0, 4.35, BLOCK, '#f6dda8'),
  );
  for (const off of [0, BLOCK - 2.32])
    pattern.append(rect(off, 0, 2.32, BLOCK, '#967f72'), rect(0, off, BLOCK, 2.32, '#967f72'));
  for (let i = 0; i < 5; i++) {
    const x = 6 + 6.6 * i;
    pattern.append(rect(x, 0, 3.8, 0.28, '#ffe8bc'), rect(0, x, 0.28, 3.8, '#ffe8bc'));
  }
  // Scattered trees in unoccupied blocks.
  for (const [x, y] of [
    [9, 14],
    [14, 8],
    [30, 11],
    [22, 27],
    [9, 32],
    [30, 25],
    [31, 31],
    [26, 33],
  ]) {
    pattern.append(
      rect(x - 0.37, y + 1.6, 0.8, 2.1, '#714733'),
      element('circle', { cx: x, cy: y, r: 2.48, fill: '#448360' }),
      element('circle', { cx: x - 0.55, cy: y - 0.65, r: 1.45, fill: '#7bb05d' }),
    );
  }
  const defs = element('defs', {});
  defs.append(pattern);
  roads.append(defs, rect(a, b, width, height, 'url(#' + id + ')'));
  if (bottom > QUAY && b < ISLAND) {
    roads.append(
      rect(a, QUAY + 3.1, width, ISLAND - QUAY - 6.2, '#fccb8e'),
      rect(a, QUAY + BANK, width, ISLAND - QUAY - 2 * BANK, '#5cc3c2'),
      rect(a, QUAY + BANK + 2, width, ISLAND - QUAY - 2 * BANK - 4, '#4eafbd'),
    );
    for (let i = Math.floor(a / BLOCK); i < right / BLOCK; i++) {
      const x = (i + 0.5) * BLOCK;
      for (const z of [QUAY + 3.8, ISLAND - 9.2]) {
        roads.append(rect(x - 1.6, z, 3.2, 5.4, '#986447'), rect(x - 1.05, z + 0.3, 2.1, 4.8, '#eba76c'));
      }
      for (let j = 0; j < 20; j++)
        roads.append(
          rect(x - 18 + ((j * 17) % 38), QUAY + 9 + ((j * 13) % 25), 0.8 + (j % 4), 0.25, '#a6f1db'),
        );
    }
  }
  for (const plot of list) {
    const { left, back, east, front, lot } = plot;
    const box = rect(
      left + 4.4,
      back + 4.4,
      east - left - 8.8,
      front - back - 8.8,
      lot.venueType ? '#b4d591' : '#c9dd92',
    );
    box.setAttribute('rx', '1.4');
    roads.append(box);
    if (lot.venueType === 'park')
      roads.append(rect(left + 8, back + 8, east - left - 16, front - back - 16, '#8dc490'));
    roads.append(rect(plot.curb.x - 1.2, front - 6.5, 2.4, 3.7, '#f6dda8'));
  }
  const marker = h('span', { class: ['trip-map-dot', 'present', 'covered'] });
  marker.hidden = true;
  container.replaceChildren(roads, routes, marker);
  function tick() {
    const trip = journey(s),
      now = s.clock.minutes;
    const focus = trip?.people[0]?.id;
    const visiting = Object.values(s.passages ?? {});
    const group = s.households[s.activeHouseholdId]?.memberIds ?? [];
    routes.replaceChildren();
    let tracked: PointXZ | undefined;
    for (const r of visiting) {
      if(r.publicRun&&now<r.start)continue;
      const visible = r.people.some((p) => group.includes(p)),
        primary = !!focus && r.people.includes(focus);
      const q = visible ? trail(s, r, primary, routes) : sample(r.stops, now);
      if (primary) tracked = q;
      else if (visible || vehicle(q.by) || waterborne(q.by))
        routes.append(
          element('circle', {
            cx: q.x,
            cy: q.z,
            r: visible ? 1.68 : 0.91,
            stroke: visible ? '#553233' : '#fff2cd',
            'stroke-width': 0.45,
            fill: visible ? '#5cccc0' : waterborne(q.by) ? '#25748d' : '#673f42',
          }),
        );
    }
    if (trip && !tracked) {
      const from = city.plots.get(trip.from.id),
        to = city.plots.get(trip.to.id),
        d = trip.event.data;
      if (from && to) {
        const finish =
          typeof d?.stopX === 'number' && typeof d?.stopZ === 'number'
            ? { x: d.stopX, z: d.stopZ }
            : undefined;
        const path = streetPlan(city, { from, to, mode: trip.mode, finish });
        if (path) routes.append(line(path, '#80513e', 1.9), line(path, '#ffeabe', 1.2, '1.1 1.8'));
        const loc = bodyOf(trip.people[0]);
        tracked = loc && loc.lotId === from.id ? worldPoint(from, loc) : from.entry;
      }
    }
    marker.hidden = !tracked;
    if (tracked) {
      const p = pos(tracked);
      marker.style.left = p.left + '%';
      marker.style.top = p.top + '%';
    }
  }
  tick();
  return {
    pin(lot: LotInfo) {
      const p = city.plots.get(lot.id);
      return p ? pos({ x: (p.left + p.east) / 2, z: (p.back + p.front) / 2 }) : pinPosition(lot);
    },
    tick,
  };
}
