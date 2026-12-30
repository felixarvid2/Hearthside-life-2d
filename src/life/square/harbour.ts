import { settlePort, guild, introduce, trading } from './guilds';
import { addMemory } from '../../sim/relationships';
import type { View } from './model';
import { add, book, pay, log, bond } from './model';
import type { LifeContext } from '../shared';
import { point } from '../chapter';
import { tileKey } from '../../core/ids';
import { createLot } from '../../world/lots';
import { placeChecked, finishFor } from '../../world/housekit';

// Build both guilds on a single persistent lot. Stage one trip at a time using normal travel.
function harbour(c: LifeContext) {
  const { s, db } = c;
  const town = book(s.journal!.square, 'town');
  if (s.lots[town.t.harbour]) return s.lots[town.t.harbour];
  const lot = createLot(s, {
    name: 'Solsund',
    address: 'Skärgården · 4',
    kind: 'venue',
    venueType: 'park',
    width: 32,
    depth: 32,
    landValue: 0,
    entry: point(16, 31),
  });
  lot.map = { x: 97, y: 33 };
  lot.built = true;
  const stone = finishFor(db, 'floor', { design: 'checker-tile', palette: 1 });
  for (let z = 8; z <= 31; z++)
    for (let x = 5; x < 27; x++) {
      if ((x >= 15 && x <= 17) || (z >= 14 && z <= 16) || (z >= 8 && z <= 12 && (x <= 10 || x >= 21)))
        lot.floors[tileKey(0, x, z)] = { ...stone };
    }
  function place(defId: string, x: number, z: number) {
    placeChecked(s, db, lot, { defId, x, z, rot: 0 }, 'Solsund');
  }
  place('fountain-park', 15, 6);
  for (const x of [6, 22]) {
    place('service-counter', x, 9);
    place('lamp-floor-square', x + 3, 9);
    place('bench-garden', x, 13);
    place('planter-raised', x, 18);
    place('table-patio', x, 22);
    place('grill-kettle', x + 3, 22);
    place('bench-garden', x, 25);
  }
  for (const x of [2, 11, 19, 28]) for (const z of [4, 12, 19, 26]) place('tree-park', x, z);
  town.t.harbour = lot.id;
  town.t.islandPort = 'yes';
  settlePort(c);
  return lot;
}

export function portPage(v: View) {
  const { s, p, h, u, town, lot, home, act, work, train, show } = v;
  const { n, t } = u;
  const here = town.t.harbour === lot.id;
  if (here && home.homeLotId)
    act('return', 'Segla hem|Sail home', (c) => c.sim.travel([p.id], home.homeLotId!));
  if (!h.n.magic) return;
  const sun = h.n.sun || 0,
    moon = h.n.moon || 0;
  show('Solsund · ☀ ' + sun + ' · ☽ ' + moon);
  if (!here) {
    act('sail', 'Segla till Solsund|Sail to Solsund', (c) => c.sim.travel([p.id], harbour(c).id));
    return;
  }
  for (let i = 0; i < 3; i++) introduce(v, i);
  if (v.step === 56) return;
  const stage = (n.quest || 0) % 3;
  if (!stage)
    act(
      'side',
      'Fraktion|Faction',
      (_, id) => {
        t.side = id;
      },
      {
        options: [
          ['☀', '☀ Solgillet|☀ Sun guild'],
          ['☽', '☽ Månförbundet|☽ Moon guild'],
        ],
      },
    );
  if (!t.side) return;
  const east = t.side === '☽',
    key = east ? 'moon' : 'sun',
    rival = east ? 'sun' : 'moon';
  const dock = east ? 23 : 7;
  const loyalty = (h.n[key] || 0) - (h.n[rival] || 0);
  const fee = h.n.accord ? 3 : loyalty < 0 ? 22 : loyalty >= 3 ? 5 : 12;
  const peer = guild(s, east ? 1 : 0);
  const local = peer && peer !== p && peer.location.kind === 'lot' && peer.location.lotId === lot.id;
  trading(v, east);
  if (h.n.accord) trading(v, !east);
  const reward = 65 + Math.min(50, 5 * Math.max(0, loyalty));
  show(t.side + ' · ' + (stage + 1) + '/3 · $' + reward);
  const title = ['Kartlägg ön|Map island', 'Handla|Trade', 'Förhandla|Negotiate'][stage]
    .split('|')
    .map((z) => t.side + ' ' + z)
    .join('|');
  work(
    'quest',
    title,
    83,
    (c, _, __, attended) => {
      train('quest');
      if (!stage) {
        t.route = t.side;
        n.charted = v.day + 1;
      }
      if (stage === 1) {
        t.cargo = t.side;
        if (east) {
          add(h, 'herb');
          add(h, 'flower.4');
        }
      }
      if (peer && local && attended?.includes(peer.id)) {
        bond(s, p, peer, stage === 2 ? 10 : 4);
        if (stage === 2)
          addMemory(s, p, {
            kind: 'other',
            importance: 2,
            withId: peer.id,
            text: lot.name + ' · ' + t.side + ' · ' + peer.firstName,
          });
      }
      if (stage === 2) {
        add(h, key, 3);
        delete t.cargo;
        const other = guild(s, east ? 0 : 1);
        if (other && !h.n.accord) bond(s, p, other, -3);
        pay(c, home.id, reward, 'Solsund ' + t.side);
        add(h, 'prestige');
        const gate = Object.values(lot.objects).find(
          (o) => o.defId === 'lamp-floor-square' && o.x === dock + 2,
        );
        if (gate) {
          gate.dyes = { body: east ? '#788adb' : '#efab48', detail: east ? '#d8eaff' : '#ffe99a' };
          c.events.emit({ type: 'lot.changed', lotId: lot.id, what: 'all' });
        }
        log(s, home.id, p.firstName, t.side + ' · Solsund +$' + reward);
      }
    },
    {
      cost: stage === 1 ? fee : 0,
      group: stage === 2 && local ? [peer!] : [],
      goal: [point(16, 10), point(dock, 21), point(dock, 11)][stage],
    },
  );
}
