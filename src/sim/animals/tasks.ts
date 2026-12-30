import type { WorldState } from '../../core/types';
import type { Job } from '../../life/chapter';
import { type Drive, type Creature, companion, herd, animalId } from './body';

export function matchAnimal(
  s: WorldState,
  j: Job,
): { a?: Creature; task: Drive; variation?: string } | undefined {
  if (j.key.startsWith('pet.')) return { a: companion(s, j.house, j.n), task: j.key.slice(4) as Drive };
  const exercise = /^square\.(?:agility(\d+)|pet(\d+)trick(\d+))$/.exec(j.key);
  if (exercise)
    return {
      a: companion(s, j.house, Number(exercise[1] ?? exercise[2])),
      task: exercise[1] ? 'agility' : 'train',
      variation: exercise[3] ?? '1',
    };
  if (j.n === 19 && /^square\.(exam|resolve)$/.test(j.key)) {
    const patient = s.journal?.square.books[j.who[0]]?.t.case19;
    if (patient) {
      const dot = patient.lastIndexOf('.');
      return { a: companion(s, patient.slice(0, dot), Number(patient.slice(dot + 1))), task: 'exam' };
    }
  }
  const care = /^square\.(care|tend|henCare)(\d+)$/.exec(j.key);
  if (care && j.n >= 20 && j.n <= 22) {
    const hen = care[1] === 'henCare';
    return {
      a: s.animals?.[animalId(j.house, hen ? 'hen' : herd[Number(care[2])], hen ? Number(care[2]) : 0)],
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
  l.facing = Math.atan2(a.x - l.x, a.z - l.z);
  return true;
}
