import type { Person, WorldState } from '../../core/types';
import { isAdult } from '../../core/relations';
import { type LifeContext, fail } from '../shared';
import { available, cancelCall, request } from '../callout';
import { task, type Job, free } from '../chapter';
import { type View, book, add, clamp, log, pay, bond, type Option } from './model';
import { planTrip, reserved } from './resort';
import { stations, polishes, isTreatment, bathLayout } from '../../world/baths';

function workers(s: WorldState, lot: string, key?: string) {
  return Object.values(s.people).filter((q) => {
    const v = s.journal!.square.books[q.id];
    return (
      v?.t.callSite === lot &&
      v.n.callPhase <= 2 &&
      isTreatment(v.t.callCode) &&
      (!key || v.t.callCode === key)
    );
  });
}
function bathers(v: View, i: number, who?: string[]) {
  const { p, local } = v;
  const adult = i === 1;
  const attending = (q: Person) =>
    q !== p &&
    q.lifeStage !== 'toddler' &&
    (!adult || q.lifeStage !== 'child') &&
    (!who || who.includes(q.id));
  return i > 1 ? [p] : [p, ...local.filter(attending)];
}
export function thermal(v: View) {
  const { s, p, u, town, lot, show, work, act } = v;
  const where = town.t.site1;
  const here = where === lot.id;
  const call = where && workers(s, where).find((q) => v.x.books[q.id].t.callHost === p.id);
  if (call) {
    const b = v.x.books[call.id];
    const job = stations[+b.t.callCode.slice(-1)];
    show(
      job.title
        .split('|')
        .map((z) => z + ' · ' + call.firstName + (b.n.callPhase === 1 ? ' →' : ' ✓'))
        .join('|'),
    );
    act('cancelSpa', 'Avboka behandling|Cancel treatment', (c) => cancelCall(c, call));
  }
  for (const [i, t] of stations.entries()) {
    const key = 'spa' + i,
      k = 'square.' + key;
    const other = s.journal!.chapters.jobs.find((j) => j.key === k && j.lot === where);
    const busy = other || (where && workers(s, where, k).length > 0);
    const group = bathers(v, i);
    const children = group.some((q) => q.lifeStage === 'child');
    const why = busy
      ? 'Upptaget|Occupied'
      : call || reserved(u)
        ? '…'
        : p.lifeStage === 'toddler'
          ? 'Från skolålder|School age and up'
          : i === 1 && children
            ? 'Från tonåren|Teen and up'
            : i === 0 && children && !group.some(isAdult)
              ? 'Bada med en vuxen|Swim with an adult'
              : i === 2 && !isAdult(p)
                ? 'Vuxna|Adults'
                : group.length > t.spaces.length
                  ? 'Gruppen är för stor|Too many people'
                  : '';
    const options: Option[] | undefined =
      i === 3 ? polishes.map(([, name], i) => [String(i), name]) : undefined;
    const title = t.title
      .split('|')
      .map((z) => (here ? '' : '→ Lindvallen · ') + z + (group.length > 1 ? ' ×' + group.length : ''))
      .join('|');
    work(key, title, t.scene, () => {}, { options, minutes: t.minutes, cost: t.price, why });
  }
  if (u.n.spa) show('♨ ' + u.n.spa + '  ·  ⚡ ' + Math.round(p.needs.energy));
  if (u.t.polish) {
    const swatch = polishes.find(([color]) => color === u.t.polish);
    if (swatch)
      show(
        swatch[1]
          .split('|')
          .map((s) => '✦ ' + s)
          .join('|'),
      );
  }
}
export function beginBath(c: LifeContext, v: View, key: string, value: string, who?: string[]) {
  const { p, s, lot, town, x } = v;
  const i = +key.slice(-1),
    t = stations[i],
    k = 'square.' + key;
  const group = bathers(v, i, who);
  if (lot.id !== town.t.site1) return planTrip(c, v, 1, key, value, group);
  if (!free(s, p)) return fail('Someone is busy or away.');
  const spots = bathLayout(k)!;
  if (
    group.length > spots.length ||
    spots.slice(0, isTreatment(k) ? 2 : group.length).some((t) => !c.sim.nav.isWalkable(lot.id, 0, t.x, t.z))
  )
    return fail('Check that the treatment space is clear.');
  if (isTreatment(k)) {
    const rank = (q: Person) =>
      (q.location.lotId === lot.id ? 500 : 0) + (x.books[q.id]?.n[key + 'work'] || 0);
    const staff = Object.values(s.people)
      .filter((q) => q.householdId !== p.householdId && available(c, q, t.minutes + 75))
      .sort((a, b) => rank(b) - rank(a));
    for (const guest of staff) {
      const r = request(c, p, {
        guest,
        code: k,
        value,
        step: 39,
        minutes: t.minutes,
        scene: t.scene,
        goal: spots[0],
      });
      if (r.ok) {
        log(s, p.householdId, p.firstName, guest.firstName + ' → ' + t.title.split('|')[0]);
        return r;
      }
    }
    return fail('No spa staff are available right now.');
  }
  return task(c, group, k, t.scene, t.minutes, spots[0], value, 39, 'hygiene');
}
export function attendingSpa(s: WorldState, site: string, code: string, p: Person, q: Person, value: string) {
  const key = +code.slice(-1);
  return (
    s.journal!.square.books.town?.t.site1 === site &&
    isTreatment(code) &&
    isAdult(q) &&
    p.householdId !== q.householdId &&
    (key === 3 ? /^[0-7]$/.test(value) : isAdult(p))
  );
}
export function afterBath(c: LifeContext, j: Job) {
  const s = c.s,
    i = +j.key.slice(-1),
    t = stations[i],
    x = s.journal!.square;
  if (!t || j.lot !== x.books.town?.t.site1) return;
  const h = book(x, j.house),
    clients = j.who.map((id) => s.people[id]),
    host = clients[0];
  if (!host || host.householdId !== j.house || !clients.every(Boolean)) return;
  const pro = isTreatment(j.key) ? clients.pop() : undefined;
  if (
    isTreatment(j.key) &&
    (!pro || !attendingSpa(s, j.lot, j.key, host, pro, j.id) || x.books[pro.id]?.t.callHost !== host.id)
  )
    return;
  if (t.price && !pay(c, j.house, -t.price, t.title.split('|')[0])) return;
  if (pro) {
    pay(c, pro.householdId, t.price, t.title.split('|')[0]);
    add(book(x, pro.id), 'spa' + i + 'work');
    c.sim.practice(pro, i === 2 ? 'fitness' : 'painting', 16);
    bond(s, host, pro, 2);
  }
  for (const p of clients) {
    const u = book(x, p.id);
    p.needs.energy = clamp(p.needs.energy + t.restore);
    p.needs.fun = clamp(p.needs.fun + 9);
    if (i < 2) p.needs.hygiene = 100;
    if (i === 3) u.t.polish = polishes[+j.id][0];
    if (i === 4) c.sim.practice(p, p.lifeStage === 'child' ? 'creativity' : 'fitness', 20);
    if (i === 5 || i === 2) u.n.trailUntil = Math.ceil(s.clock.minutes) + 120;
    add(u, 'spa');
    add(u, 'spaVisits' + i);
    if (clients.length > 1) {
      p.needs.social = clamp(p.needs.social + 19);
      for (const q of clients) if (q.id < p.id) bond(s, p, q, 4);
    }
  }
  h.n.chapter39 = 1;
  log(s, j.house, host.firstName, t.title.split('|')[0] + (pro ? ' · ' + pro.firstName : ''));
}
