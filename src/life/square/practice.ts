import type { LifeContext } from '../shared';
import type { View } from './model';
import { point, local } from '../chapter';
import { isVisitPending, scheduleVisit } from '../../sim/visitors';
import { createLot } from '../../world/lots';
import { STARTER_PLAN } from '../../world/starter';
import { buildHouse } from '../../world/housekit';

function office({ s, db }: LifeContext) {
  const town = s.journal!.square.books.town;
  if (s.lots[town.t.office]) return s.lots[town.t.office];
  const l = createLot(s, {
    name: 'Torghuset',
    address: 'Torget 7',
    kind: 'venue',
    venueType: 'library',
    width: 24,
    depth: 24,
    landValue: 0,
    entry: point(12, 23),
  });
  const furniture = STARTER_PLAN.furniture.filter(
    (f) =>
      ((f.z >= 10 && f.x < 12) || (f.x >= 10 && f.x < 13 && f.z < 10)) &&
      !f.defId.startsWith('tv-') &&
      f.defId !== 'radio-retro',
  );
  function put(defId: string, x: number, z: number) {
    furniture.push({ defId, x, z, rot: 0 });
  }
  put('bed-single-pine', 5, 5);
  put('lamp-floor-round', 6, 5);
  put('counter-sink', 8, 5);
  put('desk-oak', 14, 5);
  put('computer-desktop', 14, 5);
  put('bookcase-open', 17, 5);
  put('square-lab', 13, 10);
  put('counter-sink', 15, 10);
  put('square-lab', 17, 10);
  put('table-dining-oak', 15, 14);
  put('plant-potted', 18, 16);
  put('bench-garden', 12, 20);
  buildHouse(
    s,
    db,
    l,
    {
      ...STARTER_PLAN,
      furniture,
      rooms: STARTER_PLAN.rooms.map((r) => ({
        ...r,
        floor: { design: 'checker-tile', palette: r.probe.x % 3 },
      })),
    },
    'Torghuset',
  );
  l.built = true;
  l.map = { x: 39, y: 61 };
  town.t.office = l.id;
  return l;
}
export function workplace(v: View) {
  const { step, lot, p, town, home, s, u, act, show, actions } = v;
  if (![12, 13, 19].includes(step) || !v.adult) return;
  if (lot.id !== town.t.office) {
    act('office', 'Åk till Torghuset · 09:00–20:00|Travel to Town Hall · 09:00–20:00', (c) =>
      c.sim.travel([p.id], office(c).id),
    );
    return;
  }
  if (home.homeLotId) act('return', 'Res hem|Go home', (c) => c.sim.travel([p.id], home.homeLotId!));
  const id = u.t['case' + step];
  if (!id) return;
  const police = step === 13,
    vet = step === 19;
  const target = police && u.n.case13 === 3 ? u.t.suspect : id;
  const guest = s.people[target];
  const patient = vet ? point(15, 13) : point(6, 6);
  const stops = {
    exam: police ? point(13, 19) : patient,
    sample: patient,
    lab: point(13, 11),
    witness: point(8, 14),
    prepare: police ? point(15, 7) : point(17, 11),
    resolve: police ? point(14, 6) : patient,
  };
  for (const a of actions) {
    if (!(a.key in stops)) continue;
    a.goal = stops[a.key as keyof typeof stops];
    if (!guest || !(police ? ['witness', 'prepare'] : ['exam', 'sample', 'resolve']).includes(a.key))
      continue;
    if (local(s, guest)) {
      a.group = [guest];
      continue;
    }
    a.why = guest.firstName + ' · …';
    show(guest.firstName + ' · ' + (guest.location.kind === 'offlot' ? guest.location.place : '–'));
    if (!isVisitPending(s, guest.id))
      act('callIn', 'Kalla in ' + guest.firstName + '|Call in ' + guest.firstName, () => {
        scheduleVisit(s, guest.id, s.clock.minutes + 2, 'appointment:' + guest.id + ':' + s.clock.minutes, {
          invitedBy: p.id,
          lotId: lot.id,
          curfew: s.clock.minutes + 300,
          until: s.clock.minutes + 120,
        });
      });
  }
}
