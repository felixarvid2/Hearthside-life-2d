export type Trek = {
  path: number;
  at: number;
  descending: boolean;
  summit: boolean;
  rest: boolean;
  shelter: boolean;
  turning: boolean;
  breaks: number;
  reason?: 'storm' | 'tired' | 'turn';
};
export const paths = [
  {
    name: ['Fjällstigen', 'Fell trail'],
    skill: 0,
    energy: 26,
    cost: 3,
    stations: [
      [16, 10],
      [14, 8],
      [17, 6],
      [15, 4],
      [16, 2],
    ],
  },
  {
    name: ['Repstegen', 'Rope ladder'],
    skill: 3,
    energy: 37,
    cost: 4,
    stations: [
      [16, 10],
      [18, 8],
      [18, 5],
      [16, 2],
    ],
  },
  {
    name: ['Iskammen', 'Ice ridge'],
    skill: 7,
    energy: 50,
    cost: 6,
    stations: [
      [16, 10],
      [15, 8],
      [15, 6],
      [18, 4],
      [17, 3],
      [16, 2],
    ],
  },
];
export function ridgeHeight(x: number, z: number) {
  if (x <= 13 || x >= 20.5 || z >= 10.8 || z <= 0.2) return 0;
  const edge = Math.min(1, (x - 13) / 1.4, (20.5 - x) / 1.4, (z - 0.2) / 1.5);
  return Math.max(0, edge * Math.min(4.05, (10.8 - z) * 0.488));
}
export function trek(path: number): Trek {
  return {
    path,
    at: 0,
    descending: false,
    summit: false,
    rest: false,
    shelter: false,
    turning: false,
    breaks: 0,
  };
}
export function validTrek(r: Trek) {
  return (
    !!r &&
    Number.isInteger(r.path) &&
    !!paths[r.path] &&
    Number.isInteger(r.at) &&
    r.at >= 0 &&
    r.at < paths[r.path].stations.length &&
    [r.descending, r.summit, r.rest, r.shelter, r.turning].every((y) => typeof y === 'boolean') &&
    Number.isInteger(r.breaks) &&
    r.breaks >= 0 &&
    r.breaks <= 3 &&
    (!r.reason || ['storm', 'tired', 'turn'].includes(r.reason))
  );
}
export const springKeys = ['spa0', 'spa1', 'spa2', 'spa3', 'spa4', 'spa5'];
