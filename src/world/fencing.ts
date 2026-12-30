// A scored foil bout is saved between phrases. Stance 0 is an attack,
// 1 a parry and riposte, 2 a feint, and 3 a recovery step.
export const moves = ['attack', 'parry', 'feint', 'rest'] as const;
export const moveText = ['Utfall|Lunge', 'Parera|Parry', 'Fint|Feint', 'Vila|Recover'];
export const phrases = 5,
  interval = 6;
export const boutLength = phrases * interval + 2;
export type Bout = {
  rounds: string[];
  choose: [number, number];
  stamina: [number, number];
  skill: [number, number];
  reserve: number[];
};
export function readyBout(skill: [number, number], reserve: number[]): Bout {
  return { rounds: [], choose: [-1, -1], stamina: [7, 7], skill, reserve };
}
const pair = (n: number[], min: number, max: number) =>
  Array.isArray(n) && n.length === 2 && n.every((k) => Number.isInteger(k) && k >= min && k <= max);
export function validBout(b: Bout) {
  return (
    b &&
    pair(b.choose, -1, 3) &&
    pair(b.skill, 0, 50) &&
    pair(b.stamina, 0, 8) &&
    Array.isArray(b.reserve) &&
    b.reserve.length === phrases * 2 &&
    b.reserve.every((z) => Number.isInteger(z) && z >= 0 && z <= 99) &&
    Array.isArray(b.rounds) &&
    b.rounds.length <= phrases &&
    b.rounds.every((s) => typeof s === 'string' && /^[0-3][0-3][012]$/.test(s))
  );
}
export function score(b: Bout, who: number) {
  return b.rounds.filter((s) => +s[2] === who).length;
}
const costs = [3, 1, 2, -4];
export function canUse(b: Bout, i: number, n: number) {
  return moves[n] !== undefined && b.stamina[i] >= costs[n];
}
export function expected(b: Bout, i: number) {
  if (b.choose[i] >= 0) return b.choose[i];
  const n = b.rounds.length;
  const last = b.rounds[n - 1];
  const prior = last ? +last[1 - i] : -1;
  const roll = b.reserve[2 * n + i];
  if (roll === undefined || b.stamina[i] <= 0) return 3;
  if (b.stamina[i] === 1 && roll > 34) return 3;
  if (prior >= 0 && prior !== 3 && roll < Math.min(70, 22 + b.skill[i])) {
    const counter = (prior + 1) % 3;
    if (canUse(b, i, counter)) return counter;
  }
  const choice = (roll + n + i) % 3;
  return canUse(b, i, choice) ? choice : b.stamina[i] >= 1 ? 1 : 3;
}
export function resolvePhrase(b: Bout) {
  if (b.rounds.length >= phrases) return;
  const a = expected(b, 0),
    d = expected(b, 1);
  let won = 2;
  if (a !== d) {
    if (a === 3 || d === 3) {
      // A passive parry cannot score against an opponent stepping away.
      if (a !== 1 && d !== 1) won = a === 3 ? 1 : 0;
    } else won = a === (d + 1) % 3 ? 0 : 1;
  } else if (a !== 1 && a !== 3) {
    const roll = (i: number) => b.skill[i] + b.stamina[i] * 2 + (b.reserve[b.rounds.length * 2 + i] % 19);
    const diff = roll(0) - roll(1);
    if (Math.abs(diff) > 5) won = diff > 0 ? 0 : 1;
  }
  b.rounds.push('' + a + d + won);
  for (const i of [0, 1]) {
    b.stamina[i] = Math.min(8, b.stamina[i] - costs[i ? d : a]);
    b.choose[i] = -1;
  }
}
