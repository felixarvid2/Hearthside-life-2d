// The same miniature and marks are used on the range and on the scorecard.
// All distances here are in pixels of the painted target, not physical units.
export const blooms = [
  ['Solhjärta', 'Sunheart', 5, 0, '#ffb835', '#9b4e45', '#5a934d'],
  ['Dagglilja', 'Dew lily', 6, 1, '#e4faff', '#399dcd', '#329068'],
  ['Midsommarklocka', 'Summerbell', 4, 2, '#9b93ec', '#733b80', '#297269'],
  ['Rävsvans', 'Foxtail', 7, 3, '#ea744d', '#ffc65c', '#7f9950'],
  ['Stjärnfrö', 'Starseed', 5, 1, '#a4d5f3', '#ffe077', '#4773a9'],
  ['Frostblad', 'Frost leaf', 3, 2, '#e7ffd1', '#83c2e8', '#5bb997'],
  ['Honungsblom', 'Honeybloom', 8, 3, '#f1cd54', '#894342', '#689446'],
  ['Rosenmoln', 'Rose cloud', 6, 0, '#f892a0', '#fff396', '#588253'],
] as const;
export function flowerName(i: number) {
  return blooms[i][0] + '|' + blooms[i][1];
}
export type Aim = { x: number; y: number; power: number; herb: number };
export type Range = { x: number; z: number; tx: number; tz: number };
export type Mark = { x: number; y: number; points: number; guessed: number };
export type Practice = Range & {
  herb: number;
  wind: number;
  distance: number;
  aim: Aim;
  marks: Record<string, Mark>;
  members: string[];
  round: number;
};
export const encodeAim = (a: Aim) => [a.x, a.y, a.power, a.herb].join(',');
export function decodeAim(text: string) {
  if (!text) return { x: 0, y: 0, power: 75, herb: -1 };
  if (!/^-?\d{1,3},-?\d{1,3},\d{1,3},-?\d$/.test(text)) return;
  const [x, y, power, herb] = text.split(',').map(Number);
  if (
    Math.abs(x) > 100 ||
    Math.abs(y) > 100 ||
    power < 40 ||
    power > 100 ||
    herb < -1 ||
    herb >= blooms.length
  )
    return;
  return { x, y, power, herb };
}
export const drift = (distance: number, wind: number, power: number) => ({
  x: Math.round(wind * (0.7 + distance * 0.38) * (100 / power)),
  y: Math.round((76 - power) * (0.75 + distance * 0.36) + distance * 3),
});
export function bullseye(aim: Aim, distance: number, wind: number): Mark {
  const d = drift(distance, wind, aim.power);
  const x = d.x + aim.x,
    y = d.y + aim.y;
  const points = Math.max(0, 10 - Math.floor(Math.hypot(x, y) / 9));
  return { x, y, points, guessed: aim.herb };
}
export function otherMark(
  seed: number,
  distance: number,
  wind: number,
  skill: number,
  knowledge: number,
  flower: number,
) {
  const strength = Math.min(11, skill);
  const miss = 40 - Math.round(2.8 * strength);
  const power = 60 + (seed % 31),
    aim = drift(distance, wind, power);
  const target = {
    x: Math.round(-aim.x + miss * Math.sin(seed * 3.771)),
    y: Math.round(-aim.y + miss * Math.cos(seed * 9.137)),
    power,
    herb: seed % 9 < 2 + knowledge ? flower : (flower + 1 + (seed % 7)) % blooms.length,
  };
  return bullseye(target, distance, wind);
}
export function checkPractice(a: Practice, who: string[], w: number, d: number) {
  if (
    !a ||
    ![a.x, a.z, a.tx, a.tz].every(Number.isInteger) ||
    a.x < 0 ||
    a.x >= w ||
    a.z < 0 ||
    a.z >= d ||
    a.tx < 0 ||
    a.tx >= w ||
    a.tz < 0 ||
    a.tz >= d ||
    !Number.isInteger(a.round) ||
    a.round < 0 ||
    a.round > 100 ||
    !Number.isInteger(a.wind) ||
    Math.abs(a.wind) > 30 ||
    ![1, 2, 3, 4].includes(a.distance) ||
    !Number.isInteger(a.herb) ||
    !blooms[a.herb] ||
    !a.marks ||
    !a.aim ||
    !decodeAim(encodeAim(a.aim)) ||
    !Array.isArray(a.members) ||
    !a.members.length ||
    a.members.length > 12 ||
    new Set(a.members).size !== a.members.length
  )
    return false;
  return a.members.every((id) => {
    const q = a.marks[id];
    return (
      who.includes(id) &&
      q &&
      Number.isInteger(q.points) &&
      q.points >= 0 &&
      q.points <= 10 &&
      Number.isInteger(q.x) &&
      Number.isInteger(q.y) &&
      Math.abs(q.x) <= 300 &&
      Math.abs(q.y) <= 300 &&
      Number.isInteger(q.guessed) &&
      q.guessed >= -1 &&
      q.guessed < blooms.length
    );
  });
}
