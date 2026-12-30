import type { WorldState } from '../../core/types';
import { assigned } from '../../world/pasture';
import type { Job } from '../../life/chapter';
import { type Drive, type Creature, companion, herd, animalId } from './body';

// Boarding belongs to a patient, not the current camera or household. A
// referral stays on file longer than the actual day visit.
export function boarding(s: WorldState, a: Creature) {
  const b = s.journal?.square.books[a.house];
  if (!b || (a.species !== 'cat' && a.species !== 'dog') || !(b.n['leaveAt' + a.index] > s.clock.minutes))
    return;
  const site = b.t['hospital' + a.index],
    vet = b.t['vet' + a.index];
  if (s.lots[site] && s.people[vet]) return { site, vet, until: b.n['leaveAt' + a.index] };
}
export function matchAnimal(
  s: WorldState,
  j: Job,
): { a?: Creature; task: Drive; variation?: string } | undefined {
  if (j.key === 'pet.agility') {
    const a = companion(s, j.house, j.n);
    return { a, task: 'agility', variation: String(a?.course?.trick ?? 1) };
  }
  if (j.key.startsWith('pet.')) return { a: companion(s, j.house, j.n), task: j.key.slice(4) as Drive };
  const exercise = /^square\.(?:agility(\d+)|pet(\d+)trick(\d+))$/.exec(j.key);
  if (exercise)
    return {
      a: companion(s, j.house, Number(exercise[1] ?? exercise[2])),
      task: exercise[1] ? 'agility' : 'train',
      variation: exercise[3] ?? '1',
    };
  if (j.n === 19 && /^square\.(exam|resolve|vetCheck\.[\w.:-]+)$/.test(j.key)) {
    const patient = j.key.startsWith('square.vetCheck.')
      ? j.key.slice('square.vetCheck.'.length)
      : s.journal?.square.books[j.who[0]]?.t.case19;
    if (patient) {
      const dot = patient.lastIndexOf('.');
      return { a: companion(s, patient.slice(0, dot), Number(patient.slice(dot + 1))), task: 'exam' };
    }
  }
  if (j.n === 22 && ['square.ride', 'square.race'].includes(j.key)) {
    return { a: s.animals?.[animalId(j.house, 'horse', 0)], task: 'care', variation: 'saddle' };
  }
  const care = /^square\.(care|tend|henCare)(\d+)(?:\.(\d+))?$/.exec(j.key);
  if (care && j.n >= 20 && j.n <= 22) {
    const hen = care[1] === 'henCare';
    return {
      a: s.animals?.[
        animalId(j.house, hen ? 'hen' : herd[Number(care[2])], hen ? Number(care[2]) : Number(care[3] ?? 0))
      ],
      task: 'care',
    };
  }
}
export function readyAnimal(s: WorldState, j: Job) {
  const match = matchAnimal(s, j);
  if (!match) return true;
  const a = match.a,
    p = s.people[j.who[0]],
    l = p?.location;
  if (
    !a ||
    l?.kind !== 'lot' ||
    a.lotId !== l.lotId ||
    a.bound ||
    a.rise ||
    a.level !== l.level ||
    a.route.length ||
    a.term !== j.pending[0] ||
    Math.hypot(a.x - l.x, a.z - l.z) > 1.78
  )
    return false;
  const pen = match.task === 'care' && assigned(s.journal?.square.books[a.house], s.lots[a.lotId], a.species);
  if (pen && (!pen.contains(a) || !pen.contains(l) || l.level !== 0)) return false;
  const t = a.course?.target;
  if (
    j.key === 'pet.agility' &&
    (!t || t.level !== a.level || Math.hypot(a.x - t.x - 0.5, a.z - t.z - 0.5) > 0.15)
  )
    return false;
  l.facing = Math.atan2(a.x - l.x, a.z - l.z);
  return true;
}
