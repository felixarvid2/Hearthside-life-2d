import type { View } from '../../life/square/model';
import { pay } from '../../life/square/model';
import { fail } from '../../life/shared';
import { layout } from '../../world/air/layout';
import { indoor } from './records';
import { costOf, heatOwner } from './exchange';

export const thermostatValues = (room: boolean) => [
  ...(room ? [-1] : []),
  0,
  ...Array.from({ length: 28 }, (_, i) => i + 5),
];
export function panelPrice(surface: number) {
  return Math.ceil(surface * 3.5);
}
export function meters(v: View) {
  const { h, s, db, home, lot, act, show, p } = v;
  const usage = h.n.heatWh || 0;
  show('⚡ ' + (h.n.heatW || 0) + ' W · ' + (usage / 1000).toFixed(2) + ' kWh · $' + costOf(h));
  if (h.n.lastHeatWh)
    show(
      'Igår ' +
        (h.n.lastHeatWh / 1000).toFixed(2) +
        ' kWh|Yesterday ' +
        (h.n.lastHeatWh / 1000).toFixed(2) +
        ' kWh',
    );
  if (lot.id !== home.homeLotId || p.lifeStage === 'baby') return;
  const plan = layout(s, db, lot);
  const own = (zone: string) => heatOwner(s, plan, zone) === home.id;
  for (const [zone, nodes] of plan.rooms) {
    if (!own(zone)) continue;
    const k = 'zone.' + zone;
    act(
      k,
      '↟ ' + (1 + nodes[0].level) + ' · ' + zone,
      (_, val) => {
        h.n[k] = +val;
      },
      {
        options: thermostatValues(true).map((n) => ['' + n, n < 0 ? '×' : n ? n + '°C' : '–']),
      },
    );
  }
  act('thermPlace', '♨', (c, val) => {
    const [key, set, ...rest] = val.split(',');
    const node = plan.nodes.find((a) => a.key === key);
    if (
      !node ||
      !own(node.zone) ||
      rest.length ||
      !/^(0|[1-9]\d?)$/.test(set) ||
      !thermostatValues(false).includes(+set)
    )
      return fail('5–32°C');
    const heaters = indoor(s, lot.id).heaters;
    if (set === '0') {
      if (!heaters[key]) return fail('–');
      delete heaters[key];
    } else {
      if (!heaters[key] && !pay(c, home.id, -32, 'Radiator')) return fail('$32');
      heaters[key] = { owner: home.id, set: +set };
    }
  });
  act('thermWindow', '◫', (_, id) => {
    const links = plan.portals.get(id);
    if (
      !links?.length ||
      links[0].kind !== 'window' ||
      !links.some((e) => own(plan.nodes[e.a].zone) || (e.b >= 0 && own(plan.nodes[e.b].zone)))
    )
      return fail('◫');
    const data = indoor(s, lot.id);
    if (data.open[id]) delete data.open[id];
    else data.open[id] = true;
  });
  act('thermPanel', '▤', (c, zone) => {
    const pieces = plan.rooms.get(zone);
    if (!pieces || !own(zone)) return fail('⌂');
    const data = indoor(s, lot.id);
    if (data.lined[zone]) delete data.lined[zone];
    else {
      const cost = panelPrice(pieces.reduce((n, t) => n + t.area, 0));
      if (!pay(c, home.id, -cost, 'Insulation')) return fail('$' + cost);
      data.lined[zone] = true;
    }
  });
}
